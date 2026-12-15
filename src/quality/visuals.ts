/** 映像設計の確認。数値の裏付け、画面の停滞、文字だけの画面の連続などを調べる。 */
import { storybookSpec } from "../domain/storybook";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { projectPaths } from "../core/paths";
import type { Variant } from "../domain/project";
import type { Dossier, Source } from "../domain/schema";
import { stageSpec } from "../domain/stage";
import { labelDensity, type Bounds } from "./screens";
import { planAccents, type AccentPlan } from "../pipeline/accents";
import { metaphorCandidates } from "../pipeline/director";
import { designProblems, shotsOf, timedShots, type Shot } from "../pipeline/shots";
import type { Timeline } from "../pipeline/timeline";
import { cueTargets, direction, isTextVisual, visualTexts } from "../shared/beats";
import { normalizeForQuote } from "./factcheck";
import { charLength } from "../shared/text";
import type { Finding } from "./factcheck";

/** 画面の注記に紛れた出典表記(URL、出典の見出し、発行日つきの括弧書き、事典名) */
const SOURCE_OVERLAY = /出典|https?:|www\.|百科事典|Wikipedia|[((][^))]*\d{4}年\d{1,2}月[^))]*[))]|\d{4}年\d{1,2}月\d{1,2}日の(演説|講演|記事|報道)/;

const numbersIn = (text: string) =>
  text.normalize("NFKC").replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? [];

/** 音声が無くても確認できる項目(台本・調査との整合) */
export function checkDesign(variant: Variant, dossier: Dossier, sources: Source[], root: string): Finding[] {
  const overlays: Finding[] = shotsOf(variant).flatMap((shot) => {
    const v = shot.visual;
    // 資料の原文を見せる画面は、必要な識別情報(meta)を出してよい
    const note = "note" in v && v.note ? v.note : "";
    return SOURCE_OVERLAY.test(note)
      ? [{ level: "warn" as const, where: `${variant.name} ${shot.key}`, message: `画面に出典の表記があります。source-notes.md に回してください: 「${note}」` }]
      : [];
  });
  if (!variant.beats) return overlays;
  const out: Finding[] = designProblems(variant).map((message) => ({ level: "error", where: `${variant.name} 映像設計`, message }));
  if (out.length) return out;
  out.push(...overlays);
  const claims = new Map(dossier.claims.map((c) => [c.id, c]));
  const sourceText = (id: string) => {
    const file = sources.find((s) => s.id === id)?.textFile;
    return file && existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : "";
  };
  // この動画の語りが依拠する主張。年表や一覧は、他のシーンの事実を振り返ることがある
  const support = variant.script.scenes
    .flatMap((s) => s.narration.flatMap((n) => n.claimIds))
    .map((id) => claims.get(id))
    .map((c) => (c ? `${c.text} ${c.evidence.map((e) => e.quote).join(" ")}` : ""))
    .join(" ");
  for (const shot of shotsOf(variant)) {
    if (!shot.beat) continue;
    const where = `${variant.name} ${shot.key}`;
    const add = (level: Finding["level"], message: string) => out.push({ level, where, message });
    const v = shot.visual;
    const scene = variant.script.scenes[shot.sceneIndex];
    const sourceId = "sourceId" in v ? v.sourceId : undefined;
    if (sourceId && !sources.some((s) => s.id === sourceId)) add("error", `存在しない出典 ${sourceId}`);
    // 198.6 と 198.60 は同じ値として扱う
    const evidence = new Set(numbersIn(`${support} ${sourceId ? sourceText(sourceId) : ""}`).map(Number));
    const derived = v.type === "bars" && Boolean(v.derived);
    // 写真の説明は素材の情報(images/assets.json)に基づくので、数値の照合から外す
    if (!derived && v.type !== "image") {
      for (const n of new Set(visualTexts(v).flatMap(numbersIn))) {
        if (n.length >= 2 && !evidence.has(Number(n))) add("warn", `画面の数値 ${n} が、このシーンの主張にも出典にもありません`);
      }
    }
    if (v.type === "series") {
      const text = new Set(sourceText(v.sourceId).replace(/−/g, "-").match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []);
      const missing = v.values.filter((n) => !text.has(n));
      if (missing.length) add("error", `グラフの値が出典の本文にありません: ${missing.slice(0, 5).join(", ")}`);
    }
    if (v.type === "bars" && !v.derived) {
      for (const item of v.items) {
        if (!evidence.has(Math.abs(item.value))) add("error", `棒の値 ${item.value} の根拠がありません。計算値なら derived に計算方法を書いてください`);
      }
    }
    if (v.type === "document" && !normalizeForQuote(sourceText(v.sourceId)).includes(normalizeForQuote(v.excerpt))) {
      add("error", "資料の抜粋が、保存した出典の本文と一致しません");
    }
    if (v.type === "quote") {
      const found = dossier.claims.some((c) =>
        c.evidence.some((e) => e.sourceId === v.sourceId && e.quote.replace(/\s+/g, "").includes(v.text.replace(/\s+/g, ""))),
      );
      if (!found) add("error", "画面の引用文が、記録した引用と一致しません(創作の疑い)");
    } else if (v.type !== "image") {
      // 資料の出どころの表記は長くてよい
      const long = visualTexts(v).filter((t) => charLength(t) > 30 && !(v.type === "document" && t === v.meta));
      for (const t of long) add("warn", `画面の文字が長めです: 「${t}」`);
    }
    for (const n of scene.narration.slice(shot.sentenceFrom, shot.sentenceTo + 1)) {
      const sentence = n.text.replace(/[、。\s]/g, "");
      if (visualTexts(v).some((t) => sentence.length > 15 && t.replace(/[、。\s]/g, "").includes(sentence))) {
        add("warn", `画面の文章が語りをそのまま繰り返しています: 「${n.text}」`);
      }
    }
  }
  return out;
}

