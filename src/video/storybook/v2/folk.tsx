/**
 * 既存の SVG 人物(metaphor/parts の Person)に衣装を重ねた登場人物。
 * 画風の基準はこの人物: 太い暗色の輪郭、べた塗り、少ない色数、約2.3頭身。
 * 原点は足の裏の中央。頭の中心は (0,-272)、半径 82。
 */
import React from "react";
import { line, Person, type Mood } from "../../metaphor/parts";

export const FOLK = {
  cream: "#e7dcc3",
  white: "#f4eee0",
  slate: "#6d8090",
  slateDark: "#454f5c",
  ochre: "#c08a4a",
  brick: "#9d4a35",
  brown: "#4a3426",
  sage: "#7f9a78",
  rose: "#c46e5c",
  line,
} as const;

export type Hat = "none" | "baker" | "bowler" | "top" | "feather" | "cap" | "scarf" | "hood";

export interface Costume {
  shirt?: string;
  hat?: Hat;
  hatColor?: string;
  apron?: string;
  glasses?: boolean;
  mustache?: boolean;
  /** スカート・ドレスの色 */
  skirt?: string;
  tie?: string;
  /** 手に持つ小物 */
  hold?: "none" | "briefcase" | "laptop" | "chip" | "basket" | "pen" | "pole";
}

const stroke = { stroke: line, strokeWidth: 4, strokeLinejoin: "round" } as const;

const HatShape: React.FC<{ hat: Hat; color?: string }> = ({ hat, color }) => {
  switch (hat) {
    case "baker":
      return (
        <g {...stroke}>
          <path d="M-62 -330 Q-96 -420 -40 -436 Q-20 -480 20 -462 Q70 -480 86 -430 Q120 -400 70 -330 Z" fill={FOLK.white} />
          <rect x={-66} y={-346} width={136} height={34} rx={6} fill={FOLK.white} />
        </g>
      );
    case "bowler":
      return (
        <g {...stroke}>
          <path d="M-56 -334 Q-56 -420 6 -420 Q66 -420 68 -334 Z" fill={color ?? FOLK.slateDark} />
          <path d="M-96 -330 Q6 -350 108 -330 Q6 -312 -96 -330 Z" fill={color ?? FOLK.slateDark} />
        </g>
      );
    case "top":
      return (
        <g {...stroke}>
          <rect x={-50} y={-470} width={112} height={136} rx={6} fill={color ?? "#2c2a2a"} />
          <rect x={-50} y={-366} width={112} height={20} fill={FOLK.brick} />
          <path d="M-92 -334 H104 Q108 -318 92 -316 H-80 Q-96 -318 -92 -334 Z" fill={color ?? "#2c2a2a"} />
        </g>
      );
    case "feather":
      return (
        <g {...stroke}>
          <path d="M-90 -320 Q6 -350 104 -320 Q6 -302 -90 -320 Z" fill={color ?? FOLK.sage} />
          <path d="M-50 -326 Q-48 -390 8 -392 Q60 -390 64 -326 Z" fill={color ?? FOLK.sage} />
          <path d="M40 -380 Q96 -460 120 -430 Q96 -400 50 -372 Z" fill={FOLK.rose} />
        </g>
      );
    case "cap":
      return (
        <g {...stroke}>
          <path d="M-74 -318 Q-74 -392 6 -394 Q80 -392 82 -318 Z" fill={color ?? FOLK.slateDark} />
          <path d="M40 -322 Q110 -330 118 -312 Q80 -304 40 -312 Z" fill={color ?? FOLK.slateDark} />
        </g>
      );
    case "scarf":
      return <path d="M-90 -250 Q-96 -372 6 -374 Q104 -372 92 -250 Q60 -320 6 -322 Q-52 -320 -90 -250 Z" fill={color ?? FOLK.rose} {...stroke} />;
    case "hood":
      return <path d="M-96 -230 Q-110 -384 6 -386 Q120 -384 100 -230 Q84 -330 6 -332 Q-76 -330 -96 -230 Z" fill={color ?? FOLK.white} {...stroke} />;
    default:
      return null;
  }
};

const Held: React.FC<{ hold: NonNullable<Costume["hold"]> }> = ({ hold }) => {
  switch (hold) {
    case "briefcase":
      return (
        <g transform="translate(70 -96)" {...stroke}>
          <rect x={-10} y={0} width={70} height={52} rx={6} fill={FOLK.brick} />
          <path d="M10 0 V-10 H40 V0" fill="none" />
        </g>
      );
    case "laptop":
      return (
        <g transform="translate(40 -150) rotate(-8)" {...stroke}>
          <rect x={0} y={0} width={86} height={56} rx={4} fill={FOLK.slateDark} />
          <rect x={-6} y={56} width={98} height={10} rx={3} fill={FOLK.slate} />
        </g>
      );
    case "chip":
      return (
        <g transform="translate(64 -300)" {...stroke}>
          <rect x={-26} y={-26} width={52} height={52} fill={FOLK.slateDark} />
          <rect x={-12} y={-12} width={24} height={24} fill={FOLK.ochre} />
          {[-18, 0, 18].map((d) => (
            <g key={d}>
              <path d={`M${d} -26 v-10 M${d} 26 v10 M-26 ${d} h-10 M26 ${d} h10`} />
            </g>
          ))}
        </g>
      );
    case "basket":
      return (
        <g transform="translate(-92 -110)" {...stroke}>
          <path d="M-36 0 H36 L28 44 H-28 Z" fill={FOLK.ochre} />
          <path d="M-28 0 Q0 -44 28 0" fill="none" />
        </g>
      );
    case "pole":
      return (
        <g>
          <path d="M-230 -118 L230 -118" stroke={line} strokeWidth={12} strokeLinecap="round" />
          <path d="M-230 -118 L230 -118" stroke={FOLK.ochre} strokeWidth={6} strokeLinecap="round" />
        </g>
      );
    case "pen":
      return <path d="M60 -110 L96 -150" stroke={line} strokeWidth={8} strokeLinecap="round" />;
    default:
      return null;
  }
};

