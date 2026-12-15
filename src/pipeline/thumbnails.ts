/**
 * 長尺のサムネイルA/B(docs/production/thumbnail-experiments.md)。
 * 極端にカジュアルな案Aと極端にお堅い案Bを作り、仮説と結果を thumbnail-experiment.json に残す。
 * 公開と YouTube 上のテスト開始は運営者が行い、結果は手入力する。勝者はこのソフトでは決めない。
 */
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { hashFile, hashOf, readJson, readJsonIfExists, writeJson } from "../core/fsx";
import { outputRoot, projectPaths, ROOT } from "../core/paths";
import type { Variant } from "../domain/project";
import type { Finding } from "../quality/factcheck";
import type { ThumbnailVariantProps } from "../shared/video";
import { charLength } from "../shared/text";
import { run } from "./ffmpeg";

const StyleSchema = z.object({
  tone: z.string(),
  hypothesis: z.string(),
  background: z.tuple([z.string(), z.string()]),
  headline: z.string(),
  stroke: z.string(),
  accent: z.string(),
});
const StylesSchema = z.object({
  phase: z.number().int().min(1),
  axis: z.string(),
  provisional: z.enum(["casual", "formal"]),
  provisionalReason: z.string(),
  hype: z.array(z.string()),
  casual: StyleSchema,
  formal: StyleSchema,
});
export type ThumbnailStyles = z.infer<typeof StylesSchema>;

const motif = z.enum(["swan", "chart", "storybook"]);
export const ThumbnailDesignSchema = z.object({
  /** 画面の言葉が本編と合っているかを確かめる語。台本に出てくる言葉を指定する */
  keywords: z.array(z.string().min(2)).min(1),
  casual: z.object({ headline: z.string().min(1), tag: z.string().min(1), motif }),
  formal: z.object({ headline: z.string().min(1), tag: z.string().min(1), english: z.string().optional(), motif }),
});
export type ThumbnailDesign = z.infer<typeof ThumbnailDesignSchema>;

export const loadStyles = (): ThumbnailStyles => StylesSchema.parse(readJson(path.join(ROOT, "config", "thumbnail-styles.json")));
export const designFile = (slug: string) => path.join(projectPaths(slug).scripts, "thumbnails.json");
export const THUMBNAIL_FILES = { casual: "thumbnail-casual.png", formal: "thumbnail-formal.png", comparison: "thumbnail-comparison.png" } as const;
export const experimentFile = (slug: string) => path.join(projectPaths(slug).root, "thumbnail-experiment.json");

/** 指定が無い場合は、台本のサムネイル文言と用語から2案を組み立てる */
export function loadDesign(slug: string, variant: Variant): ThumbnailDesign {
  const file = designFile(slug);
  if (existsSync(file)) return ThumbnailDesignSchema.parse(readJson(file));
  const { term, thumbnailText } = variant.script;
  const text = thumbnailText.replace(/\n/g, "");
  const figure = /スワン|白鳥/.test(term) ? "swan" : "chart";
  return {
    keywords: [term],
    casual: { headline: thumbnailText, tag: term, motif: figure },
    formal: { headline: term, tag: text, motif: figure },
  };
}

export interface Experiment {
  experimentId: string;
  videoId: string | null;
  phase: number;
  axis: string;
  hypothesis: string;
  variants: { id: "A" | "B"; style: "casual" | "formal"; file: string; hypothesis: string; headline: string; tag: string }[];
  differences: string;
  limitation: string;
  provisional: { variant: "A" | "B"; file: string; reason: string };
  titleLockedDuringTest: boolean;
  testMethod: string;
  status: "not_started" | "running" | "completed" | "inconclusive";
  result: { winner: "A" | "B" | null; metric: string | null; note: string | null; recordedAt: string } | null;
  nextHypothesis: string | null;
  priorLearnings: { experimentId: string; winner: "A" | "B"; style: string; metric: string | null }[];
  designHash: string;
}