export interface VisualPlanEntry {
  beatId: string;
  intent: string | null;
  template: string;
  layout: string;
  evidenceType: string;
  /** 語りの言葉(anchorText)に合わせた動作 */
  events: { anchorText: string; action: string; target: string; at: number }[];
  holdPolicy: "until_beat_end";
  selectionReason: string | null;
  pending: { template: string; reason: string } | null;
  /** 余白の補助アニメ。付けない場合は id が null で、理由を残す */
  accent: AccentPlan;
  /** 比喩アニメの場合の、対応する言葉と意味 */
  metaphor?: string;
  meaning?: string;
  sceneId: string;
  narrationRange: { fromSentence: number; toSentence: number; text: string };
  visualType: string;
  sourceRefs: string[];
  start: number;
  end: number;
  emphasisPoints: { on: string; at: number }[];
  /** 画面に新しい情報が出ない最長の時間 */
  longestStaticSec: number;
  layoutId: string;
  /** 図中の短い言葉の量 */
  labelDensity: { labels: number; characters: number; longest: number };
  /** 言葉で起きる状態の変化と、前後の状態 */
  visualEvents: VisualEvent[];
  /** 主図とは別に動くもの(余白の小物、グラフ横の人物) */
  secondaryAnimation: { asset: string; trigger: string | null; behaviour: string; pauseWhenPrimaryChanges: boolean } | null;
  focusReason: string | null;
  /** 前の画面と構図が変わる理由 */
  layoutChangeReason: string | null;
  /** 動画から測った主役の表示範囲(品質確認で追記する) */
  primaryVisualBounds?: Bounds | null;
  qaFlags: string[];
  understand: string | null;
  reason: string | null;
  holdReason: string | null;
}

const round = (n: number) => Number(n.toFixed(2));

export interface VisualEvent {
  anchorText: string | null;
  target: string;
  action: string;
  beforeState: string;
  afterState: string;
  purpose: string | null;
  at: number;
}

