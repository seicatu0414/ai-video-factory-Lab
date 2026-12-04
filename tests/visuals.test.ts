import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeAtomic, writeJson } from "../src/core/fsx";
import { loadConfig } from "../src/core/config";
import { projectPaths } from "../src/core/paths";
import { loadDossier, loadSources, loadVariants } from "../src/domain/project";
import { synthesizeVariant } from "../src/pipeline/audio";
import { autoMetaphorBeats } from "../src/pipeline/director";
import { designProblems, shotsOf, timedShots } from "../src/pipeline/shots";
import { MockTTS, VoicevoxTTS } from "../src/providers/tts";
import { adoptionReport, buildVisualPlan, checkDesign, checkPacing } from "../src/quality/visuals";
import { sampleProject, tempWorkdir, testConfig } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => {
  vi.unstubAllGlobals();
  work.cleanup();
});

/** 運営者が指定した声の設定。長尺にも Shorts にも同じ値を使う */
const SPECIFIED = {
  speedScale: 0.8,
  pitchScale: -0.1,
  intonationScale: 1.19,
  volumeScale: 1.31,
  pauseLengthScale: 1,
  prePhonemeLength: 0.1,
  postPhonemeLength: 0.1,
};

function fakeEngine(styles = [{ name: "熱血", id: 81 }, { name: "ノーマル", id: 13 }]) {
  const sent: { url: string; body: Record<string, unknown> | null }[] = [];
  const wav = new MockTTS(testConfig());
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    sent.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith("/version")) return Response.json("0.0.0");
    if (url.endsWith("/speakers")) return Response.json([{ name: "青山龍星", styles }]);
    if (url.includes("/audio_query")) {
      return Response.json({ speedScale: 1, pitchScale: 0, intonationScale: 1, volumeScale: 1, pauseLengthScale: 1, prePhonemeLength: 0.1, postPhonemeLength: 0.1 });
    }
    return new Response(new Uint8Array(await wav.synthesize("あいうえお")));
  });
  return sent;
}

describe("ナレーターの設定", () => {
  it("既定値は指定の声と7つの値", () => {
    const { tts } = loadConfig();
    expect(tts).toMatchObject({ speakerName: "青山龍星", styleName: "ノーマル", credit: "VOICEVOX:青山龍星", ...SPECIFIED });
  });

  it("名前から話者IDを確定し、長尺と Shorts の合成に同じ値を送る", async () => {
    const slug = sampleProject();
    const sent = fakeEngine();
    const config = testConfig({ tts: { provider: "voicevox" } });
    const tts = new VoicevoxTTS(config);
    for (const variant of loadVariants(slug).filter((v) => v.name !== "short-02")) {
      const { manifest } = await synthesizeVariant(config, tts, slug, variant);
      expect(manifest.voice).toMatchObject({ speaker: 13, ...SPECIFIED });
    }
    const synthesis = sent.filter((r) => r.url.includes("/synthesis"));
    expect(synthesis.length).toBeGreaterThan(5);
    for (const r of synthesis) {
      expect(r.url).toContain("speaker=13");
      expect(r.body).toMatchObject(SPECIFIED);
    }
  });

  it("指定の声がなければ、別の声に切り替えずに失敗する", async () => {
    fakeEngine([{ name: "熱血", id: 81 }]);
    await expect(new VoicevoxTTS(testConfig()).prepare()).rejects.toThrow("別の声には自動で切り替えません");
  });

  it("パラメータを変えるとキャッシュキーも変わる", async () => {
    fakeEngine();
    const a = new VoicevoxTTS(testConfig());
    const b = new VoicevoxTTS(testConfig({ tts: { volumeScale: 1 } }));
    await a.prepare();
    await b.prepare();
    expect(a.signature()).not.toEqual(b.signature());
  });
});

