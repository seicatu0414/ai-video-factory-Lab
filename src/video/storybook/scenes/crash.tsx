import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Arrow, Badge, Balloon, Burst, Coin, Layer, lerp, Note, P, PriceTag, Prop, Puppet, range, SaleFlag, Stamp, Tag } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { cycle, flyPath, FLOOR, Notes } from "./common";

const SaleChain: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const houses = [300, 620, 940];
  const down = b.at(1, 1.6);
  const can = 1 - b.at(2, 1.6) * 0.7;
  const rot = b.on(3) ? b.since(3) * 90 : 0;
  const shutter = b.at(4, 0.9);
  return (
    <>
      {houses.map((x, i) => (
        <Prop key={x} src={PROPS.house} x={x} y={680} w={270} dim={down * 0.3} />
      ))}
      <Puppet src={CAST.townsman} x={1180} y={FLOOR} h={340} dim={b.at(2, 0.6) * 0.3} mood={b.on(2) ? "worry" : "surprise"} raise={b.on(3) ? 0.6 + 0.3 * Math.sin(frame / 5) : 0} />
      <Layer w={W} h={H}>
        {houses.map((x, i) => (
          <g key={x}>
            <SaleFlag x={x + 110} y={780} t={b.at(0, 0.6, i * 0.35)} scale={1.1} />
            <PriceTag x={x - 40} y={lerp(470, 560, down)} dir={b.on(1) ? -1 : 0} scale={1.1} t={b.at(0, 0.5)} />
          </g>
        ))}
        {/* 借りられる額(紙の束)が縮む */}
        <g opacity={b.at(2, 0.5)}>
          {Array.from({ length: Math.round(8 * can) }, (_, k) => (
            <rect key={k} x={1290} y={800 - k * 30} width={120} height={26} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} />
          ))}
          <text x={1350} y={880} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
            借りられる額
          </text>
        </g>
        {/* 売る→下がる→借りられない の輪 */}
        {b.on(3) && (
          <g transform="translate(1560 400) scale(1.25)" opacity={b.at(3, 0.5)}>
            <circle r={250} fill={P.paper} stroke={P.inkSoft} strokeWidth={2.5} filter="url(#paperEdge)" />
            <g transform={`rotate(${rot})`}>
              {[0, 120, 240].map((a) => (
                <path key={a} d="M 95 0 A 95 95 0 0 1 48 82" transform={`rotate(${a})`} fill="none" stroke={P.brick} strokeWidth={12} strokeLinecap="round" />
              ))}
            </g>
            {["売る", "下がる", "借りられない"].map((t, k) => {
              const a = (k * 120 - 90) * (Math.PI / 180);
              return <Tag key={t} x={Math.cos(a) * 165} y={Math.sin(a) * 165} text={t} size={38} pin={false} rot={0} />;
            })}
          </g>
        )}
        {/* 銀行の窓が閉まる */}
        <g transform="translate(1600 640)" opacity={b.at(4, 0.4)}>
          <rect x={-150} y={-20} width={300} height={220} fill={P.cream} stroke={P.ink} strokeWidth={4} filter="url(#paperEdge)" />
          <text y={-40} textAnchor="middle" fontSize={44} fontWeight={800} fill={P.ink}>
            銀行
          </text>
          <rect x={-130} y={0} width={260} height={180 * shutter} fill={P.slate} stroke={P.ink} strokeWidth={2} />
          {Array.from({ length: Math.floor(shutter * 8) }, (_, k) => (
            <line key={k} x1={-130} x2={130} y1={k * 22 + 20} y2={k * 22 + 20} stroke={P.ink} strokeWidth={2} />
          ))}
        </g>
      </Layer>
    </>
  );
};

