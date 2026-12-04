import { describe, expect, it } from "vitest";
import { ambientPad, integratedLufs, limit, normalize, peak } from "../src/audio/dsp";
import { decodeWav, durationSec, encodeWav } from "../src/audio/wav";
import { judgeLicense, authorName } from "../src/providers/assets";
import { htmlToText, classifyUrl } from "../src/providers/research";
import { containment, shingles } from "../src/quality/similarity";
import { normalizeForQuote } from "../src/quality/factcheck";
import { parseSilences } from "../src/quality/qa";
import { chapters } from "../src/pipeline/metadata";
import { balancedWrap, charLength, subtitleChunks } from "../src/shared/text";

const tone = (amp: number, seconds = 2) => ({
  sampleRate: 48000,
  channels: [Float32Array.from({ length: 48000 * seconds }, (_, i) => amp * Math.sin((2 * Math.PI * 997 * i) / 48000))],
});

describe("音声処理", () => {
  it("WAVを往復できる", () => {
    const pcm = decodeWav(encodeWav(tone(0.5, 1)));
    expect(durationSec(pcm)).toBe(1);
    expect(peak(pcm)).toBeCloseTo(0.5, 3);
  });
  it("壊れたWAVを拒否する", () => {
    expect(() => decodeWav(Buffer.from("not a wav file at all, definitely not one!!!!"))).toThrow(/WAV/);
  });
  it("BS.1770の基準信号を正しく測る(0dBFSの997Hz正弦波 ≒ -3.01 LUFS)", () => {
    expect(integratedLufs(tone(1))).toBeCloseTo(-3.01, 1);
    expect(integratedLufs(tone(0))).toBe(-Infinity);
  });
  it("目標音量に合わせ、ピーク上限を守る", () => {
    const out = normalize(tone(0.02), -16, -1.5);
    expect(integratedLufs(out)).toBeCloseTo(-16, 0);
    expect(peak(limit(tone(1), 0.5))).toBeLessThanOrEqual(0.5001);
  });
  it("環境音は指定の長さで、端が無音になる", () => {
    const pad = ambientPad(48000, 5);
    expect(durationSec(pad)).toBe(5);
    expect(Math.abs(pad.channels[0][0])).toBe(0);
    expect(peak(pad)).toBeGreaterThan(0.01);
    expect(peak(pad)).toBeLessThan(1);
  });
  it("無音区間の解析", () => {
    expect(parseSilences("[x] silence_start: 3\n[x] silence_end: 6.5 | silence_duration: 3.5")).toEqual([
      { start: 3, duration: 3.5 },
    ]);
  });
});

describe("字幕", () => {
  const text = "そこで目にしたたくさんの鳥にちなんで、川はスワン川と名づけられました。そして長い年月が流れ、その名前だけが静かに残ることになったのです。";
  for (const perLine of [28, 15]) {
    it(`${perLine}字幅で文字が欠けず、2行以内に収まる`, () => {
      const chunks = subtitleChunks(text, perLine);
      expect(chunks.flat().join("")).toBe(text);
      for (const lines of chunks) {
        expect(lines.length).toBeLessThanOrEqual(2);
        for (const line of lines) {
          expect(charLength(line)).toBeLessThanOrEqual(perLine);
          expect(line).not.toMatch(/^[、。」』）ゃゅょっ]/);
        }
      }
    });
  }
  it("区切りのない長い文字列も分割できる", () => {
    const long = "あ".repeat(100);
    expect(subtitleChunks(long, 15).flat().join("")).toBe(long);
  });
  it("行の長さをそろえる", () => {
    const [a, b] = balancedWrap("白鳥はすべて白いはずだと長く考えられていた", 18, 3);
    expect(Math.abs(charLength(a) - charLength(b))).toBeLessThan(8);
  });
});

describe("権利と出典", () => {
  it("許可リストのライセンスだけを通す", () => {
    for (const ok of ["Public domain", "CC0", "CC BY 4.0", "CC BY 2.5"]) expect(judgeLicense(ok, false).ok).toBe(true);
    for (const ng of ["", "CC BY-NC 4.0", "CC BY-ND 4.0", "CC BY-SA 4.0", "GFDL", "Fair use", "All rights reserved"]) {
      expect(judgeLicense(ng, false).ok, ng).toBe(false);
    }
    expect(judgeLicense("CC BY-SA 4.0", true).ok).toBe(true);
    expect(judgeLicense("CC BY-NC-SA 4.0", true).ok).toBe(false);
  });
  it("URLを作者名にしない", () => {
    expect(authorName("", "", "https://wellcomeimages.org/a.jpg Gallery:")).toBe("Wellcome Collection");
    expect(authorName("", "Frederick Garling", "x")).toBe("Frederick Garling");
    expect(authorName("", "", "https://example.com/a.jpg")).toBe("");
  });
  it("HTMLから本文を取り出す", () => {
    expect(htmlToText("<script>alert(1)</script><p>a &amp; b</p><p>c&#x41;</p>")).toBe("a & b\n cA");
  });
  it("出典の種類を判定する", () => {
    expect(classifyUrl("https://ja.wikipedia.org/wiki/x")).toBe("tertiary");
    expect(classifyUrl("https://www.thelatinlibrary.com/juvenal/6.shtml")).toBe("primary");
    expect(classifyUrl("https://adb.anu.edu.au/biography/x")).toBe("reference");
    expect(classifyUrl("https://example.com/")).toBe("secondary");
  });
  it("引用照合は空白と脚注番号の揺れを吸収する", () => {
    expect(normalizeForQuote("Black swans [ 10 ] were “seen” .")).toBe(normalizeForQuote('Black swans were "seen".'));
  });
});

describe("重複とメタデータ", () => {
  it("同じ文章は1、無関係な文章は0に近い", () => {
    const a = shingles("黒い白鳥は昔のヨーロッパでありえないものの代名詞でした");
    expect(containment(a, a)).toBe(1);
    expect(containment(a, shingles("金融市場では下落の途中で一時的に価格が戻ることがあります"))).toBeLessThan(0.05);
  });
  it("YouTubeの条件を満たすときだけチャプターを作る", () => {
    const timeline = {
      fps: 30,
      scenes: [0, 600, 1200].map((startFrame, i) => ({ id: `${i}`, startFrame, durationFrames: 600, sentences: [] })),
    } as never;
    expect(chapters(timeline, ["一", "二", "三"])).toEqual(["0:00 一", "0:20 二", "0:40 三"]);
    expect(chapters(timeline, ["一", undefined, "三"])).toEqual([]);
  });
});
