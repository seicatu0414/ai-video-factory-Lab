import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { readJson } from "../core/fsx";
import { outputRoot } from "../core/paths";
import { listVariantNames } from "../domain/project";
import type { Script } from "../domain/schema";

const GRAM = 5;

export const narrationText = (script: Script) => script.scenes.flatMap((s) => s.narration.map((n) => n.text)).join("");

export function shingles(text: string): Set<string> {
  const chars = [...text.normalize("NFKC").replace(/[\s、。,.！？!?「」『』（）()]/g, "")];
  return new Set(Array.from({ length: Math.max(0, chars.length - GRAM + 1) }, (_, i) => chars.slice(i, i + GRAM).join("")));
}

/** 短い方の台本のうち、相手にも現れる文字列の割合(0..1)。 */
export function containment(a: Set<string>, b: Set<string>): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  if (small.size === 0) return 0;
  let shared = 0;
  for (const g of small) if (large.has(g)) shared++;
  return shared / small.size;
}

export interface SimilarityHit {
  variant: string;
  otherSlug: string;
  otherVariant: string;
  score: number;
  sameTerm: boolean;
  sameShape: boolean;
}

/** 他の用語の台本と、本文の重複・用語の重複・構成の重複を調べる。 */
export function compareWithPast(slug: string, variants: { name: string; script: Script }[]): SimilarityHit[] {
  const root = outputRoot();
  if (!existsSync(root)) return [];
  const others = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== slug)
    .flatMap((e) =>
      listVariantNames(e.name).map((variant) => ({
        slug: e.name,
        variant,
        script: readJson<Script>(path.join(root, e.name, "scripts", `${variant}.json`)),
      })),
    );
  return variants.flatMap(({ name, script }) => {
    const mine = shingles(narrationText(script));
    return others
      .map((o) => ({
        variant: name,
        otherSlug: o.slug,
        otherVariant: o.variant,
        score: Number(containment(mine, shingles(narrationText(o.script))).toFixed(3)),
        sameTerm: o.script.term === script.term,
        sameShape: o.script.storyShape === script.storyShape && name === "long" && o.variant === "long",
      }))
      .filter((h) => h.score >= 0.05 || h.sameTerm || h.sameShape);
  });
}

/** 同じ用語内で、Shorts が長尺の切り抜きになっていないか。 */
export function shortsOverlap(variants: { name: string; script: Script }[]): { short: string; score: number }[] {
  const long = variants.find((v) => v.name === "long");
  if (!long) return [];
  const base = shingles(narrationText(long.script));
  return variants
    .filter((v) => v.name.startsWith("short-"))
    .map((v) => ({ short: v.name, score: Number(containment(shingles(narrationText(v.script)), base).toFixed(3)) }));
}
