import React from "react";
import { BACKGROUNDS, CAST, PROPS } from "../assets";
import { Arrow, Badge, Balloon, Coin, Layer, lerp, Note, P, PriceTag, Prop, Puppet, range, SaleFlag, Stamp, Tag, Thought } from "../kit";
import type { SceneDef, SceneProps } from "../StorybookView";
import { Calendar, cycle, flyPath, FLOOR } from "./common";

/** 借金の残り(赤い紙の帯)。v=0..1 */
const DebtBar: React.FC<{ x: number; v: number; label?: string; max?: number; opacity?: number }> = ({ x, v, label = "借金", max = 320, opacity = 1 }) => (
  <g opacity={opacity}>
    <rect x={x - 26} y={FLOOR - max - 6} width={52} height={max + 6} fill="none" stroke={P.inkSoft} strokeWidth={2} strokeDasharray="6 5" />
    <rect x={x - 22} y={FLOOR - max * v} width={44} height={max * v} fill={P.brick} stroke={P.ink} strokeWidth={2} filter="url(#softShadow)" />
    <text x={x} y={FLOOR - max - 24} textAnchor="middle" fontSize={38} fontWeight={700} fill={P.ink}>
      {label}
    </text>
  </g>
);

/** 紙の店先(帽子屋)。widen=1..3 で横に伸びる */
const HatShop: React.FC<{ x: number; widen: number; t: number }> = ({ x, widen, t }) => {
  const w = 260 * widen;
  return (
    <g transform={`translate(${x} ${FLOOR}) scale(1 ${t})`} opacity={Math.min(1, t * 2)}>
      <rect x={0} y={-330} width={w} height={330} fill={P.sage} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
      <rect x={0} y={-330} width={w} height={330} fill="url(#hatch)" />
      {Array.from({ length: Math.ceil(w / 52) }, (_, i) => (
        <path key={i} d={`M ${i * 52} -250 L ${i * 52 + 52} -250 L ${i * 52 + 52} -205 Q ${i * 52 + 26} -185 ${i * 52} -205 Z`} fill={i % 2 ? P.cream : P.brick} stroke={P.ink} strokeWidth={1.5} />
      ))}
      {Array.from({ length: Math.max(1, Math.floor(w / 130)) }, (_, i) => (
        <rect key={i} x={20 + i * 130} y={-180} width={100} height={120} fill={P.paper} stroke={P.ink} strokeWidth={2} />
      ))}
      <path d={`M ${w / 2 - 60} -300 Q ${w / 2} -350 ${w / 2 + 60} -300 L ${w / 2 + 80} -290 L ${w / 2 - 80} -290 Z`} fill={P.ink} />
    </g>
  );
};

const BookOpens: React.FC<SceneProps> = ({ b, W, H }) => {
  const t = b.at(0, 1.6);
  return (
    <>
      {t < 1 && (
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
                transform: `rotateY(${side * 100 * t}deg)`,
                background: `linear-gradient(${side < 0 ? 90 : 270}deg, #6d3628, ${P.brick})`,
                boxShadow: "inset 0 0 80px rgba(0,0,0,0.35)",
                opacity: 1 - t * 0.4,
              }}
            />
          ))}
        </div>
      )}
      {b.on(1) && <Badge text={b.label(0, "ここからは作り話")} w={W} frame={b.frame - b.start(1)} />}
    </>
  );
};

