import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Arrow, Balloon, Coin, Layer, lerp, P, Prop, Puppet, range, Stamp, Tag } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { appearAt, flyPath, FLOOR, Notes, PageFlip, turntable } from "./common";

/** 音楽箱の上の二人。spin=回転角(ラジアン) */
const Dancers: React.FC<{ x: number; y: number; frame: number; spin: number; enter: number; manOut?: number; hesitate?: number; fall?: number; dim?: number }> = ({
  x,
  y,
  frame,
  spin,
  enter,
  manOut = 0,
  hesitate = 0,
  fall = 0,
  dim = 0,
}) => {
  const a = Math.cos(spin);
  const b = Math.sin(spin);
  const manX = x - 52 * a + manOut * 760 + hesitate * 150;
  const womanX = x + 52 * a;
  return (
    <>
      <Puppet src={CAST.dancerWoman} x={womanX} y={y - 6 * b} h={265} enter={enter} scaleX={0.75 + 0.25 * Math.abs(a)} flip={a < 0} sway={1} frame={frame} fall={fall} dim={dim} mood={fall > 0 ? "surprise" : "smile"} raise={fall > 0 ? 0 : 0.55} z={b > 0 ? 3 : 4} />
      {manOut < 1 && (
        <Puppet
          src={CAST.dancerMan}
          x={manX}
          y={y + 6 * b + manOut * 80}
          h={278}
          enter={enter}
          scaleX={0.75 + 0.25 * Math.abs(a)}
          flip={a > 0}
          walk={manOut > 0 ? manOut * 2 : undefined}
          tilt={hesitate * 14}
          sway={1}
          frame={frame}
          fall={fall}
          dim={dim}
          z={b > 0 ? 4 : 3}
        />
      )}
    </>
  );
};

/** 冒頭: 音楽箱の舞踏会。降りようとして引き戻され、トップが去り、音楽が止まる */
const MusicBox: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const open = b.pop(0);
  const stop = b.at(4, 1.2);
  const spinSpeed = b.on(1) ? (1 - stop) * 0.09 : 0.02 * open;
  const spin = (frame - b.start(0)) * spinSpeed;
  const hes = b.on(2) ? Math.sin(Math.min(1, b.since(2) / 1.4) * Math.PI) : 0;
  const out = b.at(3, 2.4);
  const fallT = b.at(4, 0.9, 0.6);
  const tt = turntable(W / 2, 640, 560);
  return (
    <>
      <Prop src={PROPS.musicBox} x={W / 2} y={640} w={560} scale={0.4 + 0.6 * open} />
      <Dancers x={tt.x} y={tt.y + 8} frame={frame} spin={spin} enter={b.at(0, 1, 0.3)} hesitate={hes} manOut={out} fall={fallT} />
      {/* 周りで踊る客 */}
      <Puppet src={CAST.dancerWoman} x={330} y={FLOOR} h={330} enter={b.at(1, 0.8)} sway={b.on(4) ? 0 : 1.2} frame={frame} fall={b.at(4, 0.8, 0.9)} mood={b.on(4) ? "surprise" : "smile"} raise={b.on(4) ? 0 : 0.5 + 0.3 * Math.sin(frame / 7)} />
      <Puppet src={CAST.dancerMan} x={1600} y={FLOOR} h={340} flip enter={b.at(1, 0.8, 0.2)} sway={b.on(4) ? 0 : 1.2} frame={frame} fall={b.at(4, 0.8, 1.1)} mood={b.on(4) ? "surprise" : "smile"} raise={b.on(4) ? 0 : 0.5 + 0.3 * Math.sin(frame / 7 + 2)} />
      <Layer w={W} h={H}>
        <Notes x={tt.x} y={tt.y - 260} frame={frame} from={b.start(1)} to={b.start(4)} />
        {b.on(2) && b.since(2) < 2.2 && <Arrow from={[W / 2 + 220, 420]} to={[W / 2 + 40, 440]} bend={-0.3} t={range(frame, b.start(2) + 18, b.start(2) + 34)} color={P.brick} width={6} />}
        <Tag x={W / 2} y={190} text={b.label(0, "2007年7月")} size={52} opacity={b.at(0, 0.6) * (1 - b.at(4, 0.5))} />
        {b.on(3) && <Tag x={1450} y={230} text={b.label(1, "4か月後 退任")} size={46} rot={4} opacity={b.at(3, 0.5) * (1 - b.at(4, 0.5))} />}
        {b.on(4) && <Tag x={W / 2} y={190} text={b.label(2, "2008年 世界金融危機")} size={52} tone="dark" opacity={b.at(4, 0.6)} />}
      </Layer>
    </>
  );
};

