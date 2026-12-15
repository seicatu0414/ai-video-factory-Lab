import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Balloon, Coin, Layer, lerp, Note, P, PriceTag, Prop, Puppet, SaleFlag, Stamp, Tag } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { cycle, flyPath, Notes, PageFlip } from "./common";

/** 縦画面の床。字幕(上から 65.5%)より上に足元を置く */
const FV = 1235;

const ThreeFacesV: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const who = b.on(3) ? 2 : b.on(2) ? 1 : b.on(1) ? 0 : -1;
  const cast = [CAST.ben, CAST.hannah, CAST.paul];
  const names = ["ヘッジ金融", "投機的金融", "ポンツィ金融"];
  const pay = cycle(frame, b.start(Math.max(1, who + 1)), b.fps * 1.3);
  return (
    <>
      {who < 0 &&
        cast.map((c, i) => <Puppet key={i} src={c} x={220 + i * 320} y={FV} h={500} enter={b.at(0, 0.6, i * 0.2)} mood="smile" />)}
      {who >= 0 && <Puppet key={who} src={cast[who]} x={380} y={FV} h={660} enter={b.at(who + 1, 0.6)} hop={who === 2 ? Math.abs(Math.sin(frame / 9)) * 8 : 0} mood={who === 0 ? "smile" : who === 1 ? "calm" : "smile"} reach={who === 0 ? 0.6 : 0} raise={who === 2 ? 0.4 : 0} />}
      <Layer w={W} h={H}>
        {who < 0 && <Tag x={W / 2} y={420} text={b.label(0, "借金の3つの顔")} size={70} opacity={b.at(0, 0.5)} />}
        {who >= 0 && (
          <>
            <Tag x={W / 2} y={420} text={names[who]} size={70} tone={who === 2 ? "red" : who === 1 ? "paper" : "paper"} opacity={b.at(who + 1, 0.5)} />
            <path d={`M 760 ${FV - 120} L 770 ${FV + 30} L 900 ${FV + 30} L 910 ${FV - 120} Z`} fill={P.slate} stroke={P.ink} strokeWidth={3} />
            {pay >= 0 && (() => {
              const from: [number, number] = who === 2 ? [980, 560] : [520, 860];
              const [x, y] = flyPath(from, [835, FV - 130], pay, 160);
              return (
                <>
                  {who === 2 ? <Note x={x} y={y} w={90} /> : <Coin x={x} y={y} r={26} />}
                  {who === 0 && (() => {
                    const [x2, y2] = flyPath(from, [835, FV - 130], Math.max(0, pay - 0.18), 200);
                    return <Coin x={x2} y={y2} r={38} />;
                  })()}
                </>
              );
            })()}
            {who === 1 && <Note x={835} y={680} w={130} torn={(b.since(2) % 2) / 2} />}
            {who === 2 && <Balloon x={300} y={560} size={70 + Math.min(1, b.since(3) / 3) * 70} string={[380, 700]} label="借金" />}
            <text x={W / 2} y={540} textAnchor="middle" fontSize={44} fill={P.ink} fontWeight={700} opacity={b.at(who + 1, 0.5, 0.4)}>
              {["稼ぎで 利息も元本も", "稼ぎで利息だけ・元本は借り換え", "利息も 次の借金で"][who]}
            </text>
          </>
        )}
      </Layer>
    </>
  );
};

const TurnV: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const shift = b.at(0, 2.0);
  const down = b.at(1, 1.2);
  return (
    <>
      {[0, 1].map((i) => (
        <Prop key={i} src={PROPS.house} x={300 + i * 480} y={1000} w={330} dim={down * 0.3} />
      ))}
      <Layer w={W} h={H}>
        <g transform="translate(230 450)" opacity={b.at(0, 0.5) * (1 - b.at(2, 0.4) * 0.7)}>
          {["ヘッジ", "投機", "ポンツィ"].map((n, k) => (
            <g key={n} transform={`translate(0 ${k * 90})`}>
              <text x={-10} y={14} textAnchor="end" fontSize={40} fontWeight={700} fill={P.ink}>
                {n}
              </text>
              {Array.from({ length: k === 0 ? Math.round(7 - shift * 5) : Math.round(2 + shift * 3) }, (_, j) => (
                <circle key={j} cx={30 + j * 46} cy={0} r={18} fill={k === 0 ? P.sage : k === 1 ? P.ochre : P.brick} stroke={P.ink} strokeWidth={2} />
              ))}
            </g>
          ))}
        </g>
        {b.on(1) &&
          [0, 1].map((i) => (
            <g key={i}>
              <PriceTag x={300 + i * 480} y={lerp(760, 820, down)} dir={-1} scale={1.3} />
              <SaleFlag x={420 + i * 480} y={1150} t={b.at(1, 0.6, i * 0.4)} scale={1.2} />
            </g>
          ))}
        {b.on(2) && <Tag x={W / 2} y={420} text={b.label(0, "ミンスキー・モーメント")} size={66} tone="dark" opacity={b.at(2, 0.5)} />}
        {b.on(3) && <Tag x={W / 2} y={560} text={b.label(1, "AI投資は? → 長編で")} size={46} opacity={b.at(3, 0.5)} />}
      </Layer>
    </>
  );
};