const MOODS = { surprise: "驚いて両手を上げる", confused: "首をかしげて戸惑う", worry: "心配して汗をかく", relief: "ほっとして笑う" } as const;

function visualEvents(shot: ReturnType<typeof timedShots>[number], fps: number): VisualEvent[] {
  const v = shot.visual;
  const purpose = shot.beat?.understand ?? null;
  const targets = cueTargets(v);
  return targets.map((t, i) => {
    const base = { anchorText: t.on ?? null, purpose, at: round((shot.startFrame + shot.cues[i]) / fps) };
    if (v.type === "scene") {
      const change = stageSpec(v.scene).changes[i];
      return { ...base, action: change.action, target: change.target, beforeState: change.before, afterState: change.after };
    }
    if ("reactor" in v && v.reactor && i === targets.length - 1) {
      return { ...base, action: v.reactor.mood, target: "グラフ横の人物", beforeState: "落ち着いて見ている", afterState: MOODS[v.reactor.mood] };
    }
    if (v.type === "metaphor") return { ...base, action: v.actions[i].action, target: v.scene, beforeState: "直前の動作", afterState: v.actions[i].action };
    if (v.type === "storybook") return { ...base, action: v.actions[i].action, target: v.scene, beforeState: i === 0 ? "場面の開始" : v.actions[i - 1].action, afterState: storybookSpec(v.scene).meaning };
    return { ...base, action: "reveal", target: `${v.type}[${i}]`, beforeState: "非表示", afterState: "表示" };
  });
}

export function buildVisualPlan(variant: Variant, timeline: Timeline): VisualPlanEntry[] {
  const { fps } = timeline;
  const shots = timedShots(variant, timeline);
  const accents = planAccents(variant, shots);
  const layouts = shots.map((s) => s.beat?.layout ?? direction(s.visual).layout);
  return shots.map((shot, index) => {
    const scene = variant.script.scenes[shot.sceneIndex];
    const sentences = scene.narration.slice(shot.sentenceFrom, shot.sentenceTo + 1);
    const sourceId = "sourceId" in shot.visual ? shot.visual.sourceId : undefined;
    const updates = [0, ...shot.emphasis.map((e) => e.frame), shot.durationFrames].sort((a, b) => a - b);
    const gap = Math.max(...updates.slice(1).map((f, i) => f - updates[i]));
    const auto = direction(shot.visual);
    return {
      beatId: shot.key,
      intent: shot.beat?.understand ?? null,
      template: shot.beat?.template ?? auto.template,
      layout: shot.beat?.layout ?? auto.layout,
      evidenceType: auto.evidenceType,
      events: shot.emphasis.map((e) => {
        const i = shot.cues.indexOf(e.frame);
        const visual = shot.visual;
        return {
          anchorText: e.on,
          action: visual.type === "metaphor" ? visual.actions[i].action : "reveal",
          target: visual.type === "metaphor" ? visual.scene : `${visual.type}[${i}]`,
          at: round((shot.startFrame + e.frame) / fps),
        };
      }),
      holdPolicy: "until_beat_end" as const,
      selectionReason: shot.beat?.reason ?? null,
      pending: shot.beat?.pending ?? null,
      accent: accents[index],
      ...(shot.visual.type === "metaphor" ? { metaphor: shot.visual.metaphor, meaning: shot.visual.meaning } : {}),
      sceneId: shot.sceneId,
      narrationRange: { fromSentence: shot.sentenceFrom, toSentence: shot.sentenceTo, text: sentences.map((s) => s.text).join("") },
      visualType: shot.visual.type,
      sourceRefs: [...new Set([...(sourceId ? [sourceId] : []), ...sentences.flatMap((s) => s.claimIds)])],
      start: round(shot.startFrame / fps),
      end: round((shot.startFrame + shot.durationFrames) / fps),
      emphasisPoints: shot.emphasis.map((e) => ({ on: e.on, at: round((shot.startFrame + e.frame) / fps) })),
      longestStaticSec: round(gap / fps),
      layoutId: `${shot.visual.type}/${shot.visual.type === "scene" || shot.visual.type === "metaphor" || shot.visual.type === "storybook" ? shot.visual.scene : layouts[index]}`,
      labelDensity: labelDensity(shot.visual),
      visualEvents: visualEvents(shot, fps),
      secondaryAnimation:
        "reactor" in shot.visual && shot.visual.reactor
          ? { asset: "グラフ横の人物", trigger: shot.visual.reactor.on, behaviour: "見守る→言葉に反応→余韻", pauseWhenPrimaryChanges: false }
          : accents[index].id
            ? { asset: accents[index].id!, trigger: accents[index].on ?? null, behaviour: "静止→言葉で一度動く→余韻", pauseWhenPrimaryChanges: true }
            : null,
      focusReason: shot.beat?.reason ?? null,
      layoutChangeReason:
        index > 0 && layouts[index] !== layouts[index - 1] ? `前の画面(${layouts[index - 1]})から、内容に合わせて ${layouts[index]}` : null,
      qaFlags: [],
      understand: shot.beat?.understand ?? null,
      reason: shot.beat?.reason ?? null,
      holdReason: shot.beat?.holdReason ?? null,
    };
  });
}

