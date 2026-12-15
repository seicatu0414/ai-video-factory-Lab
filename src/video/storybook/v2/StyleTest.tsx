/** 画風の合成テスト(本編では使わない)。SVG 人物 + 生成した紙片/背景の調和と動きの確認用 */
import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Coin } from "../../stage/kit";
import { Character, FOLK } from "./folk";
import { Book, Depth, Hills, INK, NIGHT, PaperCloud, Pop, type Cam } from "./popup";

export type StyleTestProps = {
  mode: "layers" | "flatbg";
  pieces: { house1: string; house2: string; bank: string; tree: string; flatbg: string };
  aspects: { house1: number; house2: number; bank: number; tree: number };
};

const c = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = (t: number) => t * t * (3 - 2 * t);
const seg = (f: number, a: number, b: number) => ease(interpolate(f, [a, b], [0, 1], c));

export const StyleTest: React.FC<StyleTestProps> = ({ mode, pieces, aspects }) => {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const pop = (i: number) => spring({ frame: frame - 20 - i * 7, fps, config: { damping: 11, mass: 0.6 } });
  const crash = (i: number) => seg(frame, 210 + i * 6, 228 + i * 6);
  const cam: Cam = { x: interpolate(frame, [120, 200], [0, 140], c), y: interpolate(frame, [120, 200], [0, -30], c), zoom: interpolate(frame, [120, 200], [1, 1.18], c) };
  const walkT = seg(frame, 60, 130);
  const benX = interpolate(walkT, [0, 1], [-200, 700]);
  const coinT = seg(frame, 150, 175);
  const shock = frame > 214;
  const BASE = 760;
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      {mode === "flatbg" ? (
        <Img src={staticFile(pieces.flatbg)} style={{ position: "absolute", inset: 0, width: W, height: H, objectFit: "cover" }} />
      ) : (
        <>
          <Depth cam={cam} depth={0} W={W} H={H}>
            <Book W={W} H={H} open={seg(frame, 0, 20)} top={300} bottom={H - 70} />
          </Depth>
          <Depth cam={cam} depth={0.2} W={W} H={H}>
            <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
              <g opacity={pop(0)}>
                <Hills W={W} y={520} color={FOLK.slate} amp={70} />
              </g>
              {[300, 900, 1500].map((x, i) => (
                <PaperCloud key={x} x={x + Math.sin(frame / 40 + i) * 20} y={180 + i * 20} s={0.9} frame={frame} seed={i} />
              ))}
            </svg>
          </Depth>
          <Depth cam={cam} depth={0.45} W={W} H={H}>
            <Pop src={pieces.tree} x={360} base={600} w={200} aspect={aspects.tree} up={pop(1)} fold={crash(0)} sway={Math.sin(frame / 12) * 2} />
            <Pop src={pieces.bank} x={1380} base={610} w={360} aspect={aspects.bank} up={pop(2)} fold={crash(3)} />
          </Depth>
          <Depth cam={cam} depth={0.7} W={W} H={H}>
            <Pop src={pieces.house1} x={620} base={680} w={300} aspect={aspects.house1} up={pop(3)} fold={crash(1)} />
            <Pop src={pieces.house2} x={980} base={690} w={290} aspect={aspects.house2} up={pop(4)} fold={crash(2)} />
          </Depth>
        </>
      )}
      <Depth cam={mode === "layers" ? cam : { x: 0, y: 0, zoom: 1 }} depth={1} W={W} H={H}>
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          <Character
            who="ben"
            x={benX}
            y={BASE + 60}
            scale={0.95}
            walk={walkT > 0 && walkT < 1 ? (frame - 60) / 6 : 0}
            hop={walkT >= 1 && frame < 150 ? Math.abs(Math.sin((frame - 130) / 4)) * 14 * Math.exp(-(frame - 130) / 12) : 0}
            squash={shock ? Math.exp(-(frame - 214) / 6) * 0.8 : 0}
            mood={shock ? "surprise" : walkT >= 1 ? "smile" : "calm"}
            raise={shock ? 0.8 : 0}
            reach={frame > 145 && !shock ? seg(frame, 145, 155) : 0}
          />
          <Character who="banks" x={1560} y={BASE + 60} scale={0.95} flip mood={shock ? "worry" : "calm"} reach={seg(frame, 150, 160) * (shock ? 0 : 1)} tilt={shock ? -6 : 0} />
          {coinT > 0 && coinT < 1 && <Coin x={interpolate(coinT, [0, 1], [1470, 790])} y={560 - Math.sin(coinT * Math.PI) * 180} r={30} />}
          <text x={60} y={80} fontSize={36} fill="#e7dcc3" fontFamily="sans-serif">
            {mode === "layers" ? "A: 紙片レイヤー + SVG 人物" : "B: 生成背景1枚 + SVG 人物"}
          </text>
          <path d={`M0 ${H} h1`} stroke={INK} />
        </svg>
      </Depth>
    </AbsoluteFill>
  );
};
