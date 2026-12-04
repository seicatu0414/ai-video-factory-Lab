/** 市場の出来事。値動き・お金・建物の状態が、言葉に合わせて変わる。 */
import { Barrel } from "../metaphor/parts";
import { ALERT, Actor, Bubble, Coin, DARK, DIM, FAINT, FLOOR, GOLD, Ground, House, INK, Mark, PANEL, Stroke, Word, lerp, type Beat } from "./kit";

type Scene = React.FC<{ b: Beat }>;
const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** past → feed → measure  過去の値動きを材料にして、危険の大きさを針で示す */
export const RiskGauge: Scene = ({ b }) => {
  const past = b.at(0, 2.4, 0.2);
  const feed = b.at(1, 1.6);
  const measure = b.pop(2);
  const needle = -78 + 118 * measure + (b.on(2) ? Math.sin(b.since(2) * 7) * 3 * Math.exp(-b.since(2)) : 0);
  return (
    <g>
      <rect x={90} y={240} width={760} height={470} rx={20} fill={PANEL} stroke={DIM} strokeWidth={6} />
      <Stroke d={path([[140, 560], [220, 500], [290, 540], [380, 420], [450, 470], [540, 380], [620, 520], [700, 450], [800, 490]])} progress={past} width={13} />
      <Word x={470} y={320} text={b.label(0)} size={76} color={DIM} opacity={past} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const t = b.at(1, 0.8, i * 0.22);
        return t > 0 && t < 1 ? <circle key={i} cx={lerp(220 + i * 110, 1390, t)} cy={lerp(470, 640, t) - Math.sin(Math.PI * t) * 190} r={42} fill={GOLD} stroke={DARK} strokeWidth={6} /> : null;
      })}
      <g transform="translate(1390 640)">
        <path d="M-380 0A380 380 0 0 1 380 0Z" fill={PANEL} stroke={feed > 0.5 ? GOLD : DIM} strokeWidth={9} />
        <path d="M-320 0A320 320 0 0 1 -160 -277" stroke={DIM} strokeWidth={44} fill="none" />
        <path d="M-160 -277A320 320 0 0 1 160 -277" stroke={GOLD} strokeWidth={44} fill="none" />
        <path d="M160 -277A320 320 0 0 1 320 0" stroke={ALERT} strokeWidth={44} fill="none" />
        <path d="M0 0V-270" stroke={INK} strokeWidth={22} strokeLinecap="round" transform={`rotate(${needle})`} />
        <circle r={38} fill={INK} stroke={DARK} strokeWidth={7} />
      </g>
      <Word x={1390} y={742} text={b.label(1)} size={80} color={GOLD} opacity={b.at(2, 0.5)} />
      <Ground from={90} to={880} />
    </g>
  );
};

/** watch → crash → shock */
export const CrashBoard: Scene = ({ b }) => {
  const rise = b.at(0, 4.5, 0.2);
  const crash = b.at(1, 0.9);
  const shock = b.pop(2);
  const flash = b.on(1) ? Math.max(0, 1 - b.since(1) / 0.7) : 0;
  return (
    <g>
      <rect x={90} y={200} width={1310} height={540} rx={20} fill={PANEL} stroke={crash > 0 ? ALERT : DIM} strokeWidth={7} />
      <rect x={90} y={200} width={1310} height={540} rx={20} fill={ALERT} opacity={flash * 0.28} />
      {[330, 470, 610].map((y) => (
        <path key={y} d={`M120 ${y}H1370`} stroke={FAINT} strokeWidth={3} strokeDasharray="6 14" />
      ))}
      <Stroke d={path([[150, 610], [290, 550], [400, 580], [540, 480], [660, 505], [800, 390], [900, 400], [1010, 300]])} progress={rise} width={14} />
      <Stroke d={path([[1010, 300], [1070, 380], [1110, 355], [1220, 680], [1270, 650], [1340, 700]])} progress={crash} color={ALERT} width={18} />
      <Word x={250} y={290} text={b.label(0)} size={64} color={DIM} />
      <Word x={760} y={660} text={b.label(1)} size={150} color={ALERT} opacity={b.at(1, 0.4, 0.5)} />
      {b.on(2) &&
        Array.from({ length: 9 }, (_, i) => {
          const t = b.since(2) * (0.5 + (i % 3) * 0.12);
          const y = 700 - 520 * Math.sin(Math.PI * Math.min(1, t * 0.75)) + 40 * Math.max(0, t - 1.33);
          return <rect key={i} x={1440 + i * 48 + Math.sin(i * 7) * 30} y={Math.min(735, y)} width={62} height={40} fill={INK} stroke={DARK} strokeWidth={3} transform={`rotate(${t * 220 + i * 40} ${1471 + i * 48} ${Math.min(735, y) + 20})`} opacity={Math.min(1, b.since(2) * 4)} />;
        })}
      <Ground from={1440} />
      <Actor x={1620} y={FLOOR - Math.sin(Math.PI * Math.min(1, shock)) * 30} scale={1.45} mood={shock > 0.2 ? "surprise" : "smile"} raise={Math.min(1, shock)} />
      <Mark x={1790} y={300} text="!" scale={shock} />
    </g>
  );
};

