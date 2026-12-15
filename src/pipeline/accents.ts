/** どの画面に補助アニメを付けるかを決め、付けない場合は理由を残す。 */
import type { Variant } from "../domain/project";
import { ACCENT_CATALOG, accentLabel, type AccentId } from "../shared/accent";
import type { Shot } from "./shots";

export interface AccentPlan {
  id: AccentId | null;
  reason: string;
  /** 動き出すきっかけの言葉。無ければ画面の途中で動かす */
  on?: string;
}

/** 長尺の図解・アニメは主役が画面いっぱいなので、別の小物は重ねない */
const MAIN_VISUALS = new Set(["chrono", "relation", "bars", "series", "units", "table", "sketch", "fork", "perspectives", "scene", "storybook"]);

export function planAccents(variant: Variant, shots: Shot[]): AccentPlan[] {
  const out: AccentPlan[] = [];
  const used = new Map<AccentId, number>();
  shots.forEach((shot, i) => {
    const scene = variant.script.scenes[shot.sceneIndex];
    const choice = shot.beat ? shot.beat.accent : scene.accent;
    const given = shot.beat ? shot.beat.accentReason : scene.accentReason;
    const previous = out[i - 1]?.id ?? null;
    const text = scene.narration
      .slice(shot.sentenceFrom, shot.sentenceTo + 1)
      .map((n) => n.text)
      .join("");
    const wordFor = (id: AccentId) => ACCENT_CATALOG.find((a) => a.id === id)!.pattern.exec(text)?.[0];
    const set = (id: AccentId | null, reason: string) => {
      if (id) used.set(id, (used.get(id) ?? 0) + 1);
      const on = id ? wordFor(id) : undefined;
      out.push({ id, reason, ...(on ? { on } : {}) });
    };
    if (choice === "none") return set(null, given ?? "映像設計で付けないと指定");
    if (shot.visual.type === "metaphor") return set(null, "主役が人物のアニメなので重ねない");
    if (shot.visual.type === "document") return set(null, "原文を読む画面なので視線を散らさない");
    if (shot.beat && MAIN_VISUALS.has(shot.visual.type)) return set(null, "主図を画面いっぱいに使い、反応は図の中で示す");
    if (choice) return set(choice, given ?? `映像設計で指定(${accentLabel(choice)})`);
    const matches = ACCENT_CATALOG.filter((a) => a.pattern.test(text));
    if (!matches.length) return set(null, "語りに合う動きが一覧にない");
    // 直前と同じ動きは避け、使った回数の少ないものを選ぶ(同数なら一覧の順)
    const fresh = matches.filter((m) => m.id !== previous);
    if (!fresh.length) return set(null, `直前の画面と同じ動き(${accentLabel(matches[0].id)})になるので付けない`);
    const best = [...fresh].sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0))[0];
    set(best.id, `語りの「${best.pattern.exec(text)![0]}」に合わせる(${accentLabel(best.id)})`);
  });
  return out;
}
