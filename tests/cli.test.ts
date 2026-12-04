import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROOT } from "../src/core/paths";
import { tempWorkdir } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => work.cleanup());

const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, ["--import", "tsx", path.join("src", "cli.ts"), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, ATVF_WORKDIR: work.dir },
  });
  return { code: result.status, out: result.stdout + result.stderr };
};

describe("CLI", { timeout: 60_000 }, () => {
  it("引数なしは使い方、未知のコマンドは失敗", () => {
    expect(cli()).toMatchObject({ code: 0 });
    expect(cli().out).toContain("regenerate");
    expect(cli("nope").code).toBe(1);
    expect(cli("status", "--bogus").code).not.toBe(0);
  });
  it("用語がなければ失敗する", () => {
    const r = cli("generate");
    expect(r.code).toBe(1);
    expect(r.out).toContain("--term");
  });
  it("ドライランは何も作らず、概算費用を表示する", () => {
    const r = cli("generate", "--term", "ゾンビプロセス", "--dry-run", "--llm", "anthropic");
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/推定費用の上限: \$[0-9.]+/);
    expect(r.out).toContain("--approve-paid");
    expect(existsSync(path.join(work.dir, "output", "zombie-process"))).toBe(false);
  });
  it("サンプルの読み込み、状態表示、承認と投稿の関門", () => {
    expect(cli("audio", "--term", "ブラック・スワン", "--sample", "--tts", "mock").code).toBe(0);
    expect(cli("status").out).toContain("AudioReady");
    expect(cli("factcheck", "--term", "ブラック・スワン").code).toBe(0);
    expect(cli("approve", "--term", "ブラック・スワン", "--yes").out).toContain("品質チェック");
    expect(cli("upload", "--term", "ブラック・スワン", "--dry-run").out).toContain("承認");
    expect(cli("regenerate", "--term", "ブラック・スワン").out).toContain("--scene");
    const bad = cli("regenerate", "--term", "ブラック・スワン", "--scene", "99");
    expect(bad.out).toContain("シーン 99 がありません");
  });
  it("題材の一覧を出力する", () => {
    const r = cli("topics");
    expect(r.out).toContain("ブラック・スワン");
    expect(existsSync(path.join(work.dir, "output", "topics.md"))).toBe(true);
  });
});
