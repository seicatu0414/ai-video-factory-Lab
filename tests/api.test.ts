import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApprovalError, BudgetError, estimateUsd, writeCostReport } from "../src/core/cost";
import { apiCalls, spentUsd } from "../src/core/db";
import { readJson } from "../src/core/fsx";
import { fetchRetry, HttpError } from "../src/core/net";
import { projectPaths } from "../src/core/paths";
import { AnthropicProvider, parseJsonResponse, type LLMRequest } from "../src/providers/llm";
import { tempWorkdir, testConfig } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => work.cleanup());

const request: LLMRequest<{ ok: boolean }> = {
  slug: "t",
  task: "dossier",
  system: "s",
  context: "c",
  prompt: "p",
  schema: z.object({ ok: z.boolean() }),
};

/** 実際のAPIは呼ばない偽クライアント */
function fake(response: () => Promise<unknown>) {
  const stream = vi.fn(() => ({ finalMessage: response }));
  return { stream, factory: () => ({ beta: { messages: { stream } } }) as never };
}

const message = (over: Record<string, unknown> = {}) => ({
  model: "claude-opus-5-5",
  stop_reason: "end_turn",
  content: [{ type: "text", text: '{"ok":true}' }],
  usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  ...over,
});

describe("費用の管理", () => {
  it("単価表から費用を計算し、未知のモデルは拒否する", () => {
    const config = testConfig();
    expect(estimateUsd(config, "claude-opus-5-5", { inputTokens: 1e6, outputTokens: 1e6, webSearches: 100 })).toBeCloseTo(25);
    expect(() => estimateUsd(config, "unknown", { inputTokens: 1, outputTokens: 1 })).toThrow(/単価/);
  });

  it("承認がなければAPIを呼ばない", async () => {
    const api = fake(async () => message());
    await expect(new AnthropicProvider(testConfig(), false, api.factory).complete(request)).rejects.toBeInstanceOf(ApprovalError);
    expect(api.stream).not.toHaveBeenCalled();
  });

  it("予算上限を超える呼び出しは実行前に止める", async () => {
    const api = fake(async () => message());
    for (const budget of [{ perSetUsd: 0.01, monthlyUsd: 100 }, { perSetUsd: 100, monthlyUsd: 0.01 }]) {
      await expect(new AnthropicProvider(testConfig({ budget }), true, api.factory).complete(request)).rejects.toBeInstanceOf(BudgetError);
    }
    expect(api.stream).not.toHaveBeenCalled();
  });

  it("使用量を記録し、同じ要求はキャッシュから返して再課金しない", async () => {
    const config = testConfig();
    const api = fake(async () => message());
    const llm = new AnthropicProvider(config, true, api.factory);
    await expect(llm.complete(request)).resolves.toEqual({ ok: true });
    await expect(new AnthropicProvider(config, false, api.factory).complete(request)).resolves.toEqual({ ok: true });
    expect(api.stream).toHaveBeenCalledTimes(1);
    expect(spentUsd({ slug: "t" })).toBeCloseTo((1000 * 4 + 500 * 20) / 1e6, 8);
    writeCostReport(config, "t");
    expect(readJson<{ totals: { calls: number } }>(projectPaths("t").costReport).totals.calls).toBe(1);
  });

  it("途切れ・拒否・APIエラーは失敗として記録し、キャッシュしない", async () => {
    const config = testConfig();
    for (const [response, expected] of [
      [async () => message({ stop_reason: "max_tokens" }), /途切れ/],
      [async () => message({ stop_reason: "refusal", content: [] }), /拒否/],
      [async () => Promise.reject(new Error("overloaded")), /overloaded/],
    ] as const) {
      await expect(new AnthropicProvider(config, true, fake(response).factory).complete(request)).rejects.toThrow(expected);
    }
    expect(apiCalls("t").map((c) => c.ok)).toEqual([0, 0, 0]);
    const ok = fake(async () => message());
    await new AnthropicProvider(config, true, ok.factory).complete(request);
    expect(ok.stream).toHaveBeenCalledTimes(1);
  });

  it("形式の合わない応答を拒否する", () => {
    expect(() => parseJsonResponse('{"ok":"yes"}', request.schema, "r")).toThrow(/形式/);
    expect(() => parseJsonResponse("no json", request.schema, "r")).toThrow(/JSON/);
  });
});

describe("再試行", () => {
  let server: Server;
  let url: string;
  let hits: number;
  let statuses: number[];
  beforeEach(async () => {
    hits = 0;
    server = createServer((_, res) => {
      res.statusCode = statuses[Math.min(hits++, statuses.length - 1)];
      res.end("body");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  });
  afterEach(() => new Promise((r) => server.close(r)));

  const opts = { attempts: 3, baseDelayMs: 1 };
  it("429と5xxは再試行して回復する", async () => {
    statuses = [429, 503, 200];
    expect((await fetchRetry(url, {}, opts)).status).toBe(200);
    expect(hits).toBe(3);
  });
  it("4xxは再試行しない", async () => {
    statuses = [404];
    await expect(fetchRetry(url, {}, opts)).rejects.toBeInstanceOf(HttpError);
    expect(hits).toBe(1);
  });
  it("回数上限で諦める", async () => {
    statuses = [500];
    await expect(fetchRetry(url, {}, opts)).rejects.toThrow(/500/);
    expect(hits).toBe(3);
  });
});
