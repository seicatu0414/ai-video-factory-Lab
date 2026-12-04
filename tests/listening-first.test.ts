import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dbToGain } from "../src/audio/dsp";
import { writeAtomic, writeJson } from "../src/core/fsx";
import { projectPaths } from "../src/core/paths";
import { loadVariants } from "../src/domain/project";
import { planAccents } from "../src/pipeline/accents";
import { loadAudio, synthesizeVariant } from "../src/pipeline/audio";
import { allowedLicense, body, duckEnvelope, evenOut, highpass, looped, selectTracks, type ChapterDesign, type Track } from "../src/pipeline/music";
import { shotsOf } from "../src/pipeline/shots";
import { MockTTS } from "../src/providers/tts";
import { checkListening, figures } from "../src/quality/listening";
import { checkDesign } from "../src/quality/visuals";
import { loadDossier, loadSources } from "../src/domain/project";
import { writeSourceNotes } from "../src/pipeline/sourceNotes";
import { encodeWav } from "../src/audio/wav";
import { sampleProject, tempWorkdir, testConfig } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => work.cleanup());

const scriptFile = (slug: string) => path.join(projectPaths(slug).scripts, "long.json");
function patchScript(slug: string, edit: (script: any) => void) {
  const script = JSON.parse(readFileSync(scriptFile(slug), "utf8"));
  edit(script);
  writeJson(scriptFile(slug), script);
}

describe("聞き流し向けの原稿", () => {
  it("日付と数値を数え、順番の言い方は数えない", () => {
    expect(figures("1987年10月19日、508ポイント下がりました。")).toEqual({ dates: ["1987年10月19日"], numbers: ["508"] });
    expect(figures("たった一日で、5分の1が失われました。").numbers).toEqual(["5分の1"]);
    expect(figures("一つ目は、ふつうの予想の外です。")).toEqual({ dates: [], numbers: [] });
    expect(figures("1000日のあいだ続きました。").dates).toEqual([]);
  });

  it("ひと区切りに数字が重なると注意する", () => {
    const slug = sampleProject();
    patchScript(slug, (s) => (s.scenes[0].narration[0].text = "1987年に508ポイント下がりました。"));
    const findings = checkListening(loadVariants(slug, "long")[0]);
    expect(findings.some((f) => f.level === "warn" && f.message.includes("日付・数値が"))).toBe(true);
    expect(findings.some((f) => f.where.includes("聞きやすさ"))).toBe(true);
  });
});

describe("話速", () => {
  it("区分のあるシーンだけ速さを変え、区分を変えると音声の作り直しを求める", async () => {
    const slug = sampleProject();
    const config = testConfig();
    patchScript(slug, (s) => (s.scenes[0].pace = "brisk"));
    const [variant] = loadVariants(slug, "long");
    const { manifest } = await synthesizeVariant(config, new MockTTS(config), slug, variant);
    expect(manifest.sentences[0]).toMatchObject({ pace: "brisk", speed: config.tts.pace.brisk });
    expect(manifest.sentences.at(-1)!.speed).toBe(config.tts.speedScale);
    expect(() => loadAudio(slug, variant)).not.toThrow();
    patchScript(slug, (s) => (s.scenes[0].pace = "reflective"));
    expect(() => loadAudio(slug, loadVariants(slug, "long")[0])).toThrow("audio を再実行");
  });

  it("指定範囲を超える話速は設定できない", () => {
    expect(() => testConfig({ tts: { pace: { brisk: 1.1 } } })).toThrow();
  });
});

describe("補助アニメ", () => {
  it("語りに合う動きを選び、合わない画面や指定のある画面は理由を残す", () => {
    const slug = sampleProject();
    patchScript(slug, (s) => {
      s.scenes[0].narration = [{ text: "七面鳥の話です。", claimIds: [] }];
      s.scenes[1].narration = [{ text: "七面鳥の続きです。", claimIds: [] }];
      s.scenes[2].narration = [{ text: "ええと。", claimIds: [] }];
      s.scenes[3].accent = "none";
    });
    const [variant] = loadVariants(slug, "long");
    const plan = planAccents(variant, shotsOf(variant));
    expect(plan[0].id).toBe("turkey");
    expect(plan[1]).toMatchObject({ id: null });
    expect(plan[1].reason).toContain("直前");
    expect(plan[2].reason).toContain("一覧にない");
    expect(plan[3]).toMatchObject({ id: null, reason: "映像設計で付けないと指定" });
  });
});

describe("画面の出典表記", () => {
  it("注記に出典を書くと注意する", () => {
    const slug = sampleProject();
    patchScript(slug, (s) => {
      s.scenes[0].visual = { type: "diagram", title: "図", nodes: ["あ", "い"], note: "出典: どこかの記事" };
    });
    const [variant] = loadVariants(slug, "long");
    const findings = checkDesign(variant, loadDossier(slug), loadSources(slug), projectPaths(slug).root);
    expect(findings.some((f) => f.message.includes("出典の表記"))).toBe(true);
  });

  it("出典の控えと概要欄用の一覧を書き出す", () => {
    const slug = sampleProject();
    writeSourceNotes(slug, loadVariants(slug), "VOICEVOX:青山龍星");
    const root = projectPaths(slug).root;
    const notes = readFileSync(path.join(root, "source-notes.md"), "utf8");
    const description = readFileSync(path.join(root, "description-sources.md"), "utf8");
    expect(notes).toContain("使った場面");
    expect(description).toContain(loadSources(slug)[0].url.slice(0, 8));
    expect(description).toContain("VOICEVOX:青山龍星");
  });
});

