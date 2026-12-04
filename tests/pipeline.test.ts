import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decodeWav, durationSec } from "../src/audio/wav";
import { getProject } from "../src/core/db";
import { readJson, writeJson } from "../src/core/fsx";
import { projectPaths } from "../src/core/paths";
import { loadDossier, loadSources, loadVariants, slugFor } from "../src/domain/project";
import type { Script } from "../src/domain/schema";
import { collectAssets, checkLicenses } from "../src/pipeline/assets";
import { loadAudio, spokenText, synthesizeVariant } from "../src/pipeline/audio";
import { stage, withLock } from "../src/pipeline/generate";
import { runScript, runFactcheck } from "../src/pipeline/script";
import { subtitleCues, toSrt } from "../src/pipeline/timeline";
import { AwaitingInput, ManualProvider } from "../src/providers/llm";
import { MockTTS } from "../src/providers/tts";
import { checkDossier, checkScript } from "../src/quality/factcheck";
import { sampleProject, tempWorkdir, testConfig } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => work.cleanup());

const scriptPath = (slug: string, name = "long") => path.join(projectPaths(slug).scripts, `${name}.json`);

describe("台本の読み込みと事実確認", () => {
  it("サンプルは読み込めて、引用がすべて出典に実在する", () => {
    const slug = sampleProject();
    expect(loadVariants(slug).map((v) => v.name)).toEqual(["long", "short-01", "short-02"]);
    expect(runFactcheck(testConfig(), slug).filter((f) => f.level === "error")).toEqual([]);
    expect(readFileSync(projectPaths(slug).longMd, "utf8")).toContain("[^C1]:");
    expect(readFileSync(projectPaths(slug).researchMd, "utf8")).toContain("thelatinlibrary.com");
  });

  it("創作された引用を検出する", () => {
    const slug = sampleProject();
    const dossier = loadDossier(slug);
    dossier.claims[0].evidence[0].quote = "black swans are proven to be extinct in Rome";
    const findings = checkDossier(dossier, loadSources(slug), projectPaths(slug).root);
    expect(findings.some((f) => f.level === "error" && f.message.includes("見つかりません"))).toBe(true);
  });

  it("存在しない主張ID・創作した画面引用・俗説の断定を検出する", () => {
    const slug = sampleProject();
    const dossier = loadDossier(slug);
    const [variant] = loadVariants(slug, "long");
    variant.script.scenes[0].narration[0].claimIds = ["C99"];
    const quote = variant.script.scenes[1].visual;
    if (quote.type === "quote") quote.text = "これは創作した名言です";
    variant.script.scenes[4].narration[0] = { text: "彼らは最初の目撃者ではありません。", claimIds: ["C5"] };
    const messages = checkScript(testConfig(), variant, dossier).map((f) => f.message).join("\n");
    expect(messages).toContain("C99");
    expect(messages).toContain("創作の疑い");
    expect(messages).toContain("断定している可能性");
  });

  it("形式が壊れた台本は場所を示して失敗する", () => {
    const slug = sampleProject();
    writeFileSync(scriptPath(slug), "{ broken");
    expect(() => loadVariants(slug)).toThrow(/long\.json/);
  });

  it("slug は候補一覧から引き、不正な指定を拒否する", () => {
    expect(slugFor("ブラック・スワン")).toBe("black-swan");
    expect(slugFor("未知の用語")).toMatch(/^term-[0-9a-f]{10}$/);
    expect(() => slugFor("x", "../escape")).toThrow();
  });
});

describe("手動LLM(費用ゼロ)", () => {
  it("応答がなければ待ち、あれば台本を作り、既存の台本は上書きしない", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const llm = new ManualProvider();
    await runScript(config, llm, { slug }); // 既存があるので呼び出さない
    const shorts = loadVariants(slug, "shorts").map((v) => ({ ...v.script, sample: undefined, title: "新しい題" }));
    await expect(runScript(config, llm, { slug, force: true, only: "shorts" })).rejects.toBeInstanceOf(AwaitingInput);
    const dir = projectPaths(slug).llm;
    expect(readFileSync(path.join(dir, "shorts.prompt.md"), "utf8")).toContain("JSON Schema");
    writeFileSync(path.join(dir, "shorts.response.json"), "```json\n" + JSON.stringify({ shorts }) + "\n```");
    await runScript(config, llm, { slug, only: "shorts" });
    expect(loadVariants(slug, "short-01")[0].script.title).toBe("新しい題");
    expect(existsSync(path.join(projectPaths(slug).scripts, "history"))).toBe(true);

    // もう一度作り直すときは、前の応答を使い回さない
    await expect(runScript(config, llm, { slug, force: true, only: "shorts" })).rejects.toBeInstanceOf(AwaitingInput);
    expect(existsSync(path.join(dir, "shorts.response.old.json"))).toBe(true);
  });

  it("作り直しが長尺で待ちになっても、前回のShorts応答は使わない", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const dir = projectPaths(slug).llm;
    const dossier = loadDossier(slug);
    writeJson(projectPaths(slug).dossier, { ...dossier, sufficiency: { ...dossier.sufficiency, longViable: true } });
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "shorts.response.json"), "{}");
    await expect(runScript(config, new ManualProvider(), { slug, force: true })).rejects.toBeInstanceOf(AwaitingInput);
    expect(existsSync(path.join(dir, "shorts.response.json"))).toBe(false);
  });
});

