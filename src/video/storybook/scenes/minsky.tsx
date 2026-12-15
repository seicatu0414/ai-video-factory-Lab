import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Arrow, Layer, lerp, P, Prop, Puppet, range, Stamp, Tag } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { Calendar, FLOOR } from "./common";

/** 書斎の机に肖像の額(シルエット。実在の人物の顔は描かない) */
const EconomistDesk: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const t = b.pop(0);
  return (
    <Layer w={W} h={H}>
      <g transform={`translate(${W / 2} 360) scale(${t * 0.85})`}>
        <rect x={-170} y={-210} width={340} height={420} rx={8} fill={P.ochre} stroke={P.ink} strokeWidth={4} filter="url(#paperEdge)" />
        <rect x={-140} y={-180} width={280} height={360} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} />
        {/* 横顔のシルエット(人物を特定しない記号) */}
        <path d="M -40 120 Q -90 120 -95 60 Q -100 10 -70 -20 Q -80 -90 -20 -110 Q 50 -125 75 -60 Q 90 -30 80 -10 L 95 10 L 78 18 Q 85 40 70 55 Q 60 75 30 80 L 35 120 Z" fill={P.inkSoft} opacity={0.85} />
        <Tag x={0} y={-300} text={b.label(0, "ハイマン・ミンスキー 1919〜1996")} size={44} />
      </g>
      {b.on(1) && (
        <g transform={`translate(${W / 2 + 330} ${380 - 20 * Math.sin(b.since(1) * 2)}) scale(${0.3 + 0.9 * b.pop(1)})`} opacity={b.at(1, 0.3)}>
          <circle r={120} cy={-50} fill={P.paper} stroke={P.ink} strokeWidth={5} />
          <text y={10} fontSize={200} fontWeight={800} fill={P.brick} textAnchor="middle">
            ?
          </text>
        </g>
      )}
    </Layer>
  );
};

/** 危機は空から降るのではなく、内側で育つ */
const MeteorInside: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const fall = b.at(0, 1.2);
  const gone = b.at(1, 0.6);
  const crack = b.at(1, 1.1, 0.15);
  const mx = lerp(1700, 1150, fall);
  const my = lerp(80, 420, fall);
  const crackPath = "M 0 0 L -18 40 L 12 80 L -10 130 L 20 180 L 0 230";
  return (
    <>
      <Prop src={PROPS.house} x={W / 2} y={600} w={520} />
      <Layer w={W} h={H}>
        {fall > 0 && gone < 1 && (
          <g opacity={1 - gone}>
            {[0, 1, 2].map((k) => <path key={k} d={`M ${mx + 50 + k * 20} ${my - 50 + k * 10} L ${mx + 300 + k * 30} ${my - 300 + k * 10}`} stroke={k === 1 ? P.brick : P.ochre} strokeWidth={34 - k * 8} strokeLinecap="round" opacity={0.65} />)}
            <circle cx={mx} cy={my} r={95} fill={P.inkSoft} stroke={P.ink} strokeWidth={5} filter="url(#paperEdge)" />
            <circle cx={mx - 25} cy={my - 20} r={22} fill={P.ink} opacity={0.35} />
            <circle cx={mx + 30} cy={my + 25} r={14} fill={P.ink} opacity={0.35} />
            <Stamp x={mx} y={my} text="×" t={b.at(1, 0.4)} r={90} />
          </g>
        )}
        {crack > 0 && (
          <g transform={`translate(${W / 2 - 40} 520)`}>
            <path d={crackPath} stroke={P.ink} strokeWidth={14} strokeLinejoin="round" fill="none" strokeDasharray="300" strokeDashoffset={300 * (1 - crack)} />
            <Tag x={300} y={60} text={b.label(0, "内側で育つ")} size={50} opacity={range(frame, b.start(1) + 12, b.start(1) + 26)} />
          </g>
        )}
      </Layer>
    </>
  );
};

