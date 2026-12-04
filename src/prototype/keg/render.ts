/**
 * 試作の描画。ブラック・スワン版の該当する語りの音声に、動作を合わせる。
 * 使い方: npx tsx src/prototype/keg/render.ts [slug]
 */
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { ensureDir, readJson, writeJson } from "../../core/fsx";
import { dataRoot, outputRoot, projectPaths, ROOT } from "../../core/paths";
import { timelineFile } from "../../pipeline/audio";
import type { Timeline } from "../../pipeline/timeline";

const slug = process.argv[2] ?? "black-swan-finance-v2";
const timeline = readJson<Timeline>(timelineFile(slug, "long"));
const sentence = timeline.scenes.flatMap((s) => s.sentences).find((s) => s.text.includes("火薬の樽の上に"));
if (!sentence) throw new Error("「火薬の樽の上に」を含む語りがありません。");

const fps = timeline.fps;
const leadFrames = Math.round(fps * 0.6);
const voiceFrames = Math.ceil((sentence.endSec - sentence.startSec) * fps);
// 言葉が読まれる位置は、文字数の割合で近似する
const at = (word: string) => leadFrames + Math.round(voiceFrames * (sentence.text.indexOf(word) / sentence.text.length));
const arrive = at("火薬の樽");
const props = {
  sentence: sentence.text,
  leadFrames,
  voiceFrames,
  durationFrames: leadFrames + voiceFrames + Math.round(fps * 2.4),
  cues: { walk: Math.max(0, arrive - Math.round(fps * 3)), arrive, sit: at("座っている"), reveal: at("ようだ") + Math.round(fps * 0.4) },
};

const out = ensureDir(path.join(outputRoot(), "_prototypes", "powder-keg"));
const publicDir = ensureDir(path.join(dataRoot(), "build", "prototype-keg", "public"));
copyFileSync(path.join(projectPaths(slug).root, sentence.file), path.join(publicDir, "voice.wav"));
await ensureBrowser();
const serveUrl = await bundle({
  entryPoint: path.join(ROOT, "src", "prototype", "keg", "Keg.tsx"),
  publicDir,
  outDir: path.join(dataRoot(), "build", "prototype-keg", "bundle"),
});
const composition = await selectComposition({ serveUrl, id: "Keg", inputProps: props });
await renderMedia({ serveUrl, composition, inputProps: props, codec: "h264", crf: 20, pixelFormat: "yuv420p", colorSpace: "bt709", outputLocation: path.join(out, "powder-keg.mp4") });
const stills = [props.cues.walk + 30, props.cues.arrive, props.cues.sit + 10, props.durationFrames - 20];
for (const [i, frame] of stills.entries()) {
  await renderStill({ serveUrl, composition, inputProps: props, frame, output: path.join(out, `still-${i + 1}.jpg`), imageFormat: "jpeg", scale: 0.4 });
}
writeJson(path.join(out, "plan.json"), {
  status: "試作(未承認)",
  metaphor: "火薬の樽の上に座っているようだ",
  meaning: "表面的な安定の背後にある潜在的な危険",
  sourceVoice: `${slug}/${sentence.file}`,
  fps,
  actions: [
    { action: "walk_in", frame: props.cues.walk, trigger: "before_phrase" },
    { action: "stop_at_barrel", frame: props.cues.arrive, trigger: "火薬の樽" },
    { action: "sit_on_barrel", frame: props.cues.sit, trigger: "座っている" },
    { action: "barrel_wobble_and_reveal_fuse", frame: props.cues.reveal, trigger: "after_phrase" },
    { action: "hold", frame: props.durationFrames, trigger: "beat_end" },
  ],
});
console.log(`試作: ${path.join(out, "powder-keg.mp4")} (${(props.durationFrames / fps).toFixed(1)}秒)`);