/** docs の補助基準(8〜12秒 / 15秒 / 25秒)に沿った、映像の流れの確認 */
export function checkPacing(variant: Variant, plan: VisualPlanEntry[], shots: Shot[], images: (string | null)[]): Finding[] {
  // Shortsに映像設計が無い従来の動作は保護。長尺は自動比喩だけで済ませた場合も警告する。
  if (!variant.beats && variant.script.kind !== "long") return [];
  const out: Finding[] = [];
  const add = (level: Finding["level"], where: string, message: string) => out.push({ level, where: `${variant.name} ${where}`, message });
  if (variant.script.kind === "long" && !variant.beatsFile) {
    add("warn", "映像設計", "長尺の映像設計(.beats.json)がありません。既知語句の自動比喩だけでは新しい概念のアニメーション候補を網羅できません。Claude Codeで台本の意味から演出を検討してください");
  }
  for (const p of plan) {
    if (p.longestStaticSec > 25) {
      if (p.holdReason) add("info", p.beatId, `新しい情報がない時間 ${p.longestStaticSec}秒(理由: ${p.holdReason})`);
      else add("warn", p.beatId, `新しい視覚情報が ${p.longestStaticSec}秒ありません`);
    } else if (p.longestStaticSec > 15) {
      add("info", p.beatId, `新しい情報がない時間 ${p.longestStaticSec}秒${p.holdReason ? `(理由: ${p.holdReason})` : "。更新できないか確認してください"}`);
    }
  }
  for (const p of plan) {
    if (p.pending) add("warn", p.beatId, `推奨する演出(${p.pending.template})は使えず、代わりの画面です: ${p.pending.reason}`);
  }
  // 同じ構図が長く続く箇所
  let run = 1;
  plan.forEach((p, i) => {
    run = i > 0 && plan[i - 1].layout === p.layout ? run + 1 : 1;
    if (run === 5) add("warn", p.beatId, `同じ構図(${p.layout})が5画面以上続いています`);
  });
  out.push(...adoptionFindings(variant, plan));
  const layouts = new Map<string, number>();
  for (const p of plan) layouts.set(p.layout, (layouts.get(p.layout) ?? 0) + 1);
  add("info", "構図の内訳", [...layouts].map(([k, n]) => `${k} ${n}`).join(" / "));
  shots.forEach((shot, i) => {
    const targets = cueTargets(shot.visual);
    if (shot.beat && targets.length >= 3 && !targets.some((t) => t.on)) {
      add("warn", shot.key, "図の要素が語りより先にすべて表示されます(on がありません)");
    }
    if (i > 0 && isTextVisual(shot.visual) && isTextVisual(shots[i - 1].visual)) {
      add("warn", shot.key, "文字中心の画面が続いています");
    }
    if (!shot.beat) add("warn", shot.key, "映像設計(ビート)がありません");
  });
  const seen = new Map<string, string>();
  images.forEach((id, i) => {
    if (!id) return;
    const first = seen.get(id);
    if (first) add("warn", shots[i].key, `同じ画像を再利用しています(最初は ${first})`);
    else seen.set(id, shots[i].key);
  });
  const opening = plan.filter((p) => p.start < 60);
  const count = (list: VisualPlanEntry[], ...types: string[]) => list.filter((p) => types.includes(p.visualType)).length;
  const updates = opening.length + opening.flatMap((p) => p.emphasisPoints).filter((e) => e.at < 60).length;
  add("info", "冒頭1分", `画面 ${opening.length} 種、情報の更新 ${updates} 回(図解 ${opening.length - count(opening, "title", "keyword", "quote", "image")})`);
  const text = count(plan, "title", "keyword", "quote");
  const photo = count(plan, "image", "illustration");
  const durations = plan.map((p) => p.end - p.start);
  const statics = plan.map((p) => p.longestStaticSec);
  add(
    "info",
    "映像の内訳",
    `画面 ${plan.length}(図解・グラフ ${plan.length - text - photo} / 資料写真 ${photo} / 文字中心 ${text})、平均 ${round(durations.reduce((a, b) => a + b, 0) / plan.length)}秒、最長 ${round(Math.max(...durations))}秒、更新なしが12秒超 ${statics.filter((s) => s > 12).length} 箇所・15秒超 ${statics.filter((s) => s > 15).length} 箇所・25秒超 ${statics.filter((s) => s > 25).length} 箇所`,
  );
  return out;
}

