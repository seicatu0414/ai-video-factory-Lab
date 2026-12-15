/**
 * 飛び出す絵本の共通部品。設計座標は横 1920x1080、縦 1080x1920(Shorts)。
 * 人物と大きな小物は生成した紙の切り抜き(PNG)、硬貨・札・矢印などの記号は SVG の紙細工として描く。
 * 色はスタイルガイド(assets/style/palette.json)の値に合わせる。
 */
import React from "react";
import { AbsoluteFill, Img, interpolate, Loop, OffthreadVideo, spring, staticFile, useVideoConfig } from "remotion";
import { serif } from "../theme";
import type { Mood } from "../metaphor/parts";
import { Character, CAST_V2, FOLK } from "./v2/folk";

export const P = {
  cream: "#e7dcc3",
  paper: "#efe6cf",
  ochre: "#c08a4a",
  brick: "#9d4a35",
  sage: "#7f9a78",
  slate: "#6d8090",
  ink: "#1b1613",
  inkSoft: "#4a3426",
  gold: "#c08a4a",
  goldDark: "#7a5433",
  red: "#9d4a35",
  shadow: "rgba(58,40,24,0.35)",
} as const;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);
export const range = (frame: number, from: number, to: number) => ease(interpolate(frame, [from, Math.max(from + 1, to)], [0, 1], clamp));

export interface SB {
  frame: number;
  fps: number;
  /** i 番目の動作の進み具合(0→1) */
  at: (i: number, seconds?: number, delay?: number) => number;
  since: (i: number) => number;
  on: (i: number) => boolean;
  pop: (i: number, delay?: number) => number;
  /** 動作 i の開始フレーム */
  start: (i: number) => number;
  label: (i: number, fallback: string) => string;
}

export function makeSB(frame: number, fps: number, cues: number[], labels: readonly string[] = []): SB {
  const start = (i: number) => cues[i] ?? 0;
  return {
    frame,
    fps,
    start,
    at: (i, seconds = 0.8, delay = 0) => range(frame, start(i) + delay * fps, start(i) + (delay + seconds) * fps),
    since: (i) => Math.max(0, frame - start(i)) / fps,
    on: (i) => frame >= start(i),
    pop: (i, delay = 0) =>
      frame < start(i) + delay * fps ? 0 : spring({ frame: frame - start(i) - delay * fps, fps, config: { damping: 13, mass: 0.7 } }),
    label: (i, fallback) => labels[i] || fallback,
  };
}

/** 設計座標の舞台。出力サイズへ等倍率で合わせる */
export const Design: React.FC<{ w: number; h: number; children: React.ReactNode }> = ({ w, h, children }) => {
  const { width, height } = useVideoConfig();
  const k = Math.min(width / w, height / h);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "relative", width: w, height: h, transform: `scale(${k})`, transformOrigin: "center", flexShrink: 0 }}>{children}</div>
    </AbsoluteFill>
  );
};

/** 背景。動画があればループ再生し、無ければ静止画。色を絵本の基準に寄せる */
export const Backdrop: React.FC<{
  image: string;
  video?: string | null;
  frame: number;
  /** 0=通常 1=色あせ(不況) */
  fade?: number;
  /** 0→1 で明るさを落とす(夜・閉幕) */
  dim?: number;
  /** 動画の長さ(フレーム、30fps換算)。ループ用 */
  videoFrames?: number;
  /** 拡大率と基準点(縦画面で紙の町を大きく見せる) */
  zoom?: number;
  origin?: string;
}> = ({ image, video, fade = 0, dim = 0, videoFrames = 150, zoom = 1, origin = "50% 50%" }) => {
  const filter = `sepia(${0.06 + fade * 0.35}) saturate(${0.95 - fade * 0.5}) brightness(${1 - dim * 0.45 - fade * 0.06}) contrast(${1 - fade * 0.08})`;
  const style: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter, transform: `scale(${zoom})`, transformOrigin: origin };
  return (
    <AbsoluteFill>
      {video ? (
        <Loop durationInFrames={videoFrames}>
          <OffthreadVideo src={staticFile(video)} muted style={style} />
        </Loop>
      ) : (
        <Img src={staticFile(image)} style={style} />
      )}
    </AbsoluteFill>
  );
};

