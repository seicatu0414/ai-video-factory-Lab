/** 心の見え方。道・記憶・物語が変形して、後から当然に見える様子を示す。 */
import { ALERT, Actor, Bubble, DARK, DIM, FAINT, FLOOR, GOLD, Ground, INK, Mark, PANEL, Stroke, Word, lerp, type Beat } from "./kit";

type Scene = React.FC<{ b: Beat }>;

/** event → explain → rewind */
export const FogSigns: Scene = ({ b }) => {
  const drop = b.at(0, 0.55, 0.4);
  const rewind = b.at(2, 1.3);
  const signs = [
    { x: 560, y: 420, text: b.label(1) },
    { x: 1450, y: 380, text: b.label(2) },
  ];
  return (
    <g>
      <Ground />
      <g transform={`translate(1000 ${lerp(60, FLOOR, drop * drop)})`} opacity={Math.min(1, drop * 3) * (1 - rewind)}>
        <path d="M-190 0Q-200 -110 -110 -150Q-80 -240 30 -200Q140 -240 150 -140Q220 -90 180 0Z" fill="#6a3f34" stroke={ALERT} strokeWidth={8} />
        <Word x={0} y={-76} text={b.label(0)} size={76} />
      </g>
      {signs.map((s, i) => {
        const up = b.pop(1, i * 0.5);
        return (
          <g key={i} opacity={Math.max(0, 1 - rewind * 0.85)}>
            <g transform={`translate(${s.x} ${FLOOR}) scale(1 ${Math.min(1.05, up)})`} opacity={b.on(1) ? 1 : 0}>
              <path d={`M0 0V${s.y - FLOOR}`} stroke={DIM} strokeWidth={22} />
              <path d={`M${i ? 130 : -130} ${s.y - FLOOR - 65}H${i ? -100 : 100}L${i ? -165 : 165} ${s.y - FLOOR}L${i ? -100 : 100} ${s.y - FLOOR + 65}H${i ? 130 : -130}Z`} fill="#3a332b" stroke={GOLD} strokeWidth={8} />
              <Word x={0} y={s.y - FLOOR + 26} text={s.text} size={74} />
            </g>
          </g>
        );
      })}
      {/* 前の日は霧の中で、標識も出来事も見えない */}
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} cx={lerp(-700 + i * 60, 480 + i * 330, rewind) + Math.sin(b.frame / 40 + i * 2) * 36} cy={400 + (i % 2) * 190} rx={330} ry={130} fill="#8b8378" opacity={rewind * 0.34} />
      ))}
      <Word x={960} y={470} text={b.label(3)} size={130} opacity={b.at(2, 0.6, 0.6)} />
      <Actor x={190} scale={1.35} mood={b.on(2) ? "confused" : b.on(1) ? "smile" : "surprise"} reach={b.on(1) && !b.on(2) ? 0.8 : 0} />
      <Mark x={370} y={320} text="?" scale={b.pop(2, 0.9)} color={GOLD} />
    </g>
  );
};

