import { describe, expect, it } from "vitest";
import type { Variant } from "../src/domain/project";
import { animationGate } from "../src/quality/animation-gate";

function variant(kind: "long" | "short", sample = false): Variant {
  return {
    name: kind === "long" ? "long" : "short-01",
    scriptFile: "",
    script: {
      kind, term: "例", title: "例", titleCandidates: [], thumbnailText: "例", summary: "例", tags: [],
      storyShape: "例", sample,
      scenes: [{ id: "a", narration: [{ text: "猫が跳ねる", claimIds: [] }], visual: { type: "keyword", word: "例", definition: "例" } }],
    },
  };
}
describe("比喩・出来事アニメの最低限の構造ゲート", () => {
  it.each(["long", "short"] as const)("文字だけの%sを拒否する", (kind) => {
    expect(animationGate(variant(kind)).some((f) => f.level === "error")).toBe(true);
  });
  it("非公開の動作確認用サンプルは描画できる", () => {
    expect(animationGate(variant("long", true))).toEqual([]);
  });
  it("動作のある計画は構造検査を通すが品質合格とはしない", () => {
    const v = variant("long");
    v.beats = { a: [{ id: "b", from: 0, understand: "反発", reason: "比喩", visual: {
      type: "metaphor", scene: "drop_bounce", metaphor: "猫", meaning: "反発", caption: "反発",
      actions: [{ action: "drop" }, { action: "bounce", on: "跳ねる" }],
    } }] } as Variant["beats"];
    expect(animationGate(v)).toEqual([expect.objectContaining({ level: "info" })]);
  });
});
