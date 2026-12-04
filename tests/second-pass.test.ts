import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BeatSchema, type Beat } from "../src/domain/beats";
import { loadVariants, type Variant } from "../src/domain/project";
import { STAGE_IDS, stageSpec } from "../src/domain/stage";
import { planAccents } from "../src/pipeline/accents";
import { designProblems, shotsOf } from "../src/pipeline/shots";
import { changedShare, checkComposition, inkBounds, labelDensity, longestBoxRun } from "../src/quality/screens";
import { cueTargets, direction } from "../src/shared/beats";
import { eventTime } from "../src/video/accent/Accent";
import { sampleProject, tempWorkdir } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
/** サンプル台本の先頭のシーンID */
let first = "";
beforeEach(() => {
  work = tempWorkdir();
  first = loadVariants(sampleProject(), "long")[0].script.scenes[0].id;
});
afterEach(() => work.cleanup());

const beat = (id: string, from: number, visual: unknown, extra: object = {}): Beat =>
  BeatSchema.parse({ id, from, understand: "理解すること", reason: "選んだ理由", visual, ...extra });
const relation = (label = "短い") => ({ type: "relation", title: "図", nodes: [{ id: "a", label, x: 50, y: 50 }], links: [] });
const scene = (actions: { action: string; on?: string }[]) => ({ type: "scene", scene: "block_tower", caption: "見出し", actions });

function designed(beats: (sentences: string[][]) => Record<string, Beat[]>): Variant {
  const slug = sampleProject();
  const [variant] = loadVariants(slug, "long");
  return { ...variant, beats: beats(variant.script.scenes.map((s) => s.narration.map((n) => n.text))) };
}

describe("出来事アニメ", () => {
  it("すべての場面が、登場の後に二つ以上の状態か一つ以上の変化を持つ", () => {
    for (const id of STAGE_IDS) {
      const spec = stageSpec(id);
      expect(spec.changes.length, id).toBeGreaterThanOrEqual(2);
      expect(spec.changes.every((c) => c.before !== c.after), id).toBe(true);
      expect(spec.labels.every((l) => [...l].length <= 10), id).toBe(true);
    }
  });

  it("動作の順が違う指定や、言葉に合わせない指定は誤りになる", () => {
    const word = (s: string[][]) => s[0][0].slice(0, 2);
    const ok = designed((s) => ({
      [first]: [beat("a", 0, scene([{ action: "build" }, { action: "worry", on: word(s) }, { action: "collapse" }]))],
    }));
    expect(designProblems(ok)).toEqual([]);
    const wrong = designed((s) => ({ [first]: [beat("a", 0, scene([{ action: "collapse" }, { action: "build", on: word(s) }]))] }));
    expect(designProblems(wrong).join()).toContain("の順で指定");
    const idle = designed((s) => ({ [first]: [beat("a", 0, scene([{ action: "build" }, { action: "worry" }, { action: "collapse" }]))] }));
    expect(designProblems(idle).join()).toContain("言葉(on)がありません");
  });

  it("グラフ横の人物は、指定の言葉で最後に反応する", () => {
    const bars = BeatSchema.parse({
      id: "b", from: 0, understand: "u", reason: "r",
      visual: { type: "bars", title: "t", items: [{ label: "あ", value: 1, display: "1", on: "一" }], reactor: { mood: "surprise", on: "下がる" }, note: "n" },
    }).visual;
    expect(cueTargets(bars).map((t) => t.on)).toEqual(["一", "下がる"]);
    expect(direction(beat("s", 0, scene([{ action: "build" }, { action: "worry" }])).visual).template).toBe("event_animation");
  });
});

describe("構図と文字量", () => {
  it("箱の画面の連続と長い言葉を知らせる", () => {
    const variant = designed(() => ({}));
    const ids = variant.script.scenes.slice(0, 3).map((s) => s.id);
    const boxed = { ...variant, beats: Object.fromEntries(ids.map((id, i) => [id, [beat("a", 0, relation(i === 0 ? "とても長い説明の言葉が入っています" : "短い"))]])) };
    const scenes = { ...boxed, script: { ...boxed.script, scenes: boxed.script.scenes.slice(0, 3) } };
    const messages = checkComposition(scenes).map((f) => f.message).join("\n");
    expect(messages).toContain("3つ続いています");
    expect(messages).toContain("10字を超えています");
    expect(longestBoxRun([beat("a", 0, relation()).visual, beat("b", 0, scene([{ action: "build" }, { action: "worry" }])).visual])).toBe(1);
    expect(labelDensity(beat("a", 0, relation("あいう")).visual)).toEqual({ labels: 1, characters: 3, longest: 3 });
  });
});

describe("余白の小物", () => {
  it("長尺の図には重ねず、ほかの画面では言葉を合図にする", () => {
    const variant = designed(() => ({}));
    const [first, second] = variant.script.scenes;
    const beats = {
      [first.id]: [beat("a", 0, relation(), { accent: "swan" })],
      [second.id]: [beat("a", 0, { type: "title", kicker: "k", word: "w", motif: "swan" }, { accent: "swan" })],
    };
    const plan = planAccents({ ...variant, beats }, shotsOf({ ...variant, beats }));
    expect(plan[0]).toMatchObject({ id: null });
    expect(plan[0].reason).toContain("主図");
    expect(plan[1].id).toBe("swan");
  });

  it("言葉の前は止まり、後で一度動いて止まる", () => {
    const move = (a: number, b: number) => eventTime(b, 90, 30, 3) - eventTime(a, 90, 30, 3);
    expect(move(30, 60)).toBeLessThan(0.05);
    expect(move(90, 120)).toBeCloseTo(1, 1);
    expect(move(600, 630)).toBeLessThan(0.01);
    expect(eventTime(900, 90, 30, 3)).toBeLessThan(3.2);
  });
});

describe("画面の測定", () => {
  const frame = (paint: (x: number, y: number) => boolean) => new Uint8Array(384 * 216).map((_, i) => (paint(i % 384, Math.floor(i / 384)) ? 200 : 20));

  it("字幕を除いた範囲で、主役の広がりと変化した割合を測る", () => {
    const small = inkBounds(frame((x, y) => x >= 150 && x < 230 && y >= 70 && y < 110))!;
    const withSubtitle = inkBounds(frame((x, y) => (x >= 20 && x < 360 && y >= 60 && y < 140) || y > 180))!;
    expect(small.width).toBeCloseTo(80 / 384, 2);
    expect(withSubtitle.width).toBeCloseTo(340 / 384, 2);
    expect(withSubtitle.y + withSubtitle.height).toBeLessThan(0.73);
    const empty = frame(() => false);
    expect(changedShare(empty, empty)).toBe(0);
    expect(changedShare(empty, frame((_, y) => y > 190))).toBe(0);
    expect(changedShare(empty, frame((x) => x < 192))).toBeCloseTo(0.5, 2);
  });
});
