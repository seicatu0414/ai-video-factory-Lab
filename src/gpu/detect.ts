/** この PC の GPU・圧縮器・描画装置・音声エンジンの対応を調べる。失敗は理由を残して続ける。 */
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import type { Config } from "../core/config";
import { dataRoot, ROOT } from "../core/paths";
import { run } from "../pipeline/ffmpeg";
import type { RenderMode } from "./mode";

export interface GpuInfo {
  name: string;
  driver: string;
  vramMiB: number;
  usedMiB: number;
  utilization: number;
}

export interface Detection {
  os: string;
  cpu: string;
  threads: number;
  memoryGiB: number;
  gpus: GpuInfo[];
  encoders: { nvenc: boolean; note: string };
  /** 描画方式ごとの、実際に使われた装置名 */
  renderers: Record<string, string>;
  voicevox: { cpu: boolean; cuda: boolean; dml: boolean } | null;
}

export function exec(file: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });
}

export async function queryGpus(): Promise<GpuInfo[]> {
  try {
    const out = await exec("nvidia-smi", ["--query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu", "--format=csv,noheader,nounits"]);
    return out
      .trim()
      .split("\n")
      .map((line) => {
        const [name, driver, total, used, util] = line.split(",").map((s) => s.trim());
        return { name, driver, vramMiB: Number(total), usedMiB: Number(used), utilization: Number(util) };
      });
  } catch {
    // NVIDIA の GPU が無いか、ドライバーが使えない
    return [];
  }
}

export const probeBundle = () =>
  bundle({ entryPoint: path.join(ROOT, "src", "prototype", "gpu", "index.tsx"), outDir: path.join(dataRoot(), "build", "gpu-probe") });

export async function rendererName(serveUrl: string, gl: RenderMode["gl"], output: string): Promise<string> {
  const chromiumOptions = gl === "default" ? {} : { gl };
  let name = "取得できません";
  try {
    const composition = await selectComposition({ serveUrl, id: "Probe", chromiumOptions });
    await renderStill({
      serveUrl,
      composition,
      output,
      chromiumOptions,
      onBrowserLog: (log) => {
        const found = /GPU_RENDERER:(.*)/.exec(log.text);
        if (found) name = found[1];
      },
    });
  } catch (error) {
    name = `失敗: ${(error as Error).message.split("\n")[0]}`;
  }
  return name;
}

export async function detect(config: Config, serveUrl?: string): Promise<Detection> {
  await ensureBrowser();
  const list = (await run("ffmpeg", ["-hide_banner", "-encoders"])).stdout;
  const listed = /\bh264_nvenc\b/.test(list);
  const gpus = await queryGpus();
  const url = serveUrl ?? (await probeBundle());
  const renderers: Record<string, string> = {};
  for (const gl of ["default", "angle", "swangle"] as const) {
    renderers[gl] = await rendererName(url, gl, path.join(dataRoot(), "build", `probe-${gl}.png`));
  }
  let voicevox: Detection["voicevox"] = null;
  try {
    const res = await fetch(`${config.tts.baseUrl}/supported_devices`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) voicevox = (await res.json()) as Detection["voicevox"];
  } catch {
    // エンジンが起動していない
  }
  return {
    os: `${os.type()} ${os.release()}`,
    cpu: os.cpus()[0]?.model.trim() ?? "不明",
    threads: os.cpus().length,
    memoryGiB: Math.round(os.totalmem() / 1024 ** 3),
    gpus,
    encoders: {
      nvenc: listed && gpus.length > 0,
      note: !listed ? "同梱の FFmpeg に h264_nvenc がありません" : gpus.length ? "対応(実際に使えるかは書き出しで確認する)" : "NVIDIA の GPU が見つかりません",
    },
    renderers,
    voicevox,
  };
}
