/**
 * 第二段階の映像品質の確認(docs/production/visual-quality-second-pass.md)。
 * 設計からは、箱型の画面の連続と図中の文字量を調べる。
 * 書き出した動画からは、主役の表示範囲と、言葉に合わせて画面が変わったかを測る。
 * 画素の比較なので、変化の意味や読みやすさそのものは人が確認する。
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Variant } from "../domain/project";
import { run } from "../pipeline/ffmpeg";
import { shotsOf } from "../pipeline/shots";
import { isBoxVisual, visualTexts, type AnyVisual } from "../shared/beats";
import { charLength } from "../shared/text";
import type { Finding } from "./factcheck";

/** 図中の1語の目安は8字。これを超えると注意する長さ */
export const MAX_LABEL = 10;
/** 箱型の画面がこの数だけ続いたら再設計の候補 */
export const BOX_RUN = 3;
/** 主役が画面の横幅のこれ未満なら小さい */
export const MIN_PRIMARY_WIDTH = 0.55;
/** 言葉の前後で、これ未満の画素しか変わらなければ、変化が見えないとみなす */
export const MIN_CHANGE = 0.004;

const SIZE = { width: 384, height: 216 };
/** 字幕より上、見出しより下の主映像の範囲(画面の高さに対する割合) */
const REGION = { top: 0.15, bottom: 0.722, changeBottom: 0.755 };
const DIAGRAMS = new Set(["chrono", "relation", "bars", "series", "units", "table", "sketch", "fork", "perspectives", "scene", "metaphor", "document", "storybook"]);

/** 図中の短い言葉。見出し、注記、資料の原文と識別情報は含めない */
export function labelTexts(v: AnyVisual): string[] {
  if (!DIAGRAMS.has(v.type) || v.type === "document") return [];
  const heading = "title" in v ? v.title : "caption" in v ? v.caption : undefined;
  return visualTexts(v)
    .filter((t) => t !== heading)
    .flatMap((t) => t.split("\n"));
}

export function labelDensity(v: AnyVisual) {
  const texts = labelTexts(v);
  return {
    labels: texts.length,
    characters: texts.reduce((a, t) => a + charLength(t), 0),
    longest: Math.max(0, ...texts.map(charLength)),
  };
}

export function longestBoxRun(visuals: AnyVisual[]): number {
  let run = 0;
  return visuals.reduce((max, v) => {
    run = isBoxVisual(v) ? run + 1 : 0;
    return Math.max(max, run);
  }, 0);
}

export function checkComposition(variant: Variant): Finding[] {
  // 映像設計の無い台本(Shorts)は対象外
  if (!variant.beats) return [];
  const out: Finding[] = [];
  const add = (level: Finding["level"], where: string, message: string) => out.push({ level, where: `${variant.name} ${where}`, message });
  const shots = shotsOf(variant);
  let run = 0;
  for (const shot of shots) {
    run = isBoxVisual(shot.visual) ? run + 1 : 0;
    if (run === BOX_RUN) add("warn", shot.key, `箱と線の画面が${BOX_RUN}つ続いています。動きや空間で見せられないか検討してください`);
    const long = labelTexts(shot.visual).filter((t) => charLength(t) > MAX_LABEL);
    if (long.length) add("warn", shot.key, `図中の言葉が${MAX_LABEL}字を超えています: ${long.join("、")}`);
  }
  add(
    "info",
    "構図の確認",
    `箱と線の画面 ${shots.filter((s) => isBoxVisual(s.visual)).length}/${shots.length}(連続は最大 ${longestBoxRun(shots.map((s) => s.visual))})、出来事アニメ ${shots.filter((s) => s.visual.type === "scene").length}`,
  );
  return out;
}

