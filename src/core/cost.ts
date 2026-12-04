import type { Config } from "./config";
import { apiCalls, spentUsd } from "./db";
import { writeJson } from "./fsx";
import { projectPaths } from "./paths";

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  webSearches?: number;
}

export function estimateUsd(config: Config, model: string, u: Usage): number {
  const p = config.pricing.models[model];
  if (!p) {
    throw new Error(`モデル ${model} の単価が config の pricing.models にありません。追加してから実行してください。`);
  }
  const tokens =
    u.inputTokens * p.input +
    u.outputTokens * p.output +
    (u.cacheReadTokens ?? 0) * p.cacheRead +
    (u.cacheWriteTokens ?? 0) * p.cacheWrite;
  return tokens / 1_000_000 + ((u.webSearches ?? 0) * config.pricing.webSearchUsdPer1000) / 1000;
}

/** 日本語は概ね1文字≒1トークン強。API未接続でも使える保守的な見積り。 */
export function roughTokens(text: string): number {
  let ascii = 0;
  let other = 0;
  for (const ch of text) {
    if (ch.charCodeAt(0) < 128) ascii++;
    else other++;
  }
  return Math.ceil(ascii / 3 + other * 1.3);
}

export class BudgetError extends Error {}
export class ApprovalError extends Error {}

/**
 * 有料呼び出しの直前に必ず通す関門。
 * 1) 人間の明示承認(--approve-paid) 2) 1セット上限 3) 月間上限
 */
export function assertPaidAllowed(
  config: Config,
  args: { slug: string; worstCaseUsd: number; approved: boolean; label: string },
): void {
  const set = spentUsd({ slug: args.slug });
  const month = spentUsd({ monthPrefix: new Date().toISOString().slice(0, 7) });
  const summary =
    `${args.label}: 最大見積り $${args.worstCaseUsd.toFixed(3)} / ` +
    `このセット使用済み $${set.toFixed(3)} (上限 $${config.budget.perSetUsd}) / ` +
    `今月 $${month.toFixed(3)} (上限 $${config.budget.monthlyUsd})`;
  if (!args.approved) {
    throw new ApprovalError(`有料APIの実行には承認が必要です。内容を確認して --approve-paid を付けてください。\n${summary}`);
  }
  if (set + args.worstCaseUsd > config.budget.perSetUsd) {
    throw new BudgetError(`1セットの予算上限を超えます。\n${summary}`);
  }
  if (month + args.worstCaseUsd > config.budget.monthlyUsd) {
    throw new BudgetError(`月間の予算上限を超えます。\n${summary}`);
  }
}

export function writeCostReport(config: Config, slug: string): void {
  const calls = apiCalls(slug);
  const sum = (key: string) => calls.reduce((a, c) => a + Number(c[key] ?? 0), 0);
  writeJson(projectPaths(slug).costReport, {
    slug,
    generatedAt: new Date().toISOString(),
    note: "estimated_usd は config の単価表による推定値。請求額は各サービスの管理画面で確認する。",
    pricingAsOf: config.pricing.asOf,
    totals: {
      calls: calls.length,
      inputTokens: sum("input_tokens"),
      outputTokens: sum("output_tokens"),
      cacheReadTokens: sum("cache_read_tokens"),
      cacheWriteTokens: sum("cache_write_tokens"),
      webSearches: sum("web_searches"),
      estimatedUsd: Number(sum("estimated_usd").toFixed(6)),
    },
    budget: config.budget,
    calls,
  });
}
