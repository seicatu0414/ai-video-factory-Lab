/**
 * 作り直しの前後を人が見比べるための出力。画面ごとの前後一覧、スマートフォン相当の縮小一覧、
 * 指定した画面の比較クリップ、測定値の比較を review/ に書き出す。
 * 比較クリップの対象は output/<slug>/review-targets.json でビートIDを指定する(時刻は固定しない)。
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { Config } from "../core/config";
import { ensureDir, readJson, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { projectPaths } from "../core/paths";
import { loadVariants } from "../domain/project";
import { run } from "../pipeline/ffmpeg";
import { Renderer, videoFile } from "../pipeline/render";
import { shotsOf } from "../pipeline/shots";
import { isBoxVisual } from "../shared/beats";
import { labelDensity, longestBoxRun, measureScreens, measureSummary, type ScreenSample } from "./screens";
import { visualPlanFile, type VisualPlanEntry } from "./visuals";

const TargetSchema = z.object({
  targets: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: z.string(), beats: z.array(z.string()).min(1) })),
});

function plan(slug: string, variant: string): VisualPlanEntry[] {
  const file = readJsonIfExists<{ variants: Record<string, VisualPlanEntry[]> }>(visualPlanFile(slug));
  const entries = file?.variants[variant];
  if (!entries) throw new Error(`${slug} の映像計画がありません。先に qa を実行してください`);
  return entries;
}

const samples = (entries: VisualPlanEntry[]): ScreenSample[] =>
  entries.map((e) => ({ beatId: e.beatId, visualType: e.visualType, start: e.start, end: e.end, events: e.emphasisPoints.map((p) => ({ anchorText: p.on, at: p.at })) }));

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export async function runReview(config: Config, slug: string, beforeSlug: string, log: (m: string) => void = () => {}): Promise<string> {
  const name = "long";
  const dir = ensureDir(path.join(projectPaths(slug).root, "review"));
  const temp = mkdtempSync(path.join(os.tmpdir(), "atvf-review-"));
  const renderer = new Renderer(config, slug, log);
  try {
    const after = plan(slug, name);
    const before = plan(beforeSlug, name);
    const videos = { before: videoFile(beforeSlug, name), after: videoFile(slug, name) };
    const targetFile = path.join(projectPaths(slug).root, "review-targets.json");
    const targets = readJsonIfExists<unknown>(targetFile) ? TargetSchema.parse(readJson(targetFile)).targets : [];

    // 比較クリップの素材は、描画コードをまとめる前に切り出す
    const clips = [];
    for (const target of targets) {
      const span = (entries: VisualPlanEntry[]) => {
        const hit = entries.filter((e) => target.beats.includes(e.beatId));
        if (hit.length !== target.beats.length) throw new Error(`review-targets.json: ${target.id} の画面が映像計画にありません`);
        return { from: Math.min(...hit.map((e) => e.start)), to: Math.max(...hit.map((e) => e.end)) };
      };
      const ranges = { before: span(before), after: span(after) };
      const seconds = Math.max(ranges.before.to - ranges.before.from, ranges.after.to - ranges.after.from);
      const files = { before: `compare-${target.id}-before.mp4`, after: `compare-${target.id}-after.mp4` };
      for (const side of ["before", "after"] as const) {
        const file = path.join(temp, files[side]);
        await run("ffmpeg", ["-y", "-v", "error", "-ss", ranges[side].from.toFixed(3), "-t", seconds.toFixed(3), "-i", videos[side], "-vf", "scale=960:540", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", file]);
        renderer.extraFiles.push({ from: file, name: files[side] });
      }
      clips.push({ ...target, seconds, files, range: ranges.after });
    }

    const still = async (side: "before" | "after", entry: VisualPlanEntry, width: number) => {
      const file = path.join(temp, `${side}-${entry.beatId.replace("#", "_")}-${width}.jpg`);
      await run("ffmpeg", ["-y", "-v", "error", "-ss", Math.max(entry.start, entry.end - 0.6).toFixed(3), "-i", videos[side], "-frames:v", "1", "-vf", `scale=${width}:-2`, "-q:v", "3", file]);
      return `data:image/jpeg;base64,${readFileSync(file).toString("base64")}`;
    };

    const pairs: { image: string; label: string }[] = [];
    const phone: { image: string; label: string }[] = [];
    for (const entry of after) {
      const old = before.find((e) => e.beatId === entry.beatId);
      if (old) {
        pairs.push({ image: await still("before", old, 480), label: `前 ${clock(old.start)} ${old.beatId}` });
        pairs.push({ image: await still("after", entry, 480), label: `後 ${clock(entry.start)} ${entry.beatId}` });
      }
      phone.push({ image: await still("after", entry, 390), label: `${clock(entry.start)} ${entry.beatId}` });
    }
    const sheets: string[] = [];
    const sheet = async (file: string, title: string, frames: typeof pairs, columns: number, width: number) => {
      await renderer.contactSheet({ title, frames, columns, cellWidth: width, cellHeight: Math.round((width * 9) / 16) }, path.join(dir, file));
      sheets.push(file);
    };
    for (let i = 0; i * 32 < pairs.length; i++) await sheet(`before-after-${i + 1}.png`, `${beforeSlug} → ${slug} (${i + 1})`, pairs.slice(i * 32, i * 32 + 32), 4, 480);
    // スマートフォンの横幅(約390px)で並べ、主役と主要な言葉が読めるかを見る
    for (let i = 0; i * 24 < phone.length; i++) await sheet(`phone-${i + 1}.png`, `スマートフォン相当の縮小表示 (${i + 1})`, phone.slice(i * 24, i * 24 + 24), 3, 390);

    for (const clip of clips) {
      await renderer.compare(
        { title: `${clip.label}  (${clock(clip.range.from)}〜)`, before: clip.files.before, after: clip.files.after },
        Math.floor(clip.seconds * 30) - 1,
        path.join(dir, `compare-${clip.id}.mp4`),
      );
      log(`  比較クリップ: compare-${clip.id}.mp4`);
    }

    const stats = async (projectSlug: string, entries: VisualPlanEntry[], video: string) => {
      const visuals = shotsOf(loadVariants(projectSlug, name)[0]).map((s) => s.visual);
      const list = samples(entries);
      return {
        screens: visuals.length,
        box: visuals.filter(isBoxVisual).length,
        boxRun: longestBoxRun(visuals),
        scenes: visuals.filter((v) => v.type === "scene" || v.type === "metaphor" || v.type === "storybook").length,
        characters: Math.round(visuals.reduce((a, v) => a + labelDensity(v).characters, 0) / visuals.length),
        longest: Math.max(...visuals.map((v) => labelDensity(v).longest)),
        loops: entries.filter((e) => e.accent?.id).length,
        ...measureSummary(list, await measureScreens(video, list)),
      };
    };
    const a = await stats(beforeSlug, before, videos.before);
    const b = await stats(slug, after, videos.after);
    const percent = (n: number) => `${Math.round(n * 100)}%`;
    const rows: [string, string | number, string | number][] = [
      ["画面の数", a.screens, b.screens],
      ["箱と線の画面", a.box, b.box],
      ["箱と線の画面の最大連続", a.boxRun, b.boxRun],
      ["人物・物が状態を変えるアニメの画面", a.scenes, b.scenes],
      ["余白の小物がある画面", a.loops, b.loops],
      ["図中の文字数(1画面の平均)", a.characters, b.characters],
      ["図中の最も長い言葉の字数", a.longest, b.longest],
      ["図・アニメの主役の横幅(中央値)", percent(a.medianWidth), percent(b.medianWidth)],
      ["図・アニメの主役の面積(中央値)", percent(a.medianArea), percent(b.medianArea)],
      ["主役の横幅が55%未満の画面", a.smallScreens, b.smallScreens],
      ["言葉に合わせた更新のうち、画面上で確認できた数", `${a.visibleEvents}/${a.events}`, `${b.visibleEvents}/${b.events}`],
      ["更新の前後で変わる画素の割合(中央値)", `${(a.medianChange * 100).toFixed(1)}%`, `${(b.medianChange * 100).toFixed(1)}%`],
    ];
    writeJson(path.join(dir, "review.json"), { before: { slug: beforeSlug, ...a }, after: { slug, ...b } });
    const report = path.join(dir, "review.md");
    writeAtomic(
      report,
      [
        `# 映像の前後比較: ${beforeSlug} → ${slug}`,
        "",
        "同じ測り方で両方の動画を調べた値。画素の測定なので、意味の伝わり方と読みやすさは下の画像と動画を見て確認する。",
        "",
        "| 項目 | 前 | 後 |",
        "|---|---:|---:|",
        ...rows.map(([label, x, y]) => `| ${label} | ${x} | ${y} |`),
        "",
        "## 画像",
        "",
        ...sheets.map((s) => `- ${s}`),
        "",
        "## 比較クリップ(左が前、右が後)",
        "",
        ...clips.map((c) => `- compare-${c.id}.mp4: ${c.label}(${c.beats.join(", ")})`),
        "",
      ].join("\n"),
    );
    return report;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