describe("映像設計", () => {
  const beats = (scene: { id: string; narration: { text: string }[] }, word: string) => ({
    scenes: {
      [scene.id]: [
        { id: "a", from: 0, understand: "最初", reason: "図", visual: { type: "relation", title: "関係", nodes: [{ id: "x", label: "甲", x: 20, y: 50 }, { id: "y", label: "乙", x: 80, y: 50, on: word }], links: [{ from: "x", to: "y" }] } },
        { id: "b", from: 1, understand: "次", reason: "年表", visual: { type: "chrono", title: "順", events: [{ when: "前", label: "出来事" }, { when: "後", label: "結果" }] } },
      ],
    },
  });

  async function prepared(word?: string) {
    const slug = sampleProject();
    const scene = loadVariants(slug, "long")[0].script.scenes.find((s) => s.narration.length > 1)!;
    const target = word ?? [...scene.narration[0].text].slice(4, 8).join("");
    writeJson(path.join(projectPaths(slug).scripts, "long.beats.json"), beats(scene, target));
    return { slug, scene, variant: loadVariants(slug, "long")[0] };
  }

  it("映像設計がなければ、1シーンが1画面のまま", () => {
    const slug = sampleProject();
    const [variant] = loadVariants(slug, "long");
    expect(shotsOf(variant).map((s) => s.key)).toEqual(variant.script.scenes.map((s) => s.id));
  });

  it("文の切れ目で画面を分け、要素は言葉に合わせて現れる。全体の長さは変わらない", async () => {
    const { slug, scene, variant } = await prepared();
    const config = testConfig();
    const { timeline } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    const shots = timedShots(variant, timeline);
    expect(shots.reduce((a, s) => a + s.durationFrames, 0)).toBe(timeline.totalFrames);
    const [a, b] = shots.filter((s) => s.sceneId === scene.id);
    expect(a.offset).toBe(0);
    expect(b.offset).toBe(a.durationFrames);
    const [x, y, link] = a.cues;
    expect(y).toBeGreaterThan(x);
    // 矢印は両端の箱が出た後
    expect(link).toBeGreaterThan(y);
    const second = timeline.scenes.find((s) => s.id === scene.id)!.sentences[1];
    expect(b.startFrame / timeline.fps).toBeLessThan(second.startSec);

    const plan = buildVisualPlan(variant, timeline);
    expect(plan).toHaveLength(shots.length);
    expect(plan.find((p) => p.beatId === a.key)!.emphasisPoints).toHaveLength(1);
    const pacing = checkPacing(variant, plan, shots, shots.map(() => "same-image"));
    expect(pacing.some((f) => f.message.includes("同じ画像を再利用"))).toBe(true);
    expect(pacing.some((f) => f.message.includes("映像設計(ビート)がありません"))).toBe(true);
  });

  it("語りにない言葉の指定をエラーにする", async () => {
    const { variant } = await prepared("どこにも無い言葉");
    expect(designProblems(variant).join()).toContain("どこにも無い言葉");
  });

  it("出典にない値のグラフをエラーにする", async () => {
    const { slug, scene } = await prepared();
    const source = loadSources(slug)[0];
    writeAtomic(path.join(projectPaths(slug).root, source.textFile!), "values: 10 | 20");
    writeJson(path.join(projectPaths(slug).scripts, "long.beats.json"), {
      scenes: {
        [scene.id]: [{ id: "s", from: 0, understand: "推移", reason: "実データ", visual: { type: "series", title: "推移", unit: "円", values: [10, 20, 999], xTicks: [], draw: [{ index: 2 }], marks: [], note: "出典", sourceId: source.id } }],
      },
    });
    const findings = checkDesign(loadVariants(slug, "long")[0], loadDossier(slug), loadSources(slug), projectPaths(slug).root);
    expect(findings.some((f) => f.level === "error" && f.message.includes("999"))).toBe(true);
  });

  it("模式図に「概念図」「模式図」の表示がなければ読み込まない", async () => {
    const { slug, scene } = await prepared();
    const file = path.join(projectPaths(slug).scripts, "long.beats.json");
    writeJson(file, {
      scenes: {
        [scene.id]: [{ id: "s", from: 0, understand: "形", reason: "図", visual: { type: "sketch", title: "形", xLabel: "x", yLabel: "y", lines: [{ points: [1, 2] }], marks: [], note: "実測値" } }],
      },
    });
    expect(existsSync(file) && readFileSync(file, "utf8")).toBeTruthy();
    expect(() => loadVariants(slug, "long")).toThrow("映像設計の形式が不正");
  });
});

