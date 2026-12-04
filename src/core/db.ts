import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ensureDir } from "./fsx";
import { dataRoot } from "./paths";

export const STATUSES = [
  "Candidate",
  "Researching",
  "ScriptReady",
  "AudioReady",
  "AssetsReady",
  "Rendering",
  "Review",
  "Approved",
  "Published",
  "Failed",
] as const;
export type Status = (typeof STATUSES)[number];

export interface Project {
  slug: string;
  term: string;
  status: Status;
  failed_stage: string | null;
  error: string | null;
  note: string | null;
  approved_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiCall {
  slug: string;
  provider: string;
  model: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
  estimatedUsd: number;
  ok: boolean;
}

const connections = new Map<string, DatabaseSync>();

function db(): DatabaseSync {
  const file = path.join(ensureDir(dataRoot()), "factory.sqlite");
  let conn = connections.get(file);
  if (!conn) {
    conn = new DatabaseSync(file);
    conn.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS projects (
        slug TEXT PRIMARY KEY, term TEXT NOT NULL, status TEXT NOT NULL,
        failed_stage TEXT, error TEXT, note TEXT, approved_hash TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY, slug TEXT NOT NULL, at TEXT NOT NULL, status TEXT NOT NULL, detail TEXT);
      CREATE TABLE IF NOT EXISTS api_calls (
        id INTEGER PRIMARY KEY, at TEXT NOT NULL, slug TEXT NOT NULL, provider TEXT NOT NULL,
        model TEXT NOT NULL, operation TEXT NOT NULL, input_tokens INTEGER, output_tokens INTEGER,
        cache_read_tokens INTEGER, cache_write_tokens INTEGER, web_searches INTEGER,
        estimated_usd REAL NOT NULL, ok INTEGER NOT NULL);
    `);
    connections.set(file, conn);
  }
  return conn;
}

export function closeDb(): void {
  for (const conn of connections.values()) conn.close();
  connections.clear();
}

const now = () => new Date().toISOString();

export function getProject(slug: string): Project | undefined {
  return db().prepare("SELECT * FROM projects WHERE slug = ?").get(slug) as Project | undefined;
}

export function findByTerm(term: string): Project | undefined {
  return db().prepare("SELECT * FROM projects WHERE term = ?").get(term) as Project | undefined;
}

export function listProjects(): Project[] {
  return db().prepare("SELECT * FROM projects ORDER BY updated_at DESC").all() as unknown as Project[];
}

export function ensureProject(slug: string, term: string): Project {
  const existing = getProject(slug);
  if (existing) {
    if (existing.term !== term) {
      throw new Error(`slug "${slug}" は別の用語「${existing.term}」で使用中です。--slug を指定してください。`);
    }
    return existing;
  }
  db()
    .prepare("INSERT INTO projects (slug, term, status, created_at, updated_at) VALUES (?, ?, 'Candidate', ?, ?)")
    .run(slug, term, now(), now());
  return getProject(slug)!;
}

export function setStatus(
  slug: string,
  status: Status,
  extra: { failedStage?: string; error?: string; note?: string; approvedHash?: string } = {},
): void {
  db()
    .prepare(
      `UPDATE projects SET status = ?, failed_stage = ?, error = ?, note = COALESCE(?, note),
       approved_hash = ?, updated_at = ? WHERE slug = ?`,
    )
    .run(
      status,
      extra.failedStage ?? null,
      extra.error ?? null,
      extra.note ?? null,
      extra.approvedHash ?? null,
      now(),
      slug,
    );
  db()
    .prepare("INSERT INTO events (slug, at, status, detail) VALUES (?, ?, ?, ?)")
    .run(slug, now(), status, extra.error ?? extra.note ?? null);
}

export function recordApiCall(c: ApiCall): void {
  db()
    .prepare(
      `INSERT INTO api_calls (at, slug, provider, model, operation, input_tokens, output_tokens,
       cache_read_tokens, cache_write_tokens, web_searches, estimated_usd, ok)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      now(),
      c.slug,
      c.provider,
      c.model,
      c.operation,
      c.inputTokens,
      c.outputTokens,
      c.cacheReadTokens,
      c.cacheWriteTokens,
      c.webSearches,
      c.estimatedUsd,
      c.ok ? 1 : 0,
    );
}

export function apiCalls(slug?: string): Record<string, unknown>[] {
  return slug
    ? db().prepare("SELECT * FROM api_calls WHERE slug = ? ORDER BY id").all(slug)
    : db().prepare("SELECT * FROM api_calls ORDER BY id").all();
}

export function spentUsd(filter: { slug?: string; monthPrefix?: string }): number {
  const row = db()
    .prepare(
      `SELECT COALESCE(SUM(estimated_usd), 0) AS total FROM api_calls
       WHERE (?1 IS NULL OR slug = ?1) AND (?2 IS NULL OR substr(at, 1, 7) = ?2)`,
    )
    .get(filter.slug ?? null, filter.monthPrefix ?? null) as { total: number };
  return row.total;
}
