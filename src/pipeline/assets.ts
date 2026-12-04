import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import { ensureDir, hashOf, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { cacheDir, projectPaths } from "../core/paths";
import type { Variant } from "../domain/project";
import { AssetSchema, type Asset, type AssetManifest } from "../domain/schema";
import { CommonsAssets, judgeLicense, type CommonsCandidate } from "../providers/assets";
import { shotsOf } from "./shots";

export const sceneKey = (variant: string, sceneId: string) => `${variant}/${sceneId}`;

export function loadAssetManifest(slug: string): AssetManifest {
  return (
    readJsonIfExists<AssetManifest>(projectPaths(slug).assetsManifest) ?? { assets: [], scenes: {}, notes: [] }
  );
}

const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");

/** images/manual/<variant>-<sceneId>.(png|jpg) と同名 .json があれば最優先で使う。 */
function manualAsset(slug: string, variant: string, id: string): Asset | string | undefined {
  const dir = path.join(projectPaths(slug).images, "manual");
  for (const base of [`${variant}-${id}`, id]) {
    for (const ext of ["png", "jpg"]) {
      const file = path.join(dir, `${base}.${ext}`);
      if (!existsSync(file)) continue;
      const meta = readJsonIfExists<Record<string, unknown>>(path.join(dir, `${base}.json`));
      const hash = sha(readFileSync(file));
      const parsed = AssetSchema.safeParse({
        retrievedAt: new Date().toISOString(),
        ...meta,
        id: `m-${hash.slice(0, 10)}`,
        file: `manual/${base}.${ext}`,
        sha256: hash,
      });
      if (!parsed.success || !parsed.data.commercialAllowed) {
        return `${base}.${ext}: 権利情報(${base}.json)が不足、または商用利用不可のため使用しません`;
      }
      return parsed.data;
    }
  }
  return undefined;
}

export async function collectAssets(
  config: Config,
  slug: string,
  variants: Variant[],
  options: { force?: boolean; forceScenes?: string[]; offline?: boolean; log?: (m: string) => void } = {},
): Promise<AssetManifest> {
  const log = options.log ?? (() => {});
  const p = projectPaths(slug);
  const manifest = loadAssetManifest(slug);
  const commons = new CommonsAssets(config);
  manifest.notes = [];
  const used = new Set<string>();
  let downloaded = 0;

  const assign = (key: string, asset: Asset) => {
    const i = manifest.assets.findIndex((a) => a.id === asset.id);
    if (i >= 0) manifest.assets[i] = asset;
    else manifest.assets.push(asset);
    manifest.scenes[key] = asset.id;
    used.add(asset.id);
  };

  for (const variant of variants) {
    for (const shot of shotsOf(variant)) {
      const key = sceneKey(variant.name, shot.key);
      // 手動素材のファイル名には # を使わない
      const manual = manualAsset(slug, variant.name, shot.key.replace("#", "-"));
      if (typeof manual === "string") manifest.notes.push(manual);
      else if (manual) {
        assign(key, manual);
        continue;
      }
      if (shot.visual.type !== "image") {
        delete manifest.scenes[key];
        continue;
      }
      const visual = shot.visual;
      const request = hashOf({ q: visual.query, f: visual.commonsFile ?? null, sa: config.assets.allowShareAlike });
      const force = options.force || options.forceScenes?.some((f) => key === f || key.startsWith(`${f}#`));
      const current = manifest.assets.find((a) => a.id === manifest.scenes[key]);
      const requests = (manifest.requests ??= {});
      if (!force && current && requests[key] === request && existsSync(path.join(p.images, current.file))) {
        used.add(current.id);
        continue;
      }
      const requestFile = path.join(cacheDir("assets"), `${request}.json`);
      const cached = readJsonIfExists<Asset>(requestFile);

      // --force のときは今の画像を避けて、次の候補を選ぶ
      if (!force && cached && existsSync(path.join(cacheDir("assets"), path.basename(cached.file)))) {
        ensureDir(p.images);
        copyFileSync(path.join(cacheDir("assets"), path.basename(cached.file)), path.join(p.images, cached.file));
        assign(key, cached);
        requests[key] = request;
        continue;
      }
      manifest.scenes[key] = null;
      if (options.offline || config.assets.provider === "none") {
        manifest.notes.push(`${key}: 素材取得を行わず、版画風イラストで代替`);
        continue;
      }
      try {
        const { candidates, rejected } = await commons.find(visual.query, visual.commonsFile);
        const pool: CommonsCandidate[] = candidates.filter(
          (c) => visual.commonsFile || !manifest.assets.some((a) => a.sourceUrl === c.asset.sourceUrl && used.has(a.id)),
        );
        const start = force && current ? pool.findIndex((c) => c.asset.sourceUrl === current.sourceUrl) + 1 : 0;
        const pick = pool[start % Math.max(1, pool.length)];
        if (!pick) {
          manifest.notes.push(
            `${key}: 条件に合う素材がないため版画風イラストで代替 (${rejected.slice(0, 3).join(" / ") || "検索結果なし"})`,
          );
          continue;
        }
        const data = await commons.download(pick);
        const hash = sha(data);
        const file = `${hash.slice(0, 16)}.${pick.extension}`;
        writeAtomic(path.join(cacheDir("assets"), file), data);
        writeAtomic(path.join(p.images, file), data);
        const asset: Asset = { ...pick.asset, id: `c-${hash.slice(0, 10)}`, file, sha256: hash };
        writeJson(requestFile, asset);
        assign(key, asset);
        requests[key] = request;
        downloaded++;
      } catch (error) {
        // 一時的な失敗は次回の実行で再取得する
        manifest.notes.push(`${key}: 素材取得に失敗 (${(error as Error).message.split("\n")[0]})`);
      }
    }
  }

  const known = new Set(
    Object.entries(manifest.scenes)
      .map(([, id]) => id)
      .filter(Boolean),
  );
  manifest.assets = manifest.assets.filter((a) => known.has(a.id));
  writeJson(p.assetsManifest, manifest);
  log(`  素材: ${manifest.assets.length} 点 (今回取得 ${downloaded})`);
  for (const note of manifest.notes) log(`  注意: ${note}`);
  return manifest;
}

export interface LicenseIssue {
  assetId: string;
  message: string;
}

export function checkLicenses(config: Config, slug: string): LicenseIssue[] {
  const p = projectPaths(slug);
  return loadAssetManifest(slug).assets.flatMap((a): LicenseIssue[] => {
    const issues: LicenseIssue[] = [];
    const add = (message: string) => issues.push({ assetId: a.id, message: `${a.title}: ${message}` });
    const file = path.join(p.images, a.file);
    if (!existsSync(file)) add("ファイルがありません");
    else if (sha(readFileSync(file)) !== a.sha256) add("取得後にファイルが変更されています");
    if (a.kind === "commons" && !judgeLicense(a.license, config.assets.allowShareAlike).ok) add(`使用できないライセンス ${a.license}`);
    if (!a.commercialAllowed) add("商用利用不可");
    if (a.creditRequired && !a.credit) add("クレジットがありません");
    if (!a.sourceUrl || !a.license) add("取得元またはライセンスが未記録");
    return issues;
  });
}
