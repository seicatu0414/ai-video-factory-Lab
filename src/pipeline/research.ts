import { existsSync, renameSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import { writeAtomic, writeJson } from "../core/fsx";
import { projectPaths } from "../core/paths";
import { loadSources, saveSources, writeResearchMarkdown } from "../domain/project";
import { DossierSchema, type Source } from "../domain/schema";
import { dossierPrompt, sourcesContext, systemPrompt } from "../prompts";
import type { LLMProvider } from "../providers/llm";
import { fetchPage, type ResearchProvider } from "../providers/research";

export interface ResearchDeps {
  llm: LLMProvider;
  research: ResearchProvider;
}

export async function runResearch(
  config: Config,
  deps: ResearchDeps,
  args: { slug: string; term: string; termEn?: string; urls: string[]; force?: boolean; log?: (m: string) => void },
): Promise<void> {
  const log = args.log ?? (() => {});
  const p = projectPaths(args.slug);
  const sources = loadSources(args.slug);
  const addSource = (fetched: Awaited<ReturnType<typeof fetchPage>>) => {
    const existing = sources.find((s) => s.url === fetched.source.url);
    const id = existing?.id ?? `S${Math.max(0, ...sources.map((s) => Number(s.id.slice(1)) || 0)) + 1}`;
    const textFile = `sources/${id}.txt`;
    writeAtomic(path.join(p.root, textFile), fetched.text);
    const source: Source = { ...fetched.source, id, textFile };
    if (existing) Object.assign(existing, source);
    else sources.push(source);
  };

  let changed = false;
  if (sources.length === 0 || args.force) {
    log(`  資料を取得中 (${deps.research.name})...`);
    for (const f of await deps.research.search(args)) addSource(f);
    changed = true;
  } else {
    // 追加指定されたURLのうち未取得のものだけ取りに行く
    for (const url of args.urls.filter((u) => !sources.some((s) => s.url === u))) {
      addSource(await fetchPage(url, config.channel.userAgent, config.research.maxSourceChars));
      changed = true;
    }
  }
  if (sources.length === 0) throw new Error(`「${args.term}」の資料が見つかりません。--url で出典を指定してください。`);
  if (changed) saveSources(args.slug, sources);
  log(`  出典 ${sources.length} 件`);

  if (args.force && existsSync(p.dossier)) renameSync(p.dossier, path.join(p.root, "dossier.previous.json"));
  if (!existsSync(p.dossier)) {
    const dossier = await deps.llm.complete({
      slug: args.slug,
      task: "dossier",
      fresh: args.force,
      system: systemPrompt(),
      context: sourcesContext(args.slug, sources),
      prompt: dossierPrompt(args.term, args.termEn),
      schema: DossierSchema,
    });
    writeJson(p.dossier, dossier);
  } else if (changed) {
    log("  注意: 出典を追加しました。調査資料に反映するには research --force を実行してください。");
  }
  writeResearchMarkdown(args.slug);
}
