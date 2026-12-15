import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import { ensureDir, hashFile, hashOf, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { dataRoot, projectPaths, ROOT } from "../core/paths";
import { cpuMode, mediaOptions, modeKey, modeLabel, modeOf, usesGpu, type RenderMode } from "../gpu/mode";
import type { Variant } from "../domain/project";
import type { AssetManifest } from "../domain/schema";
import type { CompareProps, ContactSheetProps, SceneArt, SegmentProps, ThumbnailProps } from "../shared/video";
import type { AccentId } from "../shared/accent";
import { planAccents } from "./accents";
import { animationGate } from "../quality/animation-gate";
import { loadAssetManifest, sceneKey } from "./assets";
import { loadAudio } from "./audio";
import { run } from "./ffmpeg";
import { shotsOf, timedShots, wordFrame, type Shot } from "./shots";
import { renderThumbnailPair } from "./thumbnails";
import { subtitleCues } from "./timeline";
import { serveStorybookLibrary, storybookStamp } from "./storybookAssets";

export interface RenderManifest {
  variant: string;
  inputHash: string;
  outputSha: string;
  watermark: string | null;
  placeholderAudio: boolean;
  renderedAt: string;
  segments: { sceneId: string; hash: string; reused: boolean }[];
  /** 使った処理方式と、工程ごとの秒数 */
  mode: RenderMode;
  /** GPU の処理に失敗して CPU に切り替えた場合の理由 */
  fallback: { from: string; error: string } | null;
  timing: { drawnSegments: number; drawSec: number; muxSec: number; totalSec: number };
}

export const renderManifestFile = (slug: string, variant: string) =>
  path.join(projectPaths(slug).build, variant, "render.json");
export const videoFile = (slug: string, variant: string) => path.join(projectPaths(slug).root, `${variant}.mp4`);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
}

/** 描画コードが変わったら、キャッシュ済みの区間を作り直す。 */
function rendererVersion(config?: Config): string {
  const files = ["video", "shared"].flatMap((d) => sourceFiles(path.join(ROOT, "src", d))).sort();
  const remotion = readFileSync(path.join(ROOT, "node_modules", "remotion", "package.json"), "utf8");
  // 絵本の素材を差し替えたら作り直す
  const assets = config ? storybookStamp(config) : "";
  return hashOf([...files.map(hashFile), hashOf(remotion), assets]);
}

export function shotArt(
  manifest: AssetManifest,
  variant: Variant,
  shot: Shot,
  index: number,
  cues?: number[],
  accent?: AccentId | null,
  accentAt?: number,
): SceneArt {
  const asset = manifest.assets.find((a) => a.id === manifest.scenes[sceneKey(variant.name, shot.key)]);
  return {
    visual: shot.visual,
    ...(cues?.length ? { cues } : {}),
    image: asset ? `images/${asset.file}` : null,
    // 画面には表示義務のあるクレジットだけを出す。ほかの権利情報は source-notes.md に残す
    credit: asset?.creditRequired ? asset.credit : null,
    ...(accent ? { accent, ...(accentAt === undefined ? {} : { accentAt }) } : {}),
    illustrative: asset?.kind === "ai",
    index,
    heading: variant.script.scenes[shot.sceneIndex].heading ?? null,
  };
}

export class Renderer {
  private serveUrl?: Promise<string>;
  private mode: RenderMode;
  private fallback: RenderManifest["fallback"] = null;
  private readonly publicDir: string;
  private readonly bundleDir: string;

  constructor(
    private readonly config: Config,
    private readonly slug: string,
    private readonly log: (m: string) => void = () => {},
  ) {
    this.mode = modeOf(config);
    const base = path.join(dataRoot(), "build", slug);
    this.publicDir = path.join(base, "public");
    this.bundleDir = path.join(base, "bundle");
  }

  /** 描画コードと一緒に配る追加ファイル(比較クリップ用)。最初の描画より前に指定する */
  readonly extraFiles: { from: string; name: string }[] = [];

