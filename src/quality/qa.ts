import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Config } from "../core/config";
import { hashFile, hashOf, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { projectPaths } from "../core/paths";
import { loadDossier, loadSources, type Variant } from "../domain/project";
import { checkLicenses, loadAssetManifest, sceneKey } from "../pipeline/assets";
import { timedShots } from "../pipeline/shots";
import { musicDesignHash } from "../pipeline/music";
import { checkListening } from "./listening";
import { animationGate } from "./animation-gate";
import { checkThumbnails } from "../pipeline/thumbnails";
import { checkComposition, measureScreens, screenFindings } from "./screens";
import { accentFindings, accentReport, adoptionReport, buildVisualPlan, checkDesign, checkPacing, visualPlanFile, type VisualPlanEntry } from "./visuals";
import { loadAudio } from "../pipeline/audio";
import { probe, run } from "../pipeline/ffmpeg";
import { Renderer, renderManifestFile, videoFile, type RenderManifest } from "../pipeline/render";
import { subtitleCues, type Timeline } from "../pipeline/timeline";
import { checkDossier, checkScript, type Finding } from "./factcheck";
import { compareWithPast, shortsOverlap } from "./similarity";

export interface QaReport {
  slug: string;
  generatedAt: string;
  /** 承認時に「検査した内容と同じか」を確認するための指紋 */
  contentHash: string;
  errors: number;
  warnings: number;
  findings: Finding[];
  media: Record<string, unknown>[];
}

export function parseSilences(stderr: string): { start: number; duration: number }[] {
  const out: { start: number; duration: number }[] = [];
  for (const m of stderr.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)) {
    out.push({ start: Number(m[1]) - Number(m[2]), duration: Number(m[2]) });
  }
  return out;
}

export function contentHash(slug: string, variants: Variant[]): string {
  const file = (f: string) => (existsSync(f) ? hashFile(f) : null);
  const p = projectPaths(slug);
  return hashOf({
    videos: variants.map((v) => [
      v.name,
      file(videoFile(slug, v.name)),
      file(v.scriptFile),
      ...(v.beatsFile ? [file(v.beatsFile)] : []),
      ...(musicDesignHash(slug, v.name) ? [musicDesignHash(slug, v.name)] : []),
    ]),
    dossier: file(p.dossier),
    sources: file(p.sources),
    assets: file(p.assetsManifest),
    thumbnail: file(p.thumbnail),
  });
}

async function checkVideo(
  config: Config,
  slug: string,
  variant: Variant,
  timeline: Timeline,
): Promise<{ findings: Finding[]; media: Record<string, unknown> }> {
  const findings: Finding[] = [];
  const add = (level: Finding["level"], message: string) => findings.push({ level, where: `${variant.name}.mp4`, message });
  const file = videoFile(slug, variant.name);
  const info = await probe(file);
  const expected = timeline.totalFrames / timeline.fps;

  if (!info.video || !info.audio) {
    add("error", "映像または音声のトラックがありません");
    return { findings, media: { file, info } };
  }
  if (info.video.width !== timeline.width || info.video.height !== timeline.height) {
    add("error", `解像度が想定と異なります ${info.video.width}x${info.video.height}`);
  }
  if (info.video.frames !== timeline.totalFrames) {
    add("error", `フレーム数が一致しません (期待 ${timeline.totalFrames}, 実際 ${info.video.frames})`);
  }
  const drift = Math.abs(info.video.durationSec - info.audio.durationSec);
  if (drift > 0.1) add("error", `映像と音声の長さが ${drift.toFixed(3)} 秒ずれています`);
  if (Math.abs(info.video.durationSec - expected) > 0.1) add("error", "タイムラインと動画の長さが一致しません");

  // 全体を復号して再生可能性を確かめる
  const decode = await run("ffmpeg", ["-v", "error", "-i", file, "-c:v", "rawvideo", "-c:a", "pcm_s16le", "-f", "null", "-"]);
  if (decode.stderr.trim()) add("error", `復号エラー: ${decode.stderr.trim().slice(0, 300)}`);

  const silence = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", `silencedetect=noise=-50dB:d=${config.quality.maxSilenceSec}`, "-c:a", "pcm_s16le", "-f", "null", "-"]);
  const silences = parseSilences(silence.stderr);
  for (const s of silences) add("warn", `無音区間 ${s.start.toFixed(1)}秒から ${s.duration.toFixed(1)}秒間`);

  const loud = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", `loudnorm=I=${config.audio.targetLufs}:print_format=json`, "-c:a", "pcm_s16le", "-f", "null", "-"]);
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(loud.stderr)?.[0];
  const loudness = json ? (JSON.parse(json) as Record<string, string>) : {};
  const lufs = Number(loudness.input_i);
  const truePeak = Number(loudness.input_tp);
  if (!Number.isFinite(lufs)) add("error", "音量を測定できません");
  else if (Math.abs(lufs - config.audio.targetLufs) > 1.5) {
    add("warn", `全体の音量 ${lufs} LUFS が目標 ${config.audio.targetLufs} から外れています`);
  }
  if (truePeak > -0.5) add("warn", `ピークが高すぎます (${truePeak} dBTP)`);

  return {
    findings,
    media: {
      variant: variant.name,
      durationSec: Number(info.video.durationSec.toFixed(2)),
      resolution: `${info.video.width}x${info.video.height}`,
      fps: info.video.fps,
      frames: info.video.frames,
      videoCodec: info.video.codec,
      audioCodec: info.audio.codec,
      integratedLufs: lufs,
      truePeakDb: truePeak,
      avDriftSec: Number(drift.toFixed(3)),
      longSilences: silences,
    },
  };
}

