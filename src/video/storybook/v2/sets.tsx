/**
 * 舞台セット。開いた本の上に、生成した平面切り絵の紙片を奥行き別に立てる。
 * 好況は建物が伸び旗が出る、不況は紙片が傾き・倒れ・色があせる。カメラは場面ごとにゆっくり動き、層の視差を出す。
 */
import React from "react";
import { Img, staticFile } from "remotion";
import { FOLK } from "./folk";
import { Book, Hills, INK, PaperCloud, type Cam } from "./popup";

export const piece = (id: string) => `avf/objects/${id}/cutout.png`;

export type SetId = "town" | "bank" | "ballroom" | "datacenter" | "study" | "suburb" | "city" | "blank";

export interface SetState {
  frame: number;
  W: number;
  H: number;
  cam: Cam;
  /** 0 寝ている → 1 立っている(頁が開いた直後の立ち上がり) */
  up?: number;
  /** 好況 0→1: 建物が伸び、旗が出る */
  boom?: number;
  /** 不況 0→1: 傾き・色あせ */
  bust?: number;
  /** 0→1 で前へ倒れる(崩壊) */
  fold?: number;
  /** 暗さ */
  dim?: number;
}

/** 紙片。下端中央 (x, base) を蝶番に、最大 w×h の枠に収めて立てる */
export const Piece: React.FC<{
  id: string;
  x: number;
  base: number;
  w: number;
  h: number;
  up?: number;
  fold?: number;
  lean?: number;
  grow?: number;
  dim?: number;
  flip?: boolean;
  sway?: number;
}> = ({ id, x, base, w, h, up = 1, fold = 0, lean = 0, grow = 0, dim = 0, flip, sway = 0 }) => {
  if (up <= 0.01) return null;
  const angle = (1 - up) * 86 + fold * 82;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: base - h * (1 + grow),
        width: w,
        height: h * (1 + grow),
        transformOrigin: "50% 100%",
        transform: `perspective(1500px) rotateX(${angle}deg) rotate(${lean + sway}deg) scaleX(${flip ? -1 : 1})`,
        filter: `drop-shadow(7px 9px 0 rgba(27,22,19,${0.3 * up * (1 - fold)})) brightness(${1 - dim * 0.45}) saturate(${1 - dim * 0.6}) sepia(${dim * 0.25})`,
      }}
    >
      <Img src={staticFile(piece(id))} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%" }} />
    </div>
  );
};

/** 層。奥行き depth(0 奥 → 1 手前)に応じてカメラの影響を変える */
export const Layer2: React.FC<{ cam: Cam; depth: number; W: number; H: number; children: React.ReactNode }> = ({ cam, depth, W, H, children }) => {
  const k = 0.3 + 0.7 * depth;
  const z = 1 + (cam.zoom - 1) * k;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "50% 70%", transform: `translate(${-cam.x * k}px, ${-cam.y * k}px) scale(${z})` }}>
      {children}
    </div>
  );
};

const Bunting: React.FC<{ x1: number; x2: number; y: number; t: number }> = ({ x1, x2, y, t }) => {
  if (t <= 0) return null;
  const n = 12;
  const colors = [FOLK.brick, FOLK.ochre, FOLK.slate, FOLK.cream];
  return (
    <g opacity={Math.min(1, t * 2)}>
      <path d={`M${x1} ${y} Q${(x1 + x2) / 2} ${y + 60} ${x2} ${y}`} stroke={INK} strokeWidth={3} fill="none" />
      {Array.from({ length: Math.round(n * t) }, (_, i) => {
        const f = (i + 0.5) / n;
        const px = x1 + (x2 - x1) * f;
        const py = y + 60 * 4 * f * (1 - f);
        return <path key={i} d={`M${px - 16} ${py} L${px + 16} ${py} L${px} ${py + 30} Z`} fill={colors[i % 4]} stroke={INK} strokeWidth={3} strokeLinejoin="round" />;
      })}
    </g>
  );
};