/** 演出カテゴリの集計。採用数の上限・下限を設けない。 */
export const ADOPTION_TARGETS = [
  { template: "progressive_diagram", label: "段階構築型図解" },
  { template: "data_animation", label: "データアニメ" },
  { template: "contrast_animation", label: "対比アニメ" },
  { template: "transform_animation", label: "心理の変形アニメ" },
  { template: "document_focus", label: "資料フォーカス" },
  { template: "metaphor_animation", label: "比喩ミニアニメ" },
] as const;

export function adoptionReport(variant: Variant, plan: VisualPlanEntry[]) {
  const templates = ADOPTION_TARGETS.map((t) => ({
    ...t,
    // 資料写真は「資料フォーカス」の回数に含めない
    count: plan.filter((p) => p.template === t.template && p.evidenceType !== "photo").length,
  }));
  const shots = shotsOf(variant);
  const animated = (sceneId: string, sentence: number) =>
    shots.some((s) => s.sceneId === sceneId && s.visual.type === "metaphor" && s.sentenceFrom <= sentence && sentence <= s.sentenceTo);
  const skipped = variant.notAdopted ?? [];
  const found = metaphorCandidates(variant.script).map((c) => ({
    sceneId: c.sceneId,
    text: c.text,
    adopted: animated(c.sceneId, c.sentence),
    reason: skipped.find((s) => s.sceneId === c.sceneId && s.template === "metaphor_animation")?.reason ?? null,
  }));
  // 一覧に無いが候補として挙げたものも、採用率の分母に含める
  const extra = skipped.filter((s) => s.template === "metaphor_animation" && !found.some((f) => f.sceneId === s.sceneId));
  const candidates = found.length + extra.length;
  const adopted = found.filter((f) => f.adopted).length;
  let run = 0;
  let longestTextRun = 0;
  for (const shot of shots) {
    run = isTextVisual(shot.visual) ? run + 1 : 0;
    longestTextRun = Math.max(longestTextRun, run);
  }
  return { templates, metaphor: { candidates, adopted, found, notAdopted: skipped }, longestTextRun };
}

