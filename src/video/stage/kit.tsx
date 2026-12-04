/**
 * 出来事アニメの共通部品。座標は 1920x1080 で、見出しの下(y=190)から字幕の上(y=790)を使う。
 * 画面の言葉は、スマートフォンの縮小表示でも読める 52 以上にする。
 */
import { interpolate, spring } from "remotion";
import { Person, line, type Mood } from "../metaphor/parts";
import { colors, serif } from "../theme";

export const FLOOR = 760;
export const ALERT = "#d0705a";
export const INK = colors.ink;
export const DIM = colors.inkDim;
export const FAINT = colors.inkFaint;
export const GOLD = colors.accent;
export const DARK = line;
export const PANEL = "rgba(231,220,195,0.07)";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export interface Beat {
  frame: number;
  fps: number;
  /** i 番目の動作の進み具合(0→1)。seconds は変化にかける時間 */
  at: (i: number, seconds?: number, delay?: number) => number;
  /** i 番目の動作が始まってからの秒数(始まる前は 0) */
  since: (i: number) => number;
  /** i 番目の動作が始まったか */
  on: (i: number) => boolean;
  /** はずみをつけた 0→1 */
  pop: (i: number, delay?: number) => number;
  label: (i: number) => string;
}

export function makeBeat(frame: number, fps: number, cues: number[], labels: readonly string[]): Beat {
  const start = (i: number) => cues[i] ?? 0;
  return {
    frame,
    fps,
    at: (i, seconds = 0.8, delay = 0) => {
      const from = start(i) + delay * fps;
      const t = interpolate(frame, [from, from + Math.max(1, seconds * fps)], [0, 1], clamp);
      return t * t * (3 - 2 * t);
    },
    since: (i) => Math.max(0, frame - start(i)) / fps,
    on: (i) => frame >= start(i),
    pop: (i, delay = 0) => (frame < start(i) + delay * fps ? 0 : spring({ frame: frame - start(i) - delay * fps, fps, config: { damping: 14, mass: 0.7 } })),
    label: (i) => labels[i] ?? "",
  };
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 画面の短い言葉 */
export const Word: React.FC<{ x: number; y: number; text: string; size?: number; color?: string; opacity?: number; anchor?: "start" | "middle" | "end"; weight?: number }> = ({
  x,
  y,
  text,
  size = 60,
  color = INK,
  opacity = 1,
  anchor = "middle",
  weight = 700,
}) => (
  <text x={x} y={y} textAnchor={anchor} fontFamily={serif} fontWeight={weight} fontSize={size} fill={color} opacity={opacity} stroke={colors.night} strokeWidth={size * 0.14} paintOrder="stroke">
    {text}
  </text>
);

/** 足の裏の中央を (x, y) に置く人物。歩きは移動中だけ動かす */
export const Actor: React.FC<{
  x: number;
  y?: number;
  scale?: number;
  mood?: Mood;
  raise?: number;
  reach?: number;
  seated?: number;
  walking?: boolean;
  seconds?: number;
  flip?: boolean;
  shirt?: string;
  opacity?: number;
}> = ({ x, y = FLOOR, scale = 1, mood, raise, reach, seated, walking, seconds = 0, flip, shirt, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`} opacity={opacity}>
    <Person mood={mood} raise={raise} reach={reach} seated={seated} shirt={shirt} walk={walking ? seconds * Math.PI * 3.2 : 0} />
  </g>
);

export const Ground: React.FC<{ y?: number; from?: number; to?: number }> = ({ y = FLOOR + 4, from = 100, to = 1820 }) => (
  <path d={`M${from} ${y}H${to}`} stroke={FAINT} strokeWidth={5} />
);

/** 左から右へ描かれる線 */
export const Stroke: React.FC<{ d: string; progress: number; color?: string; width?: number; dashed?: boolean }> = ({ d, progress, color = INK, width = 10, dashed }) =>
  progress <= 0 ? null : dashed ? (
    <path d={d} stroke={color} strokeWidth={width} fill="none" strokeDasharray="22 18" strokeLinecap="round" strokeLinejoin="round" opacity={progress} />
  ) : (
    <path d={d} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progress} />
  );

/** 言葉の入る吹き出し。(x, y) は中心、tail は話し手の方向 */
export const Bubble: React.FC<{ x: number; y: number; text: string; scale: number; tail?: "left" | "right" | "down"; color?: string; size?: number }> = ({
  x,
  y,
  text,
  scale,
  tail = "down",
  color = INK,
  size = 56,
}) => {
  if (scale <= 0) return null;
  const w = Math.max(190, [...text].length * size * 1.05 + 70);
  const h = size * 2;
  const point =
    tail === "down" ? `M-26 ${h / 2 - 2}L-6 ${h / 2 + 46}L26 ${h / 2 - 2}` : tail === "left" ? `M${-w / 2 + 2} -18L${-w / 2 - 46} 26L${-w / 2 + 2} 26` : `M${w / 2 - 2} -18L${w / 2 + 46} 26L${w / 2 - 2} 26`;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d={point} fill="#2a241e" stroke={color} strokeWidth={5} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={34} fill="#2a241e" stroke={color} strokeWidth={5} />
      <text y={size * 0.36} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={size} fill={INK}>
        {text}
      </text>
    </g>
  );
};

/** 驚きや疑問の記号。出るときにはねる */
export const Mark: React.FC<{ x: number; y: number; text: string; scale: number; color?: string; size?: number }> = ({ x, y, text, scale, color = ALERT, size = 150 }) =>
  scale <= 0 ? null : (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <text textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={size} fill={color} stroke={colors.night} strokeWidth={14} paintOrder="stroke">
        {text}
      </text>
    </g>
  );

/** 左を向いた鳥。水面の位置が原点。tone は 0 が黒、1 が白 */
export const Swan: React.FC<{ tone: number; scale?: number }> = ({ tone, scale = 1 }) => {
  const mix = (a: number, b: number) => Math.round(lerp(a, b, tone));
  const body = `rgb(${mix(12, 238)},${mix(10, 230)},${mix(9, 211)})`;
  const edge = tone > 0.55 ? DARK : INK;
  return (
    <g transform={`scale(${scale})`}>
      <path d="M-70 -8Q-84 -62 -26 -54Q8 -92 48 -56Q84 -40 70 -8Q10 18 -70 -8Z" fill={body} stroke={edge} strokeWidth={3.5} />
      <path d="M-24 -34q34 -30 74 6" stroke={edge} strokeWidth={3} fill="none" opacity={0.6} />
      <path d="M-50 -34C-102 -58 -50 -100 -74 -124C-86 -136 -106 -130 -106 -114" stroke={edge} strokeWidth={23} fill="none" strokeLinecap="round" />
      <path d="M-50 -34C-102 -58 -50 -100 -74 -124C-86 -136 -106 -130 -106 -114" stroke={body} strokeWidth={17} fill="none" strokeLinecap="round" />
      <path d="M-106 -118l-30 16l30 6Z" fill="#c4503a" stroke={DARK} strokeWidth={3} />
      <circle cx={-100} cy={-122} r={4} fill={edge} />
    </g>
  );
};

export const Water: React.FC<{ t: number; from: number; to: number; y: number }> = ({ t, from, to, y }) => (
  <g>
    <rect x={from} y={y - 6} width={to - from} height={Math.max(0, FLOOR - y + 6)} fill="rgba(120,150,170,0.16)" />
    {Array.from({ length: Math.floor((to - from) / 240) }, (_, i) => (
      <path key={i} d={`M${from + 40 + i * 240 + Math.sin(t * 1.2 + i) * 16} ${y + 26 + (i % 2) * 22}q30 -12 60 0t60 0`} stroke={FAINT} strokeWidth={4} fill="none" />
    ))}
  </g>
);

export const Coin: React.FC<{ x: number; y: number; r?: number }> = ({ x, y, r = 26 }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={GOLD} stroke={DARK} strokeWidth={4} />
    <circle r={r * 0.55} fill="none" stroke={DARK} strokeWidth={3} opacity={0.6} />
  </g>
);

/** 屋根と窓のある家。足元の中央が原点 */
export const House: React.FC<{ w?: number; roof?: string; wall?: string; dim?: boolean }> = ({ w = 180, roof = "#9d4a35", wall = "#e7dcc3", dim }) => (
  <g stroke={DARK} strokeWidth={5} opacity={dim ? 0.35 : 1}>
    <rect x={-w / 2} y={-w * 0.7} width={w} height={w * 0.7} fill={wall} />
    <path d={`M${-w * 0.62} ${-w * 0.68}L0 ${-w * 1.18}L${w * 0.62} ${-w * 0.68}Z`} fill={roof} />
    <rect x={-w * 0.12} y={-w * 0.36} width={w * 0.24} height={w * 0.36} fill="#7a5433" />
    <rect x={-w * 0.38} y={-w * 0.54} width={w * 0.18} height={w * 0.18} fill={GOLD} />
    <rect x={w * 0.2} y={-w * 0.54} width={w * 0.18} height={w * 0.18} fill={GOLD} />
  </g>
);
