import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadConfig, type Config } from "./core/config";
import { ApprovalError, BudgetError, roughTokens, writeCostReport } from "./core/cost";
import { apiCalls, closeDb, ensureProject, findByTerm, getProject, listProjects, setStatus, spentUsd } from "./core/db";
import { readJsonIfExists, writeAtomic, writeJson } from "./core/fsx";
import { outputRoot, projectPaths, ROOT } from "./core/paths";
import { listVariantNames, loadDossier, loadSources, loadVariants, seedTopics, slugFor } from "./domain/project";
import { collectAssets, sceneKey } from "./pipeline/assets";
import { audioDir, pronunciationDictionary, spokenText, synthesizeVariant } from "./pipeline/audio";
import { ffBinary, run } from "./pipeline/ffmpeg";
import { finishReview, generate, importSample, stage, withLock } from "./pipeline/generate";
import { writeMetadata, type VideoMetadata } from "./pipeline/metadata";
import { Renderer } from "./pipeline/render";
import { recordThumbnailResult } from "./pipeline/thumbnails";
import { runResearch } from "./pipeline/research";
import { rewriteScene, runFactcheck, runScript } from "./pipeline/script";
import { collectTopics, DEFAULT_CATEGORIES, listTopics } from "./pipeline/topics";
import { AwaitingInput, createLLM } from "./providers/llm";
import { ClaudeWebResearch, createResearch } from "./providers/research";
import { createTTS, VoicevoxTTS } from "./providers/tts";
import { contentHash, runQa, type QaReport } from "./quality/qa";
import { runReview } from "./quality/review";
import { runBenchmark } from "./gpu/benchmark";
import { detect } from "./gpu/detect";
import { modeLabel, modeOf } from "./gpu/mode";

