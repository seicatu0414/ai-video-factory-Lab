// 映像確認用の静止画。各ビートの「動作 i の開始 + 1.2秒」のフレームを書き出す。
// 使い方: npx tsx tools/storybook/stills.ts <slug> <variant> <outDir> [sceneId...]
import path from "node:path";
import { mkdirSync } from "node:fs";
import { loadConfig } from "../../src/core/config";
import { loadVariants } from "../../src/domain/project";
import { Renderer } from "../../src/pipeline/render";

const [slug, variantName, outDir, ...only] = process.argv.slice(2);
const config = loadConfig(process.env.STILLS_GL ? { video: { gl: process.env.STILLS_GL } } : {});
const renderer = new Renderer(config, slug, (m) => console.log(m));
const variant = loadVariants(slug, variantName)[0];
const { jobs } = renderer.jobs(variant);
mkdirSync(outDir, { recursive: true });
for (const job of jobs) {
  if (only.length && !only.includes(job.sceneId)) continue;
  const cues = job.props.current.cues ?? [0];
  const frames = [...new Set(cues.map((c) => Math.min(job.props.durationFrames - 2, c + 36)))];
  for (const [i, f] of frames.entries()) {
    const out = path.join(outDir, `${job.key.replace(/[#/]/g, "_")}-${i}.jpg`);
    await renderer.still(job.props, f, out, variant.script.kind === "long" ? 0.5 : 0.4);
    console.log(out);
  }
}