/** 紙の質感・周辺減光。全場面の最上段(字幕の下)に重ね、背景と前景の質感を揃える */
export const PaperFinish: React.FC<{ w: number; h: number; seed?: number }> = ({ w, h, seed = 3 }) => (
  <svg width={w} height={h} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
    <defs>
      <filter id={`grain${seed}`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  0 0 0 0.035 0" />
      </filter>
      <radialGradient id="vig" cx="50%" cy="48%" r="75%">
        <stop offset="60%" stopColor="#000" stopOpacity="0" />
        <stop offset="100%" stopColor="#0c0907" stopOpacity="0.35" />
      </radialGradient>
    </defs>
    <rect width={w} height={h} fill="url(#vig)" />
  </svg>
);

/** SVG の紙細工に使う共通フィルタ(紙の縁の揺らぎと落ち影) */
export const PaperDefs: React.FC = () => (
  <defs>
    <filter id="paperEdge" x="-10%" y="-10%" width="120%" height="125%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="t" />
      <feDisplacementMap in="SourceGraphic" in2="t" scale="3" xChannelSelector="R" yChannelSelector="G" result="d" />
      <feDropShadow in="d" dx="4" dy="7" stdDeviation="3.5" floodColor="#3a2818" floodOpacity="0.38" />
    </filter>
    <filter id="softShadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="3" dy="5" stdDeviation="3" floodColor="#3a2818" floodOpacity="0.32" />
    </filter>
    <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <line x1="0" y1="0" x2="0" y2="7" stroke={P.ink} strokeWidth="1" strokeOpacity="0.28" />
    </pattern>
    <radialGradient id="coinFace" cx="40%" cy="35%" r="70%">
      <stop offset="0%" stopColor="#e9cf86" />
      <stop offset="70%" stopColor={P.gold} />
      <stop offset="100%" stopColor={P.goldDark} />
    </radialGradient>
  </defs>
);

/**
 * 登場人物(SVG)。旧 API(紙人形)と同じ引数で、既存 SVG 人物に衣装を着せて描く。
 * src は人物のキー(CAST)。x,y は足元、h は高さ(約)。
 */
export const Puppet: React.FC<{
  src: string;
  x: number;
  y: number;
  h: number;
  aspect?: number;
  flip?: boolean;
  enter?: number;
  tilt?: number;
  hop?: number;
  walk?: number;
  sway?: number;
  frame?: number;
  opacity?: number;
  dim?: number;
  fall?: number;
  scaleX?: number;
  z?: number;
  mood?: Mood;
  raise?: number;
  reach?: number;
  squash?: number;
}> = ({ src, x, y, h, flip, enter = 1, tilt = 0, hop = 0, walk, sway = 0, frame = 0, opacity = 1, dim = 0, fall = 0, scaleX = 1, z, mood, raise, reach, squash = 0 }) => {
  const scale = h / 440;
  const swayTilt = sway * Math.sin(frame / 7) * 3;
  const walkHop = walk !== undefined ? Math.abs(Math.sin(walk * Math.PI * 3.2)) * 8 : 0;
  // 登場は頁から起き上がる(縦に伸びる)、倒れるは後ろへ倒れて平らになる
  const rise = Math.max(0.02, enter);
  const pose = { mood, raise, reach, walk: walk !== undefined ? walk * Math.PI * 3.2 : 0 };
  const body =
    src === "family" ? (
      <>
        <Character who={{ shirt: FOLK.slate }} x={-110} y={0} scale={1} {...pose} />
        <Character who={{ shirt: FOLK.rose, skirt: FOLK.rose }} x={90} y={0} scale={0.95} {...pose} />
        <Character who={{ shirt: FOLK.ochre }} x={0} y={0} scale={0.55} {...pose} />
      </>
    ) : (
      <Character who={(src in CAST_V2 ? src : "townsman") as keyof typeof CAST_V2} x={0} y={0} scale={1} {...pose} />
    );
  return (
    <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: opacity * Math.min(1, enter * 3), zIndex: z, filter: dim ? `brightness(${1 - dim * 0.35}) saturate(${1 - dim * 0.4})` : undefined }}>
      <g transform={`translate(${x} ${y - hop - walkHop}) rotate(${tilt + swayTilt - fall * 84}) scale(${(flip ? -1 : 1) * scale * scaleX * (1 + squash * 0.18)} ${scale * rise * (1 - squash * 0.18)})`}>
        <ellipse cx={0} cy={4} rx={70} ry={12} fill="#1b1613" opacity={0.25 * (1 - fall)} />
        {body}
      </g>
    </svg>
  );
};

