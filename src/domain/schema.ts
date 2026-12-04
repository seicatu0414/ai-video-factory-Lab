import { z } from "zod";
import { ACCENT_CHOICES } from "../shared/accent";

export const MOTIFS = ["water", "swan", "mountains", "orbit", "book", "stairs"] as const;

export const VisualSchema = z.union([
  z.object({
    type: z.literal("title"),
    kicker: z.string(),
    word: z.string(),
    sub: z.string().optional(),
    motif: z.enum(MOTIFS).optional(),
  }),
  z.object({ type: z.literal("keyword"), word: z.string(), definition: z.string() }),
  z.object({
    type: z.literal("image"),
    /** Wikimedia Commons の検索語(英語推奨) */
    query: z.string(),
    /** 人が確認した特定ファイル。指定があれば検索より優先する */
    commonsFile: z.string().optional(),
    caption: z.string(),
    /** 素材が得られない場合に描く版画風イラスト */
    motif: z.enum(MOTIFS),
  }),
  z.object({ type: z.literal("illustration"), motif: z.enum(MOTIFS), caption: z.string().optional() }),
  z.object({
    type: z.literal("timeline"),
    title: z.string(),
    events: z.array(z.object({ when: z.string(), label: z.string() })).min(2).max(6),
  }),
  z.object({
    type: z.literal("chart"),
    title: z.string(),
    points: z.array(z.number()).min(2).max(60),
    marks: z.array(z.object({ index: z.number().int(), label: z.string() })).max(5),
    /** 実データでない場合は「概念図」と明記する */
    note: z.string(),
  }),
  z.object({
    type: z.literal("diagram"),
    title: z.string(),
    nodes: z.array(z.string()).min(2).max(5),
    note: z.string().optional(),
  }),
  z.object({ type: z.literal("quote"), text: z.string(), attribution: z.string(), sourceId: z.string() }),
]);
export type Visual = z.infer<typeof VisualSchema>;

export const SentenceSchema = z.object({
  text: z.string().min(1),
  /** 読みが難しい文だけ、音声合成用のかな表記を指定する */
  reading: z.string().optional(),
  /** この文が依拠する主張ID。事実を含まない地の文は空配列 */
  claimIds: z.array(z.string()),
  pauseAfterSec: z.number().min(0).max(4).optional(),
});
export type Sentence = z.infer<typeof SentenceSchema>;

/** 語りの速さの区分。config の tts.pace で話速に置き換える */
export const PACES = ["reflective", "normal", "brisk"] as const;
export type Pace = (typeof PACES)[number];

export const SceneSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  heading: z.string().optional(),
  /** 指定しないシーンは tts.speedScale(基準値)で読む */
  pace: z.enum(PACES).optional(),
  /** 映像設計が無いシーンの補助アニメ。省略時は語りから選ぶ */
  accent: z.enum(ACCENT_CHOICES).optional(),
  accentReason: z.string().optional(),
  visual: VisualSchema,
  narration: z.array(SentenceSchema).min(1),
});
export type Scene = z.infer<typeof SceneSchema>;

export const ScriptSchema = z.object({
  kind: z.enum(["long", "short"]),
  term: z.string(),
  title: z.string(),
  titleCandidates: z.array(z.string()),
  /** サムネイルの大きな文字 */
  thumbnailText: z.string(),
  /** 動画固有の概要説明(概要欄の冒頭になる) */
  summary: z.string(),
  tags: z.array(z.string()),
  /** この動画の物語構成を一言で。過去動画との差別化の確認に使う */
  storyShape: z.string(),
  /** true の場合は尺の下限を適用しない動作確認用サンプル */
  sample: z.boolean().optional(),
  scenes: z.array(SceneSchema).min(1),
});
export type Script = z.infer<typeof ScriptSchema>;

export const ShortsSchema = z.object({ shorts: z.array(ScriptSchema).min(2).max(3) });

export const SourceSchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  publisher: z.string(),
  /** primary: 一次資料 / reference: 事典・学術機関 / secondary: 報道・解説 / tertiary: Wikipedia等 */
  kind: z.enum(["primary", "reference", "secondary", "tertiary"]),
  accessedAt: z.string(),
  license: z.string().optional(),
  /** output/<slug>/ からの相対パス。取得した本文 */
  textFile: z.string().optional(),
});
export type Source = z.infer<typeof SourceSchema>;

export const ClaimSchema = z.object({
  id: z.string(),
  text: z.string(),
  /** fact: 史実 / disputed: 諸説あり / folk: 俗説・伝承 / interpretation: 解釈 / unverified: 未確認 */
  status: z.enum(["fact", "disputed", "folk", "interpretation", "unverified"]),
  importance: z.enum(["key", "supporting"]),
  /** 出典と、本文から一字一句抜き出した根拠 */
  evidence: z.array(z.object({ sourceId: z.string(), quote: z.string() })),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const DossierSchema = z.object({
  term: z.string(),
  termEn: z.string(),
  summary: z.string(),
  claims: z.array(ClaimSchema),
  storyAngles: z.array(z.string()),
  openQuestions: z.array(z.string()),
  sufficiency: z.object({
    longViable: z.boolean(),
    estimatedMinutes: z.number(),
    reason: z.string(),
  }),
});
export type Dossier = z.infer<typeof DossierSchema>;

export const AssetSchema = z.object({
  id: z.string(),
  kind: z.enum(["commons", "user", "ai"]),
  /** images/ からの相対ファイル名 */
  file: z.string(),
  sourceUrl: z.string(),
  title: z.string(),
  author: z.string(),
  license: z.string(),
  licenseUrl: z.string(),
  creditRequired: z.boolean(),
  modificationAllowed: z.boolean(),
  commercialAllowed: z.boolean(),
  credit: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
  sha256: z.string(),
  retrievedAt: z.string(),
});
export type Asset = z.infer<typeof AssetSchema>;

export interface AssetManifest {
  assets: Asset[];
  /** "<variant>/<sceneId>" → asset id。null は版画風イラストで代替 */
  scenes: Record<string, string | null>;
  /** "<variant>/<sceneId>" → 取得時の検索条件。条件が同じ間は同じ素材を使い続ける */
  requests?: Record<string, string>;
  notes: string[];
}