/** 止まった音楽が再び鳴り、頁がめくれてデータセンターが現れる */
const NewVenue: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const flip = b.at(1, 1.6);
  return (
    <>
      <Layer w={W} h={H}>
        <Tag x={W / 2} y={200} text={b.label(1, "会場の名前は AI")} size={60} opacity={b.at(1, 0.6, 1.4)} />
      </Layer>
      <Puppet src={CAST.engineer} x={420} y={FLOOR} h={360} enter={b.at(1, 0.8, 1.4)} mood="smile" />
      <Puppet src={CAST.investor} x={1500} y={FLOOR} h={370} flip enter={b.at(1, 0.8, 1.7)} mood="smile" raise={0.3 + 0.2 * Math.sin(frame / 7)} />
      <PageFlip t={flip} W={W} H={H}>
        <div style={{ position: "absolute", inset: 0 }}>
          <Prop src={PROPS.musicBox} x={W / 2} y={600} w={520} />
          <Layer w={W} h={H}>
            <Notes x={turntable(W / 2, 600, 520).x} y={turntable(W / 2, 600, 520).y - 200} frame={frame} from={b.start(0)} to={b.start(1) + 60} />
          </Layer>
        </div>
      </PageFlip>
    </>
  );
};

/** 社債: 投資家が硬貨を渡し、借用書を受け取る */
const BondCrane: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const racks = [0, 1, 2].map((i) => b.at(0, 0.7, i * 0.5));
  const coinT = b.on(1) ? ((b.since(1) * 0.7) % 1) : -1;
  const bondT = b.on(1) ? (((b.since(1) * 0.7 + 0.5) % 1)) : -1;
  const explain = b.pop(2);
  return (
    <>
      {racks.map((t, i) => (
        <Prop key={i} src={PROPS.server} x={1330 + i * 160} y={700 + (1 - t) * 300} w={220} h={320} opacity={t} />
      ))}
      <Puppet src={CAST.investor} x={330} y={FLOOR} h={380} enter={b.at(1, 0.8)} mood={b.on(2) ? "smile" : "calm"} reach={coinT >= 0 && coinT < 0.3 ? 1 : 0.2} />
      <Puppet src={CAST.engineer} x={980} y={FLOOR} h={360} flip enter={b.at(0, 0.8)} mood="smile" reach={bondT >= 0 && bondT < 0.3 ? 1 : 0.2} />
      <Layer w={W} h={H}>
        {coinT >= 0 && (() => {
          const [x, y] = flyPath([420, 600], [900, 600], coinT, 140);
          return <Coin x={x} y={y} r={40} spin={coinT * 6} />;
        })()}
        {bondT >= 0 && (() => {
          const [x, y] = flyPath([900, 560], [420, 560], bondT, 180);
          return <g transform={`translate(${x} ${y}) scale(1.4)`}><rect x={-60} y={-40} width={120} height={80} fill={P.paper} stroke={P.inkSoft} strokeWidth={2.5} filter="url(#softShadow)" /><circle cx={34} cy={20} r={9} fill={P.red} /></g>;
        })()}
        {explain > 0 && (
          <g transform={`translate(${W / 2 - 220} 300) scale(${explain})`}>
            <rect x={-250} y={-150} width={500} height={300} fill={P.paper} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
            <rect x={-225} y={-125} width={450} height={250} fill="none" stroke={P.brick} strokeWidth={3} strokeDasharray="10 6" />
            <text y={-30} textAnchor="middle" fontSize={64} fontWeight={800} fill={P.ink}>
              {b.label(0, "社債")}
            </text>
            <text y={55} textAnchor="middle" fontSize={44} fill={P.inkSoft}>
              {b.label(1, "会社の借用書")}
            </text>
          </g>
        )}
      </Layer>
    </>
  );
};

