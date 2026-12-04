import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Config } from "../core/config";
import type { Variant } from "../domain/project";
import type { Dossier, Source } from "../domain/schema";
import { charLength } from "../shared/text";

export interface Finding {
  level: "error" | "warn" | "info";
  where: string;
  message: string;
}

/** 空白・引用符の表記揺れだけを吸収して、引用が本文に実在するかを調べる。 */
export function normalizeForQuote(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, "")
    .toLowerCase()
    // 本文に挟まる脚注番号などは無視する
    .replace(/\[(?:\d+|citationneeded|pageneeded|要出典|要ページ番号)\]/g, "");
}

const HEDGE = /(といわれ|とされ|そうです|という説|説があ|説も|伝え|言い伝え|俗に|らしい|可能性|かもしれ|考えられ|はっきりしな|定かではな|諸説|とも言え|のではないでしょうか|ようです|とみられ|と語られ|見方|分かれ|異なる)/;
const FACTLIKE = /(\d{3,4}\s*年|\d+\s*世紀|紀元|年代|『[^』]+』|によれば|によると)/;

export function checkDossier(dossier: Dossier, sources: Source[], root: string): Finding[] {
  const out: Finding[] = [];
  const texts = new Map<string, string>();
  for (const s of sources) {
    const file = s.textFile ? path.join(root, s.textFile) : undefined;
    if (file && existsSync(file)) texts.set(s.id, normalizeForQuote(readFileSync(file, "utf8")));
  }
  const ids = new Set<string>();
  for (const claim of dossier.claims) {
    const where = `主張 ${claim.id}`;
    const add = (level: Finding["level"], message: string) => out.push({ level, where, message });
    if (ids.has(claim.id)) add("error", "主張IDが重複しています");
    ids.add(claim.id);
    if (claim.status !== "interpretation" && claim.status !== "unverified" && claim.evidence.length === 0) {
      add("error", "根拠となる出典がありません");
    }
    for (const e of claim.evidence) {
      if (!sources.some((s) => s.id === e.sourceId)) {
        add("error", `存在しない出典 ${e.sourceId} を参照しています`);
        continue;
      }
      const text = texts.get(e.sourceId);
      if (text === undefined) add("warn", `出典 ${e.sourceId} の本文が保存されておらず、引用を照合できません`);
      else if (normalizeForQuote(e.quote).length < 8) add("error", `引用が短すぎて根拠になりません (${e.sourceId})`);
      else if (!text.includes(normalizeForQuote(e.quote))) {
        add("error", `引用が出典 ${e.sourceId} の本文に見つかりません: 「${e.quote.slice(0, 60)}」`);
      }
    }
    if (claim.importance === "key" && claim.status === "fact" && claim.evidence.length > 0) {
      const strong = claim.evidence.some((e) => sources.find((s) => s.id === e.sourceId)?.kind !== "tertiary");
      if (!strong) add("warn", "重要な史実の根拠が三次資料(Wikipedia等)のみです。一次資料か事典類で確認してください");
    }
  }
  return out;
}

