/** 1ショット = 画面が1つの区間。映像設計が無いシーンは、シーン全体が1ショット。 */
import type { Variant } from "../domain/project";
import { cueTargets, type AnyVisual } from "../shared/beats";
import { METAPHOR_ACTIONS, type Beat } from "../domain/beats";
import { stageSpec } from "../domain/stage";
import { storybookSpec } from "../domain/storybook";
import type { TimedScene, Timeline } from "./timeline";

export interface Shot {
  /** シーンID、ビートがある場合は "シーンID#ビートID" */
  key: string;
  sceneId: string;
  sceneIndex: number;
  beat: Beat | null;
  visual: AnyVisual;
  /** このショットで読まれる文の番号(両端を含む) */
  sentenceFrom: number;
  sentenceTo: number;
}

export function shotsOf(variant: Variant): Shot[] {
  return variant.script.scenes.flatMap((scene, sceneIndex): Shot[] => {
    const beats = variant.beats?.[scene.id];
    const last = scene.narration.length - 1;
    if (!beats) {
      return [{ key: scene.id, sceneId: scene.id, sceneIndex, beat: null, visual: scene.visual, sentenceFrom: 0, sentenceTo: last }];
    }
    return beats.map((beat, i) => ({
      key: `${scene.id}#${beat.id}`,
      sceneId: scene.id,
      sceneIndex,
      beat,
      visual: beat.visual,
      sentenceFrom: beat.from,
      sentenceTo: i + 1 < beats.length ? beats[i + 1].from - 1 : last,
    }));
  });
}

/** 映像設計と台本の食い違い(存在しないシーン、順序、読まれない言葉の指定)を調べる。 */
export function designProblems(variant: Variant): string[] {
  const problems: string[] = [];
  const scenes = new Map(variant.script.scenes.map((s) => [s.id, s]));
  for (const [sceneId, beats] of Object.entries(variant.beats ?? {})) {
    const scene = scenes.get(sceneId);
    if (!scene) {
      problems.push(`${sceneId}: 台本に無いシーンです`);
      continue;
    }
    if (beats[0].from !== 0) problems.push(`${sceneId}: 最初のビートは from: 0 にしてください`);
    beats.forEach((b, i) => {
      if (b.from >= scene.narration.length) problems.push(`${sceneId}#${b.id}: from が文の数を超えています`);
      if (i > 0 && b.from <= beats[i - 1].from) problems.push(`${sceneId}#${b.id}: from は前のビートより後にしてください`);
    });
    if (new Set(beats.map((b) => b.id)).size !== beats.length) problems.push(`${sceneId}: ビートIDが重複しています`);
  }
  if (problems.length) return problems;
  for (const shot of shotsOf(variant)) {
    const sentences = variant.script.scenes[shot.sceneIndex].narration.slice(shot.sentenceFrom, shot.sentenceTo + 1);
    for (const target of cueTargets(shot.visual)) {
      if (target.on && !sentences.some((s) => s.text.includes(target.on!))) {
        problems.push(`${shot.key}: 「${target.on}」はこのビートの語りにありません`);
      }
    }
    if (shot.visual.type === "relation") {
      const ids = new Set(shot.visual.nodes.map((n) => n.id));
      for (const l of shot.visual.links) {
        if (!ids.has(l.from) || !ids.has(l.to)) problems.push(`${shot.key}: 矢印の端 ${l.from}→${l.to} がありません`);
      }
    }
    if (shot.visual.type === "table") {
      const columns = shot.visual.columns.length;
      if (shot.visual.rows.some((r) => r.cells.length !== columns)) problems.push(`${shot.key}: 表の列数が揃っていません`);
    }
    if (shot.visual.type === "metaphor") {
      const expected: readonly string[] = METAPHOR_ACTIONS[shot.visual.scene];
      if (shot.visual.actions.map((a) => a.action).join() !== expected.join()) {
        problems.push(`${shot.key}: ${shot.visual.scene} の動作は ${expected.join(" → ")} の順で指定してください`);
      }
    }
    if (shot.visual.type === "scene") {
      const expected = stageSpec(shot.visual.scene).changes.map((c) => c.action);
      if (shot.visual.actions.map((a) => a.action).join() !== expected.join()) {
        problems.push(`${shot.key}: ${shot.visual.scene} の動作は ${expected.join(" → ")} の順で指定してください`);
      }
      // 状態が語りに合わせて変わらなければ、置物と同じになる
      if (!shot.visual.actions.slice(1).some((a) => a.on)) problems.push(`${shot.key}: 動作を起こす言葉(on)がありません`);
      const labels = shot.visual.labels;
      const count = stageSpec(shot.visual.scene).labels.length;
      if (labels && labels.length !== count) problems.push(`${shot.key}: 画面の言葉は ${count} 個指定してください`);
    }
    if (shot.visual.type === "storybook") {
      const expected = storybookSpec(shot.visual.scene).actions;
      if (shot.visual.actions.map((a) => a.action).join() !== expected.join()) {
        problems.push(`${shot.key}: ${shot.visual.scene} の動作は ${expected.join(" → ")} の順で指定してください`);
      }
      if (shot.visual.actions.length > 1 && !shot.visual.actions.slice(1).some((a) => a.on)) problems.push(`${shot.key}: 動作を起こす言葉(on)がありません`);
    }
    if (shot.visual.type === "document") {
      const { excerpt, highlights } = shot.visual;
      for (const h of highlights) if (!excerpt.includes(h.phrase)) problems.push(`${shot.key}: 線を引く箇所が抜粋にありません: ${h.phrase}`);
    }
    if (shot.visual.type === "fork" && shot.visual.resolve && shot.visual.resolve.index >= shot.visual.futures.length) {
      problems.push(`${shot.key}: 残す線の番号が範囲外です`);
    }
    if (shot.visual.type === "series") {
      const size = shot.visual.values.length;
      const spans = (shot.visual.spans ?? []).map((s) => ({ index: Math.max(s.from, s.to) }));
      if ([...shot.visual.draw, ...shot.visual.marks, ...shot.visual.xTicks, ...spans].some((m) => m.index >= size)) {
        problems.push(`${shot.key}: 系列の範囲外の位置を指定しています`);
      }
    }
  }
  return problems;
}