/** 町。後列(教会・木)と前列(店)の2層 */
const Town: React.FC<SetState> = ({ frame, W, H, cam, up = 1, boom = 0, bust = 0, fold = 0, dim = 0 }) => {
  const s = W / 1920;
  const lean = (i: number) => bust * ((i % 2 ? 1 : -1) * (3 + i)) ;
  const back = [
    { id: "fp_church", x: 860, w: 220, h: 420 },
    { id: "fp_tree", x: 330, w: 220, h: 260 },
    { id: "fp_house_b", x: 1250, w: 220, h: 340 },
    { id: "fp_tree", x: 1640, w: 200, h: 240 },
  ];
  const front = [
    { id: "fp_bakery", x: 420, w: 300, h: 300 },
    { id: "fp_hatshop", x: 720, w: 260, h: 330 },
    { id: "fp_store", x: 1030, w: 290, h: 280 },
    { id: "fp_bank", x: 1380, w: 330, h: 320 },
  ];
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} />
      </Layer2>
      <Layer2 cam={cam} depth={0.15} W={W} H={H}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {[260, 980, 1600].map((x, i) => (
            <PaperCloud key={x} x={x * s + Math.sin(frame / 50 + i) * 18} y={(190 + i * 22) * s} s={0.85 * s} frame={frame} seed={i} color={bust > 0.3 ? "#b9b2a2" : FOLK.cream} />
          ))}
          <g opacity={up} transform={`translate(0 ${(1 - up) * 80})`}>
            <Hills W={W} y={560 * s} color={bust > 0.3 ? "#5b6670" : FOLK.slate} amp={60 * s} />
          </g>
        </svg>
      </Layer2>
      <Layer2 cam={cam} depth={0.4} W={W} H={H}>
        {back.map((p, i) => (
          <Piece key={i} id={p.id} x={p.x * s} base={600 * s} w={p.w * s} h={p.h * s} up={up} fold={fold} lean={lean(i)} grow={i === 2 ? boom * 0.5 : 0} dim={dim + bust * 0.5} sway={p.id === "fp_tree" ? Math.sin(frame / 14 + i) * 1.5 : 0} />
        ))}
      </Layer2>
      <Layer2 cam={cam} depth={0.6} W={W} H={H}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <Bunting x1={300 * s} x2={1560 * s} y={(420 - boom * 30) * s} t={boom * (1 - bust)} />
        </svg>
        {front.map((p, i) => (
          <Piece key={i} id={p.id} x={p.x * s} base={680 * s} w={p.w * s} h={p.h * s} up={up} fold={fold} lean={lean(i + 1)} grow={boom * (0.35 + 0.15 * (i % 2))} dim={dim + bust * 0.5} />
        ))}
      </Layer2>
    </>
  );
};

const Bank: React.FC<SetState> = ({ W, H, cam, up = 1, dim = 0, bust = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.slateDark} />
      </Layer2>
      <Layer2 cam={cam} depth={0.35} W={W} H={H}>
        <Piece id="fp_window" x={480 * s} base={640 * s} w={300 * s} h={380 * s} up={up} dim={dim} />
        <Piece id="fp_bookshelf" x={960 * s} base={650 * s} w={300 * s} h={420 * s} up={up} dim={dim} />
        <Piece id="fp_safe" x={1420 * s} base={660 * s} w={320 * s} h={340 * s} up={up} dim={dim} lean={bust * 4} />
      </Layer2>
      <Layer2 cam={cam} depth={0.6} W={W} H={H}>
        <Piece id="fp_counter" x={960 * s} base={760 * s} w={980 * s} h={300 * s} up={up} dim={dim} />
      </Layer2>
    </>
  );
};

const Ballroom: React.FC<SetState> = ({ frame, W, H, cam, up = 1, dim = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.brick} />
      </Layer2>
      <Layer2 cam={cam} depth={0.25} W={W} H={H}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {[620, 1300].map((x, i) => (
            <line key={x} x1={x * s} y1={0} x2={x * s} y2={150 * s} stroke={INK} strokeWidth={3} />
          ))}
        </svg>
        {[620, 1300].map((x, i) => (
          <Piece key={x} id="fp_chandelier" x={x * s} base={300 * s} w={200 * s} h={170 * s} up={up} dim={dim} sway={Math.sin(frame / 22 + i) * 3} />
        ))}
        <Piece id="fp_window" x={960 * s} base={610 * s} w={240 * s} h={300 * s} up={up} dim={dim} />
      </Layer2>
      <Layer2 cam={cam} depth={0.5} W={W} H={H}>
        <Piece id="fp_curtain" x={230 * s} base={700 * s} w={260 * s} h={420 * s} up={up} dim={dim} sway={Math.sin(frame / 30) * 1} />
        <Piece id="fp_curtain" x={1690 * s} base={700 * s} w={260 * s} h={420 * s} up={up} dim={dim} flip sway={-Math.sin(frame / 30) * 1} />
      </Layer2>
    </>
  );
};

