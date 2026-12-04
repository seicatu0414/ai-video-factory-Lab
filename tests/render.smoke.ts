/**
 * 実際にレンダリングする結合テスト (npm run test:render)。仮音声・素材取得なしで動く。
 * 全工程 → 再実行(キャッシュ) → 1シーンだけ作り直し → 承認の関門 を確認する。
 */
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { writeCostReport } from "../src/core/cost";
import { getProject, ensureProject } from "../src/core/db";
import { readJson, writeJson } from "../src/core/fsx";
import { projectPaths } from "../src/core/paths";
import { loadVariants } from "../src/domain/project";
import type { Script } from "../src/domain/schema";
import { synthesizeVariant } from "../src/pipeline/audio";
import { probe } from "../src/pipeline/ffmpeg";
import { generate, importSample } from "../src/pipeline/generate";
import { Renderer, videoFile } from "../src/pipeline/render";
import { MockTTS } from "../src/providers/tts";
import { tempWorkdir, testConfig } from "./helpers";

const work = tempWorkdir();
try {
  const slug = "black-swan";
  const config = testConfig();
  ensureProject(slug, "ブラック・スワン");
  importSample(slug, path.join("samples", slug));
  const logs: string[] = [];
  const options = {
    slug,
    term: "ブラック・スワン",
    urls: [],
    approved: false,
    offline: true,
    variant: "short-02",
    log: (m: string) => logs.push(m),
  };

  const first = await generate(config, options);
  const file = videoFile(slug, "short-02");
  const info = await probe(file);
  assert.equal(info.video?.width, 1080);
  assert.equal(info.video?.height, 1920);
  assert.equal(info.video?.codec, "h264");
  assert.equal(info.audio?.codec, "aac");
  assert.ok(Math.abs(info.video!.durationSec - info.audio!.durationSec) < 0.1, "映像と音声の同期");
  for (const f of ["thumbnail", "metadata", "costReport", "qaMd", "factcheck", "researchMd"] as const) {
    assert.ok(existsSync(projectPaths(slug)[f]), `${f} が出力される`);
  }
  assert.ok(existsSync(path.join(projectPaths(slug).root, "contact-sheet-short-02.png")));
  assert.deepEqual(
    first.findings.filter((f) => f.level === "error").map((f) => f.message),
    ["仮音声(mock)の動画は公開できません"],
  );
  assert.equal(getProject(slug)?.status, "Review");
  console.log("OK 全工程");

  const modified = statSync(file).mtimeMs;
  logs.length = 0;
  await generate(config, options);
  assert.equal(statSync(file).mtimeMs, modified, "再実行では動画を書き換えない");
  assert.ok(logs.some((l) => l.includes("再利用 8") || l.includes("新規生成 0")), logs.join("\n"));
  console.log("OK 再開とキャッシュ");

  const scriptFile = path.join(projectPaths(slug).scripts, "short-02.json");
  const script = readJson<Script>(scriptFile);
  script.scenes[3].visual = { type: "illustration", motif: "orbit" };
  writeJson(scriptFile, script);
  const [variant] = loadVariants(slug, "short-02");
  await synthesizeVariant(config, new MockTTS(config), slug, variant);
  const result = await new Renderer(config, slug).renderVariant(variant);
  assert.deepEqual(result.segments.map((s) => s.reused), [true, true, true, false], "変更したシーンだけ再描画");
  const forced = await new Renderer(config, slug).renderVariant(variant, { forceScenes: ["turkey"] });
  assert.deepEqual(forced.segments.map((s) => s.reused), [true, false, true, true]);
  console.log("OK 部分再生成");
  writeCostReport(config, slug);
} finally {
  work.cleanup();
}