export interface TimedShot extends Shot {
  /** 動画全体での開始フレーム */
  startFrame: number;
  /** シーン開始からのフレーム */
  offset: number;
  durationFrames: number;
  /** cueTargets と同じ順の、ショット内の表示フレーム */
  cues: number[];
  /** 言葉に合わせて画面が更新される箇所 */
  emphasis: { on: string; frame: number }[];
}

/** ビートの切り替えは文の少し前(間の中)に置く */
const CUT_LEAD_SEC = 0.2;
const CUE_LEAD_SEC = 0.15;

/** 言葉が読まれるフレーム(ショット内)。文の中の位置は、文字数の割合で近似する */
export function wordFrame(shot: Shot, scene: TimedScene, fps: number, start: number, word: string): number | null {
  const s = scene.sentences.slice(shot.sentenceFrom, shot.sentenceTo + 1).find((x) => x.text.includes(word));
  if (!s) return null;
  const sec = s.startSec + (s.endSec - s.startSec) * (s.text.indexOf(word) / s.text.length) - CUE_LEAD_SEC;
  return Math.round(sec * fps) - start;
}

function cueFrames(shot: Shot, scene: TimedScene, fps: number, start: number, duration: number) {
  const emphasis: TimedShot["emphasis"] = [];
  const cues: number[] = [];
  let order = 0;
  for (const target of cueTargets(shot.visual)) {
    let frame: number;
    if (target.on) {
      const found = wordFrame(shot, scene, fps, start, target.on);
      if (found === null) throw new Error(`${shot.key}: 「${target.on}」はこのビートの語りにありません`);
      frame = Math.max(6, Math.min(duration - 12, found));
      emphasis.push({ on: target.on, frame });
    } else if (target.after) {
      frame = Math.max(...target.after.map((i) => cues[i])) + 8;
    } else {
      frame = 6 + order++ * 7;
    }
    cues.push(frame);
  }
  return { cues, emphasis };
}

export function timedShots(variant: Variant, timeline: Timeline): TimedShot[] {
  const { fps } = timeline;
  const shots = shotsOf(variant);
  return shots.map((shot) => {
    const scene = timeline.scenes[shot.sceneIndex];
    const cut = (sentence: number) =>
      sentence === 0
        ? 0
        : Math.round((scene.sentences[sentence].startSec - CUT_LEAD_SEC) * fps) - scene.startFrame;
    const offset = cut(shot.sentenceFrom);
    const end = shot.sentenceTo + 1 < scene.sentences.length ? cut(shot.sentenceTo + 1) : scene.durationFrames;
    const durationFrames = end - offset;
    if (durationFrames <= 0) throw new Error(`${shot.key}: ビートの長さがありません`);
    const startFrame = scene.startFrame + offset;
    return { ...shot, startFrame, offset, durationFrames, ...cueFrames(shot, scene, fps, startFrame, durationFrames) };
  });
}
