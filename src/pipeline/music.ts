/**
 * 章ごとの感情に合わせた BGM。曲は assets/bgm/library.json に権利情報を記録したものだけを使う。
 * 台本側の指定は scripts/<variant>.music.json。結果は music-plan.json と music-licenses.json に残す。
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { dbToGain, integratedLufs } from "../audio/dsp";
import { decodeWav, type Pcm } from "../audio/wav";
import type { Config } from "../core/config";
import { ensureDir, hashFile, hashOf, readJson, readJsonIfExists, writeJson } from "../core/fsx";
import { cacheDir, projectPaths, ROOT } from "../core/paths";
import type { Variant } from "../domain/project";
import { run } from "./ffmpeg";
import type { Timeline } from "./timeline";

export const EMOTIONS = ["unease", "curiosity", "calm", "tension", "joy", "relief", "reflection"] as const;

export const MusicDesignSchema = z.object({
  chapters: z
    .array(
      z.object({
        /** 章の最初のシーンID */
        chapterId: z.string(),
        emotion: z.enum(EMOTIONS),
        intensity: z.number().min(0).max(1),
        energy: z.enum(["low", "medium"]),
        musicKeywords: z.array(z.string()),
        transition: z.enum(["crossfade", "fade"]),
        silentPreferred: z.boolean(),
        /** 指定があれば自動選曲より優先する */
        trackId: z.string().optional(),
        note: z.string().optional(),
      }),
    )
    .min(1),
});
export type MusicDesign = z.infer<typeof MusicDesignSchema>;
export type ChapterDesign = MusicDesign["chapters"][number];

export const TrackSchema = z.object({
  id: z.string(),
  /** library.json のあるフォルダからの相対パス */
  file: z.string(),
  title: z.string(),
  author: z.string(),
  source: z.string(),
  pageUrl: z.string(),
  fileUrl: z.string(),
  license: z.string(),
  licenseUrl: z.string(),
  creditRequired: z.boolean(),
  creditText: z.string(),
  commercialAllowed: z.boolean(),
  retrievedAt: z.string(),
  sha256: z.string(),
  /** ライセンスを確かめた根拠 */
  evidence: z.array(z.string()).min(1),
  emotions: z.array(z.enum(EMOTIONS)).min(1),
  keywords: z.array(z.string()),
  energy: z.enum(["low", "medium"]),
});
export type Track = z.infer<typeof TrackSchema>;
export const LibrarySchema = z.object({ tracks: z.array(TrackSchema) });

/** 商用利用と改変(音量調整・切り出し)ができ、継承条件のないライセンス */
export const allowedLicense = (license: string) => /^(CC0( 1\.0)?|Public domain|CC BY [234]\.0|自作)$/.test(license);

export const musicDesignFile = (slug: string, variant: string) => path.join(projectPaths(slug).scripts, `${variant}.music.json`);
export const musicPlanFile = (slug: string, variant = "long") =>
  path.join(projectPaths(slug).root, variant === "long" ? "music-plan.json" : `music-plan-${variant}.json`);
export const musicLicensesFile = (slug: string) => path.join(projectPaths(slug).root, "music-licenses.json");

export function readMusicDesign(slug: string, variant: string): MusicDesign | undefined {
  const file = musicDesignFile(slug, variant);
  if (!existsSync(file)) return undefined;
  const parsed = MusicDesignSchema.safeParse(readJson(file));
  if (!parsed.success) throw new Error(`BGM設計の形式が不正です: ${file}\n${parsed.error.message}`);
  return parsed.data;
}

export function loadLibrary(config: Config): { tracks: Track[]; dir: string } {
  const file = path.resolve(ROOT, config.audio.bgm.library);
  if (!existsSync(file)) return { tracks: [], dir: path.dirname(file) };
  const parsed = LibrarySchema.safeParse(readJson(file));
  if (!parsed.success) throw new Error(`BGMライブラリの形式が不正です: ${file}\n${parsed.error.message}`);
  return { tracks: parsed.data.tracks, dir: path.dirname(file) };
}

export interface Choice {
  chapter: ChapterDesign;
  track: Track | null;
  reason: string;
}

/**
 * 感情と検索語の一致で曲を選ぶ。同じ曲の使いすぎは下げる。
 * 合う曲が無ければ、無関係な曲は使わず無音にする。
 */