async function contactSheet(renderer: Renderer, slug: string, variant: Variant, timeline: Timeline): Promise<string> {
  const temp = mkdtempSync(path.join(os.tmpdir(), "atvf-sheet-"));
  try {
    const frames: { image: string; label: string }[] = [];
    for (const [i, shot] of timedShots(variant, timeline).entries()) {
      // 図解は要素が出そろった後の画を確認する
      const at = (shot.startFrame + shot.durationFrames * (shot.beat ? 0.93 : 0.7)) / timeline.fps;
      const still = path.join(temp, `${i}.jpg`);
      const scale = timeline.width > timeline.height ? "scale=640:-2" : "scale=360:-2";
      await run("ffmpeg", ["-y", "-v", "error", "-ss", at.toFixed(3), "-i", videoFile(slug, variant.name), "-frames:v", "1", "-vf", scale, "-q:v", "3", still]);
      frames.push({
        image: `data:image/jpeg;base64,${readFileSync(still).toString("base64")}`,
        label: `${i + 1}. ${shot.key}  ${at.toFixed(1)}s`,
      });
    }
    const output = path.join(
      projectPaths(slug).root,
      variant.name === "long" ? "contact-sheet.png" : `contact-sheet-${variant.name}.png`,
    );
    await renderer.renderContactSheet(`${slug} / ${variant.name}`, frames, timeline.height > timeline.width, output);
    return output;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export async function runQa(
  config: Config,
  slug: string,
  variants: Variant[],
  options: { renderer?: Renderer; log?: (m: string) => void } = {},
): Promise<QaReport> {
  const p = projectPaths(slug);
  const renderer = options.renderer ?? new Renderer(config, slug, options.log);
  const findings: Finding[] = [];
  const media: Record<string, unknown>[] = [];
  const add = (level: Finding["level"], where: string, message: string) => findings.push({ level, where, message });

  const dossier = loadDossier(slug);
  const sources = loadSources(slug);
  findings.push(...checkDossier(dossier, sources, p.root));

  const plans: Record<string, VisualPlanEntry[]> = {};
  for (const variant of variants) {
    findings.push(...checkScript(config, variant, dossier));
    findings.push(...checkListening(variant));
    findings.push(...animationGate(variant));
    const design = checkDesign(variant, dossier, sources, p.root);
    findings.push(...design);
    if (design.some((f) => f.level === "error")) continue;
    if (!existsSync(videoFile(slug, variant.name))) {
      add("error", variant.name, "動画がまだありません");
      continue;
    }
    let audio;
    try {
      audio = loadAudio(slug, variant);
    } catch (error) {
      add("error", variant.name, (error as Error).message);
      continue;
    }
    const { manifest, timeline } = audio;
    if (manifest.placeholder) add("error", variant.name, "仮音声(mock)の動画は公開できません");
    if (variant.script.sample) add("warn", variant.name, "サンプル台本です。公開用ではありません");

    const render = readJsonIfExists<RenderManifest>(renderManifestFile(slug, variant.name));
    if (!render || render.outputSha !== hashFile(videoFile(slug, variant.name))) {
      add("error", variant.name, "動画が描画記録と一致しません。render を再実行してください");
    }

    // 文ごとの音量は正規化後の値のばらつきを見る(補正量が上限に張り付くと揃わない)
    for (const s of manifest.sentences) {
      if (Math.abs(s.gainDb) >= 12) add("warn", variant.name, `音量差が大きい文があります: ${s.file}`);
    }
    const clipped = manifest.sentences.filter((s) => (s.clippedSamples ?? 0) > 3);
    if (clipped.length) add("warn", variant.name, `合成直後の音声が上限に達している文があります(${clipped.length}文)。volumeScale を確認してください: ${clipped[0].file}`);
    const levels = manifest.sentences.map((s) => s.sourceLufs + s.gainDb);
    const spread = Math.max(...levels) - Math.min(...levels);
    if (spread > 3) add("warn", variant.name, `文ごとの音量が ${spread.toFixed(1)} dB ばらついています`);
    // BGMがあると無音検出に掛からないので、語りの空白はタイムラインから調べる
    const spoken = timeline.scenes.flatMap((s) => s.sentences);
    for (let i = 1; i < spoken.length; i++) {
      const gap = spoken[i].startSec - spoken[i - 1].endSec;
      if (gap > config.quality.maxSilenceSec) {
        add("warn", variant.name, `${spoken[i - 1].endSec.toFixed(1)}秒から語りが ${gap.toFixed(1)} 秒途切れます`);
      }
    }
    for (const scene of timeline.scenes) {
      const cues = subtitleCues(timeline, scene);
      for (const c of cues) {
        if (c.lines.length > 2) add("error", `${variant.name} ${scene.id}`, "字幕が3行以上になっています");
        if (c.to - c.from < timeline.fps * 0.7) add("warn", `${variant.name} ${scene.id}`, `表示が短すぎる字幕: ${c.lines.join("")}`);
      }
    }
    const shots = timedShots(variant, timeline);
    for (const shot of shots) {
      const seconds = shot.durationFrames / timeline.fps;
      // 映像設計がある画面は、下の更新間隔の確認で見る
      if (!shot.beat && seconds > config.quality.maxSceneSec) add("warn", `${variant.name} ${shot.key}`, `同じ画面が${Math.round(seconds)}秒続きます`);
    }
    plans[variant.name] = buildVisualPlan(variant, timeline);
    const assets = loadAssetManifest(slug);
    const images = shots.map((s) => assets.scenes[sceneKey(variant.name, s.key)] ?? null);
    findings.push(...checkPacing(variant, plans[variant.name], shots, images));
    findings.push(...accentFindings(variant, plans[variant.name]));
    findings.push(...checkComposition(variant));
    if (variant.beats) {
      // 書き出した動画から、主役の大きさと言葉に合わせた変化を測る
      const screens = plans[variant.name].map((e) => ({ beatId: e.beatId, visualType: e.visualType, start: e.start, end: e.end, events: e.emphasisPoints.map((p) => ({ anchorText: p.on, at: p.at })) }));
      const measures = await measureScreens(videoFile(slug, variant.name), screens);
      plans[variant.name].forEach((e, i) => (e.primaryVisualBounds = measures[i].bounds));
      findings.push(...screenFindings(variant.name, screens, measures));
    }
    if (manifest.music) {
      const music = manifest.music;
      for (const s of music.sections) {
        const below = s.musicLufs !== null && s.voiceLufs !== null ? s.voiceLufs - s.musicLufs : null;
        if (below !== null && below < 12) add("warn", `${variant.name} BGM ${s.chapterId}`, `BGMが語りに近すぎます(差 ${below.toFixed(1)} dB)`);
        if (below !== null && below > 21) add("warn", `${variant.name} BGM ${s.chapterId}`, `BGMが小さく、聞こえないおそれがあります(差 ${below.toFixed(1)} dB)`);
        add("info", `${variant.name} BGM ${s.chapterId}`, `${s.trackId ?? "無音"}(${s.emotion})${below !== null ? ` 語りより ${below.toFixed(1)} dB 低い` : ""}`);
      }
      const total = timeline.totalFrames / timeline.fps;
      for (const t of music.tracks) {
        const share = music.sections.filter((s) => s.trackId === t.id).reduce((a, s) => a + s.end - s.start, 0) / total;
        if (music.tracks.length > 1 && share > 0.5) add("warn", `${variant.name} BGM`, `同じ曲が全体の${Math.round(share * 100)}%を占めています: ${t.title}`);
      }
    }

    const checked = await checkVideo(config, slug, variant, timeline);
    findings.push(...checked.findings);
    const sheet = await contactSheet(renderer, slug, variant, timeline);
    media.push({ ...checked.media, contactSheet: path.basename(sheet) });
  }

  for (const issue of checkLicenses(config, slug)) add("error", "素材ライセンス", issue.message);
  for (const note of loadAssetManifest(slug).notes) add("info", "素材", note);

  for (const hit of compareWithPast(slug, variants)) {
    const target = `${hit.otherSlug}/${hit.otherVariant}`;
    if (hit.sameTerm) add("warn", hit.variant, `同じ用語の台本が既にあります: ${target}`);
    if (hit.score >= config.quality.similarityWarn) add("warn", hit.variant, `過去の台本と内容が重複しています: ${target} (${Math.round(hit.score * 100)}%)`);
    if (hit.sameShape) add("warn", hit.variant, `過去の長尺と同じ構成です: ${target}`);
  }
  for (const o of shortsOverlap(variants)) {
    if (o.score > 0.5) add("warn", o.short, `長尺の切り抜きに近い内容です (${Math.round(o.score * 100)}% 一致)`);
  }
  if (!existsSync(p.thumbnail) && variants.some((v) => v.name === "long")) add("warn", "サムネイル", "未生成です");
  const main = variants.find((v) => v.name === "long");
  if (main) findings.push(...(await checkThumbnails(slug, main)));
  const warningsInMeta = readJsonIfExists<{ warnings: string[] }>(p.metadata)?.warnings ?? [];
  for (const w of warningsInMeta) add("warn", "メタデータ", w);

  for (const [name, plan] of Object.entries(plans)) {
    for (const entry of plan) {
      entry.qaFlags = findings.filter((f) => f.level !== "info" && f.where === `${name} ${entry.beatId}`).map((f) => f.message);
    }
  }

  const report: QaReport = {
    slug,
    generatedAt: new Date().toISOString(),
    contentHash: contentHash(slug, variants),
    errors: findings.filter((f) => f.level === "error").length,
    warnings: findings.filter((f) => f.level === "warn").length,
    findings,
    media,
  };
  if (Object.keys(plans).length) {
    const adoption = Object.fromEntries(
      variants.filter((v) => plans[v.name] && v.script.kind === "long").map((v) => [v.name, adoptionReport(v, plans[v.name])]),
    );
    const accents = Object.fromEntries(Object.entries(plans).map(([name, plan]) => [name, accentReport(plan)]));
    writeJson(visualPlanFile(slug), { generatedAt: report.generatedAt, adoption, accents, variants: plans });
  }
  writeJson(p.qaJson, report);
  writeAtomic(p.qaMd, qaMarkdown(report));
  return report;
}

function qaMarkdown(r: QaReport): string {
  const label = { error: "エラー", warn: "注意", info: "情報" } as const;
  return [
    `# 品質確認レポート: ${r.slug}`,
    "",
    `生成: ${r.generatedAt} / エラー ${r.errors} / 注意 ${r.warnings}`,
    "",
    "## 自動チェック結果",
    "",
    ...(["error", "warn", "info"] as const).flatMap((level) =>
      r.findings.filter((f) => f.level === level).map((f) => `- **${label[level]}** [${f.where}] ${f.message}`),
    ),
    "",
    "## 動画の測定値",
    "",
    "```json",
    JSON.stringify(r.media, null, 2),
    "```",
    "",
    "## 人が確認する項目",
    "",
    "- [ ] 最後まで通して視聴し、読み間違いと不自然なアクセントがない",
    "- [ ] コンタクトシートで画面の破綻・無関係な画像がない",
    "- [ ] 図解の要素が語りの言葉と合って現れる。文字だけの画面が語りを繰り返していない",
    "- [ ] 数値推移・比較・因果関係・歴史・心理の説明に合った図がある(模式図は実測値に見えない)",
    "- [ ] 重要な主張を出典で確認した",
    "- [ ] 画像のライセンスとクレジット表記を確認した",
    "- [ ] 独自の視点と物語があり、過去動画の焼き直しではない",
    "- [ ] YouTubeの最新の収益化ポリシーとAI開示要件を確認した",
    "",
    "自動チェックの通過は、収益化審査の通過や内容の正しさを保証しない。",
    "",
  ].join("\n");
}
