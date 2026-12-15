import type { Variant } from "../domain/project";
import { shotsOf } from "../pipeline/shots";
import type { Finding } from "./factcheck";

/** 最低限の構造チェック。実映像の意味・密度・品質は別途レビューする。 */
export function animationGate(variant: Variant): Finding[] {
  if (variant.script.sample) return [];
  const shots = shotsOf(variant);
  const animated = shots.filter(({ visual }) =>
    (visual.type === "scene" || visual.type === "metaphor" || visual.type === "storybook") &&
    visual.actions.length >= 2 &&
    visual.actions.some((action) => Boolean(action.on))
  );
  const where = `${variant.name} 比喩・出来事アニメ`;
  if (!animated.length) return [{
    level: "error", where,
    message: "意味のある行動・状態変化を持つ比喩・出来事アニメの計画がありません。文字・カード・図解のみでは制作不可。新規演出を設計し、発話と同期させてください。",
  }];
  return [{
    level: "info", where,
    message: `候補 ${animated.length}/${shots.length} 画面。構造検査のみ。全編で主軸か、意味のある動作か、実映像と同期しているかは別途必須レビュー。回数のみで合格不可。`,
  }];
}
