import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { hashOf, readJson, writeAtomic, writeJson } from "../core/fsx";
import { projectPaths, ROOT } from "../core/paths";
import { findByTerm } from "../core/db";
import { autoMetaphorBeats } from "../pipeline/director";
import { VisualDesignSchema, type VisualDesign } from "./beats";
import { DossierSchema, ScriptSchema, SourceSchema, type Dossier, type Script, type Source } from "./schema";

export interface Topic {
  term: string;
  slug: string;
  termEn: string;
  field: string;
  scores: { weirdName: number; story: number; evergreen: number; surprise: number };
  note?: string;
}

export function seedTopics(): Topic[] {
  return readJson<{ topics: Topic[] }>(path.join(ROOT, "config", "topics.seed.json")).topics;
}

/** 用語から出力フォルダ名を決める。英名が分かればそれを、無ければハッシュを使う。 */
export function slugFor(term: string, explicit?: string, termEn?: string): string {
  if (explicit) {
    if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(explicit)) {
      throw new Error(`--slug は英小文字・数字・ハイフンで指定してください: ${explicit}`);
    }
    return explicit;
  }
  const known = findByTerm(term)?.slug ?? seedTopics().find((t) => t.term === term)?.slug;
  if (known) return known;
  const ascii = (termEn ?? term)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return ascii.length >= 3 ? ascii : `term-${hashOf(term).slice(0, 10)}`;
}

export interface Variant {
  /** "long" | "short-01" ... */
  name: string;
  script: Script;
  scriptFile: string;
  /** scripts/<name>.beats.json の映像設計。無ければシーンごとの visual を使う */
  beats?: VisualDesign["scenes"];
  beatsFile?: string;
  notAdopted?: VisualDesign["notAdopted"];
}

export function listVariantNames(slug: string): string[] {
  const dir = projectPaths(slug).scripts;
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => /^(long|short-\d{2})\.json$/.exec(f)?.[1])
    .filter((n): n is string => Boolean(n))
    .sort();
}

export function loadVariants(slug: string, only?: string): Variant[] {
  const names = listVariantNames(slug);
  if (names.length === 0) throw new Error(`台本がありません。先に script を実行してください (${slug})`);
  const selected = only ? names.filter((n) => n === only || (only === "shorts" && n.startsWith("short-"))) : names;
  if (selected.length === 0) throw new Error(`variant "${only}" がありません。存在するもの: ${names.join(", ")}`);
  return selected.map((name) => {
    const scriptFile = path.join(projectPaths(slug).scripts, `${name}.json`);
    const parsed = ScriptSchema.safeParse(readJson(scriptFile));
    if (!parsed.success) throw new Error(`台本の形式が不正です: ${scriptFile}\n${parsed.error.message}`);
    const ids = parsed.data.scenes.map((s) => s.id);
    if (new Set(ids).size !== ids.length) throw new Error(`シーンIDが重複しています: ${scriptFile}`);
    const beatsFile = path.join(projectPaths(slug).scripts, `${name}.beats.json`);
    let design: VisualDesign | undefined;
    if (existsSync(beatsFile)) {
      const result = VisualDesignSchema.safeParse(readJson(beatsFile));
      if (!result.success) throw new Error(`映像設計の形式が不正です: ${beatsFile}\n${result.error.message}`);
      design = result.data;
    }
    // 長尺は、設計していないシーンの比喩を自動で演出にする
    const auto = parsed.data.kind === "long" ? autoMetaphorBeats(parsed.data, design?.scenes) : {};
    const beats = { ...auto, ...design?.scenes };
    return {
      name,
      script: parsed.data,
      scriptFile,
      ...(Object.keys(beats).length ? { beats } : {}),
      ...(design ? { beatsFile, notAdopted: design.notAdopted } : {}),
    };
  });
}

export function saveScript(slug: string, name: string, script: Script): void {
  writeJson(path.join(projectPaths(slug).scripts, `${name}.json`), script);
}

export function loadDossier(slug: string): Dossier {
  const file = projectPaths(slug).dossier;
  if (!existsSync(file)) throw new Error(`調査結果がありません。先に research を実行してください (${slug})`);
  return DossierSchema.parse(readJson(file));
}