/** 順調な綱渡りの人が、安全網を外し、皿を積み、綱が細くなる */
const TightropeBold: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const net = 1 - b.at(1, 0.8);
  const plates = Math.round(b.at(2, 2.0) * 6);
  const thin = b.at(2, 2.0);
  const walk = (frame - b.start(0)) / (b.fps * 14);
  const x = lerp(420, 1500, Math.min(1, walk));
  const wobble = Math.sin(frame / 9) * (2 + thin * 7);
  return (
    <>
      <Layer w={W} h={H}>
        <line x1={160} y1={500} x2={1760} y2={500} stroke={P.ink} strokeWidth={lerp(12, 3, thin)} />
        <rect x={140} y={460} width={30} height={380} fill={P.ochre} stroke={P.ink} strokeWidth={3} />
        <rect x={1750} y={460} width={30} height={380} fill={P.ochre} stroke={P.ink} strokeWidth={3} />
        {net > 0 && (
          <g opacity={net} transform={`translate(0 ${(1 - net) * 120})`}>
            <path d="M 200 700 Q 960 790 1720 700" stroke={P.inkSoft} strokeWidth={5} fill="none" />
            {Array.from({ length: 24 }, (_, i) => (
              <line key={i} x1={200 + i * 66} y1={700 + Math.sin((i / 23) * Math.PI) * 60} x2={240 + i * 66} y2={660 + Math.sin((i / 23) * Math.PI) * 60} stroke={P.inkSoft} strokeWidth={3} />
            ))}
          </g>
        )}
        {Array.from({ length: plates }, (_, i) => (
          <ellipse key={i} cx={x + 90} cy={170 - i * 20} rx={60} ry={13} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} />
        ))}
        <Tag x={W / 2 - 360} y={190} text={b.label(0, "安定は、不安定を生む")} size={56} opacity={b.at(0, 0.6)} />
        {b.on(3) && <Tag x={W / 2} y={300} text={b.label(1, "金融不安定性仮説")} size={52} opacity={b.at(3, 0.6)} tone="dark" />}
      </Layer>
      <Puppet src={CAST.tightrope} x={x} y={508} h={360} tilt={wobble} mood={b.on(2) ? "smile" : b.on(1) ? "smile" : "calm"} />
    </>
  );
};

/** 名札は別人の手で 1998年に。広まった 2007年にはろうそくは消えていた */
const NameTag: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const yearT = b.on(2) ? 0.99 : b.on(1) ? 0.5 : 0.1;
  const tagX = lerp(560, 1260, b.at(1, 1.2));
  const spread = b.at(2, 1.5);
  const flame = 1 - b.at(3, 0.6);
  return (
    <>
      <Puppet src={CAST.trader} x={430} y={FLOOR} h={400} enter={b.at(0, 0.8)} mood={b.on(1) ? "smile" : "calm"} reach={b.on(1) && !b.on(2) ? b.at(1, 0.4) : 0} />
      <Layer w={W} h={H}>
        <Calendar x={1300} y={300} labels={["1996", "1998", "2007"]} t={yearT} />
        <g transform={`translate(${tagX} 560) rotate(${-4 + spread * 4})`} opacity={b.at(0, 0.6)}>
          <Tag x={0} y={0} text={b.label(0, "ミンスキー・モーメント")} size={46} />
        </g>
        {spread > 0 &&
          Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2;
            const r = spread * 330;
            return (
              <g key={i} transform={`translate(${1260 + Math.cos(a) * r} ${560 + Math.sin(a) * r * 0.55}) rotate(${i * 13 - 30})`} opacity={spread}>
                <rect x={-60} y={-40} width={120} height={80} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} filter="url(#softShadow)" />
                {[0, 1, 2].map((k) => (
                  <line key={k} x1={-45} x2={45} y1={-18 + k * 18} y2={-18 + k * 18} stroke={P.inkSoft} strokeWidth={3} />
                ))}
              </g>
            );
          })}
        {/* ろうそく(ミンスキー本人) */}
        <g transform="translate(1660 760)">
          <rect x={-22} y={-120} width={44} height={120} fill={P.cream} stroke={P.ink} strokeWidth={3} />
          <line x1={0} y1={-120} x2={0} y2={-136} stroke={P.ink} strokeWidth={3} />
          {flame > 0 && <path d="M 0 -186 Q 18 -150 0 -136 Q -18 -150 0 -186 Z" fill={P.ochre} opacity={flame} />}
          {b.on(3) && <path d={`M 0 -140 q ${10} -30 -5 -60 q -12 -24 4 -50`} stroke={P.inkSoft} strokeWidth={3} fill="none" opacity={b.at(3, 1)} />}
          <text y={50} textAnchor="middle" fontSize={34} fill={P.inkSoft}>
            {b.label(1, "1996年没")}
          </text>
        </g>
        {b.on(1) && <Arrow from={[600, 470]} to={[1180, 520]} bend={-0.15} t={b.at(1, 1)} color={P.inkSoft} width={5} dashed />}
      </Layer>
    </>
  );
};

export const MINSKY: Record<string, SceneDef> = {
  economist_desk: { background: BACKGROUNDS.study, Body: EconomistDesk },
  meteor_inside: { background: BACKGROUNDS.town, Body: MeteorInside },
  tightrope_bold: { background: BACKGROUNDS.ballroom, Body: TightropeBold, tone: () => ({ dim: 0.2 }) },
  name_tag: { background: BACKGROUNDS.study, Body: NameTag },
};