export function selectTracks(chapters: ChapterDesign[], tracks: Track[]): Choice[] {
  const used = new Map<string, number>();
  let previous: string | null = null;
  return chapters.map((chapter): Choice => {
    if (chapter.silentPreferred) return pick(chapter, null, "無音の指定");
    if (chapter.trackId) {
      const track = tracks.find((t) => t.id === chapter.trackId);
      if (!track) throw new Error(`BGM ${chapter.trackId} がライブラリにありません`);
      return pick(chapter, track, `指定の曲${chapter.note ? `: ${chapter.note}` : ""}`);
    }
    const scored = tracks
      .filter((t) => t.emotions.includes(chapter.emotion))
      .map((t) => {
        const words = chapter.musicKeywords.filter((k) => t.keywords.includes(k));
        const score = 3 + words.length * 2 + (t.energy === chapter.energy ? 1 : 0) - (used.get(t.id) ?? 0) * 2 - (t.id === previous ? 1 : 0);
        return { t, score, words };
      })
      .sort((a, b) => b.score - a.score || (a.t.id < b.t.id ? -1 : 1));
    const best = scored[0];
    if (!best) return pick(chapter, null, `感情 ${chapter.emotion} に合う曲がライブラリに無いため無音`);
    return pick(chapter, best.t, `感情 ${chapter.emotion} が一致${best.words.length ? `、語 ${best.words.join(", ")} が一致` : ""}`);
  });

  function pick(chapter: ChapterDesign, track: Track | null, reason: string): Choice {
    if (track) used.set(track.id, (used.get(track.id) ?? 0) + 1);
    previous = track?.id ?? null;
    return { chapter, track, reason };
  }
}

export interface MusicSection {
  chapterId: string;
  emotion: string;
  intensity: number;
  trackId: string | null;
  start: number;
  end: number;
  fadeInSec: number;
  fadeOutSec: number;
  reason: string;
  /** この区間の BGM と語りの測定値(ミックス前の全体正規化より前) */
  musicLufs: number | null;
  voiceLufs: number | null;
}

export interface MusicResult {
  hash: string;
  sections: MusicSection[];
  tracks: Track[];
}