const BenBakery: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const c = cycle(frame, b.start(1), b.fps * 1.1);
  const ovenT = b.pop(2);
  return (
    <>
      <Prop src={PROPS.bread} x={800} y={770} w={260} opacity={b.at(0, 0.6)} />
      <Puppet src={CAST.ben} x={560} y={FLOOR} h={400} enter={b.at(0, 0.8)} sway={b.on(1) ? 0.8 : 0} frame={frame} hop={b.on(1) ? Math.abs(Math.sin(b.since(1) * 3)) * 8 : 0} mood={b.on(2) ? "confused" : b.on(1) ? "smile" : "calm"} reach={b.on(1) && !b.on(2) ? 0.6 : 0} />
      <Puppet src={CAST.townswoman} x={1180} y={FLOOR} h={340} flip enter={b.at(1, 0.6)} mood="smile" reach={b.on(1) ? 0.5 + 0.5 * Math.sin(b.since(1) * 4) : 0} />
      <Puppet src={CAST.townsman} x={1420} y={FLOOR} h={350} flip enter={b.at(1, 0.6, 0.4)} />
      <Prop src={PROPS.oven} x={260} y={700} w={260} scale={0.3 + 0.7 * ovenT} opacity={ovenT} />
      <Layer w={W} h={H}>
        {c >= 0 && (() => {
          const [x, y] = flyPath([1150, 600], [620, 560], c, 140);
          return <Coin x={x} y={y} spin={c * 8} />;
        })()}
        {b.on(2) && (
          <Thought x={380} y={300} w={400} h={200} t={b.at(2, 0.6, 0.6)} tail={{ x: 540, y: 440 }}>
            <text y={16} textAnchor="middle" fontSize={46} fill={P.ink} fontWeight={700}>
              大きなかまど
            </text>
          </Thought>
        )}
      </Layer>
    </>
  );
};

const BenLoan: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const borrow = b.at(0, 1.2);
  const pay = cycle(frame, b.start(1), b.fps * 1.6);
  const payPrincipal = b.on(2);
  const repaid = b.on(2) ? Math.min(0.85, b.since(2) / 9) : 0;
  const jar: [number, number] = [1250, 700];
  return (
    <>
      <Prop src={PROPS.bread} x={760} y={770} w={230} />
      <Prop src={PROPS.oven} x={250} y={680} w={330} />
      <Puppet src={CAST.ben} x={540} y={FLOOR} h={400} hop={b.on(4) ? Math.abs(Math.sin(b.since(4) * 4)) * 12 : 0} mood={b.on(3) ? "smile" : "calm"} reach={borrow > 0 && borrow < 1 ? 1 : b.on(1) ? 0.5 + 0.5 * Math.sin(b.since(1) * 4) : 0} raise={b.on(4) ? b.at(4, 0.4) * 0.9 : 0} />
      <Puppet src={CAST.banks} x={1550} y={FLOOR} h={420} flip mood={b.on(2) ? "smile" : "calm"} reach={borrow > 0 && borrow < 1 ? 1 : 0} />
      <Layer w={W} h={H}>
        <DebtBar x={400} v={borrow * (1 - repaid)} label="借金" />
        {borrow > 0 && borrow < 1 && (() => {
          const [x, y] = flyPath([1480, 560], [620, 540], borrow, 200);
          return <Note x={x} y={y} w={120} rot={borrow * 360} />;
        })()}
        <path d={`M ${jar[0] - 70} ${jar[1] - 60} L ${jar[0] - 60} ${jar[1] + 90} L ${jar[0] + 60} ${jar[1] + 90} L ${jar[0] + 70} ${jar[1] - 60} Z`} fill={P.slate} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
        <text x={jar[0]} y={jar[1] - 80} textAnchor="middle" fontSize={40} fontWeight={700} fill={P.ink}>
          返済
        </text>
        {pay >= 0 && (() => {
          const [x, y] = flyPath([800, 680], jar, pay, 180);
          const [x2, y2] = flyPath([800, 700], jar, Math.max(0, pay - 0.15), 230);
          return (
            <>
              <Coin x={x} y={y} r={22} />
              <text x={x} y={y - 34} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
                利息
              </text>
              {payPrincipal && (
                <>
                  <Coin x={x2} y={y2} r={36} />
                  <text x={x2} y={y2 - 48} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
                    元本
                  </text>
                </>
              )}
            </>
          );
        })()}
        {b.on(3) && (
          <>
            <Tag x={W / 2} y={200} text={b.label(0, "ヘッジ金融")} size={70} opacity={b.at(3, 0.5)} />
            <text x={W / 2} y={300} textAnchor="middle" fontSize={42} fill={P.ink} opacity={b.at(3, 0.5, 0.4)}>
              {b.label(1, "稼ぎで 利息 も 元本 も払える")}
            </text>
          </>
        )}
        <Stamp x={700} y={380} text="安全" t={b.at(4, 0.5)} r={80} color={P.sage} />
      </Layer>
    </>
  );
};

