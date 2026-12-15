import React from "react";
import { P, lerp, range } from "../kit";

/** 立ち位置の床(字幕帯の上) */
export const FLOOR = 850;

/** 音楽箱から立ちのぼる音符。from〜to フレームの間だけ鳴る */
export const Notes: React.FC<{ x: number; y: number; frame: number; from: number; to: number; spread?: number }> = ({ x, y, frame, from, to, spread = 260 }) => {
  if (frame < from) return null;
  const notes = [];
  for (let k = 0; k < 14; k++) {
    const born = from + k * 9;
    const age = (frame - born) / 75;
    if (born > to || age < 0 || age > 1) continue;
    const fadeStop = frame > to ? Math.max(0, 1 - (frame - to) / 12) : 1;
    const dx = Math.sin(k * 1.7 + age * 4) * spread * 0.35 + (k % 2 ? 1 : -1) * age * spread * 0.4;
    notes.push(
      <text key={k} x={x + dx} y={y - age * 330} fontSize={64 - age * 16} fill={k % 3 ? P.ink : P.brick} opacity={(1 - age) * fadeStop} textAnchor="middle" filter="url(#softShadow)">
        {k % 2 ? "♪" : "♫"}
      </text>,
    );
  }
  return <g>{notes}</g>;
};

/** 頁がめくれて次の場面が現れる覆い(左端を軸に回転) */
export const PageFlip: React.FC<{ t: number; W: number; H: number; children?: React.ReactNode }> = ({ t, W, H, children }) => {
  if (t >= 1) return null;
  const angle = -180 * t;
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 2400, zIndex: 20 }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "0% 50%",
          transform: `rotateY(${angle}deg)`,
          backfaceVisibility: "hidden",
          background: `linear-gradient(90deg, #e6d8bb 0%, ${P.paper} 12%, ${P.paper} 88%, #ddcdae 100%)`,
          boxShadow: `inset -40px 0 60px rgba(80,55,30,${0.15 + t * 0.3})`,
          width: W,
          height: H,
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** 暦。年がめくれていく */
export const Calendar: React.FC<{ x: number; y: number; labels: string[]; t: number; scale?: number }> = ({ x, y, labels, t, scale = 1 }) => {
  const idx = Math.min(labels.length - 1, Math.floor(t * labels.length));
  const flip = (t * labels.length) % 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#paperEdge)">
      <rect x={-110} y={-80} width={220} height={170} fill={P.paper} stroke={P.inkSoft} strokeWidth={3} />
      <rect x={-110} y={-80} width={220} height={40} fill={P.brick} />
      {[-60, 0, 60].map((cx) => (
        <circle key={cx} cx={cx} cy={-80} r={8} fill={P.ink} />
      ))}
      <text y={45} textAnchor="middle" fontSize={64} fontWeight={700} fill={P.ink}>
        {labels[idx]}
      </text>
      {idx < labels.length - 1 && flip > 0.7 && <rect x={-110} y={-40} width={220} height={130 * (1 - (flip - 0.7) / 0.3)} fill={P.cream} stroke={P.inkSoft} strokeWidth={2} />}
    </g>
  );
};

/** 硬貨が a から b へ弧を描いて飛ぶ。t: 0→1 */
export const flyPath = (a: [number, number], b: [number, number], t: number, arc = 160): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * arc];

/** 一定間隔で繰り返す 0→1 */
export const cycle = (frame: number, start: number, period: number) => (frame < start ? -1 : ((frame - start) % period) / period);

/** 音楽箱(fp_musicbox 785x882)を中心 (x,y)・一辺 w の箱に収めたときの回転台の中心 */
export const turntable = (x: number, y: number, w: number) => {
  const iw = w * (785 / 882);
  return { x: x - iw / 2 + iw * 0.56, y: y - w / 2 + w * 0.47 };
};

export const appearAt = (frame: number, at: number, len = 12) => range(frame, at, at + len);