export interface Bounds {
  /** 画面全体に対する割合 */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 背景より明るい画素が広がる範囲。frame は SIZE の大きさのグレー画像 */
export function inkBounds(frame: Uint8Array, threshold = 70): Bounds | null {
  const { width, height } = SIZE;
  const columns = new Array<number>(width).fill(0);
  const rows = new Array<number>(height).fill(0);
  for (let y = Math.round(height * REGION.top); y < Math.round(height * REGION.bottom); y++) {
    for (let x = 0; x < width; x++) {
      if (frame[y * width + x] <= threshold) continue;
      columns[x]++;
      rows[y]++;
    }
  }
  // 1画素だけの列や行は、粒子の模様とみなす
  const span = (list: number[]) => {
    const first = list.findIndex((n) => n >= 2);
    return first < 0 ? null : ([first, list.length - 1 - [...list].reverse().findIndex((n) => n >= 2)] as const);
  };
  const h = span(columns);
  const v = span(rows);
  if (!h || !v) return null;
  const round = (n: number) => Number(n.toFixed(3));
  return { x: round(h[0] / width), y: round(v[0] / height), width: round((h[1] - h[0] + 1) / width), height: round((v[1] - v[0] + 1) / height) };
}

/** 字幕より上で、明るさが変わった画素の割合 */
export function changedShare(a: Uint8Array, b: Uint8Array, threshold = 28): number {
  const end = Math.round(SIZE.height * REGION.changeBottom) * SIZE.width;
  let changed = 0;
  for (let i = 0; i < end; i++) if (Math.abs(a[i] - b[i]) > threshold) changed++;
  return Number((changed / end).toFixed(4));
}

export interface ScreenSample {
  beatId: string;
  visualType: string;
  start: number;
  end: number;
  events: { anchorText: string; at: number }[];
}

export interface ScreenMeasure {
  beatId: string;
  bounds: Bounds | null;
  events: { anchorText: string; at: number; change: number }[];
}

export async function measureScreens(video: string, screens: ScreenSample[]): Promise<ScreenMeasure[]> {
  const temp = mkdtempSync(path.join(os.tmpdir(), "atvf-screen-"));
  let count = 0;
  const frame = async (sec: number): Promise<Uint8Array> => {
    const file = path.join(temp, `${count++}.gray`);
    await run("ffmpeg", ["-y", "-v", "error", "-ss", sec.toFixed(3), "-i", video, "-frames:v", "1", "-vf", `scale=${SIZE.width}:${SIZE.height}`, "-pix_fmt", "gray", "-c:v", "rawvideo", "-f", "image2", "-update", "1", file]);
    const data = readFileSync(file);
    rmSync(file);
    return data;
  };
  const measure = async (s: ScreenSample): Promise<ScreenMeasure> => {
    const bounds = inkBounds(await frame(Math.max(s.start, s.end - 0.5)));
    const events: ScreenMeasure["events"] = [];
    for (const e of s.events) {
      // 画面が切り替わる直後は、前の画面との重なりを避ける
      const before = Math.max(s.start + 0.45, e.at - 0.1);
      const after = Math.min(s.end - 0.05, Math.max(before, e.at) + 1.4);
      if (after - before < 0.3) continue;
      events.push({ ...e, change: changedShare(await frame(before), await frame(after)) });
    }
    return { beatId: s.beatId, bounds, events };
  };
  try {
    const out: ScreenMeasure[] = [];
    for (let i = 0; i < screens.length; i += 4) out.push(...(await Promise.all(screens.slice(i, i + 4).map(measure))));
    return out;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function measureSummary(screens: ScreenSample[], measures: ScreenMeasure[]) {
  const diagrams = measures.filter((m, i) => DIAGRAMS.has(screens[i].visualType) && m.bounds);
  const median = (list: number[]) => {
    const sorted = [...list].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  };
  const events = measures.flatMap((m) => m.events);
  return {
    diagramScreens: diagrams.length,
    medianWidth: median(diagrams.map((m) => m.bounds!.width)),
    medianArea: Number(median(diagrams.map((m) => m.bounds!.width * m.bounds!.height)).toFixed(3)),
    smallScreens: diagrams.filter((m) => m.bounds!.width < MIN_PRIMARY_WIDTH).length,
    events: events.length,
    visibleEvents: events.filter((e) => e.change >= MIN_CHANGE).length,
    medianChange: median(events.map((e) => e.change)),
  };
}

export function screenFindings(variant: string, screens: ScreenSample[], measures: ScreenMeasure[]): Finding[] {
  const out: Finding[] = [];
  const add = (level: Finding["level"], where: string, message: string) => out.push({ level, where: `${variant} ${where}`, message });
  measures.forEach((m, i) => {
    if (DIAGRAMS.has(screens[i].visualType) && (!m.bounds || m.bounds.width < MIN_PRIMARY_WIDTH)) {
      add("warn", m.beatId, `主役の表示が小さめです(横幅 ${Math.round((m.bounds?.width ?? 0) * 100)}%)`);
    }
    for (const e of m.events.filter((x) => x.change < MIN_CHANGE)) {
      add("warn", m.beatId, `「${e.anchorText}」の前後で画面の変化がほとんどありません(${(e.change * 100).toFixed(2)}%)`);
    }
  });
  const s = measureSummary(screens, measures);
  add(
    "info",
    "画面の測定",
    `図・アニメ ${s.diagramScreens} 画面の主役の横幅は中央値 ${Math.round(s.medianWidth * 100)}%(面積 ${Math.round(s.medianArea * 100)}%)。言葉に合わせた変化 ${s.events} 件のうち、画面上で確認できたもの ${s.visibleEvents} 件`,
  );
  return out;
}