const HannahExpands: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const walk = b.at(1, 3.0);
  const widen = 1 + 2 * b.at(2, 1.4);
  return (
    <>
      <Layer w={W} h={H}>

        {[0, 1, 2].map((k) => (
          <path
            key={k}
            d={`M ${300 + k * 40} ${520 - k * 50} ${Array.from({ length: 10 }, (_, i) => `Q ${360 + k * 40 + i * 140} ${490 - k * 50 + (i % 2 ? -40 : 40)} ${430 + k * 40 + i * 140} ${520 - k * 50}`).join(" ")}`}
            fill="none"
            stroke={P.ochre}
            strokeWidth={6}
            strokeLinecap="round"
            opacity={b.at(0, 1.2) * (0.5 + 0.3 * Math.sin(frame / 10 + k))}
            strokeDasharray="1400"
            strokeDashoffset={1400 * (1 - b.at(0, 1.6))}
          />
        ))}
        {b.on(2) && <Tag x={600} y={330} text={b.label(0, "店を3倍に")} size={52} opacity={b.at(2, 0.5)} />}
      </Layer>
      {[0, 1, 2].map((k) => (
        <Prop key={k} src={PROPS.hatShop} x={200 + k * 190} y={700} w={200} h={230} scale={k === 0 ? 1 : Math.max(0.01, widen - k)} opacity={k === 0 ? 1 : Math.min(1, (widen - k) * 2)} />
      ))}
      <Puppet src={CAST.ben} x={1720} y={FLOOR} h={330} flip opacity={0.95} />
      <Puppet src={CAST.hannah} x={lerp(420, 1180, walk)} y={FLOOR} h={400} walk={walk > 0 && walk < 1 ? b.since(1) : undefined} enter={b.at(0, 0.8)} mood={b.on(2) ? "smile" : "calm"} raise={b.on(2) ? b.at(2, 0.5) * 0.7 : 0} />
    </>
  );
};

const BankerThinks: React.FC<SceneProps> = ({ b, W, H, frame }) => (
  <>
    <Puppet src={CAST.hannah} x={430} y={FLOOR} h={420} mood={b.on(1) ? "smile" : "worry"} hop={b.on(1) ? Math.abs(Math.sin(b.since(1) * 5)) * 10 * Math.exp(-b.since(1)) : 0} />
    <Puppet src={CAST.banks} x={1350} y={FLOOR} h={440} flip tilt={b.on(0) && !b.on(1) ? Math.sin(b.since(0) * 2) * 6 : 0} mood={b.on(1) ? "smile" : "confused"} reach={b.on(1) ? b.at(1, 0.4) : 0} />
    <Layer w={W} h={H}>
      <Thought x={1300} y={260} w={460} h={260} t={b.at(0, 0.7)} tail={{ x: 1330, y: 420 }}>
        <g transform="translate(-110 10)">
          <circle r={56} fill={P.cream} stroke={P.ink} strokeWidth={3} />
          <text y={16} textAnchor="middle" fontSize={44} fontWeight={700} fill={P.ink}>
            ベン
          </text>
        </g>
        <Stamp x={90} y={10} text="完済" t={b.at(0, 0.5, 0.8)} r={70} color={P.sage} />
      </Thought>
      {b.on(1) && (
        <>
          <Note x={860} y={620} w={200} rot={-4} />
          <Stamp x={880} y={610} text="承認" t={b.at(1, 0.5, 0.2)} r={70} />
        </>
      )}
    </Layer>
  </>
);

