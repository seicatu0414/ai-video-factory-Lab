/** 図解の要素の並び順と画面上の文字。Node と Remotion の両方から使う。 */
import type { BeatVisual } from "../domain/beats";
import type { Visual } from "../domain/schema";
import { stageSpec } from "../domain/stage";

export type AnyVisual = Visual | BeatVisual;

export interface CueTarget {
  on?: string;
  /** 指定が無い場合、これらの要素が出た後に表示する(関係図の矢印) */
  after?: number[];
}

/** 描画側の cues[i] は、この配列の i 番目の要素が現れるフレーム。人物の反応は末尾に置く */
export function cueTargets(v: AnyVisual): CueTarget[] {
  const reaction = "reactor" in v && v.reactor ? [{ on: v.reactor.on }] : [];
  return [...elementTargets(v), ...reaction];
}

function elementTargets(v: AnyVisual): CueTarget[] {
  switch (v.type) {
    case "scene":
      return v.actions.map((a) => ({ on: a.on }));
    case "chrono":
      return v.events.map((e) => ({ on: e.on }));
    case "relation": {
      const index = (id: string) => v.nodes.findIndex((n) => n.id === id);
      return [
        ...v.nodes.map((n) => ({ on: n.on })),
        ...v.links.map((l) => ({ on: l.on, after: [index(l.from), index(l.to)] })),
      ];
    }
    case "bars":
      return [
        ...v.items.map((i) => ({ on: i.on })),
        ...(v.callout ? [{ on: v.callout.on }] : []),
        ...(v.side ?? []).map((s) => ({ on: s.on })),
      ];
    case "series":
      return [...v.draw, ...v.marks, ...(v.spans ?? []), ...(v.side ?? [])].map((e) => ({ on: e.on }));
    case "metaphor":
    case "storybook":
      return v.actions.map((a) => ({ on: a.on }));
    case "fork":
      return [...v.futures.map((f) => ({ on: f.on })), ...(v.resolve ? [{ on: v.resolve.on }] : [])];
    case "perspectives":
      return [...v.sides.flatMap((s) => s.items.map((i) => ({ on: i.on }))), ...(v.bridge ? [{ on: v.bridge.on }] : [])];
    case "document":
      return [...v.highlights, ...(v.gist ?? [])].map((e) => ({ on: e.on }));
    case "units":
      return [...v.groups.map((g) => ({ on: g.on })), ...(v.callout ? [{ on: v.callout.on }] : [])];
    case "table":
      return [
        ...v.rows.flatMap((r) => [{ on: r.on }, ...r.cells.map((c) => ({ on: c.on }))]),
        ...(v.callout ? [{ on: v.callout.on }] : []),
      ];
    case "sketch":
      return [...v.lines.map((l) => ({ on: l.on })), ...v.marks.map((m) => ({ on: m.on }))];
    default:
      return [];
  }
}

/** 画面に出る文字(字幕と出典表記を除く)。文字量と数値の確認に使う。 */
export function visualTexts(v: AnyVisual): string[] {
  const list = (...items: (string | undefined)[]) => items.filter((s): s is string => Boolean(s));
  switch (v.type) {
    case "scene":
      return list(v.caption, ...(v.labels ?? stageSpec(v.scene).labels));
    case "chrono":
      return list(v.title, ...v.events.flatMap((e) => [e.when, e.label]));
    case "relation":
      return list(v.title, ...v.nodes.flatMap((n) => [n.label, n.sub]), ...v.links.map((l) => l.label));
    case "bars":
      return list(v.title, ...v.items.flatMap((i) => [i.label, i.display]), v.callout?.text, ...(v.side ?? []).flatMap((s) => [s.value, s.label]));
    case "series":
      return list(v.title, ...v.marks.map((m) => m.label), ...(v.spans ?? []).map((s) => s.label), ...(v.side ?? []).flatMap((s) => [s.value, s.label]));
    case "metaphor":
      return list(v.caption);
    case "storybook":
      return list(v.caption, ...(v.labels ?? []));
    case "fork":
      return list(v.title, v.nowLabel, ...v.futures.map((f) => f.label), v.resolve?.label);
    case "perspectives":
      return list(v.title, ...v.sides.flatMap((s) => [s.name, s.sub, ...s.items.map((i) => i.text)]), v.bridge?.text);
    case "document":
      // 原文の抜粋は出典との一致で確認するので、ここには含めない
      return list(v.title, v.meta, ...(v.gist ?? []).map((g) => g.text));
    case "units":
      return list(v.title, ...v.groups.map((g) => g.label), v.callout?.text);
    case "table":
      return list(v.title, ...v.columns, ...v.rows.flatMap((r) => [r.head, ...r.cells.map((c) => c.text)]), v.callout?.text);
    case "sketch":
      return list(v.title, v.xLabel, v.yLabel, ...v.lines.map((l) => l.label), ...v.marks.map((m) => m.label));
    case "title":
      return list(v.kicker, v.word, v.sub);
    case "keyword":
      return list(v.word, v.definition);
    case "image":
      return list(v.caption);
    case "illustration":
      return list(v.caption);
    case "timeline":
      return list(v.title, ...v.events.flatMap((e) => [e.when, e.label]));
    case "chart":
      return list(v.title, ...v.marks.map((m) => m.label));
    case "diagram":
      return list(v.title, ...v.nodes, v.note);
    case "quote":
      return list(v.text, v.attribution);
  }
}

