/**
 * 長尺の映像設計。1シーンの中を「意味の切り替わり(semantic beat)」で分け、
 * 図解の要素はナレーションの該当する言葉(on)に合わせて出す。
 * 台本(scripts/long.json)とは別の scripts/long.beats.json に書くので、語りは変えない。
 */
import { z } from "zod";
import { ACCENT_CHOICES } from "../shared/accent";
import { STAGE_IDS } from "./stage";
import { STORYBOOK_IDS } from "./storybook";
import { VisualSchema } from "./schema";

/** この言葉が読まれる時に表示する。指定が無ければビートの冒頭に順に出す */
const on = z.string().min(1).optional();
const tone = z.enum(["plain", "accent", "alert", "muted"]).optional();
const callout = z.object({ text: z.string(), on }).optional();
/** グラフの左に置く大きな数字(split-left-right) */
const side = z.array(z.object({ value: z.string(), label: z.string(), tone, on })).min(1).max(3).optional();
const conceptNote = z.string().regex(/概念図|模式図/, "模式図には「概念図」か「模式図」と明記してください");

/** 比喩ミニアニメの場面と、その動作の順 */
export const METAPHOR_ACTIONS = {
  barrel_sit: ["walk_in", "stop_at_barrel", "sit_on_barrel", "wobble_and_reveal_fuse"],
  drop_bounce: ["walk_in", "release", "bounce_once"],
  name_tag: ["walk_in", "time_passes", "stick_tag"],
  catch_ride: ["walk_in", "depart", "run", "reach"],
  open_door: ["walk_in", "door_appears", "reach"],
  check_bottom: ["walk_in", "knock", "search"],
  swan_arrives: ["walk_in", "count_white", "black_arrives"],
  turkey_days: ["walk_in", "feed_daily", "day_comes"],
} as const;
export type MetaphorScene = keyof typeof METAPHOR_ACTIONS;

/** グラフの横の人物。指定の言葉で、見ている状態から反応する(グラフと同じ出来事を伝える) */
const reactor = z.object({ mood: z.enum(["surprise", "confused", "worry", "relief"]), on: z.string().min(1) }).optional();