const RolloverBridge: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const jar: [number, number] = [1300, 560];
  const pay = cycle(frame, b.start(0), b.fps * 1.8);
  const swap = b.at(1, 1.4);
  const planks = b.on(4) ? Math.min(6, 2 + Math.floor(b.since(4) * 1.2)) : 2 + (b.on(1) ? 1 : 0);
  const hx = lerp(330, 330 + (planks - 2) * 170, b.on(4) ? Math.min(1, b.since(4) / 4) : 0);
  return (
    <>
      <Layer w={W} h={H}>
        {/* 借用書を並べた橋。銀行家が先に置いた分だけ進める */}
        {Array.from({ length: planks }, (_, i) => (
          <Note key={i} x={300 + i * 170} y={FLOOR - 50} w={170} rot={i % 2 ? 2 : -2} seal={false} />
        ))}
        <path d={`M ${300 + planks * 170} ${FLOOR - 40} L 1500 ${FLOOR - 40}`} stroke={P.inkSoft} strokeWidth={3} strokeDasharray="10 10" opacity={0.6} />
        <path d={`M ${jar[0] - 60} ${jar[1] - 50} L ${jar[0] - 50} ${jar[1] + 80} L ${jar[0] + 50} ${jar[1] + 80} L ${jar[0] + 60} ${jar[1] - 50} Z`} fill={P.slate} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
        {pay >= 0 && (() => {
          const [x, y] = flyPath([hx + 60, 560], jar, pay, 160);
          return (
            <>
              <Coin x={x} y={y} r={22} />
              <text x={x} y={y - 34} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
                利息
              </text>
            </>
          );
        })()}
        {/* 元本の硬貨は払えない(点線) */}
        <g opacity={b.at(0, 0.6, 0.8) * (1 - swap)}>
          <circle cx={hx + 200} cy={430} r={46} fill="none" stroke={P.inkSoft} strokeWidth={3} strokeDasharray="8 6" />
          <text x={hx + 200} y={445} textAnchor="middle" fontSize={40} fill={P.inkSoft}>
            ?
          </text>
          <text x={hx + 200} y={370} textAnchor="middle" fontSize={30} fill={P.inkSoft}>
            元本
          </text>
        </g>
        {b.on(1) && (
          <>
            <Note x={hx + 200} y={430} w={130} torn={swap} />
            <Note x={lerp(1500, hx + 200, swap)} y={lerp(300, 430, swap)} w={130} opacity={swap} />
          </>
        )}
        {b.on(2) && <Tag x={W / 2} y={200} text={b.label(0, "借り換え")} size={60} opacity={b.at(2, 0.5)} />}
        {b.on(3) && <Tag x={W / 2} y={310} text={b.label(1, "投機的金融")} size={66} tone="dark" opacity={b.at(3, 0.5)} />}
        {b.on(4) && (
          <Thought x={hx + 60} y={250} w={420} h={170} t={b.at(4, 0.6)} tail={{ x: hx + 40, y: 420 }}>
            <text y={14} textAnchor="middle" fontSize={40} fontWeight={700} fill={P.ink}>
              来年も貸してもらえる？
            </text>
          </Thought>
        )}
      </Layer>
      <Puppet src={CAST.hannah} x={hx} y={FLOOR - 62} h={390} walk={b.on(4) && b.since(4) < 4 ? b.since(4) : undefined} mood={b.on(4) ? "calm" : b.on(1) ? "smile" : "worry"} />
      <Puppet src={CAST.banks} x={1500} y={FLOOR} h={400} flip tilt={b.on(1) ? Math.sin(Math.min(1, b.since(1)) * Math.PI) * -12 : 0} />
    </>
  );
};