export function checkScript(config: Config, variant: Variant, dossier: Dossier): Finding[] {
  const { name, script } = variant;
  const out: Finding[] = [];
  const claims = new Map(dossier.claims.map((c) => [c.id, c]));
  const seen = new Map<string, string>();
  let questions = 0;
  let chars = 0;

  for (const [i, scene] of script.scenes.entries()) {
    let sceneChars = 0;
    for (const [j, n] of scene.narration.entries()) {
      const where = `${name} シーン${i + 1}(${scene.id}) 文${j + 1}`;
      const add = (level: Finding["level"], message: string) => out.push({ level, where, message });
      const length = charLength(n.text);
      chars += charLength(n.reading ?? n.text);
      sceneChars += length;
      const used = n.claimIds.map((id) => {
        const claim = claims.get(id);
        if (!claim) add("error", `存在しない主張ID ${id}`);
        return claim;
      });
      if (used.some((c) => c?.status === "unverified")) add("error", "未確認の主張を使っています");
      if (used.some((c) => c && (c.status === "folk" || c.status === "disputed")) && !HEDGE.test(n.text)) {
        add("warn", `俗説・諸説ありの内容を断定している可能性: 「${n.text}」`);
      }
      if (n.claimIds.length === 0 && FACTLIKE.test(n.text)) {
        add("warn", `事実を述べているのに主張IDがありません: 「${n.text}」`);
      }
      // 数字は、紐づく主張か引用の中に現れていること
      const support = used.map((c) => (c ? `${c.text} ${c.evidence.map((e) => e.quote).join(" ")}` : "")).join(" ");
      for (const num of n.claimIds.length ? (n.text.normalize("NFKC").match(/\d{2,}/g) ?? []) : []) {
        if (!support.normalize("NFKC").replace(/,/g, "").includes(num)) {
          add("warn", `数値 ${num} が紐づく主張・引用に含まれていません`);
        }
      }
      if (length > 90) add("warn", `一文が長すぎます(${length}字)`);
      if (/(衝撃|ヤバ|やばい|驚愕|閲覧注意|知らないと損|必見|ガチで)/.test(n.text)) add("warn", `煽り表現: 「${n.text}」`);
      if (/(ですよね[？?]|でしょうか[？?。]?$|みなさん|皆さん|あなたは)/.test(n.text)) questions++;
      const key = n.text.replace(/[、。\s]/g, "");
      if (key.length > 12 && seen.has(key)) add("warn", `同じ文の繰り返しです (${seen.get(key)})`);
      seen.set(key, where);
    }
    const visual = scene.visual;
    if (visual.type === "quote") {
      const found = dossier.claims.some((c) =>
        c.evidence.some(
          (e) => e.sourceId === visual.sourceId && normalizeForQuote(e.quote).includes(normalizeForQuote(visual.text)),
        ),
      );
      if (!found) {
        out.push({ level: "error", where: `${name} シーン${i + 1}`, message: "画面の引用文が、記録した引用と一致しません(創作の疑い)" });
      }
    }
    const seconds = (sceneChars / config.quality.charsPerMinute) * 60;
    if (!variant.beats?.[scene.id] && seconds > config.quality.maxSceneSec) {
      out.push({ level: "warn", where: `${name} シーン${i + 1}`, message: `同じ画面が約${Math.round(seconds)}秒続きます。分割を検討してください` });
    }
  }

  const add = (level: Finding["level"], message: string) => out.push({ level, where: name, message });
  const estimated = (chars / config.quality.charsPerMinute) * 60;
  add("info", `ナレーション ${chars}字 / 推定 ${Math.round(estimated)}秒`);
  if (questions > Math.max(1, script.scenes.length / 5)) add("warn", `視聴者への問いかけが多めです(${questions}回)`);
  if (script.sample) add("info", "サンプル台本のため尺の下限は適用しません");
  else if (script.kind === "long") {
    if (!dossier.sufficiency.longViable) add("error", `調査で長尺化は不可と判定されています: ${dossier.sufficiency.reason}`);
    if (estimated < config.quality.longMinSec) add("warn", "長尺の目安(10分)に届きません。引き延ばさず、短尺にするか素材を追加してください");
    if (estimated > config.quality.longMaxSec) add("warn", "長尺の目安(20分)を超えます");
  } else if (estimated < config.quality.shortMinSec || estimated > config.quality.shortMaxSec) {
    add("warn", `Shortsの尺の目安(${config.quality.shortMinSec}〜${config.quality.shortMaxSec}秒)から外れます`);
  }
  return out;
}

export function findingsMarkdown(title: string, findings: Finding[]): string {
  const count = (level: Finding["level"]) => findings.filter((f) => f.level === level).length;
  return [
    `# ${title}`,
    "",
    `エラー ${count("error")} / 注意 ${count("warn")}`,
    "",
    "自動チェックは引用の実在と紐づけを確認するもので、内容が正しいことは保証しない。公開前に出典を人が確認する。",
    "",
    ...findings.map((f) => `- **${{ error: "エラー", warn: "注意", info: "情報" }[f.level]}** [${f.where}] ${f.message}`),
    "",
  ].join("\n");
}