const HELP = `使い方: npm run <command> -- [options]

コマンド
  topics      題材の候補一覧 (--collect で自動収集)
  research    出典の取得と調査資料の作成
  script      長尺とShortsの台本作成 (--only long|shorts)
  factcheck   引用の実在・主張の紐づけ・文体の確認
  audio       ナレーション生成
  assets      画像素材の取得とライセンス記録
  render      動画・サムネイル・メタデータの出力
  generate    調査から品質チェックまで一括実行(中断後は再実行で再開)
  regenerate  特定シーンの作り直し (--scene N)
  thumbnail   サムネイルのA/B 2案と比較シートだけを作る
  thumbnail-result  YouTubeで確認したA/Bの結果を記録 (--winner A|B|inconclusive --metric <指標>)
  qa          品質チェックとコンタクトシート
  review      作り直し前後の比較画像・比較クリップ (--before slug)。両方で qa が必要
  benchmark   CPUとGPUの処理を同じ入力で比べ、このPCの処理方式を決める(完成済みの長尺が必要)
  approve     人間の承認を記録 (--yes)。--published で公開済みを記録
  upload      YouTube投稿内容の確認(ドライランのみ)
  cost        API利用量と推定費用
  status      制作状態の一覧
  voices      話者の試聴ファイルを作成
  doctor      環境の確認

主なオプション
  --term <用語>          対象の用語(generate は複数指定可)
  --queue <file>         用語を1行ずつ書いたファイル(generate)
  --slug <name>          出力フォルダ名     --term-en <name>  英語名
  --url <URL>            追加する出典(複数可)
  --sample               samples/ の調査資料と台本を使う
  --variant <name>       long / shorts / short-01
  --scene <番号|ID>      対象シーン         --only <工程>  audio,image,render,script
  --instruction <文>     シーン書き直しの指示 (--only script)
  --llm manual|anthropic   --research wikipedia|claude-web   --model <id>
  --tts voicevox|mock      --offline(素材を取得しない)
  --force                作り直す            --dry-run  実行せず計画と概算費用を表示
  --approve-paid         有料APIの実行を承認する
  --allow-unverified     事実確認エラーがあっても制作を続ける(公開不可)
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    term: { type: "string", multiple: true },
    queue: { type: "string" },
    slug: { type: "string" },
    "term-en": { type: "string" },
    url: { type: "string", multiple: true },
    sample: { type: "boolean" },
    variant: { type: "string" },
    scene: { type: "string", multiple: true },
    only: { type: "string" },
    instruction: { type: "string" },
    llm: { type: "string" },
    research: { type: "string" },
    model: { type: "string" },
    tts: { type: "string" },
    offline: { type: "boolean" },
    force: { type: "boolean" },
    "dry-run": { type: "boolean" },
    "approve-paid": { type: "boolean" },
    "allow-unverified": { type: "boolean" },
    collect: { type: "boolean" },
    category: { type: "string", multiple: true },
    field: { type: "string" },
    yes: { type: "boolean" },
    published: { type: "boolean" },
    note: { type: "string" },
    "publish-at": { type: "string" },
    before: { type: "string" },
    winner: { type: "string" },
    metric: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});

const log = (m: string) => console.log(m);

function configFromArgs(): Config {
  const overrides: Record<string, Record<string, unknown>> = {};
  const set = (section: string, key: string, value: unknown) => {
    if (value !== undefined) (overrides[section] ??= {})[key] = value;
  };
  set("llm", "provider", values.llm);
  set("llm", "model", values.model);
  set("research", "provider", values.research);
  set("tts", "provider", values.tts);
  return loadConfig(overrides);
}

interface Target {
  slug: string;
  term: string;
  termEn?: string;
}

function targetFor(term: string): Target {
  const slug = slugFor(term, values.slug, values["term-en"]);
  const termEn = values["term-en"] ?? seedTopics().find((t) => t.slug === slug)?.termEn;
  return { slug, term, termEn };
}

function terms(): string[] {
  const list = [...(values.term ?? [])];
  if (values.queue) {
    list.push(
      ...readFileSync(path.resolve(values.queue), "utf8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#")),
    );
  }
  if (list.length === 0 && values.slug) {
    const project = getProject(values.slug);
    if (project) list.push(project.term);
  }
  if (list.length === 0) throw new Error("--term <用語> を指定してください。");
  return list;
}

function single(): Target {
  const list = terms();
  if (list.length > 1) throw new Error("このコマンドは用語を1つだけ指定してください。");
  return targetFor(list[0]);
}

function sampleDir(slug: string): void {
  if (!values.sample) return;
  importSample(slug, path.join("samples", slug), values.force);
  log(`  サンプルを読み込みました: samples/${slug}`);
}

function sceneIds(slug: string, variant: string): string[] {
  const [v] = loadVariants(slug, variant);
  return (values.scene ?? []).map((s) => {
    const byNumber = /^\d+$/.test(s) ? v.script.scenes[Number(s) - 1] : undefined;
    const scene = byNumber ?? v.script.scenes.find((x) => x.id === s);
    if (!scene) throw new Error(`シーン ${s} がありません (${variant} は ${v.script.scenes.length} シーン)`);
    return scene.id;
  });
}

function printReport(slug: string, report: QaReport): void {
  log(`\n品質チェック: エラー ${report.errors} / 注意 ${report.warnings}`);
  for (const f of report.findings.filter((x) => x.level !== "info").slice(0, 15)) {
    log(`  ${f.level === "error" ? "×" : "!"} [${f.where}] ${f.message}`);
  }
  log(`出力先: ${projectPaths(slug).root}`);
  log(`確認手順: ${projectPaths(slug).qaMd} を読み、動画を視聴してから approve を実行してください。`);
}

function dryRun(config: Config, target: Target): void {
  const p = projectPaths(target.slug);
  log(`ドライラン: ${target.term} (${target.slug}) ※何も実行・変更しません`);
  const hasSources = existsSync(p.sources);
  const hasDossier = existsSync(p.dossier) || Boolean(values.sample);
  const names = listVariantNames(target.slug);
  const calls: { task: string; input: number }[] = [];
  const context = hasSources
    ? loadSources(target.slug).reduce(
        (a, s) => a + (s.textFile ? roughTokens(readFileSync(path.join(p.root, s.textFile), "utf8")) : 0),
        0,
      )
    : 3 * config.research.maxSourceChars;
  if (!hasDossier) calls.push({ task: "調査資料", input: context + 6000 });
  if (!names.includes("long") && !values.sample) calls.push({ task: "長尺台本", input: context + 14000 });
  if (!names.some((n) => n.startsWith("short-")) && !values.sample) calls.push({ task: "Shorts台本", input: context + 18000 });

  log(`  調査: ${hasSources || values.sample ? "取得済みを再利用" : config.research.provider}`);
  let usd = 0;
  if (!hasSources && !values.sample && config.research.provider === "claude-web") {
    const search = new ClaudeWebResearch(config, false).worstCaseUsd();
    usd += search;
    log(`    Claude Web検索 最大 $${search.toFixed(3)}`);
  }
  log(`  LLM (${config.llm.provider}): ${calls.length ? "" : "呼び出しなし"}`);
  const price = config.pricing.models[config.llm.model];
  for (const c of calls) {
    const worst =
      config.llm.provider === "anthropic" && price
        ? (c.input * price.cacheWrite + config.llm.maxOutputTokens * price.output) / 1e6
        : 0;
    usd += worst;
    // 機械チェックで直しが入ると台本の呼び出しは最大2回になる
    if (c.task !== "調査資料") usd += worst;
    log(`    ${c.task}: 入力 約${c.input}トークン, 最大 $${worst.toFixed(3)}${c.task !== "調査資料" ? " ×最大2回" : ""}`);
  }
  if (names.length) {
    const dictionary = pronunciationDictionary();
    for (const v of loadVariants(target.slug, values.variant)) {
      const chars = v.script.scenes.flatMap((s) => s.narration).reduce((a, n) => a + spokenText(n, dictionary).length, 0);
      log(`  音声・描画 ${v.name}: ${v.script.scenes.length}シーン, 約${Math.round((chars / config.quality.charsPerMinute) * 60)}秒 (ローカル実行, 費用なし)`);
    }
  }
  log(`  推定費用の上限: $${usd.toFixed(3)} (単価は ${config.pricing.asOf} 時点)`);
  log(`  予算: 1セット $${config.budget.perSetUsd} (使用済み $${spentUsd({ slug: target.slug }).toFixed(3)}) / 月 $${config.budget.monthlyUsd}`);
  if (usd > config.budget.perSetUsd) log("  ※最大見積りが予算を超えます。実行中に停止する可能性があります。");
  if (usd > 0) log("  実行するには --approve-paid が必要です。");
}

const commands: Record<string, () => Promise<void>> = {
  async topics() {
    const config = configFromArgs();
    if (values.collect) {
      const added = await collectTopics(config, values.category ?? DEFAULT_CATEGORIES);
      log(`候補を ${added} 件追加しました。`);
    }
    const rows = listTopics().filter((t) => !values.field || t.field.includes(values.field));
    log("点数  状態        分野                   用語 (slug)");
    for (const t of rows.slice(0, 60)) {
      log(`${String(t.total).padStart(3)}   ${t.status.padEnd(11)} ${t.field.padEnd(22)} ${t.term} (${t.slug})${t.source === "collected" ? " *自動収集" : ""}`);
    }
    log(`\n${rows.length}件。題材を選び: npm run generate -- --term "用語"`);
    writeAtomic(
      path.join(outputRoot(), "topics.md"),
      ["# 題材の候補", "", "| 点数 | 状態 | 分野 | 用語 | 英語名 |", "|---|---|---|---|---|", ...rows.map((t) => `| ${t.total} | ${t.status} | ${t.field} | ${t.term} | ${t.termEn} |`), ""].join("\n"),
    );
  },

  async research() {
    const config = configFromArgs();
    const t = single();
    if (values["dry-run"]) return dryRun(config, t);
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      sampleDir(t.slug);
      const approved = Boolean(values["approve-paid"]);
      await stage(t.slug, "research", "Researching", undefined, () =>
        runResearch(
          config,
          { llm: createLLM(config, approved), research: createResearch(config, approved) },
          { ...t, urls: values.url ?? [], force: values.force && !values.sample, log },
        ),
      );
      writeCostReport(config, t.slug);
      log(`調査資料: ${projectPaths(t.slug).researchMd}`);
    });
  },

  async script() {
    const config = configFromArgs();
    const t = single();
    if (values["dry-run"]) return dryRun(config, t);
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      sampleDir(t.slug);
      const llm = createLLM(config, Boolean(values["approve-paid"]));
      const only = values.only as "long" | "shorts" | undefined;
      await stage(t.slug, "script", undefined, "ScriptReady", () =>
        runScript(config, llm, { slug: t.slug, force: values.force && !values.sample, only, log }),
      );
      writeCostReport(config, t.slug);
      log(`台本: ${projectPaths(t.slug).longMd}`);
    });
  },

  async factcheck() {
    const config = configFromArgs();
    const t = single();
    const findings = runFactcheck(config, t.slug);
    for (const f of findings) log(`${f.level.padEnd(5)} [${f.where}] ${f.message}`);
    log(`レポート: ${projectPaths(t.slug).factcheck}`);
    if (findings.some((f) => f.level === "error")) process.exitCode = 1;
  },

  async audio() {
    const config = configFromArgs();
    const t = single();
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      sampleDir(t.slug);
      const tts = createTTS(config);
      await stage(t.slug, "audio", undefined, "AudioReady", async () => {
        for (const v of loadVariants(t.slug, values.variant)) {
          await synthesizeVariant(config, tts, t.slug, v, { force: values.force, log });
        }
      });
    });
  },

  async assets() {
    const config = configFromArgs();
    const t = single();
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      sampleDir(t.slug);
      await stage(t.slug, "assets", undefined, "AssetsReady", () =>
        collectAssets(config, t.slug, loadVariants(t.slug), { force: values.force, offline: values.offline, log }),
      );
    });
  },

  async render() {
    const config = configFromArgs();
    const t = single();
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      sampleDir(t.slug);
      const renderer = new Renderer(config, t.slug, log);
      const before = getProject(t.slug)!;
      await stage(t.slug, "render", "Rendering", undefined, async () => {
        const variants = loadVariants(t.slug, values.variant);
        for (const v of variants) await renderer.renderVariant(v, { force: values.force });
        const all = loadVariants(t.slug);
        await renderer.renderThumbnail(all.find((v) => v.name === "long") ?? all[0], { force: values.force });
        writeMetadata(config, t.slug, all);
      });
      finishReview(t.slug, before.status, before.approved_hash);
    });
  },

  async generate() {
    const config = configFromArgs();
    const list = terms();
    if (list.length > 1 && values.slug) throw new Error("複数の用語を指定する場合、--slug は使えません。");
    const results: string[] = [];
    for (const term of list) {
      try {
        const t = targetFor(term);
        if (values["dry-run"]) {
          dryRun(config, t);
          continue;
        }
        log(`\n=== ${t.term} (${t.slug}) ===`);
        ensureProject(t.slug, t.term);
        await withLock(t.slug, async () => {
          sampleDir(t.slug);
          const report = await generate(config, {
            ...t,
            urls: values.url ?? [],
            approved: Boolean(values["approve-paid"]),
            variant: values.variant,
            offline: values.offline,
            allowUnverified: values["allow-unverified"],
            log,
          });
          printReport(t.slug, report);
          results.push(`${t.term}: 確認待ち (エラー ${report.errors})`);
        });
      } catch (error) {
        if (list.length === 1) throw error;
        // 複数制作では1件の失敗で全体を止めない
        console.error((error as Error).message);
        results.push(`${term}: ${error instanceof AwaitingInput ? "入力待ち" : "中断"}`);
        process.exitCode = 1;
      }
    }
    if (list.length > 1 && results.length) log(`\n結果\n${results.map((r) => `  ${r}`).join("\n")}`);
  },

  async regenerate() {
    const config = configFromArgs();
    const t = single();
    const project = getProject(t.slug) ?? ensureProject(t.slug, t.term);
    const variantName = values.variant ?? "long";
    const only = (values.only ?? "audio,image,render").split(",").map((s) => s.trim());
    const unknown = only.filter((o) => !["audio", "image", "render", "script"].includes(o));
    if (unknown.length) throw new Error(`--only に指定できるのは audio,image,render,script です: ${unknown.join(",")}`);
    if (!values.scene?.length) throw new Error("--scene <番号またはID> を指定してください。");
    await withLock(t.slug, async () => {
      let ids = sceneIds(t.slug, variantName);
      if (only.includes("script")) {
        if (!values.instruction) throw new Error("--only script には --instruction が必要です。");
        const llm = createLLM(config, Boolean(values["approve-paid"]));
        for (const id of ids) {
          await rewriteScene(llm, { slug: t.slug, variant: loadVariants(t.slug, variantName)[0], sceneId: id, instruction: values.instruction });
        }
        only.push("audio", "render");
      }
      const [variant] = loadVariants(t.slug, variantName);
      if (only.includes("audio")) {
        await stage(t.slug, "audio", undefined, "AudioReady", () =>
          synthesizeVariant(config, createTTS(config), t.slug, variant, { forceScenes: only.includes("script") ? [] : ids, log }),
        );
      }
      if (only.includes("image")) {
        await stage(t.slug, "assets", undefined, "AssetsReady", () =>
          collectAssets(config, t.slug, loadVariants(t.slug), {
            // 他の variant の同名シーンは変えない
            forceScenes: ids.map((id) => sceneKey(variantName, id)),
            offline: values.offline,
            log,
          }),
        );
      }
      await stage(t.slug, "render", "Rendering", undefined, async () => {
        const renderer = new Renderer(config, t.slug, log);
        await renderer.renderVariant(variant, { forceScenes: ids });
        writeMetadata(config, t.slug, loadVariants(t.slug));
      });
      finishReview(t.slug, project.status, project.approved_hash);
      log("作り直しが完了しました。npm run qa で再確認してください。");
    });
  },

  async qa() {
    const config = configFromArgs();
    const t = single();
    const project = getProject(t.slug) ?? ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      const report = await stage(t.slug, "qa", undefined, undefined, () =>
        runQa(config, t.slug, loadVariants(t.slug, values.variant), { log }),
      );
      finishReview(t.slug, project.status, project.approved_hash);
      printReport(t.slug, report);
      if (report.errors) process.exitCode = 1;
    });
  },

  async review() {
    const config = configFromArgs();
    const t = single();
    if (!values.before) throw new Error("比較元を --before <slug> で指定してください。");
    await withLock(t.slug, async () => {
      const report = await runReview(config, t.slug, values.before!, log);
      log(`比較レポート: ${report}`);
    });
  },

  async benchmark() {
    const config = configFromArgs();
    const t = single();
    await withLock(t.slug, async () => {
      const report = await runBenchmark(config, t.slug, { log });
      log(`採用: ${modeLabel(report.adopted.render)} / 音声合成 ${report.adopted.ttsUseGpu ? "GPU" : "CPU"}`);
      log(`理由: ${report.adopted.reason}`);
      log(`記録: ${path.join(projectPaths(t.slug).root, "benchmark-report.json")}`);
    });
  },

  async thumbnail() {
    const config = configFromArgs();
    const t = single();
    ensureProject(t.slug, t.term);
    await withLock(t.slug, async () => {
      const renderer = new Renderer(config, t.slug, log);
      await renderer.renderThumbnail(loadVariants(t.slug, "long")[0], { force: values.force });
      log(`出力: ${projectPaths(t.slug).root}`);
    });
  },

  async "thumbnail-result"() {
    const t = single();
    if (!values.winner) throw new Error("--winner A|B|inconclusive を指定してください。");
    const experiment = recordThumbnailResult(t.slug, { winner: values.winner, metric: values.metric, note: values.note });
    log(`記録しました: ${experiment.experimentId} / ${experiment.status}`);
    log(experiment.nextHypothesis!);
  },

  async approve() {
    const t = single();
    const project = getProject(t.slug);
    if (!project) throw new Error("対象の制作データがありません。");
    const variants = loadVariants(t.slug);
    const hash = contentHash(t.slug, variants);
    if (values.published) {
      if (project.status !== "Approved" || project.approved_hash !== hash) {
        throw new Error("公開済みにできるのは、承認後に内容が変わっていないものだけです。");
      }
      setStatus(t.slug, "Published", { note: values.note, approvedHash: hash });
      return log("公開済みとして記録しました。");
    }
    const report = readJsonIfExists<QaReport>(projectPaths(t.slug).qaJson);
    if (!report || report.contentHash !== hash) {
      throw new Error("現在の内容に対する品質チェックがありません。npm run qa を(全variantで)実行してください。");
    }
    if (report.errors) throw new Error(`品質チェックにエラーが ${report.errors} 件あるため承認できません。`);
    if (variants.some((v) => v.script.sample)) throw new Error("サンプル台本の動画は承認(公開)できません。");
    if (!values.yes) {
      log(`${projectPaths(t.slug).qaMd} の「人が確認する項目」を確認したうえで、--yes を付けて実行してください。`);
      process.exitCode = 1;
      return;
    }
    setStatus(t.slug, "Approved", { note: values.note, approvedHash: hash });
    log("承認を記録しました。");
  },

  async upload() {
    const t = single();
    const project = getProject(t.slug);
    const variants = loadVariants(t.slug);
    if (project?.status !== "Approved" || project.approved_hash !== contentHash(t.slug, variants)) {
      throw new Error("投稿内容を作れるのは、人が承認(approve)し、その後変更していない動画だけです。");
    }
    if (!values["dry-run"]) {
      throw new Error("実際のアップロードは未実装です。--dry-run で投稿内容を書き出し、YouTube Studio から非公開で投稿してください。");
    }
    const publishAt = values["publish-at"];
    if (publishAt && !(Date.parse(publishAt) > Date.now())) throw new Error("--publish-at は未来の ISO 8601 日時で指定してください。");
    const meta = readJsonIfExists<{ videos: VideoMetadata[] }>(projectPaths(t.slug).metadata);
    if (!meta) throw new Error("metadata.json がありません。");
    const file = path.join(projectPaths(t.slug).root, "upload-plan.json");
    writeJson(file, {
      note: "videos.insert のリクエスト本体の案。まだ何も送信していない。",
      requests: meta.videos.map((v) => ({
        file: v.file,
        part: "snippet,status",
        body: {
          snippet: { title: v.title, description: v.description, tags: v.tags, categoryId: v.categoryId, defaultLanguage: v.defaultLanguage },
          status: {
            privacyStatus: "private",
            ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {}),
            selfDeclaredMadeForKids: false,
            containsSyntheticMedia: v.containsSyntheticMedia,
          },
        },
      })),
    });
    log(`投稿内容の案: ${file}`);
  },

  async cost() {
    const config = configFromArgs();
    const slug = values.term?.length || values.slug ? single().slug : undefined;
    const calls = apiCalls(slug);
    const month = new Date().toISOString().slice(0, 7);
    log(`API呼び出し ${calls.length} 回`);
    log(`推定費用: ${slug ? `このセット $${spentUsd({ slug }).toFixed(4)} / 上限 $${config.budget.perSetUsd}` : `累計 $${spentUsd({}).toFixed(4)}`}`);
    log(`今月(${month}): $${spentUsd({ monthPrefix: month }).toFixed(4)} / 上限 $${config.budget.monthlyUsd}`);
    for (const c of calls.slice(-20)) {
      log(`  ${String(c.at).slice(0, 19)} ${c.slug} ${c.operation} ${c.model} in=${c.input_tokens} out=${c.output_tokens} $${Number(c.estimated_usd).toFixed(4)}`);
    }
    if (slug) writeCostReport(config, slug);
  },

  async status() {
    const rows = values.term?.length ? [findByTerm(values.term[0])].filter((x) => x !== undefined) : listProjects();
    if (rows.length === 0) return log("制作データはありません。npm run topics で題材を選んでください。");
    for (const p of rows) {
      log(`${p.status.padEnd(12)} ${p.term} (${p.slug})  更新 ${p.updated_at.slice(0, 19)}`);
      if (p.status === "Failed") log(`    失敗した工程: ${p.failed_stage}\n    ${p.error?.split("\n").join("\n    ")}`);
      if (existsSync(projectPaths(p.slug).dossier) && values.term?.length) {
        log(`    variant: ${listVariantNames(p.slug).join(", ") || "なし"} / 主張 ${loadDossier(p.slug).claims.length} 件`);
        for (const v of listVariantNames(p.slug)) {
          log(`    ${v}: 音声 ${existsSync(path.join(audioDir(p.slug, v), "manifest.json")) ? "済" : "未"} / 動画 ${existsSync(path.join(projectPaths(p.slug).root, `${v}.mp4`)) ? "済" : "未"}`);
        }
      }
    }
  },

  async voices() {
    const config = configFromArgs();
    const tts = new VoicevoxTTS(config);
    const text = "夜の湖に、一羽の黒い鳥が浮かんでいます。今夜は、ある言葉の話をします。";
    for (const speaker of await tts.speakers()) {
      const one = new VoicevoxTTS(config, speaker.id);
      await one.prepare();
      const file = path.join(outputRoot(), "_voices", `${speaker.id}.wav`);
      writeAtomic(file, await one.synthesize(text));
      log(`${speaker.id}  ${speaker.name} (${speaker.style})  ${file}`);
    }
    log("声を変える場合は config/local.json の tts.speakerName と tts.styleName を設定してください。");
  },

  async doctor() {
    const config = configFromArgs();
    const check = async (label: string, test: () => unknown) => {
      try {
        log(`OK  ${label}: ${(await test()) ?? ""}`);
      } catch (error) {
        log(`NG  ${label}: ${(error as Error).message.split("\n")[0]}`);
        process.exitCode = 1;
      }
    };
    await check("Node.js", () => process.version);
    await check("書き込み権限", () => (accessSync(ROOT, constants.W_OK), ROOT));
    await check("FFmpeg", async () => (await run("ffmpeg", ["-version"])).stdout.split("\n")[0]);
    await check("ffprobe", () => ffBinary("ffprobe"));
    await check("音声合成", async () => {
      const tts = createTTS(config);
      await tts.prepare();
      return tts.name;
    });
    await check("GPU と描画の対応", async () => {
      const d = await detect(config);
      return [
        d.gpus.length ? d.gpus.map((g) => `${g.name} (${g.driver}, ${g.vramMiB}MiB)`).join(", ") : "NVIDIA の GPU なし",
        `NVENC ${d.encoders.nvenc ? "対応" : "非対応"}`,
        `GPU描画: ${d.renderers.angle}`,
        `既定の描画: ${d.renderers.default}`,
        `VOICEVOX GPU ${d.voicevox ? (d.voicevox.cuda || d.voicevox.dml ? "対応" : "非対応") : "未確認"}`,
      ].join("\n      ");
    });
    log(`--  現在の処理方式: ${modeLabel(modeOf(config))}`);
    log(`--  Claude API キー: ${process.env.ANTHROPIC_API_KEY ? "設定あり" : "未設定(手動モードでは不要)"}`);
    if (/[\\/]windows[\\/]system32[\\/]/i.test(ROOT)) {
      log("!!  プロジェクトが Windows のシステムフォルダ内にあります。ユーザーフォルダへ移すことを推奨します。");
    }
  },
};

const name = positionals[0];
if (values.help || !name || !commands[name]) {
  console.log(HELP);
  if (name && !commands[name]) process.exitCode = 1;
} else {
  try {
    await commands[name]();
  } catch (error) {
    console.error(`\n${(error as Error).message}`);
    process.exitCode = error instanceof AwaitingInput ? 2 : error instanceof ApprovalError || error instanceof BudgetError ? 3 : 1;
  } finally {
    closeDb();
  }
}