const PricesRise: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const up = b.at(0, 3.0);
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Prop key={i} src={PROPS.house} x={460 + i * 360} y={700} w={300} />
      ))}
      <Layer w={W} h={H}>
        {[0, 1, 2].map((i) => {
          const lift = up * (110 + i * 40);
          return (
            <g key={i}>
              {Array.from({ length: Math.round(up * (3 + i)) }, (_, k) => (
                <Coin key={k} x={460 + i * 360 + 120} y={560 - k * 18} r={24} />
              ))}
              <PriceTag x={460 + i * 360} y={500 - lift} dir={1} scale={1.2} t={b.at(0, 0.5, i * 0.3)} />
            </g>
          );
        })}
        <Tag x={W / 2} y={190} text={b.label(0, "家の値段が上がる")} size={54} opacity={b.at(0, 0.5)} />
      </Layer>
      <Puppet src={CAST.paul} x={1600} y={FLOOR} h={420} flip enter={b.at(1, 0.8)} hop={b.on(1) ? Math.abs(Math.sin(b.since(1) * 3)) * 14 * Math.exp(-b.since(1)) : 0} mood="smile" raise={b.on(1) ? b.at(1, 0.5, 0.4) * 0.6 : 0} />
    </>
  );
};

const PaulBuys: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const buy = b.at(0, 1.4);
  const loans = b.on(2) ? Math.min(3, 1 + Math.floor(b.since(2) / 1.6)) : 0;
  const balloon = 60 + loans * 45 + (b.on(2) ? Math.min(1, (b.since(2) % 1.6) / 0.6) * 45 * (loans < 3 ? 1 : 0) : 0);
  return (
    <>
      <Prop src={PROPS.house} x={lerp(1100, 760, buy)} y={700} w={280} />
      <Puppet src={CAST.paul} x={480} y={FLOOR} h={420} hop={b.on(3) ? Math.abs(Math.sin(b.since(3) * 3)) * 8 : 0} mood={b.on(3) ? "smile" : b.on(2) ? "worry" : "calm"} reach={b.on(2) && !b.on(3) ? 0.5 + 0.5 * Math.sin(b.since(2) * 4) : 0} />
      <Puppet src={CAST.banks} x={1550} y={FLOOR} h={420} flip />
      <Layer w={W} h={H}>
        {buy > 0 && buy < 1 && (() => {
          const [x, y] = flyPath([1480, 560], [560, 540], buy, 200);
          return <Note x={x} y={y} w={110} />;
        })()}
        {b.on(1) && (
          <g opacity={b.at(1, 0.5)}>
            <Tag x={780} y={500} text="家からの収入: ほぼ0" size={40} pin={false} />
          </g>
        )}
        {b.on(2) && (
          <>
            {(() => {
              const t = (b.since(2) % 1.6) / 1.6;
              const [x, y] = flyPath([1480, 560], [560, 540], t, 180);
              return loans < 3 || t < 0.9 ? <Note x={x} y={y} w={100} rot={t * 200} /> : null;
            })()}
            <Balloon x={380} y={300} size={balloon} string={[470, 480]} label="借金" />
          </>
        )}
        {b.on(3) && (
          <Thought x={830} y={260} w={380} h={220} t={b.at(3, 0.6)} tail={{ x: 560, y: 430 }}>
            <PriceTag x={0} y={0} dir={1} scale={1.6} />
          </Thought>
        )}
      </Layer>
    </>
  );
};