/** branch → outcome → lookback  分かれていた道が、結果を知った後は一本道に見える */
export const RoadCollapse: Scene = ({ b }) => {
  const branch = b.at(0, 1.8, 0.3);
  const outcome = b.at(1, 0.8);
  const back = b.at(2, 1.8);
  const fork = { x: 820, y: 520 };
  const ends = [250, 470, 700];
  // 結果の道は、振り返ると真っすぐになる
  const chosenY = lerp(ends[2], fork.y, back);
  return (
    <g>
      <Stroke d={`M440 ${fork.y}H${fork.x}`} progress={b.at(0, 0.6)} color={INK} width={46} />
      {ends.map((end, i) => {
        const chosen = i === 2;
        const y = chosen ? chosenY : end;
        return (
          <g key={i} opacity={chosen ? 1 : 1 - back}>
            <Stroke
              d={`M${fork.x} ${fork.y}C${fork.x + 260} ${fork.y} ${fork.x + 360} ${y} 1620 ${y}`}
              progress={branch}
              color={chosen && outcome > 0.5 ? GOLD : i === 1 ? DIM : FAINT}
              width={chosen && outcome > 0.5 ? 46 : 30}
            />
            {!chosen && <circle cx={1650} cy={end} r={34} fill="none" stroke={DIM} strokeWidth={9} opacity={branch} />}
          </g>
        );
      })}
      <g transform={`translate(1670 ${chosenY}) scale(${1 + 0.5 * b.pop(1, 0.3)})`} opacity={branch}>
        <circle r={40} fill={outcome > 0.5 ? GOLD : "none"} stroke={outcome > 0.5 ? DARK : DIM} strokeWidth={8} />
      </g>
      <Word x={1500} y={190 + 20} text={b.label(0)} size={76} color={DIM} opacity={branch * (1 - back)} />
      <Word x={1500} y={chosenY + 112} text={b.label(1)} size={80} color={GOLD} opacity={outcome} />
      <Actor x={230} y={772} scale={1.2} mood={back > 0.5 ? "calm" : outcome > 0.5 ? "surprise" : "calm"} flip={false} raise={0} reach={back * 0.7} />
      <Bubble x={540} y={290} text={b.label(2)} scale={b.pop(2, 0.9)} tail="left" color={GOLD} size={84} />
    </g>
  );
};

