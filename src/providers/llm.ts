import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { existsSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Config } from "../core/config";
import { assertPaidAllowed, estimateUsd, roughTokens } from "../core/cost";
import { recordApiCall } from "../core/db";
import { hashOf, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { cacheDir, projectPaths } from "../core/paths";

export interface LLMRequest<T> {
  slug: string;
  /** ファイル名にも使う識別子: dossier / long-script / shorts */
  task: string;
  system: string;
  /** 複数の呼び出しで共有する資料。プロンプトキャッシュの対象 */
  context: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** 作り直し。以前の応答やキャッシュを使わない */
  fresh?: boolean;
}

/** サーバー側フォールバックに対応するモデルだけに指定する。 */
export function fallbackParams(model: string) {
  return /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/.test(model)
    ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const }
    : {};
}

export interface Estimate {
  inputTokens: number;
  maxOutputTokens: number;
  worstCaseUsd: number;
}

export interface LLMProvider {
  readonly name: string;
  readonly paid: boolean;
  estimate(req: LLMRequest<unknown>): Estimate;
  complete<T>(req: LLMRequest<T>): Promise<T>;
}

/** 人間(またはサブスクリプション版の対話AI)の応答待ち。失敗ではない。 */
export class AwaitingInput extends Error {}

export function parseJsonResponse<T>(raw: string, schema: z.ZodType<T>, where: string): T {
  const body = raw.replace(/^﻿/, "").trim();
  const fenced = /```(?:json)?\s*\n([\s\S]*?)\n```/.exec(body)?.[1];
  const candidate = fenced ?? body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1);
  let data: unknown;
  try {
    data = JSON.parse(candidate);
  } catch (error) {
    throw new Error(`${where}: JSONとして読み取れません (${(error as Error).message})`);
  }
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`${where}: 形式が合いません\n${z.prettifyError(result.error)}`);
  return result.data;
}

/** 手動モードの応答を使用済みとして退避する。作り直しで古い応答を拾わないため。 */
export function archiveResponse(slug: string, task: string): void {
  const dir = projectPaths(slug).llm;
  const file = path.join(dir, `${task}.response.json`);
  if (existsSync(file)) renameSync(file, path.join(dir, `${task}.response.old.json`));
}

/** 費用ゼロ。プロンプトをファイルに書き出し、応答ファイルを読み込む。 */
export class ManualProvider implements LLMProvider {
  readonly name = "manual";
  readonly paid = false;

  estimate(req: LLMRequest<unknown>): Estimate {
    return { inputTokens: roughTokens(req.system + req.context + req.prompt), maxOutputTokens: 0, worstCaseUsd: 0 };
  }

  async complete<T>(req: LLMRequest<T>): Promise<T> {
    const dir = projectPaths(req.slug).llm;
    const promptFile = path.join(dir, `${req.task}.prompt.md`);
    const responseFile = path.join(dir, `${req.task}.response.json`);
    writeAtomic(
      promptFile,
      [
        req.system,
        "",
        req.context,
        "",
        req.prompt,
        "",
        "## 出力形式",
        "次の JSON Schema に従う JSON だけを出力する。",
        "```json",
        JSON.stringify(z.toJSONSchema(req.schema), null, 2),
        "```",
        "",
      ].join("\n"),
    );
    // 作り直しの場合は前の応答を退避して、新しい応答を待つ
    if (req.fresh) archiveResponse(req.slug, req.task);
    if (!existsSync(responseFile)) {
      throw new AwaitingInput(
        `手動モード: 次のプロンプトを Claude などに渡し、返ってきた JSON を保存してから、--force を付けずに再実行してください。\n` +
          `  プロンプト: ${promptFile}\n  保存先:     ${responseFile}`,
      );
    }
    return parseJsonResponse(readFileSync(responseFile, "utf8"), req.schema, responseFile);
  }
}

export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  readonly paid = true;
  constructor(
    private readonly config: Config,
    private readonly approved: boolean,
    private readonly clientFactory: () => Anthropic = () => new Anthropic({ maxRetries: 3 }),
  ) {}

  estimate(req: LLMRequest<unknown>): Estimate {
    const inputTokens = roughTokens(req.system + req.context + req.prompt) + 2000;
    const maxOutputTokens = this.config.llm.maxOutputTokens;
    return {
      inputTokens,
      maxOutputTokens,
      worstCaseUsd: estimateUsd(this.config, this.config.llm.model, {
        inputTokens: 0,
        cacheWriteTokens: inputTokens,
        outputTokens: maxOutputTokens,
      }),
    };
  }

  async complete<T>(req: LLMRequest<T>): Promise<T> {
    const { model, effort, maxOutputTokens } = this.config.llm;
    const key = hashOf({
      model,
      effort,
      system: req.system,
      context: req.context,
      prompt: req.prompt,
      schema: z.toJSONSchema(req.schema),
    });
    const cacheFile = path.join(cacheDir("llm"), `${key}.json`);
    const cached = readJsonIfExists<{ text: string }>(cacheFile);
    if (cached && !req.fresh) return parseJsonResponse(cached.text, req.schema, cacheFile);

    const estimate = this.estimate(req);
    assertPaidAllowed(this.config, {
      slug: req.slug,
      worstCaseUsd: estimate.worstCaseUsd,
      approved: this.approved,
      label: `Claude API (${model}) ${req.task}`,
    });

    const base = { slug: req.slug, provider: this.name, operation: req.task, webSearches: 0 };
    let message: Anthropic.Beta.BetaMessage;
    try {
      const client = this.clientFactory();
      message = await client.beta.messages
        .stream({
          model,
          max_tokens: maxOutputTokens,
          // 安全分類器による拒否時は、サーバー側の推奨モデルで同じ要求を再実行する
          ...fallbackParams(model),
          thinking: { type: "adaptive" },
          output_config: { effort, format: betaZodOutputFormat(req.schema) },
          system: [
            { type: "text", text: req.system },
            { type: "text", text: req.context, cache_control: { type: "ephemeral" } },
          ],
          messages: [{ role: "user", content: req.prompt }],
        })
        .finalMessage();
    } catch (error) {
      recordApiCall({
        ...base,
        model,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        estimatedUsd: 0,
        ok: false,
      });
      if (error instanceof Anthropic.AuthenticationError) {
        throw new Error("Claude API の認証に失敗しました。ANTHROPIC_API_KEY を確認してください。");
      }
      throw error;
    }

    const usage = {
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    };
    const priced = this.config.pricing.models[message.model] ? message.model : model;
    const ok = message.stop_reason === "end_turn";
    recordApiCall({ ...base, ...usage, model: message.model, estimatedUsd: estimateUsd(this.config, priced, usage), ok });

    if (message.stop_reason === "refusal") throw new Error(`Claude が応答を拒否しました (${req.task})`);
    if (message.stop_reason === "max_tokens") {
      throw new Error(`出力が上限 ${maxOutputTokens} トークンで途切れました。llm.maxOutputTokens を増やしてください。`);
    }
    const lastFallback = message.content.map((b) => b.type).lastIndexOf("fallback");
    const text = message.content
      .slice(lastFallback + 1)
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("");
    const result = parseJsonResponse(text, req.schema, `Claude API ${req.task}`);
    writeJson(cacheFile, { model: message.model, text });
    return result;
  }
}

export function createLLM(config: Config, approved: boolean): LLMProvider {
  return config.llm.provider === "anthropic" ? new AnthropicProvider(config, approved) : new ManualProvider();
}