function adoptionFindings(variant: Variant, plan: VisualPlanEntry[]): Finding[] {
  if (variant.script.kind !== "long") return [];
  const r = adoptionReport(variant, plan);
  const animated = plan.filter((p) => ["metaphor", "scene", "storybook", "network", "trail"].includes(p.visualType));
  const sceneCounts = new Map<string, number>();
  for (const p of animated) sceneCounts.set(p.layoutId, (sceneCounts.get(p.layoutId) ?? 0) + 1);
  const repeated = [...sceneCounts].filter(([, count]) => count >= 3);
  const out: Finding[] = [
    {
      level: "info",
      where: `${variant.name} アニメーションの内訳`,
      message: `主役の比喩・出来事アニメ ${animated.length}画面 / 異なる演出 ${sceneCounts.size}種類（回数上限なし）`,
    },
    {
      level: "info",
      where: `${variant.name} 演出の採用`,
      message: r.templates.map((t) => `${t.label} ${t.count}`).join(" / ") + "（回数上限なし。内容への適合を優先）",
    },
    {
      level: "info",
      where: `${variant.name} 比喩の採用`,
      message: `既知語句の候補 ${r.metaphor.candidates} のうち採用 ${r.metaphor.adopted}（未知の概念や視覚的比喩は別途確認） / 文字中心の画面の連続は最大 ${r.longestTextRun}`,
    },
  ];
  for (const [sceneId, count] of repeated) {
    out.push({ level: "warn", where: `${variant.name} 演出の反復`, message: `同じ演出 ${sceneId} が ${count} 回登場します。題材ごとの意味が一致するか確認してください` });
  }
  for (const f of r.metaphor.found.filter((x) => !x.adopted)) {
    out.push(
      f.reason
        ? { level: "info", where: `${variant.name} ${f.sceneId}`, message: `比喩アニメを使わない理由: ${f.reason}` }
        : { level: "warn", where: `${variant.name} ${f.sceneId}`, message: `適合する比喩アニメが未採用で、理由の記録がありません: 「${f.text}」` },
    );
  }
  return out;
}

/** 補助アニメの採用状況。付けなかった画面は理由ごとにまとめる */
export function accentReport(plan: VisualPlanEntry[]) {
  const skipped = new Map<string, string[]>();
  for (const p of plan.filter((x) => !x.accent.id)) skipped.set(p.accent.reason, [...(skipped.get(p.accent.reason) ?? []), p.beatId]);
  const kinds = new Map<string, number>();
  for (const p of plan) if (p.accent.id) kinds.set(p.accent.id, (kinds.get(p.accent.id) ?? 0) + 1);
  const textOnly = plan.filter((p) => ["title", "keyword", "quote"].includes(p.visualType) && !p.accent.id).map((p) => p.beatId);
  return {
    screens: plan.length,
    adopted: plan.filter((p) => p.accent.id).length,
    kinds: Object.fromEntries(kinds),
    skipped: [...skipped].map(([reason, screens]) => ({ reason, screens })),
    textOnly,
  };
}

export function accentFindings(variant: Variant, plan: VisualPlanEntry[]): Finding[] {
  const r = accentReport(plan);
  return [
    {
      level: "info",
      where: `${variant.name} 補助アニメ`,
      message: `${r.screens}画面のうち ${r.adopted} 画面に追加(${Object.keys(r.kinds).length}種類)。付けない理由: ${r.skipped.map((s) => `${s.reason} ${s.screens.length}`).join(" / ") || "なし"}`,
    },
    ...r.textOnly.map((id): Finding => ({ level: "warn", where: `${variant.name} ${id}`, message: "文字中心の画面に補助アニメがありません" })),
  ];
}

export const visualPlanFile = (slug: string) => path.join(projectPaths(slug).root, "visual-plan.json");