const BridgeGone: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const refuse = b.at(1, 0.5);
  const away = b.at(1, 1.0, 0.8);
  const dump = b.at(2, 1.4);
  const shake = b.on(1) && b.since(1) < 1.6 ? Math.sin(b.since(1) * 14) * 8 : 0;
  return (
    <>
      <Layer w={W} h={H}>
        {Array.from({ length: 4 }, (_, i) => (
          <Note key={i} x={260 + i * 170} y={FLOOR - 50} w={170} rot={i % 2 ? 2 : -2} seal={false} />
        ))}
        <Note x={lerp(1130, 1500, away)} y={lerp(620, 520, away)} w={150} opacity={1 - away * 0.6} />
        {b.on(0) && !b.on(1) && <Arrow from={[860, 560]} to={[1100, 600]} t={b.at(0, 0.6)} color={P.inkSoft} width={5} dashed />}
      </Layer>
      <Puppet src={CAST.hannah} x={780} y={FLOOR - 62} h={390} tilt={b.on(1) ? -6 * refuse : 0} dim={refuse * 0.2} mood={b.on(1) ? "worry" : "calm"} reach={b.on(0) && !b.on(1) ? 0.9 : 0} squash={b.on(1) ? Math.exp(-b.since(1) * 4) * 0.7 : 0} />
      <Puppet src={CAST.banks} x={1380} y={FLOOR} h={410} flip tilt={shake} mood={b.on(1) ? "worry" : "calm"} />
      <Prop src={PROPS.hats} x={lerp(600, 1650, dump)} y={lerp(560, 720, dump)} w={180} opacity={b.at(2, 0.3)} />
      <Puppet src={CAST.townsman} x={1760} y={FLOOR} h={340} flip enter={b.at(2, 0.6)} />
      <Layer w={W} h={H}>
        <Stamp x={1120} y={330} text="不可" t={refuse} r={80} />
        {b.on(2) && <Tag x={1240} y={300} text={b.label(0, "安く手放す")} size={50} tone="red" opacity={b.at(2, 0.5, 0.6)} />}
      </Layer>
    </>
  );
};

const TownFolds: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const fold = (i: number) => b.at(0, 1.0, i * 0.25);
  const leave = b.at(3, 2.4);
  return (
    <>
      {[340, 700, 1060, 1420].map((x, i) => (
        <div key={x} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: `${x}px 820px`, transform: `perspective(1600px) rotateX(${fold(i) * 82}deg)` }}>
          <Prop src={PROPS.house} x={x} y={660} w={300} dim={fold(i) * 0.4} />
        </div>
      ))}
      <Layer w={W} h={H}>
        {[340, 700, 1060, 1420].map((x, i) => (
          <Burst key={x} x={x} y={780} t={range(frame, b.start(0) + 20 + i * 8, b.start(0) + 50 + i * 8)} color={P.ochre} />
        ))}
        {b.on(1) && <Tag x={W / 2} y={260} text={b.label(0, "ミンスキー・モーメント")} size={80} tone="dark" opacity={b.at(1, 0.6)} scale={0.9 + 0.1 * b.pop(1)} />}
      </Layer>
      {b.on(2) && (
        <>
          <Prop src={PROPS.bread} x={760} y={800} w={200} opacity={b.at(2, 0.5)} />
          <Puppet src={CAST.ben} x={560} y={FLOOR + 30} h={380} enter={b.at(2, 0.6)} dim={b.at(3, 1.5) * 0.45} tilt={b.at(3, 1.5) * -4} mood={b.on(3) ? "worry" : "calm"} reach={b.on(2) && !b.on(3) ? 0.7 : 0} />
          <Puppet src={CAST.townswoman} x={lerp(1000, 2100, leave)} y={FLOOR + 30} h={330} walk={b.on(3) ? b.since(3) : undefined} enter={b.at(2, 0.6)} />
          <Puppet src={CAST.townsman} x={lerp(1220, 2300, leave)} y={FLOOR + 30} h={340} walk={b.on(3) ? b.since(3) + 0.2 : undefined} enter={b.at(2, 0.6)} />
        </>
      )}
    </>
  );
};

const BookCloses: React.FC<SceneProps> = ({ b, W, H }) => {
  const open = b.at(1, 1.5);
  return (
    <>
      {open < 1 && (
        <div style={{ position: "absolute", inset: 0, perspective: 2600, zIndex: 20 }}>
          {[-1, 1].map((side) => (
            <div
              key={side}
              style={{
                position: "absolute",
                top: 0,
                height: H,
                width: W / 2,
                left: side < 0 ? 0 : W / 2,
                transformOrigin: side < 0 ? "0% 50%" : "100% 50%",
                transform: `rotateY(${side * 100 * open}deg) scale(${1 - 0.03 * (b.on(0) ? Math.min(1, b.since(0)) : 0)})`,
                background: `linear-gradient(${side < 0 ? 90 : 270}deg, #6d3628, ${P.brick})`,
                boxShadow: "inset 0 0 80px rgba(0,0,0,0.35)",
              }}
            />
          ))}
        </div>
      )}
      {b.on(1) && <Badge text={b.label(0, "ここからは現実の話")} w={W} frame={b.frame - b.start(1)} fiction={false} />}
    </>
  );
};