export const BeatVisualSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("chrono"),
    title: z.string(),
    events: z.array(z.object({ when: z.string(), label: z.string(), on, tone })).min(2).max(6),
    note: z.string().optional(),
  }),
  z.object({
    type: z.literal("relation"),
    title: z.string(),
    /** x, y は図の領域に対する中心位置(0〜100) */
    nodes: z
      .array(
        z.object({
          id: z.string(),
          label: z.string(),
          sub: z.string().optional(),
          x: z.number().min(0).max(100),
          y: z.number().min(0).max(100),
          w: z.number().min(120).max(900).optional(),
          tone,
          on,
        }),
      )
      .min(1)
      .max(9),
    links: z
      .array(
        z.object({
          from: z.string(),
          to: z.string(),
          label: z.string().optional(),
          dashed: z.boolean().optional(),
          /** 曲げ幅。循環図などで使う */
          bend: z.number().optional(),
          on,
        }),
      )
      .max(12),
    note: z.string().optional(),
  }),
  z.object({
    type: z.literal("bars"),
    title: z.string(),
    items: z
      .array(z.object({ label: z.string(), value: z.number(), display: z.string(), tone, on }))
      .min(1)
      .max(6),
    callout,
    side,
    reactor,
    note: z.string(),
    sourceId: z.string().optional(),
    /** 出典の数値から計算した値の場合に、計算方法を書く */
    derived: z.string().optional(),
  }),
  z.object({
    type: z.literal("series"),
    title: z.string(),
    unit: z.string(),
    /** 実データ。values は出典の本文にある値と照合する */
    values: z.array(z.number()).min(2).max(80),
    xTicks: z.array(z.object({ index: z.number().int().min(0), label: z.string() })).max(10),
    /** 線をどこまで描くかを、言葉に合わせて進める */
    draw: z.array(z.object({ index: z.number().int().min(0), on })).min(1).max(6),
    marks: z
      .array(
        z.object({
          index: z.number().int().min(0),
          label: z.string(),
          place: z.enum(["above", "below", "left", "right"]).optional(),
          on,
        }),
      )
      .max(4),
    /** 値動きの中で注目する区間 */
    spans: z
      .array(z.object({ from: z.number().int().min(0), to: z.number().int().min(0), label: z.string(), tone, on }))
      .max(3)
      .optional(),
    side,
    reactor,
    note: z.string(),
    sourceId: z.string(),
  }),
  z.object({
    type: z.literal("units"),
    title: z.string(),
    groups: z
      .array(z.object({ label: z.string(), count: z.number().int().min(1).max(80), tone, on }))
      .min(1)
      .max(3),
    callout,
    reactor,
    note: z.string(),
  }),
  z.object({
    type: z.literal("table"),
    title: z.string(),
    columns: z.array(z.string()).min(1).max(3),
    rows: z
      .array(
        z.object({
          head: z.string(),
          on,
          cells: z.array(z.object({ text: z.string(), tone, on })).min(1).max(3),
        }),
      )
      .min(1)
      .max(4),
    callout,
    note: z.string().optional(),
  }),
  z.object({
    type: z.literal("sketch"),
    title: z.string(),
    xLabel: z.string(),
    yLabel: z.string(),
    lines: z
      .array(
        z.object({
          label: z.string().optional(),
          /** 横方向の開始位置。省略時は0 */
          start: z.number().int().min(0).optional(),
          points: z.array(z.number()).min(2).max(60),
          tone,
          dashed: z.boolean().optional(),
          on,
        }),
      )
      .min(1)
      .max(3),
    marks: z
      .array(
        z.object({
          line: z.number().int().min(0),
          index: z.number().int().min(0),
          label: z.string(),
          below: z.boolean().optional(),
          on,
        }),
      )
      .max(4),
    reactor,
    /** 実データではないので「概念図」または「模式図」と明記する */
    note: conceptNote,
  }),
  // 比喩: オリジナルの人物と小道具が、言葉の意味を動作で示す
  z.object({
    type: z.literal("metaphor"),
    scene: z.enum(["barrel_sit", "drop_bounce", "name_tag", "catch_ride", "open_door", "check_bottom", "swan_arrives", "turkey_days"]),
    /** 名札の比喩で札に書く言葉と、図の下がり方を使い回すときの指定 */
    tag: z.string().max(8).optional(),
    /** 対応する語りの比喩と、伝える意味(映像計画に残す) */
    metaphor: z.string(),
    meaning: z.string(),
    /** 画面の短い見出し。語りの全文は載せない */
    caption: z.string().max(14),
    actions: z.array(z.object({ action: z.string(), on })).min(1),
  }),
  // 出来事アニメ: 全画面で人物や物の状態が、言葉に合わせて変わる
  z.object({
    type: z.literal("scene"),
    scene: z.enum(STAGE_IDS),
    /** 画面の短い見出し。語りの全文は載せない */
    caption: z.string().max(14).optional(),
    /** 画面の言葉を差し替える場合だけ指定する */
    labels: z.array(z.string().max(10)).max(6).optional(),
    actions: z.array(z.object({ action: z.string(), on })).min(2),
  }),
  // 飛び出す絵本: 生成した背景の上で、紙人形と小物が言葉に合わせて動く(src/domain/storybook.ts)
  z.object({
    type: z.literal("storybook"),
    scene: z.enum(STORYBOOK_IDS),
    /** 背景。アセット領域の backgrounds/<asset>。video はその中の動画の役割名(無ければ静止画) */
    background: z.object({ asset: z.string().regex(/^[a-z0-9_]+$/), video: z.string().regex(/^[a-z0-9_-]+$/).optional() }).optional(),
    /** 画面の短い見出し。語りの全文は載せない */
    caption: z.string().max(14).optional(),
    /** 場面が使う画面の言葉(札・ラベル)。順番は場面の実装で決める */
    labels: z.array(z.string().max(12)).max(8).optional(),
    actions: z.array(z.object({ action: z.string(), on })).min(1),
  }),
  // 変形: ある時点から先が分かれ、後で一つに定まる
  z.object({
    type: z.literal("fork"),
    title: z.string(),
    history: z.array(z.number()).min(2).max(30),
    nowLabel: z.string(),
    futures: z
      .array(z.object({ label: z.string(), points: z.array(z.number()).min(2).max(30), tone, on }))
      .min(2)
      .max(3),
    /** 後から分かる結末。その線だけを残す */
    resolve: z.object({ index: z.number().int().min(0), label: z.string(), on }).optional(),
    note: conceptNote,
  }),
  // 対比: 二つの立場に情報が順に加わる
  z.object({
    type: z.literal("perspectives"),
    title: z.string(),
    sides: z
      .array(
        z.object({
          name: z.string(),
          sub: z.string().optional(),
          /** 立場が人の場合だけ、人の形を添える */
          person: z.boolean().optional(),
          tone,
          items: z.array(z.object({ text: z.string(), on })).min(1).max(3),
        }),
      )
      .length(2),
    bridge: callout,
    note: z.string().optional(),
  }),
  // 資料フォーカス: 保存した出典の原文を示し、該当箇所に線を引く
  z.object({
    type: z.literal("document"),
    title: z.string(),
    meta: z.string(),
    /** 出典の本文と一字一句照合する */
    excerpt: z.string().min(8).max(420),
    highlights: z.array(z.object({ phrase: z.string().min(2), on })).min(1).max(4),
    /** 原文が外国語の場合の要旨 */
    gist: z.array(z.object({ text: z.string(), on })).max(3).optional(),
    note: z.string(),
    sourceId: z.string(),
  }),
]);
export type BeatVisual = z.infer<typeof BeatVisualSchema>;

