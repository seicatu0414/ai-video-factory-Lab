/**
 * 飛び出す絵本の舞台。写実的な3Dではなく、紙の層・重なり・折り目・動きで立体感を出す。
 * - Book: 暗い地の上に開いた本(コードで描く)
 * - Pop: 頁の折り目を蝶番にして起き上がる紙片(生成した切り抜き画像)。fold で倒れる
 * - Camera/Depth: 奥行きの層ごとに異なる量だけ動く視差
 */
import React from "react";
import { Img, staticFile } from "remotion";
import { FOLK } from "./folk";

export const INK = "#1b1613";
export const NIGHT = "#221d18";
export const PAGE = "#ece2c9";
export const PAGE_SHADE = "#d9cba9";

/** 視差カメラ。x,y はカメラの移動、zoom は拡大。depth 0=奥 1=手前 */
export interface Cam {
  x: number;
  y: number;
  zoom: number;
}
export const CAM0: Cam = { x: 0, y: 0, zoom: 1 };

export const Depth: React.FC<{ cam: Cam; depth: number; W: number; H: number; children: React.ReactNode }> = ({ cam, depth, W, H, children }) => {
  const k = 0.35 + 0.65 * depth;
  const z = 1 + (cam.zoom - 1) * k;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "50% 62%", transform: `translate(${-cam.x * k}px ${-cam.y * k}px) scale(${z})` }}>
      {children}
    </div>
  );
};

/** 開いた本。open=0 で閉じた表紙、1 で見開き。pageY は頁の手前の縁 */
export const Book: React.FC<{ W: number; H: number; open?: number; cover?: string; top?: number; bottom?: number }> = ({ W, H, open = 1, cover = FOLK.brick, top = 300, bottom = H - 60 }) => {
  const left = W * 0.06;
  const right = W * 0.94;
  const mid = W / 2;
  const lid = Math.max(0, Math.min(1, open));
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      {/* 表紙の厚み */}
      <path d={`M${left - 16} ${top + 30} L${mid} ${top + 10} L${right + 16} ${top + 30} L${right + 16} ${bottom + 18} L${mid} ${bottom + 6} L${left - 16} ${bottom + 18} Z`} fill={cover} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      {/* 頁の束 */}
      {[10, 6].map((d) => (
        <path key={d} d={`M${left - d + 6} ${top + 20 + d} Q${mid / 2} ${top + 4 + d} ${mid} ${top + 12 + d} Q${mid * 1.5} ${top + 4 + d} ${right + d - 6} ${top + 20 + d} L${right + d - 6} ${bottom + d} Q${mid * 1.5} ${bottom - 10 + d} ${mid} ${bottom + d} Q${mid / 2} ${bottom - 10 + d} ${left - d + 6} ${bottom + d} Z`} fill={PAGE_SHADE} stroke={INK} strokeWidth={3} />
      ))}
      <path d={`M${left} ${top + 20} Q${mid / 2} ${top} ${mid} ${top + 12} Q${mid * 1.5} ${top} ${right} ${top + 20} L${right} ${bottom} Q${mid * 1.5} ${bottom - 14} ${mid} ${bottom} Q${mid / 2} ${bottom - 14} ${left} ${bottom} Z`} fill={PAGE} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M${mid} ${top + 12} L${mid} ${bottom}`} stroke={PAGE_SHADE} strokeWidth={14} />
      <path d={`M${mid} ${top + 12} L${mid} ${bottom}`} stroke={INK} strokeWidth={3} opacity={0.5} />
      {/* 閉じる途中の表紙(右側から) */}
      {lid < 1 && (
        <g style={{ transformOrigin: `${mid}px ${H / 2}px`, transform: `perspective(2200px) rotateY(${-180 * (1 - lid)}deg)` }}>
          <rect x={mid} y={top + 4} width={right - mid + 16} height={bottom - top + 14} fill={cover} stroke={INK} strokeWidth={6} />
          <rect x={mid + 40} y={top + 40} width={right - mid - 64} height={bottom - top - 60} fill="none" stroke={FOLK.ochre} strokeWidth={5} />
        </g>
      )}
    </svg>
  );
};

/**
 * 頁から起き上がる紙片。x は中央、base は頁に接する下端の y、w は幅(高さは画像の比率)。
 * up: 0 平らに寝ている → 1 立っている。fold: 1 で前へ倒れて潰れる。sway: 風の揺れ(度)
 */
export const Pop: React.FC<{
  src: string;
  x: number;
  base: number;
  w: number;
  aspect: number;
  up?: number;
  fold?: number;
  sway?: number;
  lift?: number;
  scaleY?: number;
  dim?: number;
  flip?: boolean;
  z?: number;
}> = ({ src, x, base, w, aspect, up = 1, fold = 0, sway = 0, lift = 0, scaleY = 1, dim = 0, flip, z }) => {
  const h = (w / aspect) * scaleY;
  const angle = (1 - up) * 88 + fold * 80;
  // 寝ている間は折り目の線だけが見える
  const visible = up > 0.02 || fold > 0;
  if (!visible) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: base - h - lift,
        width: w,
        height: h,
        transformOrigin: "50% 100%",
        transform: `perspective(1400px) rotateX(${angle}deg) rotate(${sway}deg) scaleX(${flip ? -1 : 1})`,
        filter: `drop-shadow(8px 10px 0 rgba(27,22,19,${0.28 * up})) brightness(${1 - dim * 0.4}) saturate(${1 - dim * 0.5})`,
        zIndex: z,
      }}
    >
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "fill" }} />
    </div>
  );
};

/** 頁の上に落ちる紙片の影(起き上がる途中の折り目) */
export const Crease: React.FC<{ x: number; base: number; w: number; t: number }> = ({ x, base, w, t }) =>
  t > 0 && t < 1 ? <path d={`M${x - w / 2} ${base} H${x + w / 2}`} stroke={INK} strokeWidth={4} opacity={0.35 * (1 - t)} /> : null;

/** コードで描く紙の雲。糸で吊られて揺れる */
export const PaperCloud: React.FC<{ x: number; y: number; s?: number; frame: number; seed?: number; color?: string }> = ({ x, y, s = 1, frame, seed = 0, color = FOLK.cream }) => {
  const dy = Math.sin(frame / 30 + seed) * 6;
  return (
    <g transform={`translate(${x} ${y + dy}) scale(${s})`}>
      <line x1={0} y1={-400} x2={0} y2={-40} stroke={INK} strokeWidth={2} opacity={0.4} />
      <path d="M-90 20 Q-110 -30 -60 -36 Q-50 -80 0 -72 Q40 -96 70 -52 Q118 -50 104 20 Z" fill={color} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      <path d="M-82 26 H100" stroke={INK} strokeWidth={4} opacity={0.25} />
    </g>
  );
};

/** 遠景の丘(紙の帯) */
export const Hills: React.FC<{ W: number; y: number; color?: string; amp?: number; seed?: number }> = ({ W, y, color = FOLK.slate, amp = 60, seed = 0 }) => {
  const n = 5;
  const step = W / n;
  const d = Array.from({ length: n }, (_, i) => `Q${i * step + step / 2} ${y - amp - ((i + seed) % 2) * amp * 0.5} ${(i + 1) * step} ${y}`).join(" ");
  return <path d={`M0 ${y} ${d} L${W} ${y + 70} L0 ${y + 70} Z`} fill={color} stroke={INK} strokeWidth={5} strokeLinejoin="round" />;
};