  async serve(): Promise<string> {
    this.serveUrl ??= (async () => {
      await ensureBrowser();
      rmSync(this.publicDir, { recursive: true, force: true });
      ensureDir(path.join(this.publicDir, "images"));
      for (const asset of loadAssetManifest(this.slug).assets) {
        const target = path.join(this.publicDir, "images", asset.file);
        ensureDir(path.dirname(target));
        copyFileSync(path.join(projectPaths(this.slug).images, asset.file), target);
      }
      for (const f of this.extraFiles) copyFileSync(f.from, path.join(this.publicDir, f.name));
      const library = serveStorybookLibrary(this.config, this.publicDir);
      if (library.linked + library.copied) this.log(`  絵本素材 ${library.linked + library.copied} 件(複製 ${library.copied})`);
      this.log("  描画コードを準備中...");
      return bundle({
        entryPoint: path.join(ROOT, "src", "video", "index.tsx"),
        publicDir: this.publicDir,
        outDir: this.bundleDir,
      });
    })();
    return this.serveUrl;
  }

  /** 画面ごとの描画内容。キャッシュの判定と、確認用の静止画で共有する */
  jobs(variant: Variant) {
    const { name, script } = variant;
    const { manifest: audio, timeline } = loadAudio(this.slug, variant);
    const assets = loadAssetManifest(this.slug);
    const version = rendererVersion(this.config);
    const segmentDir = path.join(projectPaths(this.slug).build, name, "segments");
    const watermark =
      [script.sample ? "サンプル" : "", audio.placeholder ? "仮音声" : ""].filter(Boolean).join("・") || null;

    const shots = timedShots(variant, timeline);
    const accents = planAccents(variant, shots);
    // 補助アニメは、きっかけの言葉(無ければ画面の4割)で動き出す
    const triggers = shots.map((shot, i) => {
      const word = accents[i].on;
      const found = word ? wordFrame(shot, timeline.scenes[shot.sceneIndex], timeline.fps, shot.startFrame, word) : null;
      return Math.max(12, Math.min(shot.durationFrames - 20, found ?? Math.round(shot.durationFrames * 0.4)));
    });
    const jobs = shots.map((shot, i) => {
      const scene = timeline.scenes[shot.sceneIndex];
      const before = shots[i - 1];
      const props: SegmentProps = {
        width: timeline.width,
        height: timeline.height,
        fps: timeline.fps,
        durationFrames: shot.durationFrames,
        crossfadeFrames: Math.min(timeline.crossfadeFrames, shot.durationFrames),
        current: shotArt(assets, variant, shot, i, shot.cues, accents[i].id, triggers[i]),
        previous: before
          ? { ...shotArt(assets, variant, before, i - 1, before.cues, accents[i - 1].id, triggers[i - 1]), durationFrames: before.durationFrames }
          : null,
        subtitles: subtitleCues(timeline, scene)
          .map((c) => ({ ...c, from: Math.max(0, c.from - shot.offset), to: Math.min(shot.durationFrames, c.to - shot.offset) }))
          .filter((c) => c.to > c.from),
        fadeIn: i === 0,
        fadeOut: i === shots.length - 1,
        headingFade: shot.offset === 0,
        watermark,
      };
      const images = [props.current.image, props.previous?.image]
        .filter((x): x is string => Boolean(x))
        .map((x) => hashFile(path.join(projectPaths(this.slug).root, x)));
      const hash = hashOf({ props, images, version, crf: this.config.video.crf, ...modeKey(this.mode) });
      return { sceneId: shot.sceneId, key: shot.key, props, hash, file: path.join(segmentDir, `${hash}.mp4`) };
    });
    return { jobs, audio, timeline, watermark };
  }

  /** 確認用に、画面の指定フレームを1枚だけ描く */
  async still(props: SegmentProps, frame: number, output: string, scale = 1): Promise<void> {
    const serveUrl = await this.serve();
    const composition = await selectComposition({ serveUrl, id: "Segment", inputProps: props });
    await renderStill({ serveUrl, composition, inputProps: props, frame, output, imageFormat: "jpeg", jpegQuality: 88, scale, ...(this.mode.gl === "default" ? {} : { chromiumOptions: { gl: this.mode.gl } }) });
  }

