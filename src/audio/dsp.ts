import type { Pcm } from "./wav";

export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => 20 * Math.log10(Math.max(g, 1e-9));

interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

// ITU-R BS.1770 の K 特性フィルタ(48kHz 用係数)
const SHELF: Biquad = {
  b0: 1.53512485958697,
  b1: -2.69169618940638,
  b2: 1.19839281085285,
  a1: -1.69065929318241,
  a2: 0.73248077421585,
};
const HIGHPASS: Biquad = { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 };

function filter(input: Float32Array, f: Biquad): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/** 統合ラウドネス(LUFS)。無音のみの場合は -Infinity。 */
export function integratedLufs(pcm: Pcm): number {
  if (pcm.sampleRate !== 48000) throw new Error("ラウドネス測定は48kHzのみ対応です");
  const weighted = pcm.channels.map((c) => filter(filter(c, SHELF), HIGHPASS));
  const block = Math.round(pcm.sampleRate * 0.4);
  const hop = Math.round(pcm.sampleRate * 0.1);
  const length = weighted[0].length;
  const powers: number[] = [];
  for (let start = 0; start === 0 || start + block <= length; start += hop) {
    const end = Math.min(length, start + block);
    let sum = 0;
    for (const ch of weighted) for (let i = start; i < end; i++) sum += ch[i] * ch[i];
    powers.push(sum / Math.max(1, end - start));
    if (end === length) break;
  }
  const toLufs = (p: number) => -0.691 + 10 * Math.log10(p);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const absolute = powers.filter((p) => p > 0 && toLufs(p) > -70);
  if (absolute.length === 0) return -Infinity;
  const threshold = toLufs(mean(absolute)) - 10;
  return toLufs(mean(absolute.filter((p) => toLufs(p) > threshold)));
}

export function peak(pcm: Pcm): number {
  let max = 0;
  for (const c of pcm.channels) for (let i = 0; i < c.length; i++) max = Math.max(max, Math.abs(c[i]));
  return max;
}

export function applyGain(pcm: Pcm, gain: number): Pcm {
  return { sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => c.map((v) => v * gain)) };
}

/** 先読み型のピークリミッター。上限を超える箇所の前後だけを滑らかに下げる。 */
export function limit(pcm: Pcm, ceiling: number): Pcm {
  const n = pcm.channels[0].length;
  const need = new Float32Array(n).fill(1);
  for (const c of pcm.channels) {
    for (let i = 0; i < n; i++) {
      const a = Math.abs(c[i]);
      if (a > ceiling) need[i] = Math.min(need[i], ceiling / a);
    }
  }
  const step = 1 / Math.round(pcm.sampleRate * 0.005);
  for (let i = n - 2; i >= 0; i--) need[i] = Math.min(need[i], need[i + 1] + step);
  const release = step / 10;
  for (let i = 1; i < n; i++) need[i] = Math.min(need[i], need[i - 1] + release);
  return { sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => c.map((v, i) => v * need[i])) };
}

/** 目標ラウドネスに合わせ、ピーク上限を守る。 */
export function normalize(pcm: Pcm, targetLufs: number, ceilingDb: number): Pcm {
  let out = pcm;
  // リミッターで下がった分を取り戻すため2回まで繰り返す
  for (let pass = 0; pass < 2; pass++) {
    const current = integratedLufs(out);
    if (!Number.isFinite(current)) return out;
    out = limit(applyGain(out, dbToGain(targetLufs - current)), dbToGain(ceilingDb));
  }
  return out;
}

/**
 * 自作の環境音パッド。外部素材を使わないので権利処理が不要。
 * 低い音域のゆっくりした和音を重ね、寝る前の再生を妨げない音にする。
 */
export function ambientPad(sampleRate: number, seconds: number, seed = 0): Pcm {
  const frames = Math.ceil(seconds * sampleRate);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const progressions = [
    [[110, 164.81, 261.63], [87.31, 130.81, 220], [130.81, 196, 329.63], [98, 146.83, 246.94]],
    [[98, 146.83, 233.08], [116.54, 174.61, 293.66], [87.31, 130.81, 207.65], [130.81, 196, 311.13]],
    [[73.42, 110, 174.61], [98, 146.83, 246.94], [87.31, 130.81, 220], [82.41, 123.47, 196]],
  ];
  const chords = progressions[Math.abs(seed) % progressions.length];
  const span = 9; // 1和音の秒数
  const fade = 3;
  for (let k = 0; k * span < seconds; k++) {
    const chord = chords[k % chords.length];
    const from = Math.max(0, Math.round((k * span - fade / 2) * sampleRate));
    const to = Math.min(frames, Math.round(((k + 1) * span + fade / 2) * sampleRate));
    chord.forEach((freq, voice) => {
      const amp = 0.12 / (voice + 1.4);
      for (let i = from; i < to; i++) {
        const t = i / sampleRate;
        const local = t - (k * span - fade / 2);
        const env = Math.min(1, local / fade, (span + fade - local) / fade);
        if (env <= 0) continue;
        const e = Math.sin((Math.PI / 2) * env) ** 2 * amp * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.07 * t + voice));
        const a = 2 * Math.PI * freq * t;
        const b = 2 * Math.PI * (freq * 1.003) * t;
        left[i] += e * (Math.sin(a) + 0.18 * Math.sin(2 * a));
        right[i] += e * (Math.sin(b) + 0.18 * Math.sin(2 * b));
      }
    });
  }
  const edge = Math.min(frames >> 1, sampleRate * 2);
  for (let i = 0; i < edge; i++) {
    const g = i / edge;
    for (const c of [left, right]) {
      c[i] *= g;
      c[frames - 1 - i] *= g;
    }
  }
  return { sampleRate, channels: [left, right] };
}
