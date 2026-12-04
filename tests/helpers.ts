import { cpSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, type Config } from "../src/core/config";
import { closeDb, ensureProject } from "../src/core/db";
import { ROOT } from "../src/core/paths";
import { importSample } from "../src/pipeline/generate";

/** output/ と data/ を一時フォルダに隔離する。利用者の制作データには触れない。 */
export function tempWorkdir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "atvf-test-"));
  process.env.ATVF_WORKDIR = dir;
  return {
    dir,
    cleanup: () => {
      closeDb();
      delete process.env.ATVF_WORKDIR;
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const testConfig = (over: Record<string, unknown> = {}): Config =>
  loadConfig({ tts: { provider: "mock" }, assets: { provider: "none" }, ...over });

export function sampleProject(slug = "black-swan"): string {
  ensureProject(slug, "ブラック・スワン");
  importSample(slug, path.join("samples", "black-swan"));
  return slug;
}

export const copySample = (to: string) =>
  cpSync(path.join(ROOT, "samples", "black-swan"), to, { recursive: true });
