import path from "node:path";
import type { Config } from "../core/config";
import { listProjects } from "../core/db";
import { readJsonIfExists, writeJson } from "../core/fsx";
import { fetchRetry } from "../core/net";
import { dataRoot } from "../core/paths";
import { seedTopics, slugFor, type Topic } from "../domain/project";

/** 奇妙な名前の用語が集まりやすい英語版 Wikipedia のカテゴリ */
export const DEFAULT_CATEGORIES = [
  "Anti-patterns",
  "Metaphors referring to animals",
  "Stock market",
  "Business terms",
  "Software engineering folklore",
  "Thought experiments",
  "Paradoxes in economics",
];

const WEIRD =
  /(dead|death|zombie|ghost|black|blue|red|white|cat|dog|swan|elephant|bear|bull|horse|monkey|snake|rat|fish|knife|killer|poison|widow|curse|trap|bomb|hell|devil|demon|god|magic|golden|rubber|yak|duck|goose|chasm|cannibal|chaos|dilemma|paradox)/i;

export interface Candidate extends Topic {
  source: "seed" | "collected";
  total: number;
  articleLength?: number;
  jaTitle?: string;
}

export const totalScore = (t: Topic) =>
  t.scores.weirdName * 3 + t.scores.story * 3 + t.scores.surprise * 2 + t.scores.evergreen * 2;

const collectedFile = () => path.join(dataRoot(), "topics.collected.json");

export function listTopics(): (Candidate & { status: string })[] {
  const statuses = new Map(listProjects().map((p) => [p.term, p.status]));
  const seeds: Candidate[] = seedTopics().map((t) => ({ ...t, source: "seed", total: totalScore(t) }));
  const collected = readJsonIfExists<{ topics: Candidate[] }>(collectedFile())?.topics ?? [];
  const all = [...seeds, ...collected.filter((c) => !seeds.some((s) => s.slug === c.slug))];
  return all
    .map((t) => ({ ...t, status: statuses.get(t.term) ?? "Candidate" }))
    .sort((a, b) => b.total - a.total);
}

interface Page {
  title: string;
  length?: number;
  langlinks?: { title: string }[];
}

/** 無料の Wikipedia API で候補を集め、名前と情報量から機械的に仮評価する。最終選定は人が行う。 */
export async function collectTopics(config: Config, categories: string[]): Promise<number> {
  const found = new Map<string, Candidate>(
    (readJsonIfExists<{ topics: Candidate[] }>(collectedFile())?.topics ?? []).map((t) => [t.slug, t]),
  );
  let added = 0;
  for (const category of categories) {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      generator: "categorymembers",
      gcmtitle: `Category:${category}`,
      gcmtype: "page",
      gcmlimit: "50",
      prop: "info|langlinks",
      lllang: "ja",
      lllimit: "max",
    }).toString();
    const res = await fetchRetry(url.toString(), { headers: { "user-agent": config.channel.userAgent } });
    const pages = ((await res.json()) as { query?: { pages?: Page[] } }).query?.pages ?? [];
    for (const page of pages) {
      if (!WEIRD.test(page.title) || /^(List of|Glossary)/.test(page.title)) continue;
      const name = page.title.replace(/\s*\(.*\)$/, "");
      const jaTitle = page.langlinks?.[0]?.title;
      const slug = slugFor(jaTitle ?? name, undefined, name);
      if (found.has(slug)) continue;
      const length = page.length ?? 0;
      const topic: Topic = {
        term: jaTitle ?? name,
        slug,
        termEn: name,
        field: category,
        scores: {
          weirdName: 4,
          story: length > 20000 ? 4 : length > 8000 ? 3 : 2,
          evergreen: 3,
          surprise: jaTitle ? 3 : 4,
        },
        note: "自動収集(仮評価)",
      };
      found.set(slug, { ...topic, source: "collected", total: totalScore(topic), articleLength: length, jaTitle });
      added++;
    }
  }
  writeJson(collectedFile(), { topics: [...found.values()] });
  return added;
}
