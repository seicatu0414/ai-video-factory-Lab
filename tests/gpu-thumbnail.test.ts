import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeAtomic } from "../src/core/fsx";
import { projectPaths } from "../src/core/paths";
import { loadVariants } from "../src/domain/project";
import { judge, psnrOf } from "../src/gpu/benchmark";
import { cpuMode, mediaOptions, modeKey, modeOf, usesGpu, type RenderMode } from "../src/gpu/mode";
import { Renderer } from "../src/pipeline/render";
import { checkThumbnailWords, experimentFile, loadDesign, loadStyles, pngSize, recordThumbnailResult, renderThumbnailPair } from "../src/pipeline/thumbnails";
import { sampleProject, tempWorkdir, testConfig } from "./helpers";

let work: ReturnType<typeof tempWorkdir>;
beforeEach(() => {
  work = tempWorkdir();
});
afterEach(() => work.cleanup());

const cpu: RenderMode = { gl: "default", encoder: "cpu", videoBitrate: null, concurrency: null };

describe("処理方式", () => {
  it("CPU の既定では CRF を使い、区間のキャッシュを変えない", () => {
    const mode = modeOf(testConfig());
    expect(mode).toEqual(cpu);
    expect(modeKey(mode)).toEqual({});
    expect(mediaOptions(mode, 20)).toEqual({ crf: 20, concurrency: null });
    expect(modeKey({ ...cpu, concurrency: 16 })).toEqual({});
  });

  it("NVENC はビットレートで指定し、区間を分けて扱う", () => {
    const mode: RenderMode = { gl: "angle", encoder: "nvenc", videoBitrate: "900k", concurrency: 12 };
    expect(mediaOptions(mode, 20)).toEqual({ videoBitrate: "900k", hardwareAcceleration: "required", concurrency: 12, chromiumOptions: { gl: "angle" } });
    expect(modeKey(mode)).toEqual({ gl: "angle", encoder: "nvenc", videoBitrate: "900k" });
    expect(usesGpu(mode)).toBe(true);
    expect(cpuMode(mode)).toEqual({ ...cpu, concurrency: 12 });
  });

  it("GPU の描画に失敗したら、理由を残して CPU で描き直す", async () => {
    const config = testConfig({ video: { gl: "angle", encoder: "nvenc", videoBitrate: "900k" } });
    const messages: string[] = [];
    const renderer = new Renderer(config, "x", (m) => messages.push(m));
    const seen: boolean[] = [];
    (renderer as any).renderWith = async () => {
      seen.push(usesGpu((renderer as any).mode));
      if (seen.length === 1) throw new Error("GPU が使えません");
      return { fallback: (renderer as any).fallback };
    };
    const result = await renderer.renderVariant({ name: "long" } as any);
    expect(seen).toEqual([true, false]);
    expect(result.fallback?.error).toBe("GPU が使えません");
    expect(messages.join()).toContain("CPU で描き直します");
  });

  it("CPU の描画の失敗は握りつぶさない", async () => {
    const renderer = new Renderer(testConfig(), "x");
    (renderer as any).renderWith = async () => {
      throw new Error("描画の失敗");
    };
    await expect(renderer.renderVariant({ name: "long" } as any)).rejects.toThrow("描画の失敗");
  });

  it("速くて画質と容量を保つ方式だけを通す", () => {
    const base = { sec: 100, bytes: 1000, psnr: 40 };
    const result = (over: object) => ({ id: "x", sec: 80, bytes: 1000, psnr: 40, errors: [] as string[], ...over });
    expect(judge(base, result({})).passed).toBe(true);
    expect(judge(base, result({ sec: 97 })).reason).toContain("短縮が 3%");
    expect(judge(base, result({ sec: 120 })).passed).toBe(false);
    expect(judge(base, result({ psnr: 37 })).reason).toContain("低い");
    expect(judge(base, result({ bytes: 1600 })).reason).toContain("容量");
    expect(judge(base, result({ errors: ["x"] })).reason).toContain("失敗");
    expect(psnrOf(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(99);
    expect(psnrOf(new Uint8Array([0, 0]), new Uint8Array([255, 255]))).toBeCloseTo(0, 5);
  });
});

/** 描画の代わりに、案ごとに違う中身のファイルを書く */
const fakeRenderer = () => {
  const calls: string[] = [];
  return {
    calls,
    async composition(id: string, _: unknown, output: string) {
      calls.push(id);
      writeAtomic(output, `${id}-${calls.length}`);
    },
  };
};

describe("サムネイルのA/B", () => {
  it("2案と比較シートと記録を作り、仮採用を thumbnail.png にする", async () => {
    const slug = sampleProject();
    const [variant] = loadVariants(slug, "long");
    const renderer = fakeRenderer();
    await renderThumbnailPair(renderer, slug, variant);
    expect(renderer.calls).toEqual(["ThumbnailCasual", "ThumbnailFormal", "ThumbnailCompare"]);
    const experiment = JSON.parse(readFileSync(experimentFile(slug), "utf8"));
    expect(experiment).toMatchObject({ phase: 1, status: "not_started", result: null, titleLockedDuringTest: true });
    expect(experiment.variants.map((v: any) => v.id)).toEqual(["A", "B"]);
    const root = projectPaths(slug).root;
    expect(readFileSync(projectPaths(slug).thumbnail, "utf8")).toBe(readFileSync(path.join(root, "thumbnail-formal.png"), "utf8"));
    await renderThumbnailPair(renderer, slug, variant);
    expect(renderer.calls).toHaveLength(3);
  });

  it("結果を記録した後は画像を作り直さず、次の長尺の仮説に引き継ぐ", async () => {
    const slug = sampleProject();
    const [variant] = loadVariants(slug, "long");
    const renderer = fakeRenderer();
    await renderThumbnailPair(renderer, slug, variant);
    expect(() => recordThumbnailResult(slug, { winner: "A" })).toThrow("--metric");
    const recorded = recordThumbnailResult(slug, { winner: "A", metric: "総再生時間の割合" });
    expect(recorded.status).toBe("completed");
    await renderThumbnailPair(renderer, slug, variant, { force: true });
    expect(renderer.calls).toHaveLength(3);
    const next = sampleProject("black-swan-next");
    await renderThumbnailPair(renderer, next, loadVariants(next, "long")[0]);
    const experiment = JSON.parse(readFileSync(experimentFile(next), "utf8"));
    expect(experiment.priorLearnings).toEqual([{ experimentId: "black-swan-phase1", winner: "A", style: "casual", metric: "総再生時間の割合" }]);
    expect(existsSync(projectPaths(next).thumbnail)).toBe(true);
  });

  it("判定保留は勝者を作らず、引き継がない", async () => {
    const slug = sampleProject();
    await renderThumbnailPair(fakeRenderer(), slug, loadVariants(slug, "long")[0]);
    expect(recordThumbnailResult(slug, { winner: "inconclusive" })).toMatchObject({ status: "inconclusive", result: { winner: null } });
  });

  it("煽り、本編に無い言葉、長すぎる見出しを知らせる", () => {
    const slug = sampleProject();
    const design = loadDesign(slug, loadVariants(slug, "long")[0]);
    const bad = { ...design, keywords: ["黒い白鳥"], casual: { headline: "絶対に儲かる秘密の方法", tag: "衝撃", motif: "chart" as const } };
    const messages = checkThumbnailWords(bad, loadStyles(), "黒い白鳥の話").map((f) => f.message).join("\n");
    expect(messages).toContain("煽り");
    expect(messages).toContain("入っていません");
    expect(messages).toContain("長め");
    const header = Buffer.alloc(24);
    header.writeUInt32BE(1280, 16);
    header.writeUInt32BE(720, 20);
    expect(pngSize(header)).toEqual({ width: 1280, height: 720 });
  });
});
