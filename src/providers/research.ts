import Anthropic from "@anthropic-ai/sdk";
import type { Config } from "../core/config";
import { assertPaidAllowed, estimateUsd } from "../core/cost";
import { recordApiCall } from "../core/db";
import { fetchRetry } from "../core/net";
import type { Source } from "../domain/schema";
import { fallbackParams } from "./llm";

export interface FetchedSource {
  source: Omit<Source, "id" | "textFile">;
  text: string;
}

export interface ResearchQuery {
  slug: string;
  term: string;
  termEn?: string;
  /** 人が指定した追加の出典URL(一次資料など) */
  urls: string[];
}

export interface ResearchProvider {
  readonly name: string;
  search(query: ResearchQuery): Promise<FetchedSource[]>;
}

export function htmlToText(html: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return html
    .replace(/<(script|style|noscript|svg|nav|header|footer|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e.startsWith("#")) {
        const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
      }
      return entities[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function classifyUrl(url: string): Source["kind"] {
  const host = new URL(url).hostname;
  // 原典テキストの公開サイト
  if (/(^|\.)(thelatinlibrary\.com|perseus\.tufts\.edu|wikisource\.org|gutenberg\.org|aozora\.gr\.jp)$/.test(host)) {
    return "primary";
  }
  if (/(^|\.)(wikipedia|wiktionary|wikiwand|fandom)\.(org|com)$/.test(host)) return "tertiary";
  if (/\.(edu|ac|gov)(\.[a-z]{2})?$|\.go\.jp$|(^|\.)(britannica\.com|oed\.com|jstor\.org|doi\.org)$/.test(host)) {
    return "reference";
  }
  return "secondary";
}

export async function fetchPage(url: string, userAgent: string, maxChars: number): Promise<FetchedSource> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error(`http(s) 以外は取得できません: ${url}`);
  const res = await fetchRetry(url, { headers: { "user-agent": userAgent } });
  const type = res.headers.get("content-type") ?? "";
  if (!/text\/|html|xml|json/.test(type)) throw new Error(`本文を読めない形式です (${type}): ${url}`);
  const body = await res.text();
  const text = (type.includes("html") ? htmlToText(body) : body).slice(0, maxChars);
  if (text.length < 200) {
    throw new Error(`本文を取得できません(JavaScriptで表示するページの可能性): ${url}`);
  }
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1];
  return {
    text,
    source: {
      url,
      title: title ? htmlToText(title).slice(0, 200) : url,
      publisher: parsed.hostname,
      kind: classifyUrl(url),
      accessedAt: new Date().toISOString(),
      license: /(^|\.)(wikipedia|wikisource|wiktionary)\.org$/.test(parsed.hostname) ? "CC BY-SA 4.0" : undefined,
    },
  };
}

interface WikiPage {
  title: string;
  extract?: string;
  fullurl: string;
  missing?: boolean;
  langlinks?: { lang: string; title: string }[];
  pageprops?: { disambiguation?: string };
}

/** 無料。日本語版と英語版 Wikipedia の本文を取得する(三次資料扱い)。 */
export class WikipediaResearch implements ResearchProvider {
  readonly name = "wikipedia";
  constructor(private readonly config: Config) {}

  private async api(lang: string, params: Record<string, string>): Promise<WikiPage[]> {
    const url = new URL(`https://${lang}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params }).toString();
    const res = await fetchRetry(url.toString(), { headers: { "user-agent": this.config.channel.userAgent } });
    const body = (await res.json()) as { query?: { pages?: WikiPage[] } };
    return body.query?.pages ?? [];
  }

  private async page(lang: string, title: string): Promise<WikiPage | undefined> {
    const [page] = await this.api(lang, {
      titles: title,
      redirects: "1",
      prop: "extracts|info|langlinks|pageprops",
      explaintext: "1",
      inprop: "url",
      lllang: lang === "ja" ? "en" : "ja",
      ppprop: "disambiguation",
    });
    // 曖昧さ回避ページは出典にならない
    const usable = page && !page.missing && page.extract && page.pageprops?.disambiguation === undefined;
    return usable ? page : undefined;
  }

  private async searchTitle(lang: string, query: string): Promise<string | undefined> {
    const pages = await this.api(lang, {
      generator: "search",
      gsrsearch: query,
      gsrlimit: "1",
      prop: "info",
      inprop: "url",
    });
    return pages[0]?.title;
  }

  async search(q: ResearchQuery): Promise<FetchedSource[]> {
    const found: FetchedSource[] = [];
    const add = (page: WikiPage, lang: string) => {
      if (found.some((f) => f.source.url === page.fullurl)) return;
      found.push({
        text: page.extract!.slice(0, this.config.research.maxSourceChars),
        source: {
          url: page.fullurl,
          title: `${page.title} (${lang}.wikipedia)`,
          publisher: "Wikipedia contributors",
          kind: "tertiary",
          accessedAt: new Date().toISOString(),
          license: "CC BY-SA 4.0",
        },
      });
    };
    const enByName = q.termEn
      ? ((await this.page("en", q.termEn)) ?? (await this.pageBySearch("en", q.termEn)))
      : undefined;
    const linked = enByName?.langlinks?.[0]?.title;
    const ja =
      (await this.page("ja", q.term)) ??
      (linked ? await this.page("ja", linked) : undefined) ??
      (await this.pageBySearch("ja", q.term));
    if (ja) add(ja, "ja");
    const enLinked = ja?.langlinks?.[0]?.title;
    const en = enByName ?? (enLinked ? await this.page("en", enLinked) : undefined);
    if (en) add(en, "en");
    for (const url of q.urls) {
      found.push(await fetchPage(url, this.config.channel.userAgent, this.config.research.maxSourceChars));
    }
    return found;
  }

  private async pageBySearch(lang: string, query: string): Promise<WikiPage | undefined> {
    const title = await this.searchTitle(lang, query);
    return title ? this.page(lang, title) : undefined;
  }
}

/**
 * 有料。Claude の web_search で一次資料・事典類のURLを探し、本文は自前で取得する。
 * 本文を手元に保存するので、引用が実在するかを機械的に照合できる。
 */
export class ClaudeWebResearch implements ResearchProvider {
  readonly name = "claude-web";
  constructor(
    private readonly config: Config,
    private readonly approved: boolean,
    private readonly clientFactory: () => Anthropic = () => new Anthropic({ maxRetries: 3 }),
  ) {}

  worstCaseUsd(): number {
    const searches = this.config.research.claudeWebMaxSearches;
    return estimateUsd(this.config, this.config.llm.model, {
      inputTokens: searches * 15_000,
      outputTokens: 8_000,
      webSearches: searches,
    });
  }

  async search(q: ResearchQuery): Promise<FetchedSource[]> {
    const { model } = this.config.llm;
    const client = this.clientFactory();
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      {
        role: "user",
        content:
          `用語「${q.term}」${q.termEn ? `(${q.termEn})` : ""}の語源・初出・歴史的背景を検証できる出典を探してください。` +
          `一次資料、大学・公的機関、事典を優先し、俗説と史実を区別できる資料を含めてください。`,
      },
    ];
    const urls = new Set<string>();
    for (let turn = 0; turn < 4; turn++) {
      // 継続ターンでも毎回、承認と予算を確認する
      assertPaidAllowed(this.config, {
        slug: q.slug,
        worstCaseUsd: this.worstCaseUsd(),
        approved: this.approved,
        label: `Claude Web検索 (${model})`,
      });
      const res = await client.beta.messages.create({
        ...fallbackParams(model),
        model,
        max_tokens: 8000,
        output_config: { effort: "medium" },
        tools: [
          { type: "web_search_20260209", name: "web_search", max_uses: this.config.research.claudeWebMaxSearches },
        ],
        messages,
      });
      const usage = {
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
        cacheReadTokens: res.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: res.usage.cache_creation_input_tokens ?? 0,
        webSearches: res.usage.server_tool_use?.web_search_requests ?? 0,
      };
      recordApiCall({
        slug: q.slug,
        provider: this.name,
        model,
        operation: "web-search",
        ...usage,
        estimatedUsd: estimateUsd(this.config, model, usage),
        ok: res.stop_reason !== "refusal",
      });
      for (const block of res.content) {
        // 成功時は配列、失敗時はエラーオブジェクトが返る
        if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
          for (const hit of block.content) urls.add(hit.url);
        }
      }
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content });
    }

    const free = await new WikipediaResearch(this.config).search(q);
    const ranked = [...urls]
      .filter((u) => classifyUrl(u) !== "tertiary")
      .sort((a, b) => Number(classifyUrl(b) === "reference") - Number(classifyUrl(a) === "reference"))
      .slice(0, 8);
    for (const url of ranked) {
      try {
        free.push(await fetchPage(url, this.config.channel.userAgent, this.config.research.maxSourceChars));
      } catch (error) {
        console.warn(`  取得できない出典を除外: ${url} (${(error as Error).message.split("\n")[0]})`);
      }
    }
    return free;
  }
}

export function createResearch(config: Config, approved: boolean): ResearchProvider {
  return config.research.provider === "claude-web"
    ? new ClaudeWebResearch(config, approved)
    : new WikipediaResearch(config);
}