/** build → worry → collapse */
export const BlockTower: Scene = ({ b }) => {
  const build = b.at(0, 6.5, 0.3);
  const worry = b.pop(1);
  const blocks = 9;
  return (
    <g>
      <Ground />
      {Array.from({ length: blocks }, (_, i) => {
        const shown = Math.max(0, Math.min(1, build * blocks - i));
        // 上の積み木から順に、右へ崩れ落ちる
        const fall = b.at(2, 0.75, (blocks - 1 - i) * 0.07);
        const home = { x: 640 + (i % 2) * 16, y: FLOOR - 58 * (i + 1) };
        const rest = { x: 640 + ((i * 197) % 460), y: FLOOR - 92 - (i % 3) * 44 };
        const x = lerp(home.x, rest.x, fall);
        const y = lerp(home.y - (1 - shown) * 120, rest.y, fall * fall);
        return shown > 0 ? (
          <rect key={i} x={x} y={y} width={340} height={54} rx={8} fill={b.on(2) && fall > 0.2 ? ALERT : GOLD} stroke={DARK} strokeWidth={5} opacity={shown} transform={`rotate(${fall * ((i % 2 ? 1 : -1) * (7 + ((i * 11) % 19)))} ${x + 170} ${y + 27})`} />
        ) : null;
      })}
      <Word x={400} y={690} text={b.label(0)} size={72} color={GOLD} opacity={b.at(0, 0.5, 1)} />
      <Word x={1120} y={290} text={b.label(2)} size={110} color={ALERT} opacity={b.at(2, 0.4)} />
      <Actor x={1620} scale={1.4} mood={b.on(2) ? "surprise" : worry > 0.2 ? "worry" : "smile"} raise={b.at(2, 0.4)} />
      <Bubble x={1560} y={250} text={b.label(1)} scale={b.on(2) ? 1 - b.at(2, 0.3) : worry} />
      <Mark x={1790} y={330} text="!" scale={b.pop(2, 0.2)} />
    </g>
  );
};

/** roll → sell → steeper */
export const SellSlope: Scene = ({ b }) => {
  const steep = b.at(2, 1.4);
  const top = { x: 360, y: lerp(470, 250, steep) };
  const end = { x: 1560, y: 720 };
  // 玉は坂を下り、売りが出るほど、そして坂が急になるほど速く下がる
  const roll = Math.min(1, 0.22 * b.at(0, 2.5) + 0.33 * b.at(1, 3.2, 0.4) + 0.45 * b.at(2, 2, 0.5));
  const ball = { x: lerp(top.x + 40, end.x - 80, roll), y: lerp(top.y, end.y, roll) - 64 };
  const sellers = [660, 960, 1260];
  return (
    <g>
      <path d={`M${top.x} ${top.y}L${end.x} ${end.y}V${FLOOR}H${top.x}Z`} fill={steep > 0.4 ? "rgba(208,112,90,0.18)" : PANEL} stroke={steep > 0.4 ? ALERT : DIM} strokeWidth={9} strokeLinejoin="round" />
      <Ground />
      <g transform={`translate(${ball.x} ${ball.y})`}>
        <circle r={58} fill={GOLD} stroke={DARK} strokeWidth={6} />
        <path d="M-40 0H40M0 -40V40" stroke={DARK} strokeWidth={5} transform={`rotate(${roll * 1400})`} />
      </g>
      <Word x={ball.x} y={ball.y - 84} text={b.label(0)} size={60} />
      {sellers.map((x, i) => {
        const throwAt = b.at(1, 0.7, i * 0.55);
        const card = { x: lerp(x + 150, x - 40, throwAt), y: lerp(330, top.y + ((x - 60 - top.x) / (end.x - top.x)) * (end.y - top.y) - 70, throwAt) - Math.sin(Math.PI * throwAt) * 80 };
        return (
          <g key={x} opacity={b.at(1, 0.3, i * 0.55)}>
            <Actor x={x + 190} y={420} scale={0.55} flip mood="worry" reach={Math.sin(Math.PI * throwAt)} />
            <g transform={`translate(${card.x} ${card.y}) rotate(${throwAt * 360 - 8})`}>
              <rect x={-50} y={-38} width={100} height={76} rx={10} fill={ALERT} stroke={DARK} strokeWidth={4} />
              <text y={20} textAnchor="middle" fontSize={54} fontWeight={700} fill="#fff4e8">
                売
              </text>
            </g>
          </g>
        );
      })}
      <Word x={1720} y={420} text={b.label(1)} size={84} color={ALERT} opacity={b.at(1, 0.5, 0.4)} />
      <Word x={560} y={710} text={b.label(2)} size={76} color={ALERT} opacity={b.at(2, 0.5, 0.6)} />
    </g>
  );
};