const BASE = 800;
/** 最初だけ低い段の階段。値上がりの風船で新しい階段へ移る */
const TeaserStairs: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const refi = b.at(2, 1.6);
  const shift = refi * 760;
  const step = (x0: number, k: number) => (
    <g key={`${x0}-${k}`}>
      {[0, 1, 2].map((s) => (
        <g key={s} filter="url(#paperEdge)">
          <rect x={x0 + s * 140} y={BASE - 50 - s * 18} width={140} height={50 + s * 18} fill={P.sage} stroke={P.ink} strokeWidth={2.5} />
          <rect x={x0 + s * 140} y={BASE - 50 - s * 18} width={140} height={50 + s * 18} fill="url(#hatch)" />
        </g>
      ))}
      <g filter="url(#paperEdge)">
        <rect x={x0 + 420} y={BASE - 380} width={170} height={380} fill={b.on(1) ? "#d58a74" : P.sage} stroke={P.ink} strokeWidth={3} />
        <rect x={x0 + 420} y={BASE - 380} width={170} height={380} fill="url(#hatch)" />
      </g>
    </g>
  );
  const famX = lerp(260, 560, b.at(0, 2.2)) + shift;
  const stepIdx = Math.max(0, Math.min(2, Math.floor((famX - shift - 160) / 140)));
  const famY = BASE - 50 - stepIdx * 18 - Math.sin(refi * Math.PI) * 300;
  return (
    <>
      <Layer w={W} h={H}>
        {step(160, 0)}
        {step(160 + 760, 1)}
        {b.on(0) && <Tag x={400} y={560} text={b.label(0, "最初の2〜3年は低金利")} size={38} opacity={b.at(0, 0.5)} />}
        {b.on(1) && <Tag x={665} y={370} text={b.label(1, "その後に上がる")} size={40} tone="red" opacity={b.at(1, 0.5)} />}
        {b.on(2) && <Balloon x={famX + 40} y={famY - 340} size={70} color={P.sage} string={[famX, famY - 200]} label="値上がり" />}
        {b.on(3) && <Tag x={W / 2 + 200} y={220} text={b.label(2, "家が上がり続ける前提")} size={52} tone="dark" opacity={b.at(3, 0.5)} />}
      </Layer>
      <Puppet src={CAST.family} x={famX} y={famY} h={280} aspect={1.6} walk={b.on(0) && !b.on(1) ? b.since(0) : undefined} />
    </>
  );
};

const LiarLoans: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const st = cycle(frame, b.start(0), b.fps * 0.7);
  return (
    <>
      <Puppet src={CAST.banks} x={460} y={FLOOR} h={430} tilt={-8} hop={st >= 0 && st < 0.2 ? 10 : 0} mood="smile" reach={st >= 0 ? (st < 0.3 ? 1 : 0.4) : 0} />
      <Layer w={W} h={H}>
        {Array.from({ length: 5 }, (_, k) => (
          <g key={k} transform={`translate(${1000 + k * 24} ${480 + k * 18}) rotate(${k * 3 - 6})`}>
            <rect x={-180} y={-220} width={360} height={440} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} filter="url(#softShadow)" />
            <text x={-140} y={-140} fontSize={34} fontWeight={700} fill={P.ink}>
              住宅ローン申込書
            </text>
            <text x={-140} y={-60} fontSize={32} fill={P.ink}>
              収入:
            </text>
            <rect x={-50} y={-92} width={190} height={44} fill="none" stroke={P.inkSoft} strokeWidth={2} strokeDasharray="6 5" />
            {k === 4 && <Stamp x={40} y={80} text="承認" t={st >= 0 ? Math.min(1, st * 3) : 0} r={70} />}
          </g>
        ))}
        {b.on(1) && <Tag x={1050} y={170} text={b.label(0, "「うそつきローン」")} size={60} tone="red" opacity={b.at(1, 0.5)} />}
      </Layer>
    </>
  );
};

