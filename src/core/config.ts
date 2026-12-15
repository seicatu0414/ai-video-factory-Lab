import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { readJson, readJsonIfExists } from "./fsx";
import { ROOT, workRoot } from "./paths";

const size = z.object({ width: z.number().int().positive(), height: z.number().int().positive() });
const price = z.object({
  input: z.number(),
  output: z.number(),
  cacheWrite: z.number(),
  cacheRead: z.number(),
});

export const ConfigSchema = z.object({
  channel: z.object({ name: z.string(), userAgent: z.string() }),
  video: z.object({
    fps: z.number().int().positive(),
    long: size,
    short: size,
    crossfadeSec: z.number().min(0),
    leadInSec: z.number().min(0),
    sentencePauseSec: z.number().min(0),
    scenePauseSec: z.number().min(0),
    tailSec: z.number().min(0),
    crf: z.number().int().min(1).max(51),
    concurrency: z.number().int().positive().nullable(),
    /** ここから下は PC ごとの処理方式。作品の仕様(解像度・fps・crf)は変えない */
    gl: z.enum(["default", "angle", "swangle"]).default("default"),
    encoder: z.enum(["cpu", "nvenc"]).default("cpu"),
    videoBitrate: z.string().regex(/^\d+(\.\d+)?[kM]$/).nullable().default(null),
  }),
  shortsVideo: z.object({
    leadInSec: z.number().min(0),
    sentencePauseSec: z.number().min(0),
    scenePauseSec: z.number().min(0),
    tailSec: z.number().min(0),
    crossfadeSec: z.number().min(0),
  }),
  tts: z.object({
    provider: z.enum(["voicevox", "mock"]),
    baseUrl: z.string(),
    engineDir: z.string(),
    autoStart: z.boolean(),
    /** エンジンをこのソフトが起動する場合に GPU モードにする(起動済みのエンジンは切り替えない) */
    useGpu: z.boolean().default(false),
    /** 話者IDはエンジンの話者一覧から名前で確定する */
    speakerName: z.string(),
    styleName: z.string(),
    speedScale: z.number(),
    /** 区分ごとの話速。運営者の指定範囲は 0.80〜0.95 */
    pace: z.object({
      reflective: z.number().min(0.8).max(0.95),
      normal: z.number().min(0.8).max(0.95),
      brisk: z.number().min(0.8).max(0.95),
      reason: z.string(),
    }),
    pitchScale: z.number(),
    intonationScale: z.number(),
    volumeScale: z.number(),
    pauseLengthScale: z.number(),
    prePhonemeLength: z.number().min(0),
    postPhonemeLength: z.number().min(0),
    credit: z.string(),
    termsUrl: z.string(),
  }),
  audio: z.object({
    sampleRate: z.number().int(),
    targetLufs: z.number(),
    peakCeilingDb: z.number().max(0),
    bgm: z.object({
      enabled: z.boolean(),
      file: z.string().nullable(),
      levelBelowVoiceDb: z.number(),
      /** 章ごとのBGM(scripts/long.music.json がある長尺)の音量と、語りの間だけ下げる量 */
      chapters: z.object({ levelBelowVoiceDb: z.number(), duckDb: z.number().min(0), crossfadeSec: z.number().min(0) }),
      library: z.string(),
    }),
  }),
  llm: z.object({
    provider: z.enum(["manual", "anthropic"]),
    model: z.string(),
    effort: z.enum(["low", "medium", "high", "xhigh", "max"]),
    maxOutputTokens: z.number().int().positive(),
  }),
  research: z.object({
    provider: z.enum(["wikipedia", "claude-web"]),
    maxSourceChars: z.number().int().positive(),
    claudeWebMaxSearches: z.number().int().positive(),
  }),
  assets: z.object({
    provider: z.enum(["commons", "none"]),
    allowShareAlike: z.boolean(),
    minWidth: z.number().int(),
  }),
  budget: z.object({ perSetUsd: z.number().min(0), monthlyUsd: z.number().min(0) }),
  pricing: z.object({
    asOf: z.string(),
    source: z.string(),
    webSearchUsdPer1000: z.number(),
    models: z.record(z.string(), price),
  }),
  /** 飛び出す絵本の素材。assetRoot は環境変数 AVF_ASSET_ROOT が優先。どちらも無ければ storybook の場面は描けない */
  storybook: z.object({ assetRoot: z.string().nullable().default(null) }).default({ assetRoot: null }),
  quality: z.object({
    charsPerMinute: z.number(),
    longMinSec: z.number(),
    longMaxSec: z.number(),
    shortMinSec: z.number(),
    shortMaxSec: z.number(),
    maxSceneSec: z.number(),
    similarityWarn: z.number(),
    maxSilenceSec: z.number(),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

type Json = Record<string, unknown>;

function merge(base: Json, over: Json): Json {
  const out: Json = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const prev = out[key];
    out[key] =
      value && typeof value === "object" && !Array.isArray(value) && prev && typeof prev === "object"
        ? merge(prev as Json, value as Json)
        : value;
  }
  return out;
}

export function expandEnv(value: string): string {
  return value.replace(/%([^%]+)%/g, (m, name: string) => process.env[name] ?? m);
}

let loadedEnv = false;
export function loadEnv(): void {
  if (loadedEnv) return;
  loadedEnv = true;
  const file = path.join(ROOT, ".env");
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * config/default.json に、config/machine.json(実測で決めた PC の設定)、config/local.json(手動の上書き)、
 * 呼び出し側の上書きを順に重ねる。
 */
export function loadConfig(overrides: Json = {}): Config {
  loadEnv();
  let raw = readJson<Json>(path.join(ROOT, "config", "default.json"));
  // テストは PC ごとの実測値に左右されないようにする
  if (workRoot() === ROOT) raw = merge(raw, readJsonIfExists<{ settings: Json }>(path.join(ROOT, "config", "machine.json"))?.settings ?? {});
  raw = merge(raw, readJsonIfExists<Json>(path.join(ROOT, "config", "local.json")) ?? {});
  const testConfig = path.join(workRoot(), "config.override.json");
  if (workRoot() !== ROOT) raw = merge(raw, readJsonIfExists<Json>(testConfig) ?? {});
  return ConfigSchema.parse(merge(raw, overrides));
}