export function loadSources(slug: string): Source[] {
  const file = projectPaths(slug).sources;
  if (!existsSync(file)) return [];
  return readJson<{ sources: unknown[] }>(file).sources.map((s) => SourceSchema.parse(s));
}

export function saveSources(slug: string, sources: Source[]): void {
  writeJson(projectPaths(slug).sources, { sources });
}

const STATUS_LABEL = {
  fact: "史実",
  disputed: "諸説あり",
  folk: "俗説・伝承",
  interpretation: "解釈",
  unverified: "未確認",
} as const;

export function writeResearchMarkdown(slug: string): void {
  const p = projectPaths(slug);
  const d = loadDossier(slug);
  const sources = loadSources(slug);
  const lines = [
    `# 調査資料: ${d.term} (${d.termEn})`,
    "",
    d.summary,
    "",
    "## 主張と根拠",
    "",
    ...d.claims.flatMap((c) => [
      `### ${c.id} [${STATUS_LABEL[c.status]} / ${c.importance === "key" ? "重要" : "補足"}]`,
      "",
      c.text,
      "",
      ...c.evidence.map((e) => `- 出典 ${e.sourceId}: 「${e.quote}」`),
      "",
    ]),
    "## 物語の切り口",
    "",
    ...d.storyAngles.map((s) => `- ${s}`),
    "",
    "## 未解決の点",
    "",
    ...(d.openQuestions.length ? d.openQuestions.map((s) => `- ${s}`) : ["- なし"]),
    "",
    "## 長尺にできるか",
    "",
    `- 判定: ${d.sufficiency.longViable ? "可" : "不可"} (想定 ${d.sufficiency.estimatedMinutes} 分)`,
    `- 理由: ${d.sufficiency.reason}`,
    "",
    "## 出典一覧",
    "",
    ...sources.map(
      (s) => `- **${s.id}** [${s.kind}] [${s.title}](${s.url}) — ${s.publisher} (取得 ${s.accessedAt.slice(0, 10)})`,
    ),
    "",
  ];
  writeAtomic(p.researchMd, lines.join("\n"));
  // 主張と出典の対応
  writeJson(path.join(p.root, "claims.json"), {
    claims: d.claims.map((c) => ({ ...c, sources: c.evidence.map((e) => sources.find((s) => s.id === e.sourceId)?.url) })),
  });
}

export function writeScriptMarkdown(slug: string): void {
  const p = projectPaths(slug);
  const sources = loadSources(slug);
  const claims = existsSync(p.dossier) ? loadDossier(slug).claims : [];
  for (const v of loadVariants(slug)) {
    const used = new Set(v.script.scenes.flatMap((s) => s.narration.flatMap((n) => n.claimIds)));
    const lines = [
      `# ${v.script.title}`,
      "",
      `> 自動生成ビュー。編集は scripts/${v.name}.json に対して行う。`,
      "",
      `- 用語: ${v.script.term}`,
      `- 構成: ${v.script.storyShape}`,
      `- タイトル候補: ${v.script.titleCandidates.join(" / ")}`,
      "",
      ...v.script.scenes.flatMap((scene, i) => [
        `## ${i + 1}. ${scene.heading ?? scene.id}`,
        "",
        `画面: ${v.beats?.[scene.id]?.map((b) => `${b.visual.type}(文${b.from + 1}〜)`).join(" → ") ?? scene.visual.type}`,
        "",
        ...scene.narration.map((n) => `${n.text}${n.claimIds.map((id) => `[^${id}]`).join("")}`),
        "",
      ]),
      ...claims
        .filter((c) => used.has(c.id))
        .map((c) => {
          const refs = c.evidence
            .map((e) => sources.find((s) => s.id === e.sourceId))
            .filter((s): s is Source => Boolean(s))
            .map((s) => `[${s.title}](${s.url})`);
          return `[^${c.id}]: (${STATUS_LABEL[c.status]}) ${c.text} — ${[...new Set(refs)].join(", ") || "出典なし"}`;
        }),
      "",
    ];
    const target = v.name === "long" ? p.longMd : path.join(p.shortsDir, `${v.name}.md`);
    writeAtomic(target, lines.join("\n"));
  }
}
