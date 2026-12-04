/** 日本語の折り返しと字幕分割。Node と Remotion の両方から使う(外部依存なし)。 */

const NO_LINE_START = /^[、。，．・：；？！ー～）」』】〕〉》ゃゅょっぁぃぅぇぉゎャュョッァィゥェォヮ々%％\)\]!?,.]/u;
const NO_LINE_END = /[（「『【〔〈《\(\[]$/u;

const segmenter = new Intl.Segmenter("ja", { granularity: "word" });

export const charLength = (text: string): number => [...text].length;

/** 禁則を考慮して、折り返してよい単位に分ける。 */
export function breakUnits(text: string): string[] {
  const units: string[] = [];
  let carry = "";
  for (const { segment } of segmenter.segment(text)) {
    const last = units.length - 1;
    // 助詞などの短いひらがな語は直前の語につけて、行頭に孤立させない
    const particle = /^[ぁ-ん]{1,2}$/u.test(segment);
    if (last >= 0 && !carry && (NO_LINE_START.test(segment) || (particle && !/[、。」』）]$/u.test(units[last])))) {
      units[last] += segment;
    } else if (NO_LINE_END.test(segment)) {
      carry += segment;
    } else {
      units.push(carry + segment);
      carry = "";
    }
  }
  if (carry) units.push(carry);
  return units;
}

export function wrapText(text: string, perLine: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let unit of breakUnits(text)) {
    if (line && charLength(line) + charLength(unit) > perLine) {
      lines.push(line);
      line = "";
    }
    // 1語が1行より長い場合は文字単位で切る
    while (charLength(unit) > perLine) {
      const chars = [...unit];
      lines.push(chars.slice(0, perLine).join(""));
      unit = chars.slice(perLine).join("");
    }
    line += unit;
  }
  if (line) lines.push(line);
  return lines;
}

/** 指定行数に収まる範囲で、なるべく行の長さをそろえる。 */
export function balancedWrap(text: string, perLine: number, maxLines: number): string[] {
  const full = wrapText(text, perLine);
  if (full.length <= 1 || full.length > maxLines) return full;
  for (let width = Math.ceil(charLength(text) / full.length); width < perLine; width++) {
    const candidate = wrapText(text, width);
    if (candidate.length <= full.length) return candidate;
  }
  return full;
}

/** 1文を「画面に一度に出せる字幕」に分ける。読点を優先して区切る。 */
export function subtitleChunks(text: string, perLine: number, maxLines = 2): string[][] {
  const capacity = perLine * maxLines;
  const clauses = text.match(/[^、。！？]+[、。！？」』）]*|[、。！？」』）]+/gu) ?? [text];
  const chunks: string[] = [];
  let current = "";
  const fits = (s: string) => charLength(s) <= capacity && wrapText(s, perLine).length <= maxLines;
  for (const clause of clauses) {
    if (fits(current + clause)) {
      current += clause;
      continue;
    }
    if (current) chunks.push(current);
    current = "";
    if (fits(clause)) {
      current = clause;
      continue;
    }
    const lines = wrapText(clause, perLine);
    for (let i = 0; i < lines.length; i += maxLines) {
      const part = lines.slice(i, i + maxLines).join("");
      if (i + maxLines < lines.length) chunks.push(part);
      else current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks.map((c) => balancedWrap(c, perLine, maxLines));
}