/** 聞こえにくい低い音を除く(2次のハイパス)。音量合わせを、聞こえる帯域に効かせる */
export function highpass(data: Float32Array, rate: number, cutoff = 110): Float32Array {
  const w = (2 * Math.PI * cutoff) / rate;
  const alpha = Math.sin(w) / Math.SQRT2;
  const cos = Math.cos(w);
  const b0 = (1 + cos) / 2 / (1 + alpha);
  const a1 = (-2 * cos) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  const out = new Float32Array(data.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const y = b0 * (data[i] - 2 * x1 + x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = data[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/**
 * 静かな部分が BGM として消えないように、数秒単位の音量差を縮める。
 * 持ち上げは 12dB、下げは 6dB までにして、曲の抑揚は残す。
 */
export function evenOut(pcm: Pcm): Pcm {
  const block = Math.round(pcm.sampleRate / 10);
  const length = pcm.channels[0].length;
  const power = Array.from({ length: Math.ceil(length / block) }, (_, k) => {
    const end = Math.min(length, (k + 1) * block);
    let sum = 0;
    for (const c of pcm.channels) for (let i = k * block; i < end; i++) sum += c[i] * c[i];
    return sum / ((end - k * block) * pcm.channels.length);
  });
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  const reference = mean(power.filter((p) => p > mean(power) / 100));
  if (!(reference > 0)) return pcm;
  // 前後1.5秒の平均で決めるので、一音ごとの強弱は変えない
  const gains = power.map((_, k) => {
    const local = mean(power.slice(Math.max(0, k - 15), k + 16));
    const db = Math.max(-6, Math.min(12, 10 * Math.log10(reference / Math.max(local, 1e-12)) * 0.75));
    return dbToGain(db);
  });
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((c) =>
      c.map((v, i) => {
        const at = Math.max(0, i / block - 0.5);
        const k = Math.min(gains.length - 1, Math.floor(at));
        const next = gains[Math.min(gains.length - 1, k + 1)];
        return v * (gains[k] + (next - gains[k]) * Math.min(1, at - k));
      }),
    ),
  };
}

/** 曲の前後の、全体より大幅に静かな部分(前奏の立ち上がりや余韻)の外側を返す。繰り返しの継ぎ目で音が消えないようにする */
export function body(pcm: Pcm, belowDb = 14): [number, number] {
  const window = pcm.sampleRate;
  const length = pcm.channels[0].length;
  const power: number[] = [];
  for (let start = 0; start < length; start += window) {
    const end = Math.min(length, start + window);
    let sum = 0;
    for (const c of pcm.channels) for (let i = start; i < end; i++) sum += c[i] * c[i];
    power.push(sum / ((end - start) * pcm.channels.length));
  }
  const floor = [...power].sort((a, b) => a - b)[power.length >> 1] * 10 ** (-belowDb / 10);
  const first = power.findIndex((p) => p > floor);
  if (first < 0) return [0, length];
  let last = power.length - 1;
  while (power[last] <= floor) last--;
  return [first * window, Math.min(length, (last + 1) * window)];
}

/** 曲を 48kHz ステレオに復号し、前後の静かな部分を除いて音量をそろえる。 */
async function prepare(track: Track, dir: string, targetLufs: number): Promise<Pcm> {
  const source = path.resolve(dir, track.file);
  if (!existsSync(source)) throw new Error(`BGMのファイルがありません: ${source}`);
  if (hashFile(source) !== track.sha256) throw new Error(`BGMのファイルが権利確認時と異なります: ${track.file}`);
  if (!track.commercialAllowed || !allowedLicense(track.license)) {
    throw new Error(`商用利用を確認できないBGMは使いません: ${track.title} (${track.license})`);
  }
  const wav = path.join(ensureDir(cacheDir("bgm")), `${track.sha256.slice(0, 24)}.wav`);
  if (!existsSync(wav)) {
    await run("ffmpeg", ["-y", "-v", "error", "-i", source, "-vn", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", wav]);
  }
  const pcm = decodeWav(readFileSync(wav));
  const [from, to] = body(pcm);
  const trimmed: Pcm = { sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => c.subarray(from, to)) };
  const shaped = evenOut({ sampleRate: pcm.sampleRate, channels: trimmed.channels.map((c) => highpass(c, pcm.sampleRate)) });
  const gain = dbToGain(targetLufs - integratedLufs(shaped));
  return { sampleRate: pcm.sampleRate, channels: shaped.channels.map((c) => c.map((v) => v * gain)) };
}

/** 曲より長い区間は、末尾と先頭を重ねて繰り返す。 */
export function looped(source: Float32Array, length: number, overlap: number): Float32Array {
  const out = new Float32Array(length);
  const fade = Math.min(overlap, source.length >> 2);
  const step = source.length - fade;
  for (let start = 0; start < length; start += step) {
    for (let i = 0; i < source.length && start + i < length; i++) {
      let g = 1;
      if (start > 0 && i < fade) g = Math.sin((Math.PI / 2) * (i / fade));
      if (i >= step) g = Math.cos((Math.PI / 2) * ((i - step) / fade));
      out[start + i] += source[i] * g;
    }
  }
  return out;
}

/** 語りのある間は少し下げる。下げ始めは速く、戻りはゆっくり。 */
export function duckEnvelope(length: number, rate: number, speech: { startSec: number; endSec: number }[], duckDb: number): Float32Array {
  const target = new Float32Array(length).fill(1);
  const low = dbToGain(-duckDb);
  for (const s of speech) {
    const from = Math.max(0, Math.round((s.startSec - 0.25) * rate));
    const to = Math.min(length, Math.round((s.endSec + 0.1) * rate));
    target.fill(low, from, to);
  }
  const attack = Math.exp(-1 / (0.12 * rate));
  const release = Math.exp(-1 / (0.5 * rate));
  let value = 1;
  for (let i = 0; i < length; i++) {
    const k = target[i] < value ? attack : release;
    value = target[i] + (value - target[i]) * k;
    target[i] = value;
  }
  return target;
}

export async function mixChapterMusic(
  config: Config,
  slug: string,
  variant: Variant,
  design: MusicDesign,
  timeline: Timeline,
  out: Float32Array[],
  voiceLufs: number,
  log: (m: string) => void,
): Promise<MusicResult> {
  const rate = config.audio.sampleRate;
  const total = out[0].length;
  const duration = total / rate;
  const settings = config.audio.bgm.chapters;
  const { tracks, dir } = loadLibrary(config);
  const starts = design.chapters.map((c) => {
    const index = variant.script.scenes.findIndex((s) => s.id === c.chapterId);
    if (index < 0) throw new Error(`BGM設計の章 ${c.chapterId} が台本にありません`);
    return timeline.scenes[index].startFrame / timeline.fps;
  });
  if (starts.some((s, i) => i > 0 && s <= starts[i - 1])) throw new Error("BGM設計の章は台本の順に並べてください");
  if (starts[0] !== 0) throw new Error("BGM設計の最初の章は、台本の最初のシーンから始めてください");

  const choices = selectTracks(design.chapters, tracks);
  // 同じ曲が続く章は、曲を頭に戻さず続けて流す
  const runs: { track: Track; start: number; end: number }[] = [];
  choices.forEach((c, i) => {
    if (!c.track) return;
    const end = i + 1 < starts.length ? starts[i + 1] : duration;
    const last = runs[runs.length - 1];
    if (last && last.track.id === c.track.id && Math.abs(last.end - starts[i]) < 1e-6) last.end = end;
    else runs.push({ track: c.track, start: starts[i], end });
  });

  const speech = timeline.scenes.flatMap((s) => s.sentences);
  const duck = duckEnvelope(total, rate, speech, settings.duckDb);
  const voice: Pcm = { sampleRate: rate, channels: [out[0].slice(), out[1].slice()] };
  // 曲の音量は、実際に混ぜる語りの音量を基準に決める
  const measured = integratedLufs(voice);
  const speechLufs = Number.isFinite(measured) ? measured : voiceLufs;
  const music = [new Float32Array(total), new Float32Array(total)];
  const half = settings.crossfadeSec / 2;
  // Shorts は冒頭からすぐ聞こえるようにする
  const short = variant.script.kind === "short";
  const openSec = short ? 0.4 : 3;
  const closeSec = short ? 1.5 : 5;
  const prepared = new Map<string, Pcm>();
  for (const r of runs) {
    let pcm = prepared.get(r.track.id);
    if (!pcm) {
      pcm = await prepare(r.track, dir, speechLufs - settings.levelBelowVoiceDb);
      prepared.set(r.track.id, pcm);
    }
    const from = Math.max(0, Math.round((r.start - half) * rate));
    const to = Math.min(total, Math.round((r.end + half) * rate));
    // 動画の始まりと終わりは長めに、章の境目は重ねて入れ替える
    const fadeIn = Math.round((from === 0 ? openSec : settings.crossfadeSec) * rate);
    const fadeOut = Math.round((to === total ? closeSec : settings.crossfadeSec) * rate);
    for (let c = 0; c < 2; c++) {
      const data = looped(pcm.channels[c], to - from, Math.round(4 * rate));
      for (let i = 0; i < data.length; i++) {
        const a = Math.min(1, i / fadeIn);
        const b = Math.min(1, (data.length - i) / fadeOut);
        music[c][from + i] += data[i] * Math.sin((Math.PI / 2) * a) * Math.sin((Math.PI / 2) * b) * duck[from + i];
      }
    }
  }
  for (let c = 0; c < 2; c++) for (let i = 0; i < total; i++) out[c][i] += music[c][i];

  const loudness = (channels: Float32Array[], start: number, end: number) => {
    const v = integratedLufs({ sampleRate: rate, channels: channels.map((c) => c.subarray(Math.round(start * rate), Math.round(end * rate))) });
    return Number.isFinite(v) ? Number(v.toFixed(1)) : null;
  };
  const sections: MusicSection[] = choices.map((c, i) => {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : duration;
    return {
      chapterId: c.chapter.chapterId,
      emotion: c.chapter.emotion,
      intensity: c.chapter.intensity,
      trackId: c.track?.id ?? null,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      fadeInSec: i === 0 ? openSec : settings.crossfadeSec,
      fadeOutSec: i === choices.length - 1 ? closeSec : settings.crossfadeSec,
      reason: c.reason,
      musicLufs: c.track ? loudness(music, start, end) : null,
      voiceLufs: loudness(voice.channels, start, end),
    };
  });
  const chosen = [...new Map(runs.map((r) => [r.track.id, r.track])).values()];
  const result: MusicResult = {
    hash: hashOf({ design, settings, processing: 3, tracks: chosen.map((t) => t.sha256) }),
    sections,
    tracks: chosen,
  };
  writeJson(musicPlanFile(slug, variant.name), {
    generatedAt: new Date().toISOString(),
    variant: variant.name,
    levelBelowVoiceDb: settings.levelBelowVoiceDb,
    duckDb: settings.duckDb,
    chapters: sections.map((s, i) => ({ ...design.chapters[i], ...s })),
  });
  // 権利の記録は、動画ごとの使用曲と、その和集合を残す
  const previous = readJsonIfExists<{ tracks: Track[]; variants?: Record<string, string[]> }>(musicLicensesFile(slug));
  const variants = { ...previous?.variants, [variant.name]: chosen.map((t) => t.id) };
  const known = new Map([...(previous?.tracks ?? []), ...chosen].map((t) => [t.id, t]));
  const used = [...new Set(Object.values(variants).flat())].map((id) => known.get(id)!);
  writeJson(musicLicensesFile(slug), { variants, tracks: used });
  log(`  BGM: ${sections.length} 章、${chosen.length} 曲(無音 ${sections.filter((s) => !s.trackId).length} 章)`);
  return result;
}

/** BGM の設定ファイルのハッシュ。内容の指紋に含める */
export function musicDesignHash(slug: string, variant: string): string | null {
  const file = musicDesignFile(slug, variant);
  return existsSync(file) ? hashFile(file) : null;
}