export const LAYOUTS = [
  "center-focus",
  "split-left-right",
  "horizontal-flow",
  "two-perspectives",
  "document-focus",
  "illustration-with-caption",
] as const;
export const TEMPLATES = [
  "progressive_diagram",
  "data_animation",
  "contrast_animation",
  "transform_animation",
  "metaphor_animation",
  "event_animation",
  "document_focus",
  "timeline_build",
  "quiet_title",
] as const;

export const BeatSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** このビートが始まる文の番号(シーン内、0始まり) */
  from: z.number().int().min(0),
  /** 視聴者がこの時点で理解すべきこと */
  understand: z.string().min(1),
  /** この画面を選んだ理由 */
  reason: z.string().min(1),
  /** 長く保持する場合の理由 */
  holdReason: z.string().optional(),
  /** 省略時は画面の種類から決める */
  layout: z.enum(LAYOUTS).optional(),
  template: z.enum(TEMPLATES).optional(),
  /** 本来選びたいが未実装・承認待ちの演出。代わりの画面を表示していることを記録に残す */
  pending: z.object({ template: z.enum(TEMPLATES), reason: z.string() }).optional(),
  /** 余白の補助アニメ。省略時は語りから選び、"none" は付けない */
  accent: z.enum(ACCENT_CHOICES).optional(),
  accentReason: z.string().optional(),
  visual: z.union([BeatVisualSchema, VisualSchema]),
});
export type Beat = z.infer<typeof BeatSchema>;

export const VisualDesignSchema = z.object({
  /** シーンID → そのシーンのビート(最初は from: 0) */
  scenes: z.record(z.string(), z.array(BeatSchema).min(1)),
  /** 候補になったが使わなかった演出と、その理由 */
  notAdopted: z.array(z.object({ sceneId: z.string(), template: z.enum(TEMPLATES), reason: z.string().min(1) })).optional(),
});
export type VisualDesign = z.infer<typeof VisualDesignSchema>;
