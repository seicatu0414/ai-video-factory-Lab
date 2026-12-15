// 画風の合成テスト動画を描く。使い方: npx tsx tools/storybook/style-test.ts <piecesDir> <outDir>
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
const [dir, out] = process.argv.slice(2);
const pub = path.join(out, "public");
rmSync(pub, { recursive: true, force: true });
mkdirSync(pub, { recursive: true });
const files = { house1: "flat_house_piece_s9301_cut.png", house2: "flat_house_piece_s9302_cut.png", bank: "pc_bank_s9402_cut.png", tree: "pc_tree_s9501_cut.png", flatbg: "flat_town_A_s9102.png" };
for (const f of Object.values(files)) copyFileSync(path.join(dir, f), path.join(pub, f));
const aspects = { house1: 678 / 779, house2: 625 / 744, bank: 742 / 765, tree: 670 / 808 };
const serveUrl = await bundle({ entryPoint: path.resolve("src/video/index.tsx"), publicDir: pub, outDir: path.join(out, "bundle") });
for (const mode of ["layers", "flatbg"] as const) {
  const inputProps = { mode, pieces: files, aspects };
  const composition = await selectComposition({ serveUrl, id: "StyleTest", inputProps });
  const file = path.join(out, `style-test-${mode}.mp4`);
  await renderMedia({ serveUrl, composition, inputProps, codec: "h264", outputLocation: file, chromiumOptions: { gl: "swangle" } });
  console.log(file);
}