describe("自動演出", () => {
  it("既知の比喩に5回上限・作品全体での同一演出1回限りを設けない", () => {
    const slug = sampleProject();
    const script = loadVariants(slug, "long")[0].script;
    const sourceScene = script.scenes[0];
    script.scenes = Array.from({ length: 7 }, (_, i) => ({
      ...sourceScene,
      id: `metaphor-${i}`,
      narration: [{ text: "高いところから落とせば、一度は跳ねる。", claimIds: [] }],
    }));
    const beats = autoMetaphorBeats(script);
    expect(Object.keys(beats)).toHaveLength(7);
    expect(Object.values(beats).every((b) => b.some((x) => x.visual.type === "metaphor"))).toBe(true);
  });

  it("明示的な映像設計のない長尺は自動比喩の有無によらず報告する", async () => {
    const slug = sampleProject();
    const variant = loadVariants(slug, "long")[0];
    const config = testConfig();
    const { timeline } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    const plan = buildVisualPlan(variant, timeline);
    const messages = checkPacing(variant, plan, shotsOf(variant), []).map((f) => f.message).join("\n");
    expect(messages).toContain("長尺の映像設計(.beats.json)がありません");
  });


  async function designed(visual: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    const slug = sampleProject();
    const scene = loadVariants(slug, "long")[0].script.scenes[0];
    writeJson(path.join(projectPaths(slug).scripts, "long.beats.json"), {
      scenes: { [scene.id]: [{ id: "a", from: 0, understand: "理解", reason: "理由", ...extra, visual }] },
    });
    const config = testConfig();
    const variant = loadVariants(slug, "long")[0];
    const { timeline } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    return { slug, variant, timeline };
  }

  it("資料の抜粋は、保存した出典の本文と一致しなければエラー", async () => {
    const { slug, variant } = await designed({ type: "document", title: "資料", meta: "出典", excerpt: "this sentence was never written", highlights: [{ phrase: "never" }], note: "抜粋", sourceId: "S1" });
    const findings = checkDesign(variant, loadDossier(slug), loadSources(slug), projectPaths(slug).root);
    expect(findings.some((f) => f.level === "error" && f.message.includes("一致しません"))).toBe(true);
  });

  it("比喩アニメは動作の順を確かめ、比喩として記録する", async () => {
    const actions = ["walk_in", "release", "bounce_once"].map((action) => ({ action }));
    const base = { type: "metaphor", scene: "drop_bounce", metaphor: "落ちれば跳ねる", meaning: "一時の戻り", caption: "一度だけ跳ねる" };
    const ok = await designed({ ...base, actions });
    expect(designProblems(ok.variant)).toEqual([]);
    expect(buildVisualPlan(ok.variant, ok.timeline)[0]).toMatchObject({ template: "metaphor_animation", layout: "illustration-with-caption", evidenceType: "metaphor", meaning: "一時の戻り" });
    writeJson(path.join(projectPaths(ok.slug).scripts, "long.beats.json"), {
      scenes: { [ok.variant.script.scenes[0].id]: [{ id: "a", from: 0, understand: "理解", reason: "理由", visual: { ...base, actions: actions.slice(1) } }] },
    });
    expect(designProblems(loadVariants(ok.slug, "long")[0]).join()).toContain("の順で指定");
  });

  it("設計していないシーンの比喩は自動で演出になり、設計済みの未採用は報告される", async () => {
    const slug = sampleProject();
    const file = path.join(projectPaths(slug).scripts, "long.json");
    const script = loadVariants(slug, "long")[0].script;
    const [first, second] = script.scenes;
    first.narration[0] = { text: "高いところから落とせば、一度は跳ねる。", claimIds: [] };
    second.narration[0] = { text: "底を打った、という言葉を聞いたら確かめます。", claimIds: [] };
    writeJson(file, script);
    writeJson(path.join(projectPaths(slug).scripts, "long.beats.json"), {
      scenes: { [second.id]: [{ id: "a", from: 0, understand: "理解", reason: "理由", visual: { type: "chrono", title: "順", events: [{ when: "前", label: "一" }, { when: "後", label: "二" }] } }] },
    });
    const variant = loadVariants(slug, "long")[0];
    expect(variant.beats![first.id].map((b) => b.visual.type)).toContain("metaphor");
    expect(designProblems(variant)).toEqual([]);
    const config = testConfig();
    const { timeline } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    const plan = buildVisualPlan(variant, timeline);
    const report = adoptionReport(variant, plan);
    expect(report.metaphor).toMatchObject({ candidates: 2, adopted: 1 });
    // 採用件数に固定の上限・下限を定義しない。
    expect(report.templates.every((t) => !("min" in t) && !("max" in t))).toBe(true);
    const findings = checkPacing(variant, plan, shotsOf(variant), []);
    expect(findings.some((f) => f.message.includes("主役の比喩・出来事アニメ"))).toBe(true);
    expect(checkPacing(variant, plan, shotsOf(variant), []).some((f) => f.level === "warn" && f.message.includes("未採用"))).toBe(true);
  });

  it("映像計画に演出・構図・根拠の種類と、使えなかった演出を記録する", async () => {
    const { variant, timeline } = await designed(
      { type: "perspectives", title: "対比", sides: [{ name: "甲", items: [{ text: "一" }, { text: "二" }] }, { name: "乙", items: [{ text: "三" }] }] },
      { pending: { template: "metaphor_animation", reason: "承認待ち" } },
    );
    const plan = buildVisualPlan(variant, timeline);
    expect(plan[0]).toMatchObject({ template: "contrast_animation", layout: "two-perspectives", evidenceType: "conceptual", intent: "理解", selectionReason: "理由" });
    const messages = checkPacing(variant, plan, shotsOf(variant), []).map((f) => f.message).join("\n");
    expect(messages).toContain("metaphor_animation");
    expect(messages).toContain("すべて表示されます");
  });
});