/** 切り抜き小物(中心基準) */
export const Prop: React.FC<{ src: string; x: number; y: number; w: number; h?: number; rot?: number; scale?: number; opacity?: number; dim?: number; z?: number }> = ({
  src,
  x,
  y,
  w,
  h = w,
  rot = 0,
  scale = 1,
  opacity = 1,
  dim = 0,
  z,
}) => (
  <div
    style={{
      position: "absolute",
      left: x - w / 2,
      top: y - h / 2,
      width: w,
      height: h,
      transform: `rotate(${rot}deg) scale(${scale})`,
      opacity,
      filter: `drop-shadow(5px 8px 4px ${P.shadow}) brightness(${1 - dim * 0.35})`,
      zIndex: z,
    }}
  >
    <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
  </div>
);

/** SVG を設計座標全面に重ねる層 */
export const Layer: React.FC<{ w: number; h: number; children: React.ReactNode; z?: number }> = ({ w, h, children, z }) => (
  <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible", zIndex: z, fontFamily: serif }}>
    <PaperDefs />
    {children}
  </svg>
);

/** 硬貨。value があれば紙の札を添える */
export const Coin: React.FC<{ x: number; y: number; r?: number; opacity?: number; spin?: number }> = ({ x, y, r = 26, opacity = 1, spin = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${Math.max(0.15, Math.abs(Math.cos(spin)))} 1)`} opacity={opacity} filter="url(#softShadow)">
    <circle r={r} fill={P.gold} stroke={P.ink} strokeWidth={4} />
    <circle r={r * 0.55} fill="none" stroke={P.ink} strokeWidth={3} opacity={0.6} />
  </g>
);

/** 紙の札(名札・ラベル)。ピンで留めたように少し傾ける */
export const Tag: React.FC<{ x: number; y: number; text: string; size?: number; rot?: number; opacity?: number; scale?: number; tone?: "paper" | "red" | "dark"; pin?: boolean }> = ({
  x,
  y,
  text,
  size = 54,
  rot = -2,
  opacity = 1,
  scale = 1,
  tone = "paper",
  pin = true,
}) => {
  const w = text.length * size * 1.02 + size * 1.1;
  const hgt = size * 1.7;
  const fill = tone === "red" ? "#b85a44" : tone === "dark" ? "#3a3128" : P.paper;
  const ink = tone === "paper" ? P.ink : "#fbf3e2";
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity}>
      <rect x={-w / 2} y={-hgt / 2} width={w} height={hgt} rx={8} fill={fill} stroke={P.ink} strokeWidth={4} filter="url(#softShadow)" />
      <rect x={-w / 2 + 8} y={-hgt / 2 + 8} width={w - 16} height={hgt - 16} rx={3} fill="none" stroke={ink} strokeOpacity={0.35} strokeWidth={1.5} />
      {pin && <circle cx={0} cy={-hgt / 2 + 2} r={7} fill={P.red} stroke={P.ink} strokeWidth={1.5} />}
      <text x={0} y={size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} fill={ink} style={{ letterSpacing: "0.04em" }}>
        {text}
      </text>
    </g>
  );
};

/** 紙の吹き出し(考え事)。中身は children(設計座標、中心が原点) */
export const Thought: React.FC<{ x: number; y: number; w?: number; h?: number; t: number; children?: React.ReactNode; tail?: { x: number; y: number } }> = ({
  x,
  y,
  w = 340,
  h = 220,
  t,
  children,
  tail,
}) => {
  if (t <= 0) return null;
  const k = 0.6 + 0.4 * t;
  return (
    <g opacity={Math.min(1, t * 1.5)}>
      {tail && [0.25, 0.5, 0.75].map((f, i) => <circle key={i} cx={lerp(tail.x, x, f)} cy={lerp(tail.y, y + h / 2, f)} r={6 + i * 4} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} />)}
      <g transform={`translate(${x} ${y}) scale(${k})`}>
        <ellipse cx={0} cy={0} rx={w / 2} ry={h / 2} fill={P.paper} stroke={P.inkSoft} strokeWidth={2.5} filter="url(#paperEdge)" />
        {children}
      </g>
    </g>
  );
};

/** 紙の矢印(曲線)。t で描き進む */
export const Arrow: React.FC<{ from: [number, number]; to: [number, number]; bend?: number; t: number; color?: string; width?: number; dashed?: boolean }> = ({
  from,
  to,
  bend = 0,
  t,
  color = P.ink,
  width = 7,
  dashed,
}) => {
  if (t <= 0) return null;
  const mx = (from[0] + to[0]) / 2 - (to[1] - from[1]) * bend;
  const my = (from[1] + to[1]) / 2 + (to[0] - from[0]) * bend;
  const d = `M ${from[0]} ${from[1]} Q ${mx} ${my} ${to[0]} ${to[1]}`;
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) * (1 + Math.abs(bend));
  const ang = (Math.atan2(to[1] - my, to[0] - mx) * 180) / Math.PI;
  return (
    <g filter="url(#softShadow)">
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? `${width * 2} ${width * 1.6}` : `${len} ${len}`} strokeDashoffset={dashed ? 0 : len * (1 - t)} opacity={dashed ? t : 1} />
      {t > 0.95 && <path d="M -26 -16 L 0 0 L -26 16" transform={`translate(${to[0]} ${to[1]}) rotate(${ang})`} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  );
};

/** 判子。t で押される */
export const Stamp: React.FC<{ x: number; y: number; text: string; t: number; r?: number; color?: string; rot?: number }> = ({ x, y, text, t, r = 70, color = P.red, rot = -12 }) => {
  if (t <= 0) return null;
  const s = t < 0.5 ? 1.8 - t * 1.6 : 1;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={Math.min(1, t * 2) * 0.9}>
      <circle r={r} fill="none" stroke={color} strokeWidth={7} />
      <circle r={r - 12} fill="none" stroke={color} strokeWidth={2} />
      <text y={r * 0.24} textAnchor="middle" fontSize={r * (text.length > 2 ? 0.5 : 0.7)} fontWeight={800} fill={color}>
        {text}
      </text>
    </g>
  );
};

/** 風船。size が膨らみ、pop で割れる */
export const Balloon: React.FC<{ x: number; y: number; size: number; color?: string; string?: [number, number]; pop?: number; label?: string }> = ({
  x,
  y,
  size,
  color = P.brick,
  string,
  pop = 0,
  label,
}) => {
  if (pop >= 1) return null;
  const k = size * (1 + pop * 0.25);
  return (
    <g opacity={1 - pop}>
      {string && <path d={`M ${x} ${y + k * 1.05} Q ${x - 20} ${(y + string[1]) / 2} ${string[0]} ${string[1]}`} stroke={P.inkSoft} strokeWidth={2.5} fill="none" />}
      <g transform={`translate(${x} ${y})`} filter="url(#paperEdge)">
        <ellipse rx={k * 0.86} ry={k} fill={color} stroke={P.ink} strokeWidth={2.5} />
        <ellipse rx={k * 0.86} ry={k} fill="url(#hatch)" />
        <ellipse cx={-k * 0.3} cy={-k * 0.4} rx={k * 0.18} ry={k * 0.28} fill="#fff" opacity={0.35} />
        <path d={`M -10 ${k} L 10 ${k} L 0 ${k + 16} Z`} fill={color} stroke={P.ink} strokeWidth={2} />
        {label && (
          <text y={k * 0.15} textAnchor="middle" fontSize={Math.min(56, k * 0.42)} fontWeight={700} fill="#fbf3e2">
            {label}
          </text>
        )}
      </g>
    </g>
  );
};

/** 割れた紙片 */
export const Burst: React.FC<{ x: number; y: number; t: number; color?: string; n?: number }> = ({ x, y, t, color = P.brick, n = 14 }) => {
  if (t <= 0 || t >= 1) return null;
  return (
    <g opacity={1 - t}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + i;
        const d = 40 + t * 260 * (0.6 + ((i * 37) % 10) / 20);
        return <rect key={i} x={x + Math.cos(a) * d} y={y + Math.sin(a) * d + t * t * 200} width={18} height={10} fill={i % 3 ? color : P.paper} stroke={P.ink} strokeWidth={1} transform={`rotate(${i * 47 + t * 400} ${x + Math.cos(a) * d} ${y + Math.sin(a) * d})`} />;
      })}
    </g>
  );
};

/** 値札(紙の札に矢印)。dir: 1 上昇 / 0 横ばい / -1 下落 */
export const PriceTag: React.FC<{ x: number; y: number; dir: number; t?: number; scale?: number }> = ({ x, y, dir, t = 1, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={t}>
    <path d="M -46 -30 L 34 -30 L 56 0 L 34 30 L -46 30 Z" fill={P.paper} stroke={P.inkSoft} strokeWidth={2.5} filter="url(#paperEdge)" />
    <circle cx={36} cy={0} r={6} fill="none" stroke={P.inkSoft} strokeWidth={2} />
    <path
      d={dir > 0 ? "M -30 14 L -8 -6 L 6 4 L 24 -16" : dir < 0 ? "M -30 -14 L -8 6 L 6 -4 L 24 16" : "M -30 0 L 24 0"}
      stroke={dir > 0 ? P.sage : dir < 0 ? P.red : P.inkSoft}
      strokeWidth={6}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

/** 借用書(紙)。rolled=1 で巻物、0 で広げた紙 */
export const Note: React.FC<{ x: number; y: number; w?: number; rot?: number; opacity?: number; torn?: number; seal?: boolean; tone?: string }> = ({
  x,
  y,
  w = 110,
  rot = 0,
  opacity = 1,
  torn = 0,
  seal = true,
  tone = P.paper,
}) => {
  const h = w * 0.68;
  const half = (side: -1 | 1) => (
    <g transform={`translate(${side * torn * 40} ${torn * torn * 120}) rotate(${side * torn * 25})`} opacity={1 - torn * 0.8}>
      <path
        d={side < 0 ? `M ${-w / 2} ${-h / 2} L 4 ${-h / 2} L -6 0 L 6 ${h / 2} L ${-w / 2} ${h / 2} Z` : `M 4 ${-h / 2} L ${w / 2} ${-h / 2} L ${w / 2} ${h / 2} L 6 ${h / 2} L -6 0 Z`}
        fill={tone}
        stroke={P.inkSoft}
        strokeWidth={2}
      />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity} filter="url(#softShadow)">
      {torn > 0 ? (
        <>
          {half(-1)}
          {half(1)}
        </>
      ) : (
        <>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={tone} stroke={P.inkSoft} strokeWidth={2} />
          {[0.28, 0.45, 0.62].map((f) => (
            <line key={f} x1={-w * 0.36} x2={w * 0.36} y1={-h / 2 + h * f} y2={-h / 2 + h * f} stroke={P.inkSoft} strokeWidth={2} strokeOpacity={0.45} />
          ))}
          {seal && <circle cx={w * 0.3} cy={h * 0.28} r={w * 0.08} fill={P.red} />}
        </>
      )}
    </g>
  );
};

/** 紙の売り札(家の形の旗) */
export const SaleFlag: React.FC<{ x: number; y: number; t: number; scale?: number }> = ({ x, y, t, scale = 1 }) => {
  if (t <= 0) return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={Math.min(1, t * 2)}>
      <line x1={0} y1={0} x2={0} y2={-120 * t} stroke={P.ink} strokeWidth={5} />
      <g transform={`translate(0 ${-120 * t})`} filter="url(#paperEdge)">
        <rect x={0} y={0} width={86} height={58} fill="#c86f5b" stroke={P.ink} strokeWidth={2} />
        <path d="M 22 44 L 22 26 L 43 12 L 64 26 L 64 44 Z" fill={P.paper} stroke={P.ink} strokeWidth={2} />
        <text x={43} y={41} textAnchor="middle" fontSize={20} fontWeight={800} fill={P.red}>
          売
        </text>
      </g>
    </g>
  );
};

/** 画面上部の見出し札(紙の題札) */
export const Caption: React.FC<{ text?: string; w: number; frame: number; y?: number }> = ({ text, w, frame, y = 70 }) => {
  if (!text) return null;
  const t = range(frame, 2, 16);
  return (
    <svg width={w} height={200} style={{ position: "absolute", top: y - 60, left: 0, overflow: "visible", fontFamily: serif }}>
      <PaperDefs />
      <Tag x={w / 2} y={60 + (1 - t) * -30} text={text} size={56} rot={-1.2} opacity={t} />
    </svg>
  );
};

/** 作り話/現実の札(右上) */
export const Badge: React.FC<{ text: string; w: number; frame: number; fiction?: boolean }> = ({ text, w, frame, fiction = true }) => {
  const t = range(frame, 4, 18);
  return (
    <svg width={w} height={160} style={{ position: "absolute", top: 0, left: 0, overflow: "visible", fontFamily: serif }}>
      <PaperDefs />
      <Tag x={w - 210} y={70} text={text} size={38} rot={3} opacity={t} tone={fiction ? "paper" : "dark"} />
    </svg>
  );
};
