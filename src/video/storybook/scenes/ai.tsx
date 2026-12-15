import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Arrow, Coin, Layer, lerp, Note, P, Prop, Puppet, range, Stamp, Tag } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { cycle, flyPath, FLOOR, PageFlip } from "./common";

const PageTurnAI: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const flip = b.at(0, 1.6);
  const racks = [0, 1, 2, 3].map((i) => b.at(1, 0.7, i * 0.3));
  const bags = b.at(2, 1.4);
  return (
    <>
      {racks.map((t, i) => (
        <Prop key={i} src={PROPS.server} x={520 + i * 180} y={700 + (1 - t) * 300} w={220} h={320} opacity={t} />
      ))}
      <Layer w={W} h={H}>
        {[0, 1, 2].map((i) => (
          <g key={i} opacity={bags}>
            <line x1={1350 + i * 150} y1={0} x2={1350 + i * 150} y2={lerp(-200, 330 + i * 40, bags) - 60} stroke={P.ink} strokeWidth={3} />
          </g>
        ))}
        {b.on(2) && <Tag x={1500} y={170} text={b.label(0, "1年で 数千億ドル")} size={50} opacity={b.at(2, 0.5, 0.6)} />}
      </Layer>
      {[0, 1, 2].map((i) => (
        <Prop key={i} src={PROPS.moneybag} x={1350 + i * 150} y={lerp(-200, 330 + i * 40, bags)} w={170} opacity={bags} />
      ))}
      <PageFlip t={flip} W={W} H={H}>
        <Layer w={W} h={H}>
          {[300, 640, 980, 1320].map((x) => (
            <path key={x} d={`M ${x} 760 L ${x} 520 L ${x + 120} 440 L ${x + 240} 520 L ${x + 240} 760 Z`} fill={P.cream} stroke={P.inkSoft} strokeWidth={3} />
          ))}
        </Layer>
      </PageFlip>
    </>
  );
};

const CashToDebt: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const thin = b.at(1, 2.0);
  const debt = b.at(2, 1.0);
  const coinEvery = lerp(8, 30, thin);
  const coins = [];
  for (let k = 0; k < 12; k++) {
    const born = Math.floor((frame - b.start(0)) / coinEvery) * coinEvery - k * coinEvery + b.start(0);
    const t = (frame - born) / 40;
    if (born < b.start(0) || t < 0 || t > 1) continue;
    const [x, y] = flyPath([420, 520], [1160, 520], t, 150);
    coins.push(<Coin key={k} x={x} y={y} r={22} />);
  }
  const notes = [];
  if (b.on(2)) {
    for (let k = 0; k < 8; k++) {
      const t = cycle(frame, b.start(2) + k * 9, 48);
      if (t < 0) continue;
      const [x, y] = flyPath([420, 760], [1160, 600], t, 120);
      notes.push(<Note key={k} x={x} y={y} w={90} rot={t * 180} />);
    }
  }
  return (
    <>
      <Prop src={PROPS.server} x={1300} y={640} w={230} h={340} />
      <Prop src={PROPS.server} x={1480} y={660} w={230} h={340} opacity={debt} />
      <Puppet src={CAST.engineer} x={300} y={640} h={300} mood={b.on(1) ? "worry" : "smile"} />
      <Puppet src={CAST.investor} x={300} y={FLOOR + 60} h={260} enter={b.at(2, 0.6)} mood="smile" reach={b.on(2) ? 0.5 + 0.5 * Math.sin(b.since(2) * 5) : 0} />
      <Layer w={W} h={H}>
        <Tag x={300} y={240} text={b.label(0, "本業の稼ぎ")} size={40} opacity={b.at(0, 0.5)} />
        {coins}
        {notes}
        {b.on(2) && <Tag x={760} y={880} text={b.label(1, "社債(借金)")} size={40} tone="red" opacity={debt} />}
        {b.on(1) && <Tag x={800} y={330} text={b.label(2, "手元の余裕が細る")} size={42} opacity={b.at(1, 0.5, 1.0)} />}
        {b.on(3) && <Tag x={1450} y={200} text={b.label(3, "社債 1/200 → 1/10")} size={46} tone="dark" opacity={b.at(3, 0.5)} />}
      </Layer>
    </>
  );
};