const DanceV: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const spin = (frame - b.start(0)) * 0.07;
  const a = Math.cos(spin);
  const plank = b.at(3, 1.2);
  return (
    <>
      <Prop src={PROPS.musicBox} x={W / 2} y={1000} w={700} />
      <Puppet src={CAST.dancerWoman} x={442 + 60 * a} y={1060} h={330} scaleX={0.75 + 0.25 * Math.abs(a)} flip={a < 0} sway={1} frame={frame} mood="smile" raise={0.55} />
      <Puppet src={CAST.dancerMan} x={442 - 60 * a} y={1060} h={344} scaleX={0.75 + 0.25 * Math.abs(a)} flip={a > 0} sway={1} frame={frame} mood="smile" raise={0.55} />
      <Puppet src={CAST.banks} x={150} y={FV} h={440} sway={1} frame={frame + 4} enter={b.at(2, 0.6)} />
      <Puppet src={CAST.investor} x={940} y={FV} h={440} flip sway={1} frame={frame + 11} enter={b.at(2, 0.6, 0.2)} />
      <Layer w={W} h={H}>
        <Notes x={W / 2} y={760} frame={frame} from={b.start(0)} to={b.start(3) + 2000} spread={300} />
        <Tag x={W / 2} y={420} text={b.label(0, "2007年7月")} size={56} opacity={b.at(0, 0.5)} />
        {b.on(1) && <Tag x={W / 2} y={540} text={b.label(1, "音楽が鳴っている限り踊れ")} size={50} tone="dark" opacity={b.at(1, 0.5)} />}
        {plank > 0 &&
          Array.from({ length: 4 }, (_, i) => <Note key={i} x={250 + i * 190} y={1205} w={170} seal={false} opacity={plank} />)}
        {b.on(3) && <text x={W / 2} y={1260} textAnchor="middle" fontSize={34} fill={P.ink} opacity={plank}>足元は「来年も借りられる」前提</text>}
      </Layer>
    </>
  );
};

const AfterV: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const stop = b.at(2, 1.0);
  const out = b.at(1, 2.0);
  const fall = b.at(2, 0.9, 0.4);
  const spin = (frame - b.start(0)) * 0.07 * (1 - stop);
  const a = Math.cos(spin);
  const flip = b.at(3, 1.4);
  return (
    <>
      <Prop src={PROPS.musicBox} x={W / 2} y={1000} w={700} />
      <Puppet src={CAST.dancerWoman} x={442 + 60 * a} y={1060} h={330} scaleX={0.75 + 0.25 * Math.abs(a)} flip={a < 0} fall={fall} mood={fall > 0 ? "surprise" : "smile"} raise={fall > 0 ? 0 : 0.55} />
      {out < 1 && <Puppet src={CAST.dancerMan} x={442 - 60 * a + out * 700} y={1060 + out * 120} h={344} walk={b.on(1) ? b.since(1) : undefined} mood="calm" />}
      <Layer w={W} h={H}>
        <Notes x={W / 2} y={760} frame={frame} from={b.start(0) - 300} to={b.start(2)} spread={300} />
        <Tag x={W / 2} y={420} text={b.label(0, "安定は、不安定を生む")} size={58} opacity={b.at(0, 0.5)} />
        {b.on(1) && <Tag x={850} y={600} text={b.label(1, "4か月後 退任")} size={42} opacity={b.at(1, 0.5)} rot={4} />}
        {b.on(2) && <Stamp x={W / 2} y={700} text="停止" t={b.at(2, 0.5)} r={90} />}
      </Layer>
      {b.on(3) && (
        <PageFlip t={1 - flip} W={W} H={H}>
          <div style={{ position: "absolute", inset: 0, background: "#cdbf9f" }}>
            {[0, 1, 2].map((i) => (
              <Prop key={i} src={PROPS.server} x={260 + i * 280} y={950} w={240} h={360} />
            ))}
            <Layer w={W} h={H}>
              <Notes x={W / 2} y={700} frame={frame} from={b.start(3)} to={b.start(3) + 2000} spread={300} />
              <Tag x={W / 2} y={460} text={b.label(2, "次の会場は AI？")} size={60} opacity={flip} />
            </Layer>
          </div>
        </PageFlip>
      )}
    </>
  );
};

export const SHORTS: Record<string, SceneDef> = {
  three_faces_v: { background: BACKGROUNDS.townV, Body: ThreeFacesV, portrait: true },
  turn_v: { background: BACKGROUNDS.townV, Body: TurnV, portrait: true },
  dance_v: { background: BACKGROUNDS.ballroomV, Body: DanceV, portrait: true },
  after_v: { background: BACKGROUNDS.ballroomV, Body: AfterV, portrait: true },
};
