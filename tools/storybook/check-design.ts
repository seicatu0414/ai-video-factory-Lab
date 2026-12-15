// 映像設計の構造チェック(動作の順序、言葉の実在、ビート順)。使い方: npx tsx tools/storybook/check-design.ts <slug>
import { loadVariants } from "../../src/domain/project";
import { designProblems } from "../../src/pipeline/shots";
const slug = process.argv[2];
let n = 0;
for (const v of loadVariants(slug)) {
  const p = designProblems(v);
  n += p.length;
  console.log(`${v.name}: ${p.length ? p.join("\n  ") : "OK"}`);
}
process.exit(n ? 1 : 0);