/** 衣装を着た人物。Person の動き(walk/raise/reach/mood)をそのまま使う */
export const Folk: React.FC<
  Costume & { walk?: number; raise?: number; reach?: number; mood?: Mood; seated?: number }
> = ({ shirt = FOLK.slate, hat = "none", hatColor, apron, glasses, mustache, skirt, tie, hold = "none", walk, raise, reach, mood, seated }) => (
  <g>
    {skirt && <path d="M-66 -104 L-84 -8 Q0 6 84 -8 L66 -104 Z" fill={skirt} {...stroke} />}
    <Person walk={walk} raise={raise} reach={reach} mood={mood ?? "calm"} seated={seated} shirt={shirt} />
    {skirt && <path d="M-60 -104 L-78 -24 Q0 -12 78 -24 L60 -104 Z" fill={skirt} {...stroke} />}
    {apron && (
      <g {...stroke}>
        <path d="M-40 -168 H40 V-70 Q0 -60 -40 -70 Z" fill={apron} />
        <path d="M-40 -150 L-56 -140 M40 -150 L56 -140" fill="none" />
      </g>
    )}
    {tie && <path d="M0 -196 L-10 -176 L0 -124 L10 -176 Z" fill={tie} {...stroke} />}
    <g>
      <HatShape hat={hat} color={hatColor} />
    </g>
    {glasses && (
      <g transform="translate(0 -272)" fill="none" stroke={line} strokeWidth={4}>
        <circle cx={10} cy={8} r={16} />
        <circle cx={50} cy={8} r={16} />
        <path d="M26 8 H34" />
      </g>
    )}
    {mustache && <path d="M14 -244 Q32 -256 32 -248 Q32 -256 50 -244 Q32 -236 32 -242 Q32 -236 14 -244 Z" fill={FOLK.brown} stroke={line} strokeWidth={3} transform="translate(0 0)" />}
    <Held hold={hold} />
  </g>
);

/** 物語の登場人物。衣装の組み合わせだけを決める */
export const CAST_V2: Record<string, Costume> = {
  ben: { shirt: FOLK.white, hat: "baker", apron: FOLK.cream },
  hannah: { shirt: FOLK.sage, hat: "feather", hatColor: FOLK.sage, skirt: FOLK.sage },
  paul: { shirt: FOLK.ochre, hat: "bowler", hatColor: FOLK.brown, mustache: true, tie: FOLK.brick },
  banks: { shirt: FOLK.slateDark, hat: "top", glasses: true, mustache: true, tie: FOLK.ochre },
  dancerMan: { shirt: "#2f3540", tie: FOLK.cream },
  dancerWoman: { shirt: FOLK.brick, skirt: FOLK.brick },
  townsman: { shirt: FOLK.slate, hat: "cap" },
  townswoman: { shirt: FOLK.rose, hat: "scarf", hatColor: FOLK.ochre, skirt: FOLK.ochre, hold: "basket" },
  investor: { shirt: FOLK.slateDark, tie: FOLK.brick, hold: "briefcase" },
  engineer: { shirt: "#8a8f96", hold: "laptop" },
  chipmaker: { shirt: FOLK.white, hat: "hood", hold: "chip" },
  trader: { shirt: FOLK.white, tie: FOLK.slate, hold: "pen" },
  tightrope: { shirt: FOLK.brick, hat: "cap", hatColor: FOLK.ochre, hold: "pole" },
  family: { shirt: FOLK.ochre },
};

/** 足の裏の中央を (x,y) に置く。scale 1 で高さ約 360px */
export const Character: React.FC<
  { who: keyof typeof CAST_V2 | Costume; x: number; y: number; scale?: number; flip?: boolean; tilt?: number; hop?: number; squash?: number; opacity?: number } & {
    walk?: number;
    raise?: number;
    reach?: number;
    mood?: Mood;
    seated?: number;
  }
> = ({ who, x, y, scale = 1, flip, tilt = 0, hop = 0, squash = 0, opacity = 1, ...pose }) => {
  const costume = typeof who === "string" ? CAST_V2[who] : who;
  // squash: +で縦につぶれ横に広がる(着地・驚き)、-で縦に伸びる(期待・跳躍)
  const sx = 1 + squash * 0.18;
  const sy = 1 - squash * 0.18;
  return (
    <g transform={`translate(${x} ${y - hop}) rotate(${tilt}) scale(${(flip ? -1 : 1) * scale * sx} ${scale * sy})`} opacity={opacity}>
      <Folk {...costume} {...pose} />
    </g>
  );
};