const track = (id: string, emotions: Track["emotions"], keywords: string[] = []): Track => ({
  id, file: `${id}.wav`, title: id, author: "test", source: "test", pageUrl: "https://example.org", fileUrl: "https://example.org",
  license: "CC0", licenseUrl: "", creditRequired: false, creditText: "", commercialAllowed: true, retrievedAt: "2026-01-01",
  sha256: "0", evidence: ["test"], emotions, keywords, energy: "low",
});
const chapter = (chapterId: string, emotion: ChapterDesign["emotion"], extra: Partial<ChapterDesign> = {}): ChapterDesign => ({
  chapterId, emotion, intensity: 0.5, energy: "low", musicKeywords: [], transition: "crossfade", silentPreferred: false, ...extra,
});

describe("章ごとのBGM", () => {
  it("感情に合う曲を選び、合う曲が無い章と無音指定の章は鳴らさない", () => {
    const picked = selectTracks(
      [chapter("a", "calm"), chapter("b", "calm"), chapter("c", "joy"), chapter("d", "calm", { silentPreferred: true })],
      [track("one", ["calm"]), track("two", ["calm"])],
    );
    expect(picked.map((p) => p.track?.id ?? null)).toEqual(["one", "two", null, null]);
    expect(picked[2].reason).toContain("無音");
  });

  it("継承条件や利用範囲の不明なライセンスは使わない", () => {
    expect(["CC0", "Public domain", "CC BY 3.0", "CC BY 4.0"].every(allowedLicense)).toBe(true);
    expect(["CC BY-SA 4.0", "CC BY-NC 4.0", "unknown"].some(allowedLicense)).toBe(false);
  });

  it("短い曲は重ねて繰り返し、語りの間は音量を下げる", () => {
    const source = new Float32Array(100).fill(1);
    const out = looped(source, 350, 20);
    expect(out.every((v) => v > 0.9 && v < 1.5)).toBe(true);
    const duck = duckEnvelope(48000, 48000, [{ startSec: 0.4, endSec: 0.8 }], 6);
    expect(duck[0]).toBeCloseTo(1, 2);
    expect(duck[Math.round(0.75 * 48000)]).toBeLessThan(dbToGain(-5));
  });

  it("静かな部分は持ち上げ、低い音は下げる", () => {
    const rate = 48000;
    const tone = (hz: number, amp: (t: number) => number) =>
      new Float32Array(rate * 12).map((_, i) => amp(i / rate) * Math.sin((2 * Math.PI * hz * i) / rate));
    const rms = (d: Float32Array, from: number, to: number) => Math.hypot(...d.subarray(from * rate, to * rate).filter((_, i) => i % 8 === 0));
    const uneven = tone(440, (t) => (t < 6 ? 0.4 : 0.04));
    const even = evenOut({ sampleRate: rate, channels: [uneven] }).channels[0];
    expect(rms(even, 9, 11) / rms(even, 1, 3)).toBeGreaterThan((rms(uneven, 9, 11) / rms(uneven, 1, 3)) * 2);
    expect(rms(highpass(tone(40, () => 0.4), rate), 2, 4)).toBeLessThan(rms(tone(40, () => 0.4), 2, 4) * 0.2);
    expect(rms(highpass(uneven, rate), 1, 3)).toBeGreaterThan(rms(uneven, 1, 3) * 0.9);
  });

  it("曲の前後の静かな部分は使わない", () => {
    const rate = 1000;
    const data = new Float32Array(rate * 20).map((_, i) => (i < 3000 || i >= 16000 ? 0.001 : 0.3) * (i % 2 ? 1 : -1));
    expect(body({ sampleRate: rate, channels: [data] })).toEqual([3000, 16000]);
  });

  it("章の設計があれば曲を混ぜ、計画と権利の記録を残す", async () => {
    const slug = sampleProject();
    const config = testConfig();
    const library = path.join(work.dir, "bgm");
    const tone = new Float32Array(48000 * 6).map((_, i) => 0.2 * Math.sin((2 * Math.PI * 220 * i) / 48000));
    writeAtomic(path.join(library, "tone.wav"), encodeWav({ sampleRate: 48000, channels: [tone] }));
    const sha256 = createHash("sha256").update(readFileSync(path.join(library, "tone.wav"))).digest("hex");
    writeJson(path.join(library, "library.json"), { tracks: [{ ...track("tone", ["calm"]), file: "tone.wav", sha256 }] });
    const first = loadVariants(slug, "long")[0].script.scenes[0].id;
    writeJson(path.join(projectPaths(slug).scripts, "long.music.json"), { chapters: [chapter(first, "calm")] });
    const withLibrary = { ...config, audio: { ...config.audio, bgm: { ...config.audio.bgm, library: path.join(library, "library.json") } } };
    const { manifest } = await synthesizeVariant(withLibrary, new MockTTS(withLibrary), slug, loadVariants(slug, "long")[0]);
    expect(manifest.music?.sections[0]).toMatchObject({ trackId: "tone", emotion: "calm" });
    const section = manifest.music!.sections[0];
    // 語りを邪魔せず、聞こえないほど小さくもない
    expect(section.voiceLufs! - section.musicLufs!).toBeGreaterThan(12);
    expect(section.voiceLufs! - section.musicLufs!).toBeLessThan(21);
    expect(existsSync(path.join(projectPaths(slug).root, "music-plan.json"))).toBe(true);
    expect(existsSync(path.join(projectPaths(slug).root, "music-licenses.json"))).toBe(true);
  });
});
