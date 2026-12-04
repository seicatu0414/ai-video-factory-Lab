import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** テストでは ATVF_WORKDIR を指定して output/ と data/ を隔離する。 */
export function workRoot(): string {
  return process.env.ATVF_WORKDIR ? path.resolve(process.env.ATVF_WORKDIR) : ROOT;
}

export const outputRoot = () => path.join(workRoot(), "output");
export const dataRoot = () => path.join(workRoot(), "data");
export const cacheDir = (kind: string) => path.join(dataRoot(), "cache", kind);

export interface ProjectPaths {
  root: string;
  dossier: string;
  researchMd: string;
  sources: string;
  sourceTexts: string;
  llm: string;
  scripts: string;
  longMd: string;
  shortsDir: string;
  audio: string;
  images: string;
  assetsManifest: string;
  build: string;
  metadata: string;
  thumbnail: string;
  costReport: string;
  factcheck: string;
  qaJson: string;
  qaMd: string;
}

export function projectPaths(slug: string): ProjectPaths {
  const root = path.join(outputRoot(), slug);
  const j = (...p: string[]) => path.join(root, ...p);
  return {
    root,
    dossier: j("dossier.json"),
    researchMd: j("research.md"),
    sources: j("sources.json"),
    sourceTexts: j("sources"),
    llm: j("llm"),
    scripts: j("scripts"),
    longMd: j("long-script.md"),
    shortsDir: j("shorts"),
    audio: j("audio"),
    images: j("images"),
    assetsManifest: j("images", "assets.json"),
    build: j("build"),
    metadata: j("metadata.json"),
    thumbnail: j("thumbnail.png"),
    costReport: j("cost-report.json"),
    factcheck: j("factcheck.md"),
    qaJson: j("qa-report.json"),
    qaMd: j("qa-report.md"),
  };
}
