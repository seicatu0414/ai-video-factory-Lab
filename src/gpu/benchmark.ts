/**
 * 同じ入力で CPU と GPU の処理を比べ、画質の条件を満たして総時間が縮む場合だけ採用する
 * (docs/engineering/gpu-acceleration.md の P0)。条件は一つずつ変え、最後に組み合わせを測る。
 */
import { renderMedia, selectComposition } from "@remotion/renderer";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodeWav } from "../audio/wav";
import { expandEnv, loadConfig, type Config } from "../core/config";
import { ensureDir, writeJson } from "../core/fsx";
import { dataRoot, projectPaths } from "../core/paths";
import { loadVariants } from "../domain/project";
import { run } from "../pipeline/ffmpeg";
import { Renderer } from "../pipeline/render";
import { VoicevoxTTS } from "../providers/tts";
import { detect, probeBundle, queryGpus, type Detection } from "./detect";
import { machineFile, mediaOptions, modeLabel, type RenderMode } from "./mode";

/** 画質の条件: 基準(CPU)より 1dB 以上悪くならず、容量は 1.25 倍まで */
export const GATE = { maxPsnrLoss: 1, maxSizeRatio: 1.25, minGain: 0.05 };

export interface ModeResult {
  id: string;
  mode: RenderMode;
  /** 測定した各回の秒数(ならし運転は除く) */
  runs: number[];
  sec: number;
  bytes: number;
  /** ほぼ無劣化の基準映像に対する PSNR(dB)。大きいほど基準に近い */
  psnr: number;
  cpuPercent: number;
  gpuPercent: number;
  vramPeakMiB: number;
  errors: string[];
}

export interface Verdict {
  id: string;
  passed: boolean;
  gain: number;
  reason: string;
}

/** 画質と時間の条件で判定する。基準より速くないものは採用しない */
export function judge(base: Pick<ModeResult, "sec" | "bytes" | "psnr">, result: Pick<ModeResult, "id" | "sec" | "bytes" | "psnr" | "errors">): Verdict {
  const gain = result.errors.length ? 0 : 1 - result.sec / base.sec;
  const reasons = [
    result.errors.length ? `失敗: ${result.errors[0]}` : "",
    !result.errors.length && result.psnr < base.psnr - GATE.maxPsnrLoss ? `画質が基準より ${(base.psnr - result.psnr).toFixed(1)}dB 低い` : "",
    !result.errors.length && result.bytes > base.bytes * GATE.maxSizeRatio ? `容量が ${(result.bytes / base.bytes).toFixed(2)} 倍` : "",
    !result.errors.length && gain < GATE.minGain ? `短縮が ${(gain * 100).toFixed(0)}% で基準(${GATE.minGain * 100}%)未満` : "",
  ].filter(Boolean);
  return { id: result.id, passed: reasons.length === 0, gain, reason: reasons.join(" / ") || `画質と容量を保って ${(gain * 100).toFixed(0)}% 短縮` };
}

export function psnrOf(a: Uint8Array, b: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  const mse = sum / a.length;
  return mse === 0 ? 99 : Math.min(99, 10 * Math.log10((255 * 255) / mse));
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const round = (n: number, d = 1) => Number(n.toFixed(d));

const cpuTimes = () =>
  os.cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, total: a.total + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, total: 0 });

/** 実行中の CPU 使用率と GPU の使用率・メモリを記録する */
async function monitored<T>(task: () => Promise<T>): Promise<{ value: T; cpu: number; gpu: number; vram: number }> {
  const start = cpuTimes();
  const gpu: number[] = [];
  let vram = 0;
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    const [g] = await queryGpus();
    if (g) {
      gpu.push(g.utilization);
      vram = Math.max(vram, g.usedMiB);
    }
    busy = false;
  }, 1000);
  try {
    const value = await task();
    const end = cpuTimes();
    const cpu = 100 * (1 - (end.idle - start.idle) / Math.max(1, end.total - start.total));
    return { value, cpu, gpu: mean(gpu), vram };
  } finally {
    clearInterval(timer);
  }
}

type Job = ReturnType<Renderer["jobs"]>["jobs"][number];

/** 図とアニメの重い区間と、写真や題字の軽い区間を、長いものから必要な秒数まで選ぶ */
export function pickSegments(jobs: Job[], fps: number, heavySec = 40, lightSec = 30) {
  const take = (types: string[], seconds: number) => {
    const sorted = jobs
      .filter((j) => types.includes(j.props.current.visual.type))
      .sort((a, b) => b.props.durationFrames - a.props.durationFrames);
    const out: Job[] = [];
    let total = 0;
    for (const j of sorted) {
      if (total >= seconds) break;
      out.push(j);
      total += j.props.durationFrames / fps;
    }
    return out;
  };
  return { heavy: take(["scene", "series", "metaphor", "storybook"], heavySec), light: take(["title", "quote", "image", "keyword"], lightSec) };
}

