import type { Config } from "../core/config";
import { writeJson } from "../core/fsx";
import { projectPaths } from "../core/paths";
import { loadDossier, loadSources, type Variant } from "../domain/project";
import { loadAssetManifest, sceneKey } from "./assets";
import { loadAudio, type AudioManifest } from "./audio";
import { creditLine, writeSourceNotes } from "./sourceNotes";
import { shotsOf } from "./shots";
import type { Timeline } from "./timeline";

export const LONG_URL_PLACEHOLDER = "{{LONG_VIDEO_URL}}";

export function chapters(timeline: Timeline, headings: (string | undefined)[]): string[] {
  const marks = timeline.scenes
    .map((s, i) => ({ sec: Math.floor(s.startFrame / timeline.fps), title: headings[i] }))
    .filter((m): m is { sec: number; title: string } => Boolean(m.title));
  if (marks.length && marks[0].sec !== 0) marks[0].sec = 0;
  // YouTube のチャプターは3つ以上、各10秒以上が条件
  const kept = marks.filter((m, i) => i === 0 || m.sec - marks[i - 1].sec >= 10);
  if (kept.length < 3) return [];
  return kept.map((m) => `${Math.floor(m.sec / 60)}:${String(m.sec % 60).padStart(2, "0")} ${m.title}`);
}

export interface VideoMetadata {
  variant: string;
  file: string;
  title: string;
  titleCandidates: string[];
  description: string;
  tags: string[];
  categoryId: string;
  defaultLanguage: string;
  privacyStatus: "private";
  containsSyntheticMedia: boolean;
  relatedVideo: { variant: string; title: string; note: string } | null;
}

export function writeMetadata(config: Config, slug: string, variants: Variant[]): void {
  const sources = loadSources(slug);
  const { claims } = loadDossier(slug);
  const assets = loadAssetManifest(slug);
  const long = variants.find((v) => v.name === "long");
  let aiImages = false;

  const videos = variants.map((variant): VideoMetadata => {
    const { name, script } = variant;
    let audio: { manifest: AudioManifest; timeline: Timeline } | undefined;
    try {
      audio = loadAudio(slug, variant);
    } catch {
      audio = undefined;
    }
    const shots = shotsOf(variant);
    const used = shots
      .map((s) => assets.assets.find((a) => a.id === assets.scenes[sceneKey(name, s.key)]))
      .filter((a) => a !== undefined);
    const uniqueAssets = [...new Map(used.map((a) => [a.id, a])).values()];
    aiImages ||= uniqueAssets.some((a) => a.kind === "ai");
    const marks = script.kind === "long" && audio ? chapters(audio.timeline, script.scenes.map((s) => s.heading)) : [];
    // 概要欄の上限(5000バイト)に収めるため、この動画が依拠する出典だけを載せる
    const claimIds = new Set(script.scenes.flatMap((s) => s.narration.flatMap((n) => n.claimIds)));
    const cited = new Set([
      ...claims.filter((c) => claimIds.has(c.id)).flatMap((c) => c.evidence.map((e) => e.sourceId)),
      // 画面の引用とグラフの出典
      ...shots.flatMap((s) => ("sourceId" in s.visual && s.visual.sourceId ? [s.visual.sourceId] : [])),
    ]);
    const listed = sources.filter((s) => cited.has(s.id));
    // パブリックドメインと CC0 は表示義務がないのでまとめる(権利情報は images/assets.json に残る)
    const credited = uniqueAssets.filter((a) => a.creditRequired || a.kind !== "commons");
    const blocks = [
      script.summary,
      script.kind === "short" && long ? `▼ くわしい物語はこちら\n${LONG_URL_PLACEHOLDER}` : "",
      marks.length ? ["■ 目次", ...marks].join("\n") : "",
      listed.length ? ["■ 主な参考資料", ...listed.map((s) => `・${s.title.replace(/\s+/g, " ")}\n${s.url}`)].join("\n") : "",
      uniqueAssets.length
        ? [
            "■ 画像",
            ...credited.map(
              (a) => `・${a.title} / ${a.author} / ${a.license}${a.licenseUrl ? ` ${a.licenseUrl}` : ""}\n${a.sourceUrl}\n（色調と表示範囲を調整）`,
            ),
            uniqueAssets.length > credited.length
              ? `・${credited.length ? "ほかの画像は" : ""}Wikimedia Commons のパブリックドメイン/CC0素材(色調と表示範囲を調整)`
              : "",
          ].filter(Boolean).join("\n")
        : "",
      audio?.manifest.music?.tracks.length
        ? ["■ BGM(音量と長さを調整)", ...audio.manifest.music.tracks.map((t) => `・${creditLine(t)}`)].join("\n")
        : "",
      audio?.manifest.credit ? `■ 音声\n${audio.manifest.credit}` : "",
      uniqueAssets.some((a) => a.kind === "ai") ? "※「イメージ」と表示した画像はAIで生成した挿絵で、記録写真ではありません。" : "",
    ].filter(Boolean);
    return {
      variant: name,
      file: `${name}.mp4`,
      title: script.title,
      titleCandidates: script.titleCandidates,
      description: blocks.join("\n\n"),
      tags: [...new Set([script.term, ...script.tags])],
      categoryId: "27",
      defaultLanguage: "ja",
      privacyStatus: "private",
      containsSyntheticMedia: false,
      relatedVideo:
        script.kind === "short" && long
          ? {
              variant: "long",
              title: long.script.title,
              note: "長尺を公開後、YouTube Studio で本Shortの「関連動画」に設定し、概要欄の {{LONG_VIDEO_URL}} を置き換える。",
            }
          : null,
    };
  });

  writeSourceNotes(slug, variants, config.tts.provider === "mock" ? "" : config.tts.credit);
  const warnings = videos.flatMap((v) => [
    ...(v.title.length > 100 ? [`${v.variant}: タイトルが100文字を超えています`] : []),
    ...(Buffer.byteLength(v.description) > 5000 ? [`${v.variant}: 概要欄が5000バイトを超えています。出典を整理してください`] : []),
  ]);
  writeJson(projectPaths(slug).metadata, {
    slug,
    generatedAt: new Date().toISOString(),
    credit: config.tts.credit,
    disclosure: {
      containsSyntheticMedia: false,
      reason:
        "合成音声ナレーションと非写実的な図版・イラストのみの場合を想定した既定値。YouTubeの開示要件は実写と誤認しうる改変・生成コンテンツが対象。公開前に人が最新の公式ヘルプを確認して判断する。",
      aiImagesUsed: aiImages,
      help: "https://support.google.com/youtube/answer/14328491",
    },
    warnings,
    videos,
  });
}