/** fall → pull → stop */
export const BreakerStop: Scene = ({ b }) => {
  const pull = b.at(1, 0.6);
  const stop = b.at(2, 0.45);
  // 下りた遮断板で、線はそれ以上進まない
  const fall = b.on(2) ? 1 : 0.2 * b.at(0, 1.6, 0.2) + 0.8 * b.at(0, 3.4, 0.4);
  return (
    <g>
      <rect x={90} y={200} width={1180} height={540} rx={20} fill={PANEL} stroke={DIM} strokeWidth={7} />
      <Stroke d={path([[140, 300], [300, 330], [400, 420], [500, 390], [620, 520], [720, 500], [860, 640]])} progress={fall} color={ALERT} width={16} />
      <Word x={330} y={650} text={b.label(0)} size={92} color={ALERT} opacity={b.at(0, 0.5, 0.5)} />
      <g transform={`translate(0 ${lerp(-560, 0, stop)})`} opacity={b.at(2, 0.15)}>
        <rect x={880} y={215} width={64} height={510} fill={GOLD} stroke={DARK} strokeWidth={6} />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M884 ${250 + i * 100}l56 50`} stroke={DARK} strokeWidth={14} />
        ))}
      </g>
      <Word x={1070} y={440} text={b.label(1)} size={60} color={INK} opacity={b.at(2, 0.4, 0.4)} />
      <Ground from={1320} />
      <g transform="translate(1440 470)">
        <rect x={-70} y={-110} width={140} height={400} rx={18} fill="#3a332b" stroke={DIM} strokeWidth={6} />
        <g transform={`rotate(${lerp(-48, 48, pull)} 0 40)`}>
          <path d="M0 40V-150" stroke={INK} strokeWidth={22} strokeLinecap="round" transform="rotate(90 0 40)" />
          <circle cx={190} cy={40} r={34} fill={ALERT} stroke={DARK} strokeWidth={6} />
        </g>
      </g>
      <Actor x={1730} scale={1.35} flip reach={b.on(1) ? 1 : 0} mood={stop > 0.9 ? "calm" : b.on(1) ? "worry" : "surprise"} />
    </g>
  );
};

/** 札が倒れて当たる。spare は建物が残り、chain は経済まで届く恐れを点線で示す */
const Domino: React.FC<{ x: number; fall: number; angle?: number; height?: number; color?: string; text?: string }> = ({ x, fall, angle = 62, height = 300, color = INK, text }) => (
  <g transform={`rotate(${fall * angle} ${x + 40} ${FLOOR})`}>
    <rect x={x - 40} y={FLOOR - height} width={80} height={height} rx={10} fill={fall > 0.15 ? ALERT : color} stroke={DARK} strokeWidth={6} />
    {text &&
      [...text].map((ch, i) => (
        <text key={i} x={x} y={FLOOR - height + 70 + i * 62} textAnchor="middle" fontSize={54} fontWeight={700} fill={DARK}>
          {ch}
        </text>
      ))}
  </g>
);

const Factory: React.FC<{ x: number }> = ({ x }) => (
  <g transform={`translate(${x} ${FLOOR})`} stroke={DARK} strokeWidth={6} fill="#c9bb9c">
    <path d="M-150 0V-170L-90 -220V-170L-20 -220V-170L50 -220V0Z" />
    <path d="M70 0V-300H130V0Z" fill="#8d7a5e" />
    {[-120, -60, 0].map((w) => (
      <rect key={w} x={w} y={-110} width={36} height={50} fill={GOLD} />
    ))}
  </g>
);

const Bank: React.FC<{ x: number }> = ({ x }) => (
  <g transform={`translate(${x} ${FLOOR})`} stroke={DARK} strokeWidth={6} fill="#c9bb9c">
    <path d="M-160 -230L0 -320L160 -230Z" />
    <rect x={-150} y={-230} width={300} height={34} />
    {[-130, -50, 30, 100].map((c) => (
      <rect key={c} x={c} y={-196} width={30} height={160} />
    ))}
    <rect x={-170} y={-36} width={340} height={36} />
  </g>
);

const Check: React.FC<{ x: number; y: number; scale: number }> = ({ x, y, scale }) =>
  scale <= 0 ? null : (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle r={52} fill="#34402f" stroke={INK} strokeWidth={6} />
      <path d="M-24 0L-6 22L28 -18" stroke={INK} strokeWidth={13} fill="none" strokeLinecap="round" />
    </g>
  );

/** tip → spare_economy → spare_bank */
export const DominoSpare: Scene = ({ b }) => {
  const tip = b.at(0, 1.4, 0.5);
  const shake = (i: number) => (b.on(i) ? Math.sin(b.since(i) * 22) * 7 * Math.exp(-b.since(i) * 3) : 0);
  return (
    <g>
      <Ground />
      <Domino x={300} fall={tip} height={420} angle={74} />
      <Word x={300} y={270} text={b.label(0)} size={92} color={ALERT} opacity={b.at(0, 0.5)} />
      {/* 倒れた札は手前で止まる */}
      <rect x={760} y={FLOOR - 130} width={44} height={130} rx={8} fill={GOLD} stroke={DARK} strokeWidth={6} opacity={b.at(1, 0.4)} />
      <g transform={`translate(${shake(1)} 0)`}>
        <Factory x={1120} />
      </g>
      <g transform={`translate(${shake(2)} 0)`}>
        <Bank x={1590} />
      </g>
      <Word x={1100} y={400} text={b.label(1)} size={80} opacity={b.at(1, 0.5)} />
      <Word x={1590} y={380} text={b.label(2)} size={80} opacity={b.at(2, 0.5)} />
      <Check x={1100} y={238} scale={b.pop(1, 0.5)} />
      <Check x={1590} y={206} scale={b.pop(2, 0.5)} />
    </g>
  );
};

/** push → chain → reach */
export const DominoChain: Scene = ({ b }) => {
  const crack = b.at(2, 1);
  const xs = [330, 520, 710, 900, 1090];
  return (
    <g>
      <Ground />
      <Actor x={140} scale={1.1} mood="worry" reach={b.at(0, 0.4)} />
      {xs.map((x, i) => (
        <Domino key={x} x={x} height={230 + i * 22} angle={i === 4 ? 40 : 56} fall={i === 0 ? b.at(0, 0.5, 0.3) : b.at(1, 0.4, (i - 1) * 0.28)} />
      ))}
      <Factory x={1580} />
      <Stroke d="M1500 540L1560 610L1520 660L1590 750" progress={crack} color={ALERT} width={12} dashed />
      <Mark x={1790} y={420} text="?" scale={b.pop(2, 0.3)} />
      <Word x={340} y={300} text={b.label(0)} size={80} color={ALERT} opacity={b.at(0, 0.5, 0.3)} />
      <Word x={890} y={330} text={b.label(1)} size={80} opacity={b.at(1, 0.5)} />
      <Word x={1560} y={330} text={b.label(2)} size={80} opacity={b.at(2, 0.5)} />
    </g>
  );
};

/** tilt → gather → hold */
export const RescuePool: Scene = ({ b }) => {
  const tilt = b.at(0, 1.6, 0.2);
  const hold = b.at(2, 0.7);
  const lenders = [180, 480, 1440, 1740];
  return (
    <g>
      <Ground />
      <path d={`M760 ${FLOOR + 4}q200 60 400 0`} fill="#000" opacity={0.7} />
      <g transform={`rotate(${tilt * 15 - hold * 3} 1100 ${FLOOR})`}>
        <rect x={820} y={330} width={280} height={430} fill="#c9bb9c" stroke={DARK} strokeWidth={6} />
        {[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={852 + c * 82} y={440 + r * 74} width={50} height={46} fill={r + c > 2 && tilt > 0.5 && hold < 0.5 ? "#3a332b" : GOLD} />))}
        <Word x={960} y={405} text={b.label(0)} size={70} color={DARK} />
      </g>
      {hold > 0 && (
        <g opacity={hold}>
          <path d={`M640 ${FLOOR}L${lerp(700, 868, hold)} 470M1330 ${FLOOR}L${lerp(1300, 1196, hold)} 520`} stroke={GOLD} strokeWidth={34} strokeLinecap="round" />
        </g>
      )}
      {lenders.map((x, i) => {
        const give = b.at(1, 0.9, i * 0.25);
        return (
          <g key={x}>
            <g transform={`translate(${x} ${FLOOR}) scale(0.7) translate(0 ${-FLOOR})`}>
              <Bank x={0} />
            </g>
            {b.on(1) && give < 1 && <Coin x={lerp(x, 960, give)} y={lerp(500, 720, give) - Math.sin(Math.PI * give) * 280} r={38} />}
            {give >= 1 && <Coin x={900 + i * 40} y={742 - (i % 2) * 24} r={32} />}
          </g>
        );
      })}
      <Word x={330} y={430} text={b.label(1)} size={70} opacity={b.at(1, 0.5)} />
      <Word x={1560} y={440} text={b.label(2)} size={80} color={GOLD} opacity={b.at(2, 0.5, 0.2)} />
    </g>
  );
};

/** hold → remove → fall → crash */
export const FloorRemoved: Scene = ({ b }) => {
  const hold = b.at(0, 0.8, 0.2);
  const remove = b.at(1, 0.45);
  const fall = b.at(2, 0.7);
  const crash = b.at(3, 0.9);
  const plankY = 480;
  const ballY = lerp(plankY - 74 + (b.on(1) ? 0 : Math.sin(b.frame / 9) * 6), FLOOR - 68, fall * fall);
  return (
    <g>
      <Ground />
      <Actor x={200} scale={1.25} reach={hold * (1 - remove)} mood={b.on(1) ? "calm" : "smile"} shirt="#40505e" />
      <g transform={`translate(${-560 * remove} 0)`} opacity={hold * (1 - remove * 0.75)}>
        <rect x={330} y={plankY} width={640} height={44} rx={10} fill={GOLD} stroke={DARK} strokeWidth={6} />
        <Word x={650} y={plankY + 112} text={b.label(0)} size={80} color={GOLD} />
      </g>
      <g transform={`translate(720 ${ballY})`}>
        <circle r={68} fill={fall > 0.1 ? ALERT : INK} stroke={DARK} strokeWidth={6} />
        <text y={26} textAnchor="middle" fontSize={76} fontWeight={700} fill={DARK}>
          €
        </text>
      </g>
      <Word x={640} y={290} text={b.label(1)} size={110} color={ALERT} opacity={b.at(1, 0.35)} />
      <rect x={1040} y={210} width={560} height={400} rx={18} fill={PANEL} stroke={crash > 0 ? ALERT : DIM} strokeWidth={6} />
      <Stroke d={path([[1070, 330], [1170, 300], [1260, 340], [1330, 310]])} progress={hold} width={12} />
      <Stroke d={path([[1330, 310], [1390, 470], [1430, 440], [1560, 570]])} progress={crash} color={ALERT} width={16} />
      <Word x={1320} y={705} text={b.label(2)} size={84} color={ALERT} opacity={b.at(3, 0.5)} />
      <Actor x={1750} scale={1.2} flip mood={fall > 0.2 ? "surprise" : "smile"} raise={fall} />
      <Mark x={1750} y={290} text="!" scale={b.pop(2, 0.2)} />
    </g>
  );
};

/** shine → reveal → stack  成績の裏に、元手の30倍の借金がある(30マス) */
export const LeverageTower: Scene = ({ b }) => {
  const shine = b.pop(0, 0.2);
  const open = b.at(1, 0.8);
  const stacked = b.at(2, 1.8) * 30;
  const sway = b.on(2) ? Math.sin(b.since(2) * 2.4) * 1.6 * Math.min(1, b.since(2) / 2) : 0;
  const cell = 68;
  return (
    <g>
      <Ground />
      <g transform={`translate(${lerp(1000, 360, open)} 520) scale(${shine * lerp(1.5, 1, open)})`}>
        <path d="M-90 -130H90V-70Q90 30 0 40Q-90 30 -90 -70Z" fill={GOLD} stroke={DARK} strokeWidth={6} />
        <path d="M-90 -110q-60 0 -50 40t66 40M90 -110q60 0 50 40t-66 40" stroke={GOLD} strokeWidth={16} fill="none" />
        <path d="M-14 40V120H14V40M-70 150H70V120H-70Z" fill={GOLD} stroke={DARK} strokeWidth={6} />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d="M0 -190V-232" stroke="#f2cf8b" strokeWidth={10} strokeLinecap="round" transform={`rotate(${-60 + i * 30})`} opacity={0.5 + 0.5 * Math.abs(Math.sin(b.frame / 11 + i))} />
        ))}
      </g>
      <Actor x={140} scale={1.2} mood={b.on(2) ? "surprise" : "smile"} raise={b.at(2, 0.4, 1)} />
      <g transform={`rotate(${sway} 1100 ${FLOOR - cell})`} opacity={open}>
        {Array.from({ length: 30 }, (_, i) => {
          const o = Math.max(0, Math.min(1, stacked - i));
          const column = i % 5;
          const row = Math.floor(i / 5);
          return <rect key={i} x={1100 - cell * 2.5 - 12 + column * (cell + 6)} y={FLOOR - cell * (row + 2) - 3 * row - (1 - o) * 60} width={cell} height={cell} fill={ALERT} stroke={DARK} strokeWidth={3} opacity={o} />;
        })}
        <rect x={1100 - cell / 2} y={FLOOR - cell} width={cell} height={cell} fill={GOLD} stroke={INK} strokeWidth={4} />
      </g>
      <path d={`M900 ${FLOOR - 34}H1040`} stroke={GOLD} strokeWidth={6} opacity={open} />
      <Word x={870} y={FLOOR - 10} text={b.label(0)} size={74} color={GOLD} anchor="end" opacity={open} />
      <Word x={1560} y={430} text={b.label(1)} size={96} color={ALERT} opacity={b.at(2, 0.5, 1.2)} />
    </g>
  );
};

/** setup → bet → widen */
export const SpreadWiden: Scene = ({ b }) => {
  const setup = b.at(0, 1.4, 0.2);
  const bet = b.at(1, 1);
  const widen = b.at(2, 1.4);
  return (
    <g>
      <rect x={90} y={200} width={1340} height={560} rx={20} fill={PANEL} stroke={DIM} strokeWidth={6} />
      <Stroke d="M140 360Q320 330 460 345T700 350" progress={setup} width={14} />
      <Stroke d="M140 590Q320 620 460 600T700 590" progress={setup} color={GOLD} width={14} />
      <path d="M700 365V575" stroke={DIM} strokeWidth={5} strokeDasharray="10 12" opacity={setup} />
      <Stroke d="M700 350Q940 370 1340 450" progress={bet} color={INK} width={9} dashed />
      <Stroke d="M700 590Q940 570 1340 490" progress={bet} color={GOLD} width={9} dashed />
      <Stroke d="M700 350Q940 320 1340 245" progress={widen} width={16} />
      <Stroke d="M700 590Q940 630 1340 715" progress={widen} color={ALERT} width={16} />
      <Word x={1050} y={495} text={b.label(0)} size={66} color={DIM} opacity={bet * (1 - widen * 0.7)} />
      <Word x={560} y={500} text={b.label(1)} size={80} color={ALERT} opacity={b.at(2, 0.5, 0.5)} />
      <Ground from={1470} />
      <Actor x={1660} scale={1.4} flip reach={bet * (1 - widen)} raise={widen} mood={widen > 0.3 ? "surprise" : bet > 0.3 ? "smile" : "calm"} />
      <Mark x={1660} y={290} text="!?" scale={b.pop(2, 0.7)} />
    </g>
  );
};

/** rise → shield → demand */
export const HouseBalloon: Scene = ({ b }) => {
  const rise = b.at(0, 2.2);
  const shield = b.pop(1);
  const more = b.at(2, 1.6);
  const y = lerp(FLOOR - 20, 590, rise) - more * 45;
  const grow = 1 + 0.35 * rise + 0.25 * more;
  return (
    <g>
      <Ground />
      <path d={`M960 ${y}Q930 ${(y + FLOOR) / 2} 960 ${FLOOR}`} stroke={FAINT} strokeWidth={5} fill="none" />
      <g transform={`translate(960 ${y}) scale(${grow * 0.72})`}>
        <House w={230} />
        {/* 値上がりの下に隠れた傷 */}
        <path d="M60 -150L40 -100L70 -70L50 -20" stroke={ALERT} strokeWidth={7} fill="none" opacity={0.35 + 0.65 * more} />
      </g>
      <g transform="translate(1270 430)" opacity={rise}>
        <path d="M0 120V-110M-50 -60L0 -120L50 -60" stroke={GOLD} strokeWidth={26} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Word x={1240} y={660} text={b.label(0)} size={76} color={GOLD} opacity={rise} />
      <Actor x={360} scale={1.25} mood={shield > 0.3 ? "smile" : "calm"} />
      <g transform={`translate(520 620) scale(${shield})`}>
        <path d="M-80 -110Q0 -140 80 -110Q86 40 0 110Q-86 40 -80 -110Z" fill="rgba(110,128,144,0.92)" stroke={INK} strokeWidth={8} />
        <path d="M-30 0L-6 26L36 -28" stroke={INK} strokeWidth={14} fill="none" strokeLinecap="round" />
      </g>
      <Word x={360} y={290} text={b.label(1)} size={76} opacity={b.at(1, 0.5)} />
      {[0, 1, 2].map((i) => {
        const come = b.at(2, 1.2, i * 0.35);
        return <Actor key={i} x={lerp(2050, 1520 + i * 140, come)} scale={0.85} flip mood="smile" walking={come > 0 && come < 1} seconds={b.since(2)} reach={come >= 1 ? 0.8 : 0} opacity={come > 0 ? 1 : 0} />;
      })}
      <Word x={1660} y={360} text={b.label(2)} size={90} color={GOLD} opacity={b.at(2, 0.5, 0.5)} />
    </g>
  );
};

/** measure → arrive → outside */
export const RulerGap: Scene = ({ b }) => {
  const measure = b.at(0, 1.4, 0.2);
  const arrive = b.at(1, 0.9);
  const dark = b.at(2, 0.9);
  return (
    <g>
      <Ground />
      {[260, 520, 780].map((x) => (
        <g key={x} transform={`translate(${x} ${FLOOR})`}>
          <House w={170} />
        </g>
      ))}
      <g transform={`translate(160 ${FLOOR - 285})`} opacity={measure}>
        <rect width={740 * measure} height={56} fill={GOLD} stroke={DARK} strokeWidth={5} />
        {Array.from({ length: 24 }, (_, i) => (i * 31 < 740 * measure ? <path key={i} d={`M${10 + i * 31} 0v${i % 4 ? 18 : 32}`} stroke={DARK} strokeWidth={4} /> : null))}
      </g>
      <Word x={520} y={340} text={b.label(0)} size={84} color={GOLD} opacity={measure} />
      <g transform={`translate(${lerp(2200, 1430, arrive)} ${FLOOR})`} opacity={arrive}>
        <path d="M-150 0L-120 -240L-30 -190L40 -330L120 -210L170 -250L140 0Z" fill="#8f7fa0" stroke={DARK} strokeWidth={6} />
        <rect x={-60} y={-130} width={50} height={50} fill={GOLD} />
        <rect x={40} y={-170} width={50} height={90} fill={GOLD} />
      </g>
      <Word x={1430} y={360} text={b.label(1)} size={72} opacity={arrive * (1 - dark)} />
      {/* 測れる範囲だけが明るく、新しい家は暗がりになる */}
      <rect x={1090} y={230} width={760} height={525} fill="#050403" opacity={dark * 0.78} />
      <path d="M1090 230V755" stroke={FAINT} strokeWidth={6} strokeDasharray="14 16" opacity={dark} />
      <g transform={`translate(1480 ${FLOOR - 20}) scale(${0.62 * b.pop(2, 0.5)})`} opacity={b.on(2) ? 1 : 0}>
        <Barrel />
        <circle cx={150} cy={-60} r={18 + Math.sin(b.frame * 0.7) * 6} fill="#ffd27a" />
      </g>
      <Word x={1470} y={330} text={b.label(2)} size={84} color={ALERT} opacity={b.at(2, 0.5, 0.4)} />
    </g>
  );
};
