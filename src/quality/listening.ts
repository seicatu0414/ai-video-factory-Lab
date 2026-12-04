/** 聞き流しでも追える原稿かを調べる。日付と数値の密度、留保表現の繰り返し、文の長さ。 */
import type { Variant } from "../domain/project";
import type { Sentence } from "../domain/schema";
import { shotsOf } from "../pipeline/shots";
import { charLength } from "../shared/text";
import type { Finding } from "./factcheck";

const DATE = /(?<!\d)(?:\d{4}年(?:\d{1,2}月(?:\d{1,2}日)?)?|\d{1,2}月(?:\d{1,2}日)?|\d{1,2}日(?![間目]))/g;
const AMOUNT = "(?:年|か月|カ月|日間|週間|ドル|円|フラン|パーセント|%|割|倍|ポイント|人|社|件|つの機関|機関)";
// 「5分の1」は一つの数。漢数字は量を表す単位が続くときだけ数える(「一つ目」「一日」は数えない)
const NUMBER = new RegExp(
  `[\\d一二三四五六七八九十]+分の[\\d一二三四五六七八九十]+|\\d+(?:\\.\\d+)?|[二三四五六七八九数]?[十百千万億兆][二三四五六七八九十百千万億兆]*(?=${AMOUNT})|[二三四五六七八九数](?=${AMOUNT})`,
  "g",
);

export function figures(text: string): { dates: string[]; numbers: string[] } {
  const normalized = text.normalize("NFKC").replace(/,/g, "");
  const dates = normalized.match(DATE) ?? [];
  const numbers = normalized.replace(DATE, "。").match(NUMBER) ?? [];
  return { dates, numbers };
}

const HEDGE = /と呼ばれ|と言われ|といわれ|とされ|という説|という記述|かもしれ|とみられ/;
const MAX_SENTENCE = 60;

export interface ListeningStats {
  sentences: number;
  characters: number;
  dates: number;
  numbers: number;
  hedged: number;
  averageSentence: number;
}

export function listeningStats(sentences: Sentence[]): ListeningStats {
  const all = sentences.map((s) => ({ ...figures(s.text), length: charLength(s.text), hedged: HEDGE.test(s.text) }));
  const sum = (f: (x: (typeof all)[number]) => number) => all.reduce((a, x) => a + f(x), 0);
  const characters = sum((x) => x.length);
  return {
    sentences: all.length,
    characters,
    dates: sum((x) => x.dates.length),
    numbers: sum((x) => x.numbers.length),
    hedged: sum((x) => (x.hedged ? 1 : 0)),
    averageSentence: Number((characters / Math.max(1, all.length)).toFixed(1)),
  };
}

export function checkListening(variant: Variant): Finding[] {
  const out: Finding[] = [];
  const add = (level: Finding["level"], where: string, message: string) => out.push({ level, where: `${variant.name} ${where}`, message });
  for (const shot of shotsOf(variant)) {
    const sentences = variant.script.scenes[shot.sceneIndex].narration.slice(shot.sentenceFrom, shot.sentenceTo + 1);
    const found = sentences.map((s) => figures(s.text));
    const strong = [...found.flatMap((f) => f.dates), ...found.flatMap((f) => f.numbers)];
    if (strong.length > 1) add("warn", shot.key, `ひと区切りに日付・数値が${strong.length}個あります(${strong.join("、")})。一つに絞れないか確認してください`);
  }
  const sentences = variant.script.scenes.flatMap((s) => s.narration.map((n) => ({ ...n, scene: s.id })));
  sentences.forEach((s, i) => {
    if (charLength(s.text) > MAX_SENTENCE) add("warn", s.scene, `一文が長めです(${charLength(s.text)}字): 「${s.text}」`);
    if (i > 0 && HEDGE.test(s.text) && HEDGE.test(sentences[i - 1].text)) add("warn", s.scene, `留保する言い回しが続いています: 「${s.text}」`);
  });
  const stats = listeningStats(sentences);
  add(
    "info",
    "聞きやすさ",
    `${stats.sentences}文・平均${stats.averageSentence}字、日付 ${stats.dates}、数値 ${stats.numbers}、留保表現のある文 ${stats.hedged}`,
  );
  return out;
}