/** 200枚の札のうち巨大IT企業の札が 1枚 → 20枚 */
const ShareJar: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const cols = 20;
  const rows = 10;
  const cw = 54;
  const chh = 40;
  const x0 = W / 2 - (cols * cw) / 2;
  const y0 = 330;
  const red = (i: number) => {
    if (i === 0) return b.pop(0);
    if (i < 20) return range(frame, b.start(1) + i * 3, b.start(1) + i * 3 + 8);
    return 0;
  };
  const order = (r: number, c: number) => c * rows + r; // 左の列から順に色が付く
  return (
    <Layer w={W} h={H}>
      <rect x={x0 - 30} y={y0 - 30} width={cols * cw + 60} height={rows * chh + 60} rx={10} fill={P.paper} stroke={P.inkSoft} strokeWidth={3} filter="url(#paperEdge)" />
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const k = red(order(r, c));
          return (
            <g key={`${r}-${c}`} transform={`translate(${x0 + c * cw + cw / 2} ${y0 + r * chh + chh / 2}) scale(${1 + k * 0.15})`}>
              <rect x={-cw / 2 + 4} y={-chh / 2 + 4} width={cw - 8} height={chh - 8} fill={k > 0.5 ? P.brick : P.cream} stroke={P.inkSoft} strokeWidth={1.5} />
            </g>
          );
        }),
      )}
      <Tag x={W / 2 - 320} y={230} text={b.label(0, "2024年 約200分の1")} size={46} opacity={b.at(0, 0.5)} rot={-2} />
      <Tag x={W / 2 + 320} y={230} text={b.label(1, "2026年 約10分の1")} size={46} tone="red" opacity={b.at(1, 0.5, 1.2)} rot={2} />
      <text x={W / 2} y={y0 + rows * chh + 80} textAnchor="middle" fontSize={34} fill={P.inkSoft} opacity={b.at(0, 0.5)}>
        {b.label(2, "投資適格社債の発行に占める巨大IT企業の割合(IMF)")}
      </text>
    </Layer>
  );
};

/** 上り坂の綱を渡る人。綱が下がり、よろめく */
const TightropeLine: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const draw = b.at(0, 2.2);
  const dip = b.at(1, 1.0);
  const pts = Array.from({ length: 13 }, (_, i) => {
    const x = 160 + i * 130;
    const up = 760 - Math.pow(i / 12, 1.3) * 420;
    const peak = 760 - Math.pow(9 / 12, 1.3) * 420;
    const y = i <= 9 ? up : lerp(up, peak + (760 - peak) * 0.19 * ((i - 9) / 3) * 3, dip);
    return [x, y] as [number, number];
  });
  const visible = Math.max(2, Math.round(draw * pts.length));
  const d = pts.slice(0, visible).map((p, i) => `${i ? "L" : "M"} ${p[0]} ${p[1]}`).join(" ");
  const walkerIdx = Math.min(visible - 1, b.on(1) ? 11 : Math.max(0, visible - 1));
  const [wx, wy] = pts[walkerIdx];
  const wobble = b.on(1) ? Math.sin(b.since(1) * 9) * 18 * Math.exp(-b.since(1) * 0.6) : 0;
  return (
    <>
      <Layer w={W} h={H}>
        <path d={d} fill="none" stroke={P.brick} strokeWidth={11} strokeLinecap="round" filter="url(#softShadow)" />
        {pts.slice(0, visible).map((p, i) => (i % 3 === 0 ? <line key={i} x1={p[0]} y1={p[1]} x2={p[0]} y2={880} stroke={P.inkSoft} strokeWidth={3} strokeOpacity={0.5} /> : null))}
        {b.on(1) && <Tag x={1180} y={200} text={b.label(0, "高値から一時 -19%")} size={50} tone="red" opacity={b.at(1, 0.5, 0.4)} rot={2} />}
        {b.on(2) && (
          <text x={wx + 40} y={wy - 330} fontSize={120} fontWeight={800} fill={P.brick} opacity={b.at(2, 0.5)}>
            ?
          </text>
        )}
        <Tag x={420} y={200} text={b.label(1, "ナスダック指数 2026年")} size={44} opacity={draw} rot={-2} />
      </Layer>
      <Puppet src={CAST.tightrope} x={wx} y={wy + 8} h={300} tilt={wobble} enter={b.at(0, 0.6)} mood={b.on(2) ? "confused" : b.on(1) ? "surprise" : "smile"} raise={b.on(1) ? 0.4 : 0} />
    </>
  );
};