  /**
   * GPU の処理が失敗した場合は理由を表示し、同じ仕様のまま CPU で動画全体を描き直す。
   * 圧縮方式の違う区間は連結できないので、途中からは切り替えない。
   */
  async renderVariant(variant: Variant, options: { force?: boolean; forceScenes?: string[] } = {}): Promise<RenderManifest> {
    const animationErrors = animationGate(variant).filter((finding) => finding.level === "error");
    if (animationErrors.length) throw new Error(animationErrors.map((finding) => `[${finding.where}] ${finding.message}`).join("\n"));
    try {
      return await this.renderWith(variant, options);
    } catch (error) {
      if (!usesGpu(this.mode)) throw error;
      const message = (error as Error).message.split("\n")[0];
      this.fallback = { from: modeLabel(this.mode), error: message };
      this.log(`  注意: GPU の処理に失敗したため CPU で描き直します (${message})`);
      this.mode = cpuMode(this.mode);
      return this.renderWith(variant, options);
    }
  }

  private async renderWith(variant: Variant, options: { force?: boolean; forceScenes?: string[] }): Promise<RenderManifest> {
    const { name } = variant;
    const started = Date.now();
    const { jobs, audio, timeline, watermark } = this.jobs(variant);
    const dir = ensureDir(path.join(projectPaths(this.slug).build, name));
    const segmentDir = ensureDir(path.join(dir, "segments"));

    const inputHash = hashOf({ segments: jobs.map((j) => j.hash), audio: audio.inputHash });
    const output = videoFile(this.slug, name);
    const previous = readJsonIfExists<RenderManifest>(renderManifestFile(this.slug, name));
    const forced = options.force || Boolean(options.forceScenes?.some((id) => jobs.some((j) => j.sceneId === id)));
    if (!forced && previous?.inputHash === inputHash && existsSync(output) && hashFile(output) === previous.outputSha) {
      this.log(`  ${name}.mp4 は最新です (再描画なし)`);
      return previous;
    }

    const segments: RenderManifest["segments"] = [];
    this.log(`  処理方式: ${modeLabel(this.mode)}`);
    for (const [i, job] of jobs.entries()) {
      const force = options.force || options.forceScenes?.includes(job.sceneId);
      const reused = !force && existsSync(job.file);
      if (!reused) {
        const serveUrl = await this.serve();
        const composition = await selectComposition({ serveUrl, id: "Segment", inputProps: job.props });
        const partial = path.join(segmentDir, `${job.hash}.partial.mp4`);
        let shown = -1;
        await renderMedia({
          serveUrl,
          composition,
          inputProps: job.props,
          codec: "h264",
          ...mediaOptions(this.mode, this.config.video.crf),
          pixelFormat: "yuv420p",
          colorSpace: "bt709",
          imageFormat: "jpeg",
          jpegQuality: 92,
          muted: true,
          outputLocation: partial,
          onProgress: ({ progress }) => {
            const quarter = Math.floor(progress * 4);
            if (quarter > shown) {
              shown = quarter;
              this.log(`  描画 ${name} ${i + 1}/${jobs.length} ${job.key} ${quarter * 25}%`);
            }
          },
        });
        renameSync(partial, job.file);
      }
      segments.push({ sceneId: job.sceneId, hash: job.hash, reused });
    }

    const drawn = Date.now();
    // 映像は無劣化で連結し、音声は全体を一度だけ圧縮する(区間の継ぎ目で音が途切れない)
    const list = path.join(dir, "segments.txt");
    writeAtomic(list, jobs.map((j) => `file '${j.file.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
    const partial = path.join(dir, `${name}.partial.mp4`);
    await run("ffmpeg", [
      "-y", "-v", "error",
      "-f", "concat", "-safe", "0", "-i", list,
      "-i", path.join(projectPaths(this.slug).root, audio.mixFile),
      "-map", "0:v:0", "-map", "1:a:0",
      "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", String(this.config.audio.sampleRate),
      "-t", (timeline.totalFrames / timeline.fps).toFixed(6),
      "-movflags", "+faststart",
      partial,
    ]);
    renameSync(partial, output);

    const keep = new Set(jobs.map((j) => path.basename(j.file)));
    for (const f of readdirSync(segmentDir)) if (!keep.has(f)) rmSync(path.join(segmentDir, f), { force: true });

    const result: RenderManifest = {
      variant: name,
      inputHash,
      outputSha: hashFile(output),
      watermark,
      placeholderAudio: audio.placeholder,
      renderedAt: new Date().toISOString(),
      segments,
      mode: this.mode,
      fallback: this.fallback,
      timing: {
        drawnSegments: segments.filter((s) => !s.reused).length,
        drawSec: Number(((drawn - started) / 1000).toFixed(1)),
        muxSec: Number(((Date.now() - drawn) / 1000).toFixed(1)),
        totalSec: Number(((Date.now() - started) / 1000).toFixed(1)),
      },
    };
    writeJson(renderManifestFile(this.slug, name), result);
    this.log(`  完成: ${output} (区間の再利用 ${segments.filter((s) => s.reused).length}/${segments.length})`);
    return result;
  }

  /** 静止画の画面を1枚書き出す */
  async composition(id: string, inputProps: Record<string, unknown>, output: string): Promise<void> {
    const serveUrl = await this.serve();
    const composition = await selectComposition({ serveUrl, id, inputProps });
    await renderStill({ serveUrl, composition, inputProps, output, imageFormat: "png" });
  }

  /** 長尺はA/Bの2案と仮採用の thumbnail.png、Shorts だけの場合は従来の1枚 */
  async renderThumbnail(variant: Variant, options: { force?: boolean } = {}): Promise<string> {
    if (variant.script.kind === "long") {
      return renderThumbnailPair(this, this.slug, variant, { force: options.force, version: rendererVersion(this.config), log: this.log });
    }
    const assets = loadAssetManifest(this.slug);
    const arts = shotsOf(variant).map((shot, i) => shotArt(assets, variant, shot, i));
    const art = arts.find((a) => a.image) ?? arts[0];
    const props: ThumbnailProps = {
      text: variant.script.thumbnailText,
      term: variant.script.term,
      art,
      width: 1280,
      height: 720,
    };
    const output = projectPaths(this.slug).thumbnail;
    const stamp = path.join(projectPaths(this.slug).build, "thumbnail.json");
    const hash = hashOf({
      props,
      version: rendererVersion(this.config),
      image: art.image ? hashFile(path.join(projectPaths(this.slug).root, art.image)) : null,
    });
    if (!options.force && existsSync(output) && readJsonIfExists<{ hash: string }>(stamp)?.hash === hash) return output;
    const serveUrl = await this.serve();
    const composition = await selectComposition({ serveUrl, id: "Thumbnail", inputProps: props });
    await renderStill({ serveUrl, composition, inputProps: props, output, imageFormat: "png" });
    writeJson(stamp, { hash });
    this.log(`  サムネイル: ${output}`);
    return output;
  }

  async renderContactSheet(
    title: string,
    frames: { image: string; label: string }[],
    portrait: boolean,
    output: string,
  ): Promise<void> {
    await this.contactSheet(
      { title, frames, columns: portrait ? 6 : 4, cellWidth: portrait ? 270 : 440, cellHeight: portrait ? 480 : 248 },
      output,
    );
  }

  async contactSheet(inputProps: ContactSheetProps, output: string): Promise<void> {
    const serveUrl = await this.serve();
    const composition = await selectComposition({ serveUrl, id: "ContactSheet", inputProps });
    await renderStill({ serveUrl, composition, inputProps, output, imageFormat: "png" });
  }

  /** 前後を左右に並べた確認用の動画。素材は extraFiles で先に指定する */
  async compare(inputProps: CompareProps, frames: number, output: string): Promise<void> {
    const serveUrl = await this.serve();
    const composition = await selectComposition({ serveUrl, id: "Compare", inputProps });
    await renderMedia({
      serveUrl,
      composition: { ...composition, durationInFrames: frames },
      inputProps,
      codec: "h264",
      crf: 24,
      pixelFormat: "yuv420p",
      concurrency: this.config.video.concurrency,
      outputLocation: output,
    });
  }
}