const PonziLabel: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const cols = [
    { x: 380, who: CAST.ben, name: "ベン", src: "稼ぎ" },
    { x: 960, who: CAST.hannah, name: "ハンナ", src: "稼ぎ＋借り換え" },
    { x: 1540, who: CAST.paul, name: "ピート", src: "次の借金" },
  ];
  const focus = b.at(0, 0.6);
  return (
    <>
      {cols.map((c, i) => (
        <Puppet key={c.name} src={c.who} x={c.x} y={830} h={330} dim={i < 2 ? focus * 0.8 : 0} hop={i === 2 && b.on(3) ? Math.abs(Math.sin(b.since(3) * 4)) * 14 : 0} />
      ))}
      <Layer w={W} h={H}>
        {cols.map((c, i) => (
          <g key={c.name} opacity={i < 2 ? 1 - focus * 0.55 : 1}>
            <Tag x={c.x} y={455} text={`${c.name}: ${c.src}`} size={36} pin={false} tone={i === 2 ? "red" : "paper"} />
          </g>
        ))}
        {b.on(1) && <Tag x={1540} y={200} text={b.label(0, "ポンツィ金融")} size={66} tone="dark" opacity={b.at(1, 0.5)} />}
        {b.on(2) &&
          Array.from({ length: 5 }, (_, k) => {
            const x = 260 + k * 190;
            const t = cycle(frame, b.start(2) + k * 6, b.fps * 1.2);
            return (
              <g key={k} opacity={b.at(2, 0.5) * (1 - b.at(3, 0.6) * 0.6)}>
                <circle cx={x} cy={170} r={30} fill={P.cream} stroke={P.ink} strokeWidth={3} />
                <rect x={x - 30} y={203} width={60} height={60} rx={18} fill={P.slate} stroke={P.ink} strokeWidth={3} />
                {k > 0 && t >= 0 && (() => {
                  const [cx, cy] = flyPath([x, 190], [x - 190, 190], t, 60);
                  return <Coin x={cx} y={cy} r={16} />;
                })()}
                {k === 4 && (
                  <text x={x} y={300} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
                    後から来た人
                  </text>
                )}
                {k === 0 && (
                  <text x={x} y={300} textAnchor="middle" fontSize={30} fontWeight={700} fill={P.ink}>
                    前の人
                  </text>
                )}
              </g>
            );
          })}
      </Layer>
    </>
  );
};

const AllGood: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const bounce = (k: number) => (b.on(1) ? Math.abs(Math.sin(frame / 8 + k)) * 14 : 0);
  return (
    <>
      <Puppet src={CAST.ben} x={420} y={FLOOR} h={380} hop={bounce(0)} mood="smile" raise={b.on(1) ? 0.5 + 0.4 * Math.sin(frame / 8) : 0} />
      <Puppet src={CAST.hannah} x={760} y={FLOOR} h={380} hop={bounce(1)} mood="smile" raise={b.on(1) ? 0.5 + 0.4 * Math.sin(frame / 8 + 1) : 0} />
      <Puppet src={CAST.paul} x={1100} y={FLOOR} h={400} hop={bounce(2)} mood="smile" raise={b.on(1) ? 0.5 + 0.4 * Math.sin(frame / 8 + 2) : 0} />
      <Layer w={W} h={H}>
        <Calendar x={1550} y={330} labels={["1年目", "2年目", "3年目", "4年目", "5年目", "6年目"]} t={b.on(2) ? Math.min(0.999, b.since(2) / 4) : 0} scale={1.1} />
        {b.on(0) && !b.on(1) && <Tag x={W / 2} y={220} text="!" size={80} tone="red" opacity={b.at(0, 0.4)} />}
      </Layer>
    </>
  );
};

const BankLoosens: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const speed = b.on(1) ? 0.5 : 1.0;
  const st = cycle(frame, b.start(0), b.fps * speed);
  const gate = b.at(1, 1.2);
  return (
    <>
      <Puppet src={CAST.banks} x={420} y={FLOOR} h={420} hop={st >= 0 && st < 0.2 ? 10 : 0} />
      <Puppet src={CAST.townsman} x={1380} y={FLOOR} h={350} flip enter={b.at(2, 0.6)} />
      <Puppet src={CAST.townswoman} x={1620} y={FLOOR} h={340} flip enter={b.at(2, 0.6, 0.2)} />
      <Layer w={W} h={H}>
        {st >= 0 && (
          <>
            <Note x={720} y={640} w={150} />
            <Stamp x={730} y={640} text="承認" t={Math.min(1, st * 3)} r={56} />
          </>
        )}
        {/* 審査の門 */}
        <g opacity={b.at(1, 0.5)}>
          <rect x={940 - gate * 140} y={480} width={30} height={370} fill={P.ochre} stroke={P.ink} strokeWidth={3} />
          <rect x={1100 + gate * 140} y={480} width={30} height={370} fill={P.ochre} stroke={P.ink} strokeWidth={3} />
          <text x={1035} y={460} textAnchor="middle" fontSize={40} fontWeight={700} fill={P.ink}>
            審査
          </text>
        </g>
        {b.on(2) && (
          <Thought x={1500} y={290} w={420} h={220} t={b.at(2, 0.6, 0.4)} tail={{ x: 1450, y: 450 }}>
            <PriceTag x={-90} y={0} dir={1} scale={1.3} />
            <PriceTag x={90} y={0} dir={1} scale={1.3} />
          </Thought>
        )}
        {b.on(3) && <Tag x={W / 2} y={200} text={b.label(0, "平和が続く = これからも続く？")} size={50} opacity={b.at(3, 0.5)} />}
      </Layer>
    </>
  );
};