/** 題名が飛び出し、借金の波と株価の矢の違いを見せる */
const TitlePopup: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const unfold = b.pop(0);
  const wave = b.at(1, 1.4) * (1 - b.at(2, 1.0));
  const arrowT = b.at(2, 0.9);
  const bookT = b.at(3, 1.2);
  return (
    <Layer w={W} h={H}>
      <g transform={`translate(${W / 2} 300) scale(1 ${unfold})`}>
        <Tag x={0} y={0} text={b.label(0, "ミンスキー・モーメント")} size={86} rot={0} />
      </g>
      {wave > 0 && (
        <path
          d={`M 0 ${H} L 0 ${H - wave * 420} ${Array.from({ length: 9 }, (_, i) => `Q ${i * 240 + 120} ${H - wave * 420 - 60 * Math.sin(frame / 8 + i)} ${(i + 1) * 240} ${H - wave * 420}`).join(" ")} L ${W} ${H} Z`}
          fill={P.slate}
          opacity={0.85}
          filter="url(#paperEdge)"
        />
      )}
      {b.on(2) && (
        <>
          <Arrow from={[1400, 420]} to={[1400, lerp(420, 760, arrowT)]} t={1} color={P.red} width={12} />
          <Stamp x={1560} y={620} text="≠" t={b.at(2, 0.5, 1.0)} r={80} />
          <Tag x={1180} y={470} text={b.label(1, "株価の下落だけ")} size={44} opacity={b.at(2, 0.5, 0.6)} />
        </>
      )}
      {bookT > 0 && (
        <g transform={`translate(${W / 2} 640) scale(${0.6 + 0.4 * bookT})`} opacity={bookT}>
          <rect x={-300} y={-170} width={300} height={340} fill={P.brick} stroke={P.ink} strokeWidth={4} transform={`skewY(${-6 * bookT})`} filter="url(#paperEdge)" />
          <rect x={0} y={-170} width={300} height={340} fill={P.paper} stroke={P.ink} strokeWidth={4} transform={`skewY(${6 * bookT})`} filter="url(#paperEdge)" />
        </g>
      )}
    </Layer>
  );
};