const DataCenter: React.FC<SetState> = ({ frame, W, H, cam, up = 1, dim = 0, bust = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.slateDark} />
      </Layer2>
      <Layer2 cam={cam} depth={0.2} W={W} H={H}>
        <Piece id="fp_coolingtower" x={330 * s} base={620 * s} w={300 * s} h={400 * s} up={up} dim={dim} />
        <Piece id="fp_crane" x={1600 * s} base={620 * s} w={320 * s} h={480 * s} up={up} dim={dim} sway={Math.sin(frame / 40) * 2} />
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <path d={`M${330 * s} ${(230 - (frame % 90) * 0.6) * s} q${20 * s} ${-30 * s} 0 ${-60 * s}`} stroke={FOLK.cream} strokeWidth={10 * s} fill="none" opacity={0.6 - (frame % 90) / 160} strokeLinecap="round" />
        </svg>
      </Layer2>
      <Layer2 cam={cam} depth={0.45} W={W} H={H}>
        {[640, 840, 1040, 1240].map((x, i) => (
          <Piece key={x} id="fp_server" x={x * s} base={680 * s} w={200 * s} h={380 * s} up={up} dim={dim} lean={bust * (i % 2 ? 4 : -4)} />
        ))}
      </Layer2>
    </>
  );
};

const Study: React.FC<SetState> = ({ W, H, cam, up = 1, dim = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.brown} />
      </Layer2>
      <Layer2 cam={cam} depth={0.35} W={W} H={H}>
        <Piece id="fp_bookshelf" x={420 * s} base={640 * s} w={280 * s} h={380 * s} up={up} dim={dim} />
        <Piece id="fp_window" x={1450 * s} base={600 * s} w={260 * s} h={320 * s} up={up} dim={dim} />
      </Layer2>
      <Layer2 cam={cam} depth={0.6} W={W} H={H}>
        <Piece id="fp_desk" x={900 * s} base={720 * s} w={420 * s} h={300 * s} up={up} dim={dim} />
      </Layer2>
    </>
  );
};

const Suburb: React.FC<SetState> = ({ frame, W, H, cam, up = 1, dim = 0, bust = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.slate} />
      </Layer2>
      <Layer2 cam={cam} depth={0.15} W={W} H={H}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {[400, 1300].map((x, i) => (
            <PaperCloud key={x} x={x * s} y={210 * s} s={0.8 * s} frame={frame} seed={i} />
          ))}
        </svg>
      </Layer2>
      <Layer2 cam={cam} depth={0.45} W={W} H={H}>
        {[420, 820, 1220, 1600].map((x, i) => (
          <Piece key={x} id={i === 2 ? "fp_tree" : "fp_suburb_house"} x={x * s} base={640 * s} w={(i === 2 ? 220 : 330) * s} h={(i === 2 ? 260 : 300) * s} up={up} dim={dim + bust * 0.4} lean={bust * (i % 2 ? 3 : -3)} flip={i === 1} />
        ))}
      </Layer2>
      <Layer2 cam={cam} depth={0.6} W={W} H={H}>
        {[520, 1100, 1560].map((x) => (
          <Piece key={x} id="fp_fence" x={x * s} base={700 * s} w={300 * s} h={90 * s} up={up} dim={dim} />
        ))}
      </Layer2>
    </>
  );
};

const City: React.FC<SetState> = ({ W, H, cam, up = 1, dim = 0 }) => {
  const s = W / 1920;
  return (
    <>
      <Layer2 cam={cam} depth={0} W={W} H={H}>
        <Book W={W} H={H} top={320 * s} bottom={H - 40} cover={FOLK.slateDark} />
      </Layer2>
      <Layer2 cam={cam} depth={0.3} W={W} H={H}>
        {[300, 620, 1300, 1640].map((x, i) => (
          <Piece key={x} id="fp_skyscraper" x={x * s} base={640 * s} w={220 * s} h={(420 + (i % 2) * 80) * s} up={up} dim={dim} />
        ))}
      </Layer2>
      <Layer2 cam={cam} depth={0.5} W={W} H={H}>
        <Piece id="fp_bank" x={960 * s} base={680 * s} w={380 * s} h={340 * s} up={up} dim={dim} />
      </Layer2>
    </>
  );
};

const Blank: React.FC<SetState> = ({ W, H, cam }) => (
  <Layer2 cam={cam} depth={0} W={W} H={H}>
    <Book W={W} H={H} top={(320 * W) / 1920} bottom={H - 40} />
  </Layer2>
);

export const SETS: Record<SetId, React.FC<SetState>> = { town: Town, bank: Bank, ballroom: Ballroom, datacenter: DataCenter, study: Study, suburb: Suburb, city: City, blank: Blank };