/** 建物が借金で高く伸び、土台が入れ替わる */
const Foundations: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const grow = b.at(0, 2.0);
  const swap = b.at(2, 2.0);
  const shift = b.at(1, 2.4);
  const towers = [520, 960, 1400];
  return (
    <Layer w={W} h={H}>
      {towers.map((x, i) => {
        const earn = 150;
        const debt = grow * (220 + i * 60);
        const stone = earn * (1 - swap * 0.8);
        return (
          <g key={x}>
            {/* 稼ぎの石 */}
            {Array.from({ length: 3 }, (_, k) => (
              <rect key={k} x={x - 110} y={FLOOR - (k + 1) * (stone / 3)} width={220} height={stone / 3} fill={P.cream} stroke={P.ink} strokeWidth={2} />
            ))}
            {/* 借金の紙と風船 */}
            {Array.from({ length: Math.round(debt / 40) }, (_, k) => (
              <rect key={`n${k}`} x={x - 100 + (k % 2) * 8} y={FLOOR - stone - (k + 1) * 40} width={200} height={36} fill={k % 3 === 0 ? "#e8c9b8" : P.paper} stroke={P.inkSoft} strokeWidth={2} />
            ))}
            {swap > 0 && Array.from({ length: 3 }, (_, k) => <rect key={`s${k}`} x={x - 100} y={FLOOR - (earn * 0.8 * swap) + k * 12 - 36} width={200} height={34} fill={P.paper} stroke={P.inkSoft} strokeWidth={2} opacity={swap} />)}
            <path d={`M ${x - 130} ${FLOOR - stone - debt} L ${x} ${FLOOR - stone - debt - 90} L ${x + 130} ${FLOOR - stone - debt} Z`} fill={P.brick} stroke={P.ink} strokeWidth={3} filter="url(#paperEdge)" />
            {i > 0 && <Balloon x={x + 160} y={FLOOR - stone - debt * 0.6} size={40 + grow * 30} string={[x + 90, FLOOR - stone - debt * 0.4]} />}
          </g>
        );
      })}
      {/* 借り手の札の移動: ヘッジ → 投機・ポンツィ */}
      {b.on(1) && (
        <g transform="translate(1700 260)" opacity={b.at(1, 0.5)}>
          <rect x={-170} y={-50} width={420} height={360} rx={8} fill={P.paper} stroke={P.inkSoft} strokeWidth={2.5} filter="url(#paperEdge)" />
          {["ヘッジ", "投機", "ポンツィ"].map((n, k) => (
            <g key={n} transform={`translate(0 ${k * 130})`}>
              <text x={-10} y={12} textAnchor="end" fontSize={34} fontWeight={700} fill={P.ink}>
                {n}
              </text>
              {Array.from({ length: k === 0 ? Math.round(6 - shift * 4) : k === 1 ? Math.round(2 + shift * 2) : Math.round(1 + shift * 2) }, (_, j) => (
                <circle key={j} cx={20 + j * 30} cy={0} r={12} fill={k === 0 ? P.sage : k === 1 ? P.ochre : P.brick} stroke={P.ink} strokeWidth={2} />
              ))}
            </g>
          ))}
        </g>
      )}
      {b.on(3) && <Tag x={W / 2 - 200} y={190} text={b.label(0, "安定が、不安定を生む")} size={60} opacity={b.at(3, 0.5)} />}
    </Layer>
  );
};