describe("音声とタイムライン", () => {
  it("シーンが隙間なく並び、音声と字幕が同期する", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const [variant] = loadVariants(slug, "long");
    const { manifest, timeline } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    let frame = 0;
    for (const scene of timeline.scenes) {
      expect(scene.startFrame).toBe(frame);
      frame += scene.durationFrames;
      for (const s of scene.sentences) {
        expect(s.startSec).toBeGreaterThanOrEqual(scene.startFrame / timeline.fps - 1e-6);
        expect(s.endSec).toBeLessThanOrEqual(frame / timeline.fps + 1e-6);
        const wav = decodeWav(readFileSync(path.join(projectPaths(slug).root, s.file)));
        expect(durationSec(wav)).toBeCloseTo(s.endSec - s.startSec, 4);
      }
      for (const cue of subtitleCues(timeline, scene)) {
        expect(cue.from).toBeGreaterThanOrEqual(0);
        expect(cue.to).toBeLessThanOrEqual(scene.durationFrames);
        expect(cue.to).toBeGreaterThan(cue.from);
      }
    }
    expect(timeline.totalFrames).toBe(frame);
    const mix = decodeWav(readFileSync(path.join(projectPaths(slug).root, manifest.mixFile)));
    expect(durationSec(mix)).toBeCloseTo(timeline.totalFrames / timeline.fps, 3);
    expect(manifest.mixLufs).toBeCloseTo(config.audio.targetLufs, 0);
    expect(manifest.placeholder).toBe(true);
    expect(toSrt(timeline)).toMatch(/^1\n00:00:00,\d{3} --> /);
  });

  it("2回目は全文を再利用し、指定シーンと変更した文だけ作り直す", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const tts = new MockTTS(config);
    const run = (opts = {}) => synthesizeVariant(config, tts, slug, loadVariants(slug, "long")[0], opts);
    const generated = (r: Awaited<ReturnType<typeof run>>) => r.manifest.sentences.filter((s) => !s.cached);

    const first = await run();
    expect(generated(first).length).toBe(first.manifest.sentences.length);
    const second = await run();
    expect(generated(second)).toEqual([]);
    expect(second.manifest.inputHash).toBe(first.manifest.inputHash);

    const forced = await run({ forceScenes: ["juvenal"] });
    expect(new Set(generated(forced).map((s) => s.sceneId))).toEqual(new Set(["juvenal"]));

    const script = readJson<Script>(scriptPath(slug));
    script.scenes[2].narration[0].text = "記録に残る白鳥は、どれも白いものでした。";
    writeJson(scriptPath(slug), script);
    expect(() => loadAudio(slug, loadVariants(slug, "long")[0])).toThrow(/audio を再実行/);
    const edited = await run();
    expect(generated(edited).map((s) => `${s.sceneId}#${s.index}`)).toEqual(["impossible#0"]);
  });

  it("中断して壊れたキャッシュは作り直す", async () => {
    const slug = sampleProject();
    const config = testConfig();
    let calls = 0;
    const flaky = new MockTTS(config);
    const original = flaky.synthesize.bind(flaky);
    flaky.synthesize = async (...args) => {
      if (++calls === 4) throw new Error("engine crashed");
      return original(...args);
    };
    const variant = loadVariants(slug, "long")[0];
    await expect(stage(slug, "audio", undefined, "AudioReady", () => synthesizeVariant(config, flaky, slug, variant))).rejects.toThrow("engine crashed");
    expect(getProject(slug)).toMatchObject({ status: "Failed", failed_stage: "audio" });
    const resumed = await stage(slug, "audio", undefined, "AudioReady", () => synthesizeVariant(config, flaky, slug, variant));
    expect(resumed.manifest.sentences.filter((s) => s.cached).length).toBe(3);
    expect(getProject(slug)).toMatchObject({ status: "AudioReady", failed_stage: null });
  });

  it("読みの指定と辞書は音声だけに効く", () => {
    const dictionary: [string, string][] = [["FRB", "エフアールビー"]];
    expect(spokenText({ text: "FRBの話", claimIds: [] }, dictionary)).toBe("エフアールビーの話");
    expect(spokenText({ text: "清水", reading: "しみず", claimIds: [] }, dictionary)).toBe("しみず");
  });
});

describe("素材と排他", () => {
  it("権利情報のない手持ち画像は使わず、改変されたファイルを検出する", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const dir = path.join(projectPaths(slug).images, "manual");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "long-closing.png"), "png");
    let manifest = await collectAssets(config, slug, loadVariants(slug));
    expect(manifest.assets).toEqual([]);
    expect(manifest.notes.join()).toContain("権利情報");

    writeJson(path.join(dir, "long-closing.json"), {
      kind: "ai", sourceUrl: "local", title: "挿絵", author: "自作", license: "生成サービス規約", licenseUrl: "",
      creditRequired: false, modificationAllowed: true, commercialAllowed: true, credit: "",
    });
    manifest = await collectAssets(config, slug, loadVariants(slug));
    expect(manifest.assets).toHaveLength(1);
    expect(checkLicenses(config, slug)).toEqual([]);
    writeFileSync(path.join(dir, "long-closing.png"), "changed");
    expect(checkLicenses(config, slug)[0].message).toContain("変更されています");
  });

  it("同じ用語の二重実行を防ぐ", async () => {
    await withLock("x", async () => {
      expect(existsSync(path.join(work.dir, "data", "locks", "x.lock"))).toBe(true);
    });
    expect(existsSync(path.join(work.dir, "data", "locks", "x.lock"))).toBe(false);
    // 終了済みプロセスの残したロックは引き継ぐ
    writeFileSync(path.join(work.dir, "data", "locks", "x.lock"), "999999999");
    await expect(withLock("x", async () => "ok")).resolves.toBe("ok");
  });
});