/** 過去の長尺で結果が出た実験。判定保留の実験は引き継がない */
export function priorLearnings(slug: string): Experiment["priorLearnings"] {
  if (!existsSync(outputRoot())) return [];
  return readdirSync(outputRoot(), { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== slug)
    .map((e) => readJsonIfExists<Experiment>(experimentFile(e.name)))
    .filter((x): x is Experiment => x?.status === "completed" && Boolean(x.result?.winner))
    .map((x) => ({
      experimentId: x.experimentId,
      winner: x.result!.winner!,
      style: x.variants.find((v) => v.id === x.result!.winner)!.style,
      metric: x.result!.metric,
    }));
}

export interface ThumbnailRenderer {
  composition(id: string, props: Record<string, unknown>, output: string): Promise<void>;
}

export async function renderThumbnailPair(
  renderer: ThumbnailRenderer,
  slug: string,
  variant: Variant,
  options: { force?: boolean; version?: string; log?: (m: string) => void } = {},
): Promise<string> {
  const log = options.log ?? (() => {});
  const root = projectPaths(slug).root;
  const styles = loadStyles();
  const design = loadDesign(slug, variant);
  const designHash = hashOf({ design, casual: styles.casual, formal: styles.formal, version: options.version ?? "" });
  const previous = readJsonIfExists<Experiment>(experimentFile(slug));
  const files = Object.fromEntries(Object.entries(THUMBNAIL_FILES).map(([k, f]) => [k, path.join(root, f)])) as Record<keyof typeof THUMBNAIL_FILES, string>;
  const present = Object.values(files).every((f) => existsSync(f));

  // テストを始めた画像は、後から作り直さない(何を比べたかが分からなくなる)
  if (previous && previous.status !== "not_started" && present) {
    if (previous.designHash !== designHash) log("  注意: サムネイルのテスト記録があるため、画像は作り直しません");
    return projectPaths(slug).thumbnail;
  }
  const provisional = styles.provisional === "casual" ? "A" : "B";
  if (!options.force && present && previous?.designHash === designHash && existsSync(projectPaths(slug).thumbnail)) return projectPaths(slug).thumbnail;

  for (const style of ["casual", "formal"] as const) {
    const props: ThumbnailVariantProps = { ...design[style], style: styles[style], width: 1280, height: 720 };
    await renderer.composition(style === "casual" ? "ThumbnailCasual" : "ThumbnailFormal", props, files[style]);
  }
  const data = (file: string) => `data:image/png;base64,${readFileSync(file).toString("base64")}`;
  await renderer.composition(
    "ThumbnailCompare",
    {
      title: `${variant.script.title}  サムネイル比較`,
      items: [
        { image: data(files.casual), label: `A: ${styles.casual.tone}` },
        { image: data(files.formal), label: `B: ${styles.formal.tone}` },
      ],
    },
    files.comparison,
  );
  copyFileSync(files[styles.provisional], projectPaths(slug).thumbnail);

  const learned = priorLearnings(slug);
  const experiment: Experiment = {
    experimentId: `${slug}-phase${styles.phase}`,
    videoId: previous?.videoId ?? null,
    phase: styles.phase,
    axis: styles.axis,
    hypothesis: learned.length
      ? `過去の結果(${learned.map((l) => `${l.experimentId}: ${l.winner}`).join("、")})を初期仮説にし、今回も二つの極端な案で確かめる`
      : "どちらのトーンが視聴者に届くかは未確認。二つの極端な案で方向を探る",
    variants: (["casual", "formal"] as const).map((style) => ({
      id: style === "casual" ? "A" : "B",
      style,
      file: THUMBNAIL_FILES[style],
      hypothesis: styles[style].hypothesis,
      headline: design[style].headline,
      tag: design[style].tag,
    })),
    differences: "A は黄と橙の明るい背景・太いゴシック・驚いた人物・下向きの矢印。B は黒と金・明朝・余白・細い値動きの線。言葉・配色・構図・絵柄がまとめて違う",
    limitation: "第1段階はトーン全体の比較なので、勝った理由が色か言葉か絵かは分けられない",
    provisional: { variant: provisional, file: "thumbnail.png", reason: styles.provisionalReason },
    titleLockedDuringTest: true,
    testMethod: "youtube_native_if_available",
    status: "not_started",
    result: null,
    nextHypothesis: null,
    priorLearnings: learned,
    designHash,
  };
  writeJson(experimentFile(slug), experiment);
  log(`  サムネイル: A ${THUMBNAIL_FILES.casual} / B ${THUMBNAIL_FILES.formal}(仮採用 ${provisional})`);
  return projectPaths(slug).thumbnail;
}

/** 運営者が YouTube Studio で確認した結果を記録する。差が小さい・データ不足は inconclusive */
export function recordThumbnailResult(slug: string, input: { winner: string; metric?: string; note?: string }): Experiment {
  const experiment = readJsonIfExists<Experiment>(experimentFile(slug));
  if (!experiment) throw new Error("thumbnail-experiment.json がありません。先に thumbnail を実行してください。");
  const winner = z.enum(["A", "B", "inconclusive"]).parse(input.winner);
  if (winner !== "inconclusive" && !input.metric) throw new Error("勝者を記録する場合は、判定に使った指標を --metric で指定してください。");
  experiment.status = winner === "inconclusive" ? "inconclusive" : "completed";
  experiment.result = { winner: winner === "inconclusive" ? null : winner, metric: input.metric ?? null, note: input.note ?? null, recordedAt: new Date().toISOString() };
  experiment.nextHypothesis =
    winner === "inconclusive"
      ? "判定保留。次の長尺も同じ二つの極端な案で比べる"
      : `次の長尺では ${experiment.variants.find((v) => v.id === winner)!.style} の方向を初期仮説にする。範囲を狭める段階へ進むかは、結果が重なってから運営者が決める`;
  writeJson(experimentFile(slug), experiment);
  return experiment;
}

/** PNG の幅と高さ */
export function pngSize(data: Buffer): { width: number; height: number } {
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

/** YouTube の案内にある一般的な目安(投稿時に現行の条件を確認する) */
export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;

export function checkThumbnailWords(design: ThumbnailDesign, styles: ThumbnailStyles, spoken: string): Finding[] {
  const out: Finding[] = [];
  const add = (level: Finding["level"], message: string) => out.push({ level, where: "サムネイル", message });
  for (const style of ["casual", "formal"] as const) {
    const d = design[style];
    const words = `${d.headline}${d.tag}`.replace(/\n/g, "");
    for (const h of styles.hype.filter((h) => words.includes(h))) add("warn", `${style}: 煽りの言葉があります: ${h}`);
    if (!design.keywords.some((k) => words.includes(k))) add("warn", `${style}: 本編の言葉(${design.keywords.join("、")})が入っていません`);
    const limit = style === "casual" ? 6 : 9;
    const long = d.headline.split("\n").filter((l) => charLength(l) > limit);
    if (long.length) add("warn", `${style}: 大見出しが長めです(1行${limit}字まで): ${long.join("、")}`);
  }
  for (const k of design.keywords.filter((k) => !spoken.includes(k))) add("warn", `指定した言葉が題名にも語りにもありません: ${k}`);
  return out;
}

export async function checkThumbnails(slug: string, variant: Variant): Promise<Finding[]> {
  const root = projectPaths(slug).root;
  const styles = loadStyles();
  const spoken = [variant.script.term, variant.script.title, ...variant.script.scenes.flatMap((s) => s.narration.map((n) => n.text))].join("");
  const out = checkThumbnailWords(loadDesign(slug, variant), styles, spoken);
  const add = (level: Finding["level"], message: string) => out.push({ level, where: "サムネイル", message });
  const files = [THUMBNAIL_FILES.casual, THUMBNAIL_FILES.formal];
  const missing = [...files, THUMBNAIL_FILES.comparison].filter((f) => !existsSync(path.join(root, f)));
  if (missing.length || !existsSync(experimentFile(slug))) {
    add("warn", `A/Bの出力が揃っていません: ${[...missing, ...(existsSync(experimentFile(slug)) ? [] : ["thumbnail-experiment.json"])].join(", ")}`);
    return out;
  }
  const temp = mkdtempSync(path.join(os.tmpdir(), "atvf-thumb-"));
  try {
    const grays: Buffer[] = [];
    for (const name of files) {
      const file = path.join(root, name);
      const size = pngSize(readFileSync(file));
      if (size.width !== 1280 || size.height !== 720) add("error", `${name} の大きさが ${size.width}x${size.height} です(1280x720 が必要)`);
      if (statSync(file).size > MAX_THUMBNAIL_BYTES) add("warn", `${name} が 2MB を超えています`);
      const gray = path.join(temp, `${name}.gray`);
      await run("ffmpeg", ["-y", "-v", "error", "-i", file, "-frames:v", "1", "-vf", "scale=160:90", "-pix_fmt", "gray", "-c:v", "rawvideo", "-f", "image2", "-update", "1", gray]);
      grays.push(readFileSync(gray));
    }
    const difference = grays[0].reduce((a, v, i) => a + Math.abs(v - grays[1][i]), 0) / grays[0].length;
    if (difference < 40) add("warn", `2案の見た目の差が小さい可能性があります(明るさの差の平均 ${difference.toFixed(0)}/255)`);
    const experiment = readJson<Experiment>(experimentFile(slug));
    const chosen = experiment.variants.find((v) => v.id === experiment.provisional.variant)!;
    if (hashFile(path.join(root, chosen.file)) !== hashFile(projectPaths(slug).thumbnail)) add("warn", "thumbnail.png が仮採用の案と一致しません");
    add(
      "info",
      `A/B 2案を出力(明るさの差の平均 ${difference.toFixed(0)}/255)。thumbnail.png は仮採用の ${experiment.provisional.variant}。テストの状態: ${experiment.status}。素材はコード描画のみで第三者の素材なし`,
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return out;
}
