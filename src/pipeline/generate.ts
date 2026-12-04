import { cpSync, existsSync, readdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import { writeCostReport, ApprovalError, BudgetError } from "../core/cost";
import { getProject, setStatus, type Status } from "../core/db";
import { ensureDir } from "../core/fsx";
import { dataRoot, projectPaths, ROOT } from "../core/paths";
import { loadVariants, writeResearchMarkdown, writeScriptMarkdown } from "../domain/project";
import { AwaitingInput, createLLM } from "../providers/llm";
import { createResearch } from "../providers/research";
import { createTTS } from "../providers/tts";
import { contentHash, runQa, type QaReport } from "../quality/qa";
import { collectAssets } from "./assets";
import { synthesizeVariant } from "./audio";
import { writeMetadata } from "./metadata";
import { Renderer } from "./render";
import { runResearch } from "./research";
import { runFactcheck, runScript } from "./script";

export interface RunOptions {
  slug: string;
  term: string;
  termEn?: string;
  urls: string[];
  approved: boolean;
  /** 対象を限定: long / short-01 / shorts */
  variant?: string;
  offline?: boolean;
  allowUnverified?: boolean;
  log: (m: string) => void;
}

/** 同じ用語を二重に実行しないための排他。終了済みプロセスのロックは引き継ぐ。 */
export async function withLock<T>(slug: string, task: () => Promise<T>): Promise<T> {
  const file = path.join(ensureDir(path.join(dataRoot(), "locks")), `${slug}.lock`);
  try {
    writeFileSync(file, String(process.pid), { flag: "wx" });
  } catch {
    const pid = Number(readFileSync(file, "utf8"));
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = pid !== process.pid;
    } catch {
      alive = false;
    }
    if (alive) throw new Error(`「${slug}」は別のプロセス(PID ${pid})が実行中です。`);
    writeFileSync(file, String(process.pid));
  }
  try {
    return await task();
  } finally {
    rmSync(file, { force: true });
  }
}

/**
 * 工程を実行し、状態を記録する。失敗した工程名を残すので、再実行すると
 * キャッシュ済みの成果物を使ってその工程から再開できる。
 */
export async function stage<T>(
  slug: string,
  name: string,
  running: Status | undefined,
  done: Status | undefined,
  task: () => Promise<T> | T,
): Promise<T> {
  if (running) setStatus(slug, running);
  try {
    const result = await task();
    if (done) setStatus(slug, done);
    return result;
  } catch (error) {
    const waiting = error instanceof AwaitingInput || error instanceof ApprovalError || error instanceof BudgetError;
    if (!waiting) setStatus(slug, "Failed", { failedStage: name, error: (error as Error).message.slice(0, 800) });
    throw error;
  }
}

/** samples/<slug>/ の調査資料と台本を読み込む。既にある成果物は上書きしない。 */
export function importSample(slug: string, from: string, force = false): void {
  const source = path.resolve(ROOT, from);
  if (!existsSync(path.join(source, "dossier.json"))) throw new Error(`サンプルがありません: ${source}`);
  const target = ensureDir(projectPaths(slug).root);
  for (const entry of readdirSync(source)) {
    cpSync(path.join(source, entry), path.join(target, entry), { recursive: true, force, errorOnExist: false });
  }
  writeResearchMarkdown(slug);
  writeScriptMarkdown(slug);
}

export async function generate(config: Config, options: RunOptions): Promise<QaReport> {
  const { slug, log } = options;
  const before = getProject(slug)!;
  const llm = createLLM(config, options.approved);

  log("[1/8] 調査");
  await stage(slug, "research", "Researching", undefined, () =>
    runResearch(config, { llm, research: createResearch(config, options.approved) }, options),
  );
  log("[2/8] 台本");
  await stage(slug, "script", undefined, "ScriptReady", () => runScript(config, llm, { slug, log }));
  const variants = loadVariants(slug, options.variant);

  log("[3/8] 事実確認");
  await stage(slug, "factcheck", undefined, undefined, () => {
    const findings = runFactcheck(config, slug);
    const errors = findings.filter((f) => f.level === "error");
    log(`  エラー ${errors.length} / 注意 ${findings.filter((f) => f.level === "warn").length}`);
    if (errors.length && !options.allowUnverified) {
      throw new Error(
        `事実確認でエラーがあります。${projectPaths(slug).factcheck} を確認して台本を直してください。\n` +
          errors.slice(0, 8).map((e) => `  - [${e.where}] ${e.message}`).join("\n"),
      );
    }
  });

  log("[4/8] 音声");
  const tts = createTTS(config);
  await stage(slug, "audio", undefined, "AudioReady", async () => {
    for (const v of variants) await synthesizeVariant(config, tts, slug, v, { log });
  });

  log("[5/8] 素材");
  await stage(slug, "assets", undefined, "AssetsReady", () =>
    collectAssets(config, slug, loadVariants(slug), { offline: options.offline, log }),
  );

  log("[6/8] 動画とサムネイル");
  const renderer = new Renderer(config, slug, log);
  await stage(slug, "render", "Rendering", undefined, async () => {
    for (const v of variants) await renderer.renderVariant(v);
    const main = loadVariants(slug).find((v) => v.name === "long") ?? variants[0];
    await renderer.renderThumbnail(main);
  });

  log("[7/8] メタデータ");
  await stage(slug, "metadata", undefined, undefined, () => {
    writeMetadata(config, slug, loadVariants(slug));
    writeCostReport(config, slug);
  });

  log("[8/8] 品質チェック");
  const report = await stage(slug, "qa", undefined, undefined, () =>
    runQa(config, slug, variants, { renderer, log }),
  );
  finishReview(slug, before.status, before.approved_hash);
  return report;
}

/** 内容が承認時と同じなら承認状態を保ち、変わっていれば確認待ちに戻す。 */
export function finishReview(slug: string, previous: Status, approvedHash: string | null): void {
  const unchanged = approvedHash && contentHash(slug, loadVariants(slug)) === approvedHash;
  if (unchanged && (previous === "Approved" || previous === "Published")) {
    setStatus(slug, previous, { approvedHash });
  } else setStatus(slug, "Review");
}