const PriceStops: React.FC<SceneProps> = ({ b, W, H, frame }) => {
  const climb = Math.min(1, (frame - b.start(0) + b.fps * 2) / (b.fps * 2));
  const pts = Array.from({ length: 11 }, (_, i) => {
    const x = 240 + i * 90;
    const y = i < 7 ? 560 - i * 40 : 560 - 6 * 40;
    return [x, y] as const;
  });
  const n = Math.max(2, Math.round(lerp(6, 11, b.at(0, 1.2)) * climb));
  return (
    <>
      <Prop src={PROPS.house} x={1350} y={690} w={300} />
      <Puppet src={CAST.paul} x={1050} y={FLOOR} h={410} tilt={b.on(1) ? -3 : 0} dim={b.on(1) ? 0.15 : 0} mood={b.on(3) ? "worry" : b.on(0) ? "surprise" : "smile"} squash={b.on(0) ? Math.exp(-b.since(0) * 4) * 0.8 : 0} />
      <Puppet src={CAST.banks} x={1700} y={FLOOR} h={420} flip tilt={b.on(2) ? Math.min(1, b.since(2) * 2) * 16 : 0} mood={b.on(2) ? "confused" : "calm"} />
      <Layer w={W} h={H}>
        <path d={pts.slice(0, n).map((p, i) => `${i ? "L" : "M"} ${p[0]} ${p[1]}`).join(" ")} stroke={P.sage} strokeWidth={10} fill="none" strokeLinecap="round" filter="url(#softShadow)" />
        <PriceTag x={pts[n - 1][0] + 60} y={pts[n - 1][1]} dir={b.on(0) ? 0 : 1} scale={1.3} />
        {b.on(0) && <Tag x={700} y={240} text={b.label(0, "上がるのが止まった")} size={50} opacity={b.at(0, 0.5, 0.8)} />}
        {b.on(2) && (
          <text x={1760} y={360} fontSize={90} fontWeight={800} fill={P.brick} opacity={b.at(2, 0.4)}>
            ?
          </text>
        )}
        <SaleFlag x={1520} y={820} t={b.at(3, 0.8)} scale={1.3} />
      </Layer>
    </>
  );
};

export const TOWN: Record<string, SceneDef> = {
  book_opens: { background: BACKGROUNDS.town, Body: BookOpens },
  ben_bakery: { background: BACKGROUNDS.town, Body: BenBakery },
  ben_loan: { background: BACKGROUNDS.town, Body: BenLoan },
  hannah_expands: { background: BACKGROUNDS.town, Body: HannahExpands },
  banker_thinks: { background: BACKGROUNDS.bank, Body: BankerThinks },
  rollover_bridge: { background: BACKGROUNDS.town, Body: RolloverBridge },
  prices_rise: { background: BACKGROUNDS.town, Body: PricesRise },
  paul_buys: { background: BACKGROUNDS.town, Body: PaulBuys },
  ponzi_label: { background: BACKGROUNDS.town, Body: PonziLabel, tone: () => ({ dim: 0.2 }) },
  all_good: { background: BACKGROUNDS.townBoom, Body: AllGood },
  bank_loosens: { background: BACKGROUNDS.townBoom, Body: BankLoosens },
  foundations: { background: BACKGROUNDS.townBoom, Body: Foundations, tone: () => ({ dim: 0.15 }) },
  price_stops: { background: BACKGROUNDS.town, Body: PriceStops, tone: (b) => ({ fade: b.at(0, 2) * 0.3 }) },
};

export const _town_unused = { Arrow, range };