export async function runBenchmark(config: Config, slug: string, options: { runs?: number; log?: (m: string) => void } = {}) {
  const log = options.log ?? (() => {});
  const runs = options.runs ?? 2;
  const [variant] = loadVariants(slug, "long");
  // 基準は常に CPU。いま PC に保存されている設定には左右されない
  const baseMode: RenderMode = { gl: "default", encoder: "cpu", videoBitrate: null, concurrency: null };
  const renderer = new Renderer(config, slug, log);
  const { jobs, timeline } = renderer.jobs(variant);
  const picked = pickSegments(jobs, timeline.fps);
  const segments = [...picked.heavy, ...picked.light];
  const serveUrl = await renderer.serve();
  const probeUrl = await probeBundle();
  log("装置と対応を確認中...");
  const environment: Detection = await detect(config, probeUrl);
  const idle = await monitored(() => new Promise((r) => setTimeout(r, 4000)));
  const temp = mkdtempSync(path.join(os.tmpdir(), "atvf-bench-"));

  const encode = async (job: Job, mode: RenderMode, output: string, crf = config.video.crf) => {
    const media = mediaOptions(mode, crf);
    const chromiumOptions = "chromiumOptions" in media ? media.chromiumOptions : undefined;
    const composition = await selectComposition({ serveUrl, id: "Segment", inputProps: job.props, chromiumOptions });
    await renderMedia({
      serveUrl,
      composition,
      inputProps: job.props,
      codec: "h264",
      ...media,
      pixelFormat: "yuv420p",
      colorSpace: "bt709",
      imageFormat: "jpeg",
      jpegQuality: 92,
      muted: true,
      outputLocation: output,
    });
  };
  let counter = 0;
  const pixels = async (video: string, frame: number) => {
    const file = path.join(temp, `p${counter++}.rgb`);
    await run("ffmpeg", ["-y", "-v", "error", "-ss", (frame / timeline.fps).toFixed(4), "-i", video, "-frames:v", "1", "-pix_fmt", "rgb24", "-c:v", "rawvideo", "-f", "image2", "-update", "1", file]);
    const data = readFileSync(file);
    rmSync(file);
    return data;
  };
  const sampleFrames = (job: Job) => [0.35, 0.65, 0.92].map((p) => Math.round(job.props.durationFrames * p));

  try {
    log("画質の基準(ほぼ無劣化の CPU 描画)を作成中...");
    const references: Uint8Array[][] = [];
    for (const [i, job] of segments.entries()) {
      const file = path.join(temp, `ref-${i}.mp4`);
      await encode(job, baseMode, file, 4);
      references.push(await Promise.all(sampleFrames(job).map((f) => pixels(file, f))));
    }

    const measure = async (id: string, mode: RenderMode): Promise<ModeResult> => {
      log(`測定: ${id} (${modeLabel(mode)})`);
      const result: ModeResult = { id, mode, runs: [], sec: 0, bytes: 0, psnr: 0, cpuPercent: 0, gpuPercent: 0, vramPeakMiB: 0, errors: [] };
      try {
        // ならし運転(結果に含めない)
        await encode(segments[segments.length - 1], mode, path.join(temp, `${id}-warm.mp4`));
        const loads: { cpu: number; gpu: number; vram: number }[] = [];
        for (let r = 0; r < runs; r++) {
          const m = await monitored(async () => {
            const started = Date.now();
            for (const [i, job] of segments.entries()) await encode(job, mode, path.join(temp, `${id}-${r}-${i}.mp4`));
            return (Date.now() - started) / 1000;
          });
          result.runs.push(round(m.value));
          loads.push(m);
          log(`  ${r + 1}回目 ${round(m.value)}秒`);
        }
        const scores: number[] = [];
        for (const [i, job] of segments.entries()) {
          const file = path.join(temp, `${id}-0-${i}.mp4`);
          result.bytes += statSync(file).size;
          for (const [k, f] of sampleFrames(job).entries()) scores.push(psnrOf(references[i][k], await pixels(file, f)));
        }
        result.sec = round(mean(result.runs), 2);
        result.psnr = round(mean(scores), 2);
        result.cpuPercent = round(mean(loads.map((l) => l.cpu)));
        result.gpuPercent = round(mean(loads.map((l) => l.gpu)));
        result.vramPeakMiB = Math.max(...loads.map((l) => l.vram));
      } catch (error) {
        result.errors.push((error as Error).message.split("\n")[0]);
        log(`  失敗: ${result.errors[0]}`);
      }
      return result;
    };

    const base = await measure("cpu", baseMode);
    if (base.errors.length) throw new Error(`CPU の基準が測定できません: ${base.errors[0]}`);
    const seconds = segments.reduce((a, j) => a + j.props.durationFrames / timeline.fps, 0);
    const bitrate = Math.max(300, Math.round((base.bytes * 8) / seconds / 1000));
    const candidates: [string, RenderMode][] = [
      ["gl-angle", { ...baseMode, gl: "angle" }],
      ["nvenc", { ...baseMode, encoder: "nvenc", videoBitrate: `${bitrate}k` }],
      ["nvenc-1.2x", { ...baseMode, encoder: "nvenc", videoBitrate: `${Math.round(bitrate * 1.2)}k` }],
      ["concurrency-12", { ...baseMode, concurrency: 12 }],
      ["concurrency-16", { ...baseMode, concurrency: 16 }],
    ];
    const results = [base];
    for (const [id, mode] of candidates) results.push(await measure(id, mode));

    // 条件ごとに条件を満たした最速を集め、2つ以上あれば組み合わせも測る
    const best = (prefix: string) =>
      results
        .filter((r) => r.id.startsWith(prefix) && judge(base, r).passed)
        .sort((a, b) => a.sec - b.sec)[0];
    const winners = [best("gl-"), best("nvenc"), best("concurrency-")].filter(Boolean);
    if (winners.length > 1) {
      const combined = winners.reduce<RenderMode>(
        (m, w) => ({
          gl: w.mode.gl !== "default" ? w.mode.gl : m.gl,
          encoder: w.mode.encoder !== "cpu" ? w.mode.encoder : m.encoder,
          videoBitrate: w.mode.videoBitrate ?? m.videoBitrate,
          concurrency: w.mode.concurrency ?? m.concurrency,
        }),
        baseMode,
      );
      results.push(await measure("combined", combined));
    }
    const verdicts = results.slice(1).map((r) => judge(base, r));
    const adopted =
      results.filter((r) => r !== base && judge(base, r).passed).sort((a, b) => a.sec - b.sec)[0] ?? base;

    log("高負荷の演出(試作)を測定中...");
    const prototype = [];
    for (const gl of ["default", "angle"] as const) {
      const chromiumOptions = gl === "default" ? {} : { gl };
      try {
        const composition = await selectComposition({ serveUrl: probeUrl, id: "Heavy", chromiumOptions });
        const output = path.join(ensureDir(path.join(projectPaths(slug).root, "gpu-prototype")), `heavy-${gl}.mp4`);
        const m = await monitored(async () => {
          const started = Date.now();
          await renderMedia({ serveUrl: probeUrl, composition, codec: "h264", crf: 20, outputLocation: output, chromiumOptions });
          return (Date.now() - started) / 1000;
        });
        prototype.push({ gl, frames: composition.durationInFrames, sec: round(m.value), cpuPercent: round(m.cpu), gpuPercent: round(m.gpu) });
        log(`  ${gl}: ${round(m.value)}秒`);
      } catch (error) {
        prototype.push({ gl, error: (error as Error).message.split("\n")[0] });
      }
    }

    log("音声合成(VOICEVOX)を測定中...");
    const tts = await benchmarkTts(config, variant.script.scenes.flatMap((s) => s.narration.map((n) => n.reading ?? n.text)).slice(0, 12), log);

    const reason =
      adopted === base
        ? "条件を満たして基準より速い方式が無いため、CPU を使う"
        : `${adopted.id}: ${judge(base, adopted).reason}`;
    const report = {
      generatedAt: new Date().toISOString(),
      note: "GPU を使うこと自体は画質を向上させない。同じ作品仕様で処理時間と劣化を比べた結果。PSNR は画素の近さで、見た目の評価ではない。",
      environment,
      conditions: {
        runs,
        warmup: "方式ごとに1区間を1回(結果に含めない)",
        cache: "区間キャッシュは使わず毎回描画。描画コードのまとめは測定の前に1回",
        idleBefore: { cpuPercent: round(idle.cpu), gpuPercent: round(idle.gpu) },
        gate: GATE,
      },
      input: {
        slug,
        heavy: picked.heavy.map((j) => j.key),
        light: picked.light.map((j) => j.key),
        seconds: round(seconds),
      },
      modes: results.map((r) => ({ ...r, verdict: r === base ? null : judge(base, r) })),
      verdicts,
      prototype,
      tts,
      adopted: { render: adopted.mode, ttsUseGpu: tts.adoptGpu, reason, ttsReason: tts.reason },
    };
    writeJson(path.join(projectPaths(slug).root, "benchmark-report.json"), report);
    writeJson(path.join(ensureDir(path.join(dataRoot(), "benchmark")), "latest.json"), report);
    writeJson(machineFile(), {
      note: "この PC の実測で決めた処理方式。Git に含めない。削除すると CPU の既定に戻る。",
      measuredAt: report.generatedAt,
      gpu: environment.gpus.map((g) => `${g.name} / ${g.driver}`),
      reason,
      settings: { video: adopted.mode, tts: { useGpu: tts.adoptGpu } },
    });
    return report;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

const GPU_PORT = 50122;

/** CPU の起動中エンジンと、別ポートで起動した GPU モードのエンジンで同じ文を合成して比べる */
async function benchmarkTts(config: Config, sentences: string[], log: (m: string) => void) {
  const fail = (reason: string) => ({ adoptGpu: false, reason, cpu: null, gpu: null });
  const exe = path.join(expandEnv(config.tts.engineDir), process.platform === "win32" ? "run.exe" : "run");
  if (!existsSync(exe)) return fail("エンジンの場所が分からないため、GPU モードを測れません");
  const gpuConfig = loadConfig({ tts: { ...config.tts, baseUrl: `http://127.0.0.1:${GPU_PORT}`, autoStart: false } });
  let child: ChildProcess | undefined;
  try {
    const up = () => fetch(`${gpuConfig.tts.baseUrl}/version`, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok).catch(() => false);
    if (await up()) return fail(`ポート ${GPU_PORT} が使用中のため測れません`);
    child = spawn(exe, ["--host", "127.0.0.1", "--port", String(GPU_PORT), "--use_gpu"], { cwd: path.dirname(exe), stdio: "ignore", windowsHide: true });
    let ready = false;
    for (let i = 0; i < 90 && !ready; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      ready = await up();
    }
    if (!ready) return fail("GPU モードのエンジンが起動しませんでした");
    const time = async (c: Config) => {
      const tts = new VoicevoxTTS(c);
      await tts.prepare();
      await tts.synthesize(sentences[0]);
      const passes: number[] = [];
      let audio: Buffer[] = [];
      const m = await monitored(async () => {
        for (let r = 0; r < 2; r++) {
          const started = Date.now();
          audio = [];
          for (const s of sentences) audio.push(await tts.synthesize(s));
          passes.push(round((Date.now() - started) / 1000, 2));
        }
      });
      return { audio, result: { passes, sec: round(mean(passes), 2), cpuPercent: round(m.cpu), gpuPercent: round(m.gpu), vramPeakMiB: m.vram } };
    };
    const cpu = await time(config);
    const gpu = await time(gpuConfig);
    // 同じ声・同じ設定なので、長さと波形がほぼ一致することを条件にする
    let signal = 0;
    let noise = 0;
    let lengthGap = 0;
    cpu.audio.forEach((buffer, i) => {
      const a = decodeWav(buffer).channels[0];
      const b = decodeWav(gpu.audio[i]).channels[0];
      lengthGap = Math.max(lengthGap, Math.abs(a.length - b.length) / a.length);
      for (let k = 0; k < Math.min(a.length, b.length); k++) {
        signal += a[k] ** 2;
        noise += (a[k] - b[k]) ** 2;
      }
    });
    const snr = round(noise === 0 ? 99 : 10 * Math.log10(signal / noise));
    const gain = 1 - gpu.result.sec / cpu.result.sec;
    const same = lengthGap <= 0.005 && snr >= 30;
    const adoptGpu = same && gain >= GATE.minGain;
    const reason = !same
      ? `CPU の音声との差が条件を超える(波形の一致 ${snr}dB、長さの差 ${(lengthGap * 100).toFixed(2)}%)`
      : adoptGpu
        ? `同じ音声のまま ${(gain * 100).toFixed(0)}% 短縮(波形の一致 ${snr}dB)`
        : `短縮が ${(gain * 100).toFixed(0)}% で基準未満`;
    log(`  CPU ${cpu.result.sec}秒 / GPU ${gpu.result.sec}秒: ${reason}`);
    return { adoptGpu, reason, sentences: sentences.length, waveformSnrDb: snr, maxLengthGap: Number(lengthGap.toFixed(4)), cpu: cpu.result, gpu: gpu.result };
  } catch (error) {
    return fail(`測定に失敗しました: ${(error as Error).message.split("\n")[0]}`);
  } finally {
    // ここで起動したエンジンだけを止める
    child?.kill();
  }
}