const MoneyRing: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const L: [number, number] = [480, 520];
  const R: [number, number] = [1300, 520];
  const inv = b.at(1, 1.4);
  const buy = cycle(frame, b.start(2), b.fps * 1.4);
  const ringRot = b.on(0) ? (frame - b.start(0)) * 0.6 : 0;
  const burnIn = b.on(4);
  return (
    <>
      <Puppet src={CAST.chipmaker} x={L[0]} y={FLOOR} h={400} mood={b.on(3) ? "confused" : "smile"} reach={inv > 0 && inv < 1 ? 1 : 0} />
      <Puppet src={CAST.engineer} x={R[0]} y={FLOOR} h={400} flip mood={burnIn ? "worry" : b.on(3) ? "confused" : "smile"} reach={buy >= 0 && buy < 0.25 ? 1 : 0} />
      <Layer w={W} h={H}>
        <g transform={`translate(${(L[0] + R[0]) / 2} 420)`} opacity={b.at(0, 0.6) * (burnIn ? 0.4 : 1)}>
          <ellipse rx={470} ry={170} fill="none" stroke={P.inkSoft} strokeWidth={5} strokeDasharray="22 16" strokeDashoffset={-ringRot} />
        </g>
        <Tag x={L[0]} y={200} text={b.label(0, "エヌビディア")} size={44} opacity={b.at(0, 0.5)} />
        <Tag x={R[0]} y={200} text={b.label(1, "OpenAI")} size={44} opacity={b.at(0, 0.5)} />
        {inv > 0 && inv < 1 && (() => {
          const [x, y] = flyPath([L[0] + 80, 300], [R[0] - 80, 300], inv, 120);
          return (
            <g transform={`translate(${x} ${y})`}>
              <circle r={60} fill={P.ochre} stroke={P.ink} strokeWidth={3} />
              <text y={14} textAnchor="middle" fontSize={34} fontWeight={800} fill={P.ink}>
                投資
              </text>
            </g>
          );
        })()}
        {b.on(1) && <Tag x={(L[0] + R[0]) / 2} y={190} text={b.label(2, "1000億ドル")} size={42} tone="paper" opacity={b.at(1, 0.4, 1.2)} />}
        {buy >= 0 && (() => {
          const [x, y] = flyPath([R[0] - 80, 600], [L[0] + 80, 600], buy, -110);
          const [x2, y2] = flyPath([L[0] + 80, 560], [R[0] - 80, 560], buy, 110);
          return (
            <>
              <Coin x={x} y={y} r={26} />
              <rect x={x2 - 26} y={y2 - 26} width={52} height={52} fill={P.slate} stroke={P.ink} strokeWidth={3} />
              <rect x={x2 - 14} y={y2 - 14} width={28} height={28} fill={P.cream} />
            </>
          );
        })()}
        <Stamp x={(L[0] + R[0]) / 2} y={460} text="循環？" t={b.at(3, 0.5)} r={86} />
        {burnIn && (
          <g transform={`translate(1650 560)`} opacity={b.at(4, 0.5)}>
            <path d="M -90 -120 L -70 120 L 70 120 L 90 -120 Z" fill={P.slate} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
            <Arrow from={[-40, -260]} to={[-30, -130]} t={1} color={P.sage} width={8} />
            <text x={-40} y={-280} textAnchor="middle" fontSize={30} fill={P.ink}>
              売上
            </text>
            {Array.from({ length: 3 }, (_, k) => (
              <path key={k} d={`M ${-40 + k * 40} 120 q 0 ${60 + ((frame + k * 7) % 20)} ${k * 20 - 20} 120`} stroke={P.brick} strokeWidth={14} fill="none" strokeLinecap="round" />
            ))}
            <text x={0} y={300} textAnchor="middle" fontSize={30} fill={P.ink}>
              支出
            </text>
            <Tag x={0} y={-370} text={b.label(3, "支出 > 売上(報道)")} size={36} tone="red" />
          </g>
        )}
      </Layer>
    </>
  );
};

