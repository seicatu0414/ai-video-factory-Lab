import { copyFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Config } from "../core/config";
import { ensureDir, hashOf, readJson, writeAtomic } from "../core/fsx";
import { outputRoot, projectPaths } from "../core/paths";
import {
  listVariantNames,
  loadDossier,
  loadSources,
  loadVariants,
  saveScript,
  writeScriptMarkdown,
  type Variant,
} from "../domain/project";
import { SceneSchema, ScriptSchema, ShortsSchema, type Script } from "../domain/schema";
import { longPrompt, revisionPrompt, scenePrompt, shortsPrompt, sourcesContext, systemPrompt } from "../prompts";
import { archiveResponse, type LLMProvider, type LLMRequest } from "../providers/llm";
import { checkDossier, checkScript, findingsMarkdown, type Finding } from "../quality/factcheck";
import { checkDesign } from "../quality/visuals";

/** 生成AIには sample フラグを書かせない */
const LlmScript = ScriptSchema.omit({ sample: true });
const LlmShorts = z.object({ shorts: z.array(LlmScript).min(2).max(3) });

function pastShapes(slug: string): string[] {
  if (!existsSync(outputRoot())) return [];
  return readdirSync(outputRoot())
    .filter((d) => d !== slug)
    .map((d) => path.join(outputRoot(), d, "scripts", "long.json"))
    .filter((f) => existsSync(f))
    .map((f) => readJson<Script>(f).storyShape)
    .slice(-12);
}

/** 上書きする前に古い台本を退避する。人の修正を失わないため。 */
function backup(slug: string, name: string): void {
  const file = path.join(projectPaths(slug).scripts, `${name}.json`);
  if (!existsSync(file)) return;
  const dir = ensureDir(path.join(projectPaths(slug).scripts, "history"));
  copyFileSync(file, path.join(dir, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`));
}

export async function runScript(
  config: Config,
  llm: LLMProvider,
  args: { slug: string; force?: boolean; only?: "long" | "shorts"; log?: (m: string) => void },
): Promise<void> {
  const log = args.log ?? (() => {});
  const { slug } = args;
  const dossier = loadDossier(slug);
  const base = { slug, system: systemPrompt(), context: sourcesContext(slug, loadSources(slug)) };

  /** 生成し、機械チェックでエラーがあれば一度だけ直させる。 */
  async function generate<T>(
    request: LLMRequest<T>,
    scripts: (value: T) => { name: string; script: Script }[],
  ): Promise<T> {
    const first = await llm.complete(request);
    const errors = scripts(first).flatMap((v) =>
      checkScript(config, { ...v, scriptFile: "" }, dossier).filter((f) => f.level === "error"),
    );
    if (errors.length === 0 || !llm.paid) return first;
    log(`  機械チェックのエラー ${errors.length} 件を修正依頼します`);
    return llm.complete({
      ...request,
      task: `${request.task}-revision`,
      prompt: revisionPrompt(request.prompt, first, errors.map((e) => `[${e.where}] ${e.message}`)),
    });
  }

  // 作り直しは「古い台本を退避して消してから作る」。途中で止まっても再実行で続きから作れる
  if (args.force) {
    // 途中で止まっても前回の応答を拾わないよう、対象の応答を最初にまとめて退避する
    if (args.only !== "shorts") archiveResponse(slug, "long-script");
    if (args.only !== "long") archiveResponse(slug, "shorts");
    for (const name of listVariantNames(slug)) {
      const group = name === "long" ? "long" : "shorts";
      if (args.only && args.only !== group) continue;
      if (name === "long" && !dossier.sufficiency.longViable) continue;
      backup(slug, name);
      rmSync(path.join(projectPaths(slug).scripts, `${name}.json`));
    }
  }

  const wantLong = args.only !== "shorts" && !listVariantNames(slug).includes("long");
  if (wantLong) {
    if (!dossier.sufficiency.longViable) {
      log(`  長尺は制作不可と判定されています: ${dossier.sufficiency.reason}`);
      log("  出典を追加して research --force を実行するか、Shortsのみ制作してください。");
    } else {
      log("  長尺台本を作成中...");
      const long = await generate(
        { ...base, fresh: args.force, task: "long-script", prompt: longPrompt(config, dossier, pastShapes(slug)), schema: LlmScript },
        (script) => [{ name: "long", script }],
      );
      backup(slug, "long");
      saveScript(slug, "long", { ...long, kind: "long", term: dossier.term });
    }
  }

  const hasShorts = listVariantNames(slug).some((n) => n.startsWith("short-"));
  if (args.only !== "long" && !hasShorts) {
    log("  Shorts台本を作成中...");
    const longScript = listVariantNames(slug).includes("long") ? loadVariants(slug, "long")[0].script : undefined;
    const result = await generate(
      { ...base, fresh: args.force, task: "shorts", prompt: shortsPrompt(config, dossier, longScript), schema: LlmShorts },
      (r) => r.shorts.map((script, i) => ({ name: `short-0${i + 1}`, script })),
    );
    const { shorts } = ShortsSchema.parse(result);
    shorts.forEach((script, i) => saveScript(slug, `short-0${i + 1}`, { ...script, kind: "short", term: dossier.term }));
  }
  if (listVariantNames(slug).length) writeScriptMarkdown(slug);
}

export async function rewriteScene(
  llm: LLMProvider,
  args: { slug: string; variant: Variant; sceneId: string; instruction: string },
): Promise<void> {
  const { slug, variant, sceneId } = args;
  const index = variant.script.scenes.findIndex((s) => s.id === sceneId);
  const scene = await llm.complete({
    slug,
    // 指示が違えば別の依頼として扱う
    task: `scene-${variant.name}-${sceneId}-${hashOf(args.instruction).slice(0, 8)}`,
    system: systemPrompt(),
    context: sourcesContext(slug, loadSources(slug)),
    prompt: scenePrompt(loadDossier(slug), variant.script, sceneId, args.instruction),
    schema: SceneSchema,
  });
  const scenes = [...variant.script.scenes];
  scenes[index] = { ...scene, id: sceneId };
  backup(slug, variant.name);
  saveScript(slug, variant.name, { ...variant.script, scenes });
  writeScriptMarkdown(slug);
}

export function runFactcheck(config: Config, slug: string): Finding[] {
  const p = projectPaths(slug);
  const dossier = loadDossier(slug);
  const sources = loadSources(slug);
  const findings = [
    ...checkDossier(dossier, sources, p.root),
    ...loadVariants(slug).flatMap((v) => [...checkScript(config, v, dossier), ...checkDesign(v, dossier, sources, p.root)]),
  ];
  writeAtomic(p.factcheck, findingsMarkdown(`事実確認レポート: ${dossier.term}`, findings));
  return findings;
}