/** 結び: 音楽箱が鳴り続け、天秤に稼ぎの硬貨と借金の紙 */
const MusicReturn: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const spin = (frame - b.start(0)) * 0.05;
  const scale = b.at(3, 1.2);
  const tiltBal = Math.sin(frame / 25) * 6 * scale;
  return (
    <>
      <Prop src={PROPS.musicBox} x={W / 2 - 330 * scale} y={640} w={560 - 100 * scale} />
      <Dancers x={turntable(W / 2 - 330 * scale, 640, 560 - 100 * scale).x} y={turntable(W / 2 - 330 * scale, 640, 560 - 100 * scale).y + 8} frame={frame} spin={spin} enter={b.at(0, 1)} />
      <Layer w={W} h={H}>
        <Notes x={W / 2 - 330 * scale} y={400} frame={frame} from={b.start(0)} to={b.start(3) + 600} />
        {b.on(2) && (
          <g opacity={b.at(2, 0.8)}>
            {[0, 1, 2].map((k) => (
              <path key={k} d={`M ${300 - k * 40} ${420 - k * 30} q -40 60 0 120`} stroke={P.inkSoft} strokeWidth={5} fill="none" opacity={0.5 + 0.5 * Math.sin(frame / 6 + k)} />
            ))}
          </g>
        )}
        {scale > 0 && (
          <g transform={`translate(1350 560)`} opacity={scale}>
            <line x1={0} y1={-200} x2={0} y2={220} stroke={P.ink} strokeWidth={8} />
            <path d="M -90 230 L 90 230" stroke={P.ink} strokeWidth={10} />
            <g transform={`translate(0 -200) rotate(${tiltBal})`}>
              <line x1={-230} y1={0} x2={230} y2={0} stroke={P.ink} strokeWidth={8} />
              <g transform="translate(-230 0)">
                <path d="M 0 0 L -70 110 M 0 0 L 70 110" stroke={P.inkSoft} strokeWidth={3} />
                <path d="M -90 110 Q 0 150 90 110 Z" fill={P.ochre} stroke={P.ink} strokeWidth={3} />
                <Coin x={-25} y={85} r={28} />
                <Coin x={25} y={88} r={28} />
                <Tag x={0} y={210} text={b.label(0, "稼いだお金")} size={38} pin={false} />
              </g>
              <g transform="translate(230 0)">
                <path d="M 0 0 L -70 110 M 0 0 L 70 110" stroke={P.inkSoft} strokeWidth={3} />
                <path d="M -90 110 Q 0 150 90 110 Z" fill={P.ochre} stroke={P.ink} strokeWidth={3} />
                <rect x={-45} y={55} width={90} height={60} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} />
                <circle cx={25} cy={98} r={8} fill={P.red} />
                <Tag x={0} y={210} text={b.label(1, "次の借金")} size={38} tone="red" pin={false} />
              </g>
            </g>
            <text x={0} y={-260} textAnchor="middle" fontSize={110} fontWeight={800} fill={P.brick} opacity={b.at(3, 0.6, 0.8)}>
              ?
            </text>
          </g>
        )}
      </Layer>
      <Puppet src={CAST.townsman} x={250} y={FLOOR} h={330} sway={1} frame={frame} enter={b.at(1, 0.8)} mood={b.on(2) ? "calm" : "smile"} raise={b.on(1) && !b.on(2) ? 0.5 + 0.3 * Math.sin(frame / 7) : 0} />
      <Puppet src={CAST.townswoman} x={480} y={FLOOR} h={320} sway={1} frame={frame + 9} enter={b.at(1, 0.8, 0.2)} mood={b.on(2) ? "calm" : "smile"} />
    </>
  );
};

export const OPENING: Record<string, SceneDef> = {
  music_box: { background: BACKGROUNDS.ballroom, Body: MusicBox, tone: (b) => ({ dim: b.at(4, 1.5, 0.8) * 0.6 }) },
  new_venue: { background: BACKGROUNDS.datacenter, Body: NewVenue },
  bond_crane: { background: BACKGROUNDS.datacenter, Body: BondCrane },
  share_jar: { background: BACKGROUNDS.datacenter, Body: ShareJar, tone: () => ({ dim: 0.25 }) },
  tightrope_line: { background: BACKGROUNDS.city, Body: TightropeLine },
  title_popup: { background: BACKGROUNDS.town, Body: TitlePopup },
  music_return: { background: BACKGROUNDS.ballroom, Body: MusicReturn, tone: () => ({ dim: 0.15 }) },
};

export const _unused = { Balloon, appearAt };
