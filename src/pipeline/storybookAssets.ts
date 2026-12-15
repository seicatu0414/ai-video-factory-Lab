/**
 * 飛び出す絵本の素材(背景・人物・小物・効果)を外部のアセット領域から描画用の public/avf/ へ配る。
 * アセット領域の場所は環境変数 AVF_ASSET_ROOT か config の storybook.assetRoot で指定する(ドライブ名をコードに書かない)。
 * 同じドライブならハードリンクで配り、ファイルを複製しない。採用済み(status: approved)の素材だけを配る。
 */
import { copyFileSync, existsSync, linkSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import { expandEnv } from "../core/config";
import { ensureDir, hashOf } from "../core/fsx";

export const STORYBOOK_KINDS = ["backgrounds", "characters", "objects", "effects"] as const;
const MEDIA = /\.(png|jpe?g|webp|mp4|webm)$/i;

export function storybookAssetRoot(config: Config): string | null {
  const raw = process.env.AVF_ASSET_ROOT ?? config.storybook.assetRoot;
  return raw ? path.resolve(expandEnv(raw)) : null;
}

interface LibraryFile {
  /** public からの相対パス(avf/<kind>/<id>/<file>) */
  served: string;
  source: string;
  size: number;
  mtimeMs: number;
}

/** 採用済み素材のファイル一覧 */
export function storybookLibrary(config: Config): LibraryFile[] {
  const root = storybookAssetRoot(config);
  if (!root || !existsSync(root)) return [];
  const out: LibraryFile[] = [];
  for (const kind of STORYBOOK_KINDS) {
    const kindDir = path.join(root, kind);
    if (!existsSync(kindDir)) continue;
    for (const id of readdirSync(kindDir).sort()) {
      const dir = path.join(kindDir, id);
      const metaFile = path.join(dir, "metadata.json");
      if (!existsSync(metaFile)) continue;
      const meta = JSON.parse(readFileSync(metaFile, "utf8")) as { status?: string };
      if (meta.status !== "approved") continue;
      for (const file of readdirSync(dir).sort()) {
        if (!MEDIA.test(file)) continue;
        const source = path.join(dir, file);
        const st = statSync(source);
        out.push({ served: `avf/${kind}/${id}/${file}`, source, size: st.size, mtimeMs: st.mtimeMs });
      }
    }
  }
  return out;
}

/** 素材の差し替えで描画キャッシュを無効にするための印 */
export function storybookStamp(config: Config): string {
  return hashOf(storybookLibrary(config).map((f) => [f.served, f.size, Math.round(f.mtimeMs)]));
}

/** public/avf/ に素材を配る。戻り値は配ったファイル数と、複製になった(別ドライブ)数 */
export function serveStorybookLibrary(config: Config, publicDir: string): { linked: number; copied: number } {
  let linked = 0;
  let copied = 0;
  for (const f of storybookLibrary(config)) {
    const target = path.join(publicDir, ...f.served.split("/"));
    ensureDir(path.dirname(target));
    try {
      linkSync(f.source, target);
      linked++;
    } catch {
      copyFileSync(f.source, target);
      copied++;
    }
  }
  return { linked, copied };
}