/** open → rewrite → inevitable → foresee  三つの層を並べて見せる */
export const MemoryLayers: Scene = ({ b }) => {
  const centers = [340, 960, 1580];
  const open = (i: number) => b.at(0, 0.7, 0.2 + i * 0.25);
  const rewrite = b.at(1, 1);
  const merge = b.at(2, 1.2);
  const glow = b.at(3, 0.9);
  const live = [b.on(1) && !b.on(2), b.on(2) && !b.on(3), b.on(3)];
  return (
    <g>
      {centers.map((x, i) => (
        <g key={x} opacity={open(i)}>
          <rect x={x - 290} y={200} width={580} height={570} rx={30} fill={live[i] ? "rgba(192,138,74,0.16)" : PANEL} stroke={live[i] ? GOLD : FAINT} strokeWidth={live[i] ? 8 : 4} />
          <Word x={x} y={290} text={b.label(i)} size={84} color={b.on(i + 1) ? INK : DIM} />
        </g>
      ))}
      {/* ① 記憶: 吹き出しの中身が書き換わる */}
      <g opacity={open(0)}>
        <Actor x={230} scale={1.05} mood={rewrite > 0.8 ? "smile" : "confused"} />
        <Bubble x={450} y={450} text={rewrite < 0.5 ? "?" : "言った"} scale={1 - Math.sin(Math.PI * rewrite) * 0.45} tail="down" color={rewrite < 0.5 ? DIM : GOLD} size={72} />
        {rewrite > 0 && rewrite < 1 && <path d={`M${330 + rewrite * 240} 380l60 -60`} stroke={GOLD} strokeWidth={22} strokeLinecap="round" />}
      </g>
      {/* ② 必然: いくつもの矢印が一本にまとまる */}
      <g opacity={open(1)}>
        {[-1, 0, 1].map((k) => {
          const end = lerp(k * 170, 0, merge);
          return (
            <g key={k}>
              <path d={`M790 560C900 560 940 ${560 + end} 1120 ${560 + end}`} stroke={merge > 0.9 ? GOLD : DIM} strokeWidth={lerp(14, 30, merge)} fill="none" strokeLinecap="round" />
              <path d={`M1100 ${524 + end}L1160 ${560 + end}L1100 ${596 + end}`} stroke={merge > 0.9 ? GOLD : DIM} strokeWidth={lerp(14, 26, merge)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}
      </g>
      {/* ③ 予測: 水晶玉が光り、胸を張る */}
      <g opacity={open(2)}>
        <circle cx={1700} cy={610} r={100} fill={`rgba(240,205,130,${0.08 + glow * 0.5})`} stroke={glow > 0.3 ? GOLD : FAINT} strokeWidth={9} />
        <path d="M1620 740h160l-26 -44h-108Z" fill="#7a5433" stroke={DARK} strokeWidth={5} />
        {glow > 0.5 && <path d="M1650 610l36 36l66 -76" stroke={INK} strokeWidth={18} fill="none" strokeLinecap="round" />}
        <Actor x={1450} scale={1.05} mood={glow > 0.5 ? "smile" : "calm"} raise={glow * 0.9} />
      </g>
    </g>
  );
};

/** cards → told → natural → name */
export const ResultReveal: Scene = ({ b }) => {
  const told = b.at(1, 0.8);
  const grow = b.at(2, 1.2);
  const shadow = b.at(3, 1.4);
  const xs = [430, 780, 1130, 1480];
  return (
    <g>
      <Ground />
      {xs.map((x, i) => {
        const chosen = i === 1;
        const show = b.at(0, 0.45, 0.2 + i * 0.22);
        const cx = chosen ? lerp(x, 960, grow) : x + [-30, 0, 250, 170][i] * grow;
        const flip = chosen ? Math.abs(Math.cos(Math.PI * told)) : 1;
        const scale = chosen ? 1 + 0.72 * grow : 1 - 0.3 * grow;
        return (
          <g key={x} opacity={show * (chosen ? 1 : 1 - 0.82 * grow)} transform={`translate(${cx} ${470 - (1 - show) * 90}) scale(${scale * Math.max(0.05, flip)} ${scale})`}>
            <rect x={-130} y={-170} width={260} height={340} rx={24} fill={chosen && told > 0.5 ? "#e7dcc3" : "#3a332b"} stroke={chosen && told > 0.5 ? GOLD : DIM} strokeWidth={9} />
            {chosen && told > 0.5 ? (
              <path d="M-60 0L-14 52L72 -58" stroke="#8c4a2a" strokeWidth={34} fill="none" strokeLinecap="round" />
            ) : (
              <text y={44} textAnchor="middle" fontSize={130} fontWeight={700} fill={DIM}>
                ?
              </text>
            )}
          </g>
        );
      })}
      <Word x={960} y={245} text={b.label(0)} size={70} color={DIM} opacity={b.at(0, 0.5, 0.8) * (1 - told)} />
      <Word x={960} y={245} text={b.label(1)} size={80} color={GOLD} opacity={told * (1 - grow)} />
      <Word x={1520} y={300} text={b.label(2)} size={130} color={GOLD} opacity={b.at(2, 0.5, 0.5)} />
      <ellipse cx={lerp(180, 960, shadow)} cy={FLOOR - 8} rx={80 + 780 * shadow} ry={26 + 30 * shadow} fill="#000" opacity={0.75 * shadow} />
      <Word x={960} y={FLOOR - 6} text={b.label(3)} size={78} color={INK} opacity={b.at(3, 0.5, 0.6)} />
      <Actor x={170} scale={1.2} mood={b.on(2) ? "calm" : b.on(1) ? "surprise" : "confused"} reach={told * 0.8} />
    </g>
  );
};

/** dots → thread → believe */
export const StoryThread: Scene = ({ b }) => {
  const thread = b.at(1, 1.8);
  const scattered = [
    [360, 330],
    [560, 650],
    [800, 280],
    [1000, 590],
    [1230, 360],
  ];
  const points = scattered.map(([x, y], i) => {
    const t = Math.max(0, Math.min(1, thread * 1.6 - i * 0.14));
    return [lerp(x, 360 + i * 218, t), lerp(y + Math.sin(b.frame / 26 + i * 2) * 14 * (1 - t), 530, t)];
  });
  return (
    <g>
      <Ground />
      <Stroke d={points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("")} progress={Math.min(1, thread * 1.4)} color={GOLD} width={16} />
      {points.map(([x, y], i) => {
        const show = b.pop(0, 0.2 + i * 0.25);
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${show})`}>
            <circle r={52} fill={thread > 0.8 ? GOLD : "#3a332b"} stroke={INK} strokeWidth={8} />
          </g>
        );
      })}
      <Word x={680} y={430} text={b.label(0)} size={76} color={DIM} opacity={b.at(0, 0.5, 0.8) * (1 - thread)} />
      <Word x={800} y={680} text={b.label(1)} size={100} color={GOLD} opacity={b.at(1, 0.5, 1)} />
      <Actor x={1650} scale={1.4} flip mood={b.on(2) ? "smile" : b.on(1) ? "calm" : "confused"} reach={b.at(2, 0.5) * 0.7} />
      <Bubble x={1500} y={250} text={b.label(2)} scale={b.pop(2)} tail="down" color={GOLD} size={64} />
    </g>
  );
};

/** think → build → shine */
export const ExplainBuild: Scene = ({ b }) => {
  const shine = b.at(2, 0.9);
  const pieces = [
    { from: [520, 710, -24], to: [1180, 690, 0], w: 420 },
    { from: [760, 720, 38], to: [1180, 590, 0], w: 360 },
    { from: [1480, 715, -52], to: [1180, 490, 0], w: 300 },
    { from: [1700, 720, 18], to: [1180, 390, 0], w: 240 },
    { from: [900, 700, 74], to: [1180, 290, 0], w: 170 },
  ];
  return (
    <g>
      <Ground />
      <Actor x={300} scale={1.5} mood={b.on(2) ? "smile" : "calm"} reach={b.on(1) ? 0.9 : b.at(0, 0.6) * 0.4} />
      {/* 眼鏡 */}
      <g transform="translate(345 352)" stroke={DARK} strokeWidth={7} fill="rgba(200,220,240,0.18)">
        <circle cx={-30} r={30} />
        <circle cx={34} r={30} />
        <path d="M0 0h4" />
      </g>
      <Word x={300} y={245} text={b.label(0)} size={76} />
      {shine > 0 && <ellipse cx={1180} cy={500} rx={380} ry={290} fill={GOLD} opacity={0.18 * shine} />}
      {pieces.map((p, i) => {
        const t = b.at(1, 0.55, i * 0.42);
        const x = lerp(p.from[0], p.to[0], t);
        const y = lerp(p.from[1], p.to[1], t) - Math.sin(Math.PI * t) * 150;
        return (
          <rect key={i} x={x - p.w / 2} y={y - 48} width={p.w} height={94} rx={16} fill={shine > 0.4 ? GOLD : "#8d7a5e"} stroke={DARK} strokeWidth={7} transform={`rotate(${lerp(p.from[2], 0, t)} ${x} ${y})`} opacity={b.at(0, 0.5, i * 0.1)} />
        );
      })}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d="M0 -22L6 -6L22 0L6 6L0 22L-6 6L-22 0L-6 -6Z" fill="#fbe9c0" transform={`translate(${[800, 880, 1520, 1580, 860, 1500][i]} ${[330, 560, 300, 520, 240, 680][i]}) scale(${shine * (0.8 + 0.5 * Math.abs(Math.sin(b.frame / 9 + i)))})`} />
      ))}
      <Word x={1660} y={430} text={b.label(1).slice(0, 4)} size={80} color={GOLD} opacity={b.at(2, 0.5, 0.2)} />
      <Word x={1660} y={540} text={b.label(1).slice(4)} size={80} color={GOLD} opacity={b.at(2, 0.5, 0.2)} />
    </g>
  );
};

/** walk → knew → stop */
export const WalkStop: Scene = ({ b }) => {
  const sit = b.at(2, 0.9);
  // 「知ってた」と思うまで歩き、その後は進まなくなる
  const walked = 0.5 * b.at(0, 4.5, 0.2) + 0.12 * b.at(1, 1.2);
  const x = b.on(2) ? lerp(220, 1320, walked) : lerp(220, 1320, walked);
  const walking = b.on(0) && !b.on(2) && walked < 0.62;
  return (
    <g>
      <Ground />
      {Array.from({ length: 11 }, (_, i) => {
        const fx = 250 + i * 76;
        return fx < x - 70 ? <ellipse key={i} cx={fx} cy={FLOOR + 22 + (i % 2) * 14} rx={26} ry={10} fill={GOLD} /> : null;
      })}
      <g transform="translate(1660 420)">
        <circle r={150} fill="#f2cf8b" opacity={0.16 + 0.06 * Math.sin(b.frame / 12) - 0.12 * sit} />
        <path d="M0 -70Q64 -70 56 -4Q50 30 26 46V78H-26V46Q-50 30 -56 -4Q-64 -70 0 -70Z" fill={sit > 0.5 ? "#6d624f" : "#f2cf8b"} stroke={DARK} strokeWidth={7} />
        <path d="M-26 96H26M-18 118H18" stroke={DIM} strokeWidth={12} strokeLinecap="round" />
      </g>
      <Word x={1660} y={660} text={b.label(1)} size={96} color={sit > 0.5 ? DIM : GOLD} opacity={b.at(0, 0.5, 0.4)} />
      <Actor x={x} y={FLOOR + 54 * sit} scale={1.4} seated={sit} walking={walking} seconds={b.since(0)} mood={sit > 0.5 ? "calm" : b.on(1) ? "smile" : "calm"} />
      <Bubble x={x + 330} y={290} text={b.label(0)} scale={b.pop(1)} tail="left" color={GOLD} size={78} />
    </g>
  );
};

/** single → redraw_a → redraw_b  一本道に、起こり得た道を描き直す */
export const RoadOpen: Scene = ({ b }) => {
  const single = b.at(0, 1.6, 0.2);
  const roads = [
    { i: 1, end: 270, label: b.label(1) },
    { i: 2, end: 500, label: b.label(2) },
  ];
  const fork = { x: 660, y: 520 };
  return (
    <g>
      <Stroke d={`M300 ${fork.y}H${fork.x}`} progress={Math.min(1, single * 2)} width={48} />
      <Stroke d={`M${fork.x} ${fork.y}C960 ${fork.y} 1010 710 1380 710`} progress={Math.max(0, single * 2 - 1)} color={GOLD} width={48} />
      <circle cx={1420} cy={710} r={40} fill={GOLD} stroke={DARK} strokeWidth={7} opacity={b.at(0, 0.3, 1.5)} />
      <Word x={1660} y={735} text={b.label(0)} size={66} color={GOLD} opacity={b.at(0, 0.4, 1.5)} />
      {roads.map((r) => {
        const draw = b.at(r.i, 1.4);
        const t = draw;
        const mt = 1 - t;
        const tip = {
          x: mt * mt * mt * fork.x + 3 * mt * mt * t * 960 + 3 * mt * t * t * 1010 + t * t * t * 1380,
          y: mt * mt * mt * fork.y + 3 * mt * mt * t * fork.y + 3 * mt * t * t * r.end + t * t * t * r.end,
        };
        return (
          <g key={r.i}>
            <Stroke d={`M${fork.x} ${fork.y}C960 ${fork.y} 1010 ${r.end} 1380 ${r.end}`} progress={draw} width={32} />
            {draw > 0 && draw < 1 && (
              <g transform={`translate(${tip.x} ${tip.y}) rotate(38)`}>
                <path d="M0 0L-18 -40V-170H18V-40Z" fill={GOLD} stroke={DARK} strokeWidth={5} />
              </g>
            )}
            <circle cx={1420} cy={r.end} r={34} fill="none" stroke={INK} strokeWidth={10} opacity={b.at(r.i, 0.3, 1.2)} />
            <Word x={1660} y={r.end + 24} text={r.label} size={66} opacity={b.at(r.i, 0.4, 0.8)} />
          </g>
        );
      })}
      <Actor x={170} y={650} scale={1.4} mood={b.on(2) ? "smile" : "calm"} reach={b.on(1) ? 0.9 : 0} />
    </g>
  );
};

/** guess → drop → prepare → room */
export const PrepareSpace: Scene = ({ b }) => {
  const cross = b.at(1, 0.6);
  const open = b.pop(2);
  const room = b.at(3, 1.2);
  const hop = Math.floor(b.since(0) * 2.2);
  const guess = b.on(1) ? 9 : (hop * 7) % 15;
  return (
    <g>
      <Ground />
      <g opacity={b.at(0, 0.5, 0.2) * (1 - 0.75 * b.at(2, 0.8))} transform={`translate(${lerp(0, -90, b.at(2, 0.8))} ${lerp(0, 60, b.at(1, 0.8))})`}>
        <rect x={170} y={230} width={480} height={360} rx={20} fill={PANEL} stroke={DIM} strokeWidth={7} />
        <path d="M170 310H650" stroke={DIM} strokeWidth={6} />
        {Array.from({ length: 15 }, (_, i) => (
          <rect key={i} x={205 + (i % 5) * 86} y={340 + Math.floor(i / 5) * 80} width={62} height={56} rx={8} fill={i === guess ? "rgba(192,138,74,0.5)" : "rgba(231,220,195,0.1)"} />
        ))}
        <Stroke d="M210 340L610 560" progress={cross} color={ALERT} width={26} />
        <Stroke d="M610 340L210 560" progress={Math.max(0, cross * 2 - 1)} color={ALERT} width={26} />
        <Word x={410} y={288} text={b.label(0)} size={62} />
      </g>
      <Actor x={820} scale={1.45} mood={b.on(2) ? "smile" : b.on(1) ? "confused" : "worry"} reach={b.on(2) ? 0.9 : 0.8} flip={!b.on(2)} />
      {b.on(2) && (
        <g transform={`translate(1080 ${FLOOR - 260}) scale(${0.82 * open})`}>
          <path d="M0 -150V150" stroke={INK} strokeWidth={14} strokeLinecap="round" />
          <path d="M-250 -80Q0 -330 250 -80Q190 -130 125 -80Q62 -130 0 -80Q-62 -130 -125 -80Q-190 -130 -250 -80Z" fill={GOLD} stroke={DARK} strokeWidth={9} />
        </g>
      )}
      <Word x={1000} y={690} text={b.label(1)} size={96} color={GOLD} anchor="start" opacity={b.at(2, 0.5, 0.2)} />
      <g opacity={room}>
        <rect x={1290} y={220} width={540} height={360} rx={40} fill="rgba(231,220,195,0.04)" stroke={INK} strokeWidth={8} strokeDasharray="30 22" strokeDashoffset={-b.frame * 0.7} />
        <Word x={1560} y={420} text={b.label(2)} size={72} />
        <Word x={1560} y={530} text="?" size={110} color={DIM} />
      </g>
    </g>
  );
};

/** danger → mind → measure → system  三枚の霧が重なって、危険が見えにくくなる */
export const FogFactors: Scene = ({ b }) => {
  const veils = [
    { i: 1, x: 470 },
    { i: 2, x: 810 },
    { i: 3, x: 1150 },
  ];
  const hidden = (b.at(1, 0.8) + b.at(2, 0.8) + b.at(3, 0.8)) / 3;
  return (
    <g>
      <Ground />
      <Actor x={190} scale={1.3} mood={hidden > 0.9 ? "calm" : hidden > 0.3 ? "confused" : "worry"} />
      <g transform="translate(1630 520)" opacity={1 - 0.8 * hidden}>
        <path d="M0 -190L190 130H-190Z" fill="#6a3f34" stroke={ALERT} strokeWidth={14} strokeLinejoin="round" />
        <path d="M0 -80V30" stroke={INK} strokeWidth={30} strokeLinecap="round" />
        <circle cy={86} r={18} fill={INK} />
      </g>
      <Word x={1630} y={735} text={b.label(3)} size={80} color={ALERT} opacity={1 - 0.65 * hidden} />
      {veils.map((v) => {
        const t = b.at(v.i, 0.8);
        return (
          <g key={v.i} transform={`translate(0 ${lerp(-620, 0, t)})`} opacity={t}>
            <rect x={v.x - 140} y={220} width={280} height={500} rx={110} fill="rgba(139,131,120,0.42)" stroke={DIM} strokeWidth={6} />
            <Word x={v.x} y={490} text={b.label(v.i - 1)} size={68} />
          </g>
        );
      })}
    </g>
  );
};