type Layout = (typeof import("../domain/beats").LAYOUTS)[number];
type Template = (typeof import("../domain/beats").TEMPLATES)[number];
/** 箱と線で組む画面。続くと単調になる */
export const isBoxVisual = (v: AnyVisual) => v.type === "relation" || v.type === "table" || v.type === "perspectives" || v.type === "diagram";

export type EvidenceType = "data" | "document" | "photo" | "historical" | "conceptual" | "metaphor" | "text";

/** 画面の種類から、演出・構図・根拠の種類を決める */
export function direction(v: AnyVisual): { template: Template; layout: Layout; evidenceType: EvidenceType } {
  const of = (template: Template, layout: Layout, evidenceType: EvidenceType) => ({ template, layout, evidenceType });
  switch (v.type) {
    case "scene":
      return of("event_animation", stageSpec(v.scene).layout, "conceptual");
    case "series":
      return of("data_animation", v.side ? "split-left-right" : "center-focus", "data");
    case "bars":
      return of("data_animation", v.side ? "split-left-right" : "center-focus", v.sourceId ? "data" : "conceptual");
    case "sketch":
    case "chart":
      return of("data_animation", "center-focus", "conceptual");
    case "storybook":
      return of("metaphor_animation", "illustration-with-caption", "metaphor");
    case "metaphor":
      // 資料映像や実データと区別して記録する
      return of("metaphor_animation", "illustration-with-caption", "metaphor");
    case "fork":
      return of("transform_animation", "center-focus", "conceptual");
    case "perspectives":
      return of("contrast_animation", "two-perspectives", "conceptual");
    case "table":
      return v.columns.length === 2 ? of("contrast_animation", "two-perspectives", "conceptual") : of("progressive_diagram", "center-focus", "conceptual");
    case "document":
      return of("document_focus", "document-focus", "document");
    case "quote":
      return of("document_focus", "center-focus", "document");
    case "image":
      return of("document_focus", "document-focus", "photo");
    case "chrono":
    case "timeline":
      return of("timeline_build", "horizontal-flow", "historical");
    case "relation": {
      const spread = (key: "x" | "y") => Math.max(...v.nodes.map((n) => n[key])) - Math.min(...v.nodes.map((n) => n[key]));
      return of("progressive_diagram", spread("x") > spread("y") * 1.6 ? "horizontal-flow" : "center-focus", "conceptual");
    }
    case "units":
      return of("progressive_diagram", "split-left-right", "conceptual");
    case "diagram":
      return of("progressive_diagram", "horizontal-flow", "conceptual");
    case "title":
    case "keyword":
      return of("quiet_title", "center-focus", "text");
    case "illustration":
      return of("quiet_title", "center-focus", "conceptual");
  }
}

/** 文章を読ませる画面。続けて使わない */
export const isTextVisual = (v: AnyVisual) => v.type === "title" || v.type === "keyword" || v.type === "quote";