const SubprimeCrash: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const fall = b.at(4, 1.4);
  return (
    <>
      <Prop src={PROPS.musicBox} x={260} y={700} w={280} dim={b.on(3) ? 0.3 : 0} />
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "1640px 840px", transform: `rotate(${fall * 70}deg)`, opacity: b.at(4, 0.3) }}>
        <Prop src={PROPS.stoneTower} x={1640} y={560} w={260} h={560} dim={fall * 0.3} />
      </div>
      <Layer w={W} h={H}>
        <Notes x={240} y={600} frame={frame} from={b.start(0) - 400} to={b.start(3)} spread={160} />
        <path d={`M 520 640 L 760 520 L 980 440 L ${lerp(980, 1200, b.at(0, 1))} ${lerp(440, 445, b.at(0, 1))}`} stroke={P.sage} strokeWidth={10} fill="none" strokeLinecap="round" />
        <Tag x={1000} y={360} text={b.label(0, "2006年ごろ 上昇が止まる")} size={40} opacity={b.at(0, 0.5)} />
        {[620, 820, 1020, 1220].map((x, i) => (
          <SaleFlag key={x} x={x} y={780} t={b.at(1, 0.5, i * 0.3)} scale={1.0} />
        ))}
        {b.on(2) && <Tag x={760} y={210} text={b.label(1, "2007年8月 「ミンスキー・モーメント」")} size={44} tone="dark" opacity={b.at(2, 0.5)} />}

        {b.on(4) && <Tag x={1380} y={300} text={b.label(2, "2008年9月 リーマン破綻")} size={42} tone="red" opacity={b.at(4, 0.5, 0.6)} />}
      </Layer>
    </>
  );
};

/** 自分のお金の風船と、借金の鎖につながった風船 */
const TwoBalloons: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const popL = b.at(1, 0.5, 1.0);
  const popR = b.at(3, 0.5, 0.8);
  const pull = b.at(3, 1.4, 1.0);
  const houses = [1180, 1440, 1700];
  return (
    <>
      <Prop src={PROPS.house} x={460} y={700} w={260} />
      {houses.map((x, i) => (
        <div key={x} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: `${x}px 800px`, transform: `rotate(${pull * (i - 1) * 14}deg) translateY(${pull * 90}px)` }}>
          <Prop src={PROPS.house} x={x} y={700} w={240} dim={pull * 0.4} />
        </div>
      ))}
      <Layer w={W} h={H}>
        <Tag x={460} y={170} text={b.label(0, "株のバブル")} size={44} opacity={b.at(0, 0.5)} />
        <Tag x={1440} y={170} text={b.label(1, "借金のバブル")} size={44} tone="red" opacity={b.at(0, 0.5)} />
        <Balloon x={460} y={370} size={120} color={P.ochre} pop={popL} string={[460, 560]} label="自分のお金" />
        <Burst x={460} y={370} t={range(frame, b.start(1) + b.fps, b.start(1) + b.fps * 2)} color={P.ochre} />
        {b.on(2) && <Tag x={460} y={560} text={b.label(2, "不況は ふつう程度")} size={38} opacity={b.at(2, 0.5)} pin={false} />}
        {houses.map((x) => (
          <path key={x} d={`M ${x} 600 L 1440 ${430}`} stroke={P.ink} strokeWidth={4} strokeDasharray="14 6" opacity={1 - popR} />
        ))}
        <Balloon x={1440} y={330} size={130} color={P.brick} pop={popR} label="借金" />
        <Burst x={1440} y={330} t={range(frame, b.start(3) + b.fps * 0.8, b.start(3) + b.fps * 1.8)} />
        {b.on(3) && <Tag x={1440} y={560} text={b.label(3, "不況は深く 長い")} size={38} tone="red" opacity={b.at(3, 0.5, 1.2)} pin={false} />}
        {b.on(4) && <Tag x={W / 2} y={340} text={b.label(4, "痛みを決めるのは 借金")} size={58} tone="dark" opacity={b.at(4, 0.5)} />}
        {b.on(0) && !b.on(1) && <Coin x={300 + ((frame * 4) % 160)} y={560 - ((frame * 4) % 160)} r={20} />}
      </Layer>
    </>
  );
};

export const CRASH: Record<string, SceneDef> = {
  sale_chain: { background: BACKGROUNDS.townBust, Body: SaleChain },
  bridge_gone: { background: BACKGROUNDS.townBust, Body: BridgeGone },
  town_folds: { background: BACKGROUNDS.townBust, Body: TownFolds, tone: (b) => ({ dim: b.at(0, 2) * 0.25 }) },
  book_closes: { background: BACKGROUNDS.suburb, Body: BookCloses },
  teaser_stairs: { background: BACKGROUNDS.suburb, Body: TeaserStairs },
  liar_loans: { background: BACKGROUNDS.bank, Body: LiarLoans },
  subprime_crash: { background: BACKGROUNDS.suburb, Body: SubprimeCrash, tone: (b) => ({ fade: b.at(1, 2) * 0.5 }) },
  two_balloons: { background: BACKGROUNDS.town, Body: TwoBalloons, tone: () => ({ dim: 0.1 }) },
};

export const _crash_unused = { Arrow, flyPath };