const EdgeMap: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const shake = (k: number) => (b.on(2) ? Math.sin(frame / 3 + k) * 4 : 0);
  const gauge = b.at(3, 1.6);
  return (
    <>
      {[700, 860, 1020, 1180].map((x, i) => (
        <Prop key={x} src={PROPS.stoneTower} x={x} y={600 - (i % 2) * 20} w={170} h={480} />
      ))}
      {[260, 1600].map((x, k) => (
        <div key={x} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: `${x}px 800px`, transform: `rotate(${shake(k)}deg)` }}>
          <Prop src={PROPS.stiltHut} x={x} y={640} w={300} h={320} />
        </div>
      ))}
      <Layer w={W} h={H}>

        <Tag x={940} y={300} text={b.label(0, "大手IT4社: ほぼ売られず")} size={42} opacity={b.at(1, 0.5)} />

        {b.on(2) && (
          <>
            <Tag x={300} y={420} text={b.label(1, "データセンター事業の借金")} size={34} tone="red" opacity={b.at(2, 0.5)} />
            <Tag x={1580} y={420} text={b.label(2, "借金の多いAIクラウド")} size={34} tone="red" opacity={b.at(2, 0.5, 0.3)} />
          </>
        )}
        {/* 利回りの温度計 */}
        <g transform="translate(1820 600)" opacity={b.at(3, 0.4)}>
          <rect x={-22} y={-300} width={44} height={300} rx={22} fill={P.paper} stroke={P.ink} strokeWidth={3} />
          <rect x={-12} y={-290 * gauge} width={24} height={290 * gauge} fill={P.red} />
          <circle cx={0} cy={20} r={36} fill={P.red} stroke={P.ink} strokeWidth={3} />
          <text x={-50} y={-300 * gauge + 10} textAnchor="end" fontSize={44} fontWeight={800} fill={P.red} opacity={gauge}>
            17%台
          </text>
        </g>
        {b.on(4) && <Tag x={W / 2} y={170} text={b.label(3, "返ってこないかも → 高い見返り")} size={44} opacity={b.at(4, 0.5)} />}
      </Layer>
      <Puppet src={CAST.banks} x={1350} y={FLOOR} h={380} flip enter={b.at(4, 0.6)} tilt={b.on(5) ? Math.min(1, b.since(5) * 2) * 15 : 0} mood={b.on(5) ? "confused" : "worry"} />
      <Puppet src={CAST.paul} x={470} y={FLOOR} h={300} enter={b.at(0, 0.6)} opacity={0.55} dim={0.3} mood="confused" />
    </>
  );
};

const ThreeLamps: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const names = ["借り換え", "貸し手", "投げ売り"];
  const lampOn = b.at(3, 0.6);
  return (
    <>
      {names.map((n, i) => (
        <Prop key={n} src={PROPS.lantern} x={560 + i * 400} y={560} w={230} h={300} opacity={lampOn} dim={0.25 + 0.1 * Math.sin(frame / 12 + i)} />
      ))}
      <Layer w={W} h={H}>
        <Stamp x={1640} y={260} text="財務は強い" t={b.at(1, 0.5)} r={105} color="#4f6b43" rot={-8} />
        {b.on(1) && (
          <text x={1650} y={380} textAnchor="middle" fontSize={30} fill={P.inkSoft} opacity={b.at(1, 0.5)}>
            (IMF)
          </text>
        )}
        {b.on(2) && !b.on(3) && (
          <>
            <Arrow from={[400, 240]} to={[400, 520]} t={b.at(2, 0.6)} color={P.red} width={12} />
            <Tag x={700} y={350} text={b.label(0, "株価の下落だけ ≠")} size={46} opacity={b.at(2, 0.5, 0.4)} />
          </>
        )}
        {names.map((n, i) => (
          <Tag key={n} x={560 + i * 400} y={790} text={n} size={44} opacity={b.at(3, 0.4, i * 0.6)} pin={false} />
        ))}
        {b.on(3) && <Tag x={W / 2} y={200} text={b.label(1, "見るべきは 借金の側")} size={50} opacity={b.at(3, 0.5) * (1 - b.at(4, 0.4))} />}
        {b.on(4) && <Tag x={W / 2} y={200} text={b.label(2, "2026年12月: 警戒すべきリスク")} size={46} tone="dark" opacity={b.at(4, 0.5)} />}
        {b.on(5) && (
          <g opacity={b.at(5, 0.6)}>
            <Tag x={W / 2 - 360} y={330} text={b.label(3, "技術は本物か")} size={42} pin={false} />
            <text x={W / 2} y={344} textAnchor="middle" fontSize={44} fontWeight={800} fill={P.cream}>≠</text>
            <Tag x={W / 2 + 380} y={330} text={b.label(4, "借金でどれだけ支えるか")} size={42} pin={false} tone="red" />
          </g>
        )}
      </Layer>
    </>
  );
};

export const AI: Record<string, SceneDef> = {
  page_turn_ai: { background: BACKGROUNDS.datacenter, Body: PageTurnAI },
  cash_to_debt: { background: BACKGROUNDS.datacenter, Body: CashToDebt },
  money_ring: { background: BACKGROUNDS.datacenter, Body: MoneyRing, tone: () => ({ dim: 0.1 }) },
  edge_map: { background: BACKGROUNDS.datacenter, Body: EdgeMap, tone: () => ({ dim: 0.25 }) },
  three_lamps: { background: BACKGROUNDS.datacenter, Body: ThreeLamps, tone: () => ({ dim: 0.35 }) },
};

export const _ai_unused = { range };
