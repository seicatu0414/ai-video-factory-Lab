/** 鳥・原油・日々の記録。生き物に痛みを与える描写はしない。 */
import { ALERT, Actor, Bubble, Coin, DARK, DIM, FAINT, FLOOR, GOLD, Ground, INK, Mark, PANEL, Stroke, Swan, Water, Word, lerp, type Beat } from "./kit";

type Scene = React.FC<{ b: Beat }>;

const Drum: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} stroke={DARK} strokeWidth={5}>
    <path d="M-46 -120Q-60 -60 -46 0H46Q60 -60 46 -120Z" fill="#4f5d66" />
    <ellipse cx={0} cy={-120} rx={46} ry={11} fill="#66757f" />
    <path d="M-52 -84q52 12 104 0M-52 -34q52 12 104 0" fill="none" stroke="#2f2a26" strokeWidth={9} />
  </g>
);

/** pile → full → pay  使われない原油がたまり、満杯になり、お金を添えて引き取ってもらう */
export const OilTank: Scene = ({ b }) => {
  const level = 0.18 + 0.52 * b.at(0, 3.2, 0.2) + 0.3 * b.at(1, 1.1);
  const full = b.at(1, 0.5, 0.8);
  const give = b.at(2, 1.8, 0.3);
  const top = 270;
  const height = FLOOR - top;
  return (
    <g>
      <Ground />
      <rect x={150} y={top} width={520} height={height} rx={26} fill={PANEL} stroke={full > 0.5 ? ALERT : INK} strokeWidth={10} />
      <rect x={162} y={FLOOR - (height - 12) * level} width={496} height={(height - 12) * level - 6} fill="#6b4a28" stroke="#c08a4a" strokeWidth={7} />
      {full > 0.5 && [0, 1, 2].map((i) => <path key={i} d={`M${240 + i * 170} ${top - 8}q-26 44 0 58q26 -14 0 -58Z`} fill="#1b140f" stroke="#8d6440" strokeWidth={4} transform={`translate(0 ${((b.frame + i * 17) % 40) - 20})`} />)}
      {!b.on(1) &&
        [0, 1, 2].map((i) => {
          const t = (b.since(0) * 0.9 + i * 0.33) % 1;
          return <path key={i} d={`M${340 + i * 70} ${lerp(160, FLOOR - (height - 12) * level - 20, t)}q-18 32 0 42q18 -10 0 -42Z`} fill="#1b140f" stroke={INK} strokeWidth={3} />;
        })}
      <Word x={410} y={245} text={b.label(1)} size={96} color={ALERT} opacity={b.at(1, 0.4, 0.8)} />
      <g opacity={b.at(0, 0.5, 0.4) * (1 - b.at(2, 0.4))}>
        <Word x={1120} y={300} text={b.label(0)} size={96} />
        {/* 止まった車 */}
        <g transform={`translate(1120 ${FLOOR - 40})`} stroke={DARK} strokeWidth={7}>
          <path d="M-200 -20V-100H-100L-50 -180H90L140 -100H200V-20Z" fill="#7d6a4a" />
          <path d="M-60 -105L-28 -158H34V-105ZM56 -158H78L112 -105H56Z" fill={INK} />
          <circle cx={-110} cy={0} r={44} fill="#2f2a26" />
          <circle cx={110} cy={0} r={44} fill="#2f2a26" />
        </g>
      </g>
      {/* 売り手が樽とお金を渡す */}
      <g opacity={b.at(2, 0.5)}>
        <Actor x={930} scale={1.35} mood="worry" reach={Math.min(1, give * 3)} />
        <Actor x={1720} scale={1.35} flip mood={give > 0.9 ? "smile" : "calm"} reach={Math.min(1, give * 1.5)} />
        <Drum x={lerp(1090, 1560, give)} y={FLOOR - Math.sin(Math.PI * give) * 70} scale={1.6} />
        {[0, 1, 2].map((i) => {
          const t = b.at(2, 1.2, 0.8 + i * 0.3);
          return <Coin key={i} x={lerp(1060 + i * 20, 1590 + i * 34, t)} y={lerp(540, 575 - i * 8, t) - Math.sin(Math.PI * t) * 190} r={44} />;
        })}
        <Word x={1320} y={275} text={b.label(2)} size={92} color={GOLD} opacity={b.at(2, 0.5, 0.5)} />
      </g>
    </g>
  );
};

/** 餌をついばむ鳥。足元が原点。右の人を向くときは flip する */
const Hen: React.FC<{ x: number; peck: number; surprised?: number; scale?: number }> = ({ x, peck, surprised = 0, scale = 2 }) => (
  <g transform={`translate(${x} ${FLOOR}) scale(${-scale} ${scale})`}>
    <path d="M-52 -80q-52 -66 -70 -14q30 -2 52 36Z" fill="#e7dcc3" stroke={DARK} strokeWidth={3} />
    <path d="M-16 -36V0M24 -36V0M-32 0h30M10 0h30" stroke={GOLD} strokeWidth={7} strokeLinecap="round" />
    <ellipse cx={0} cy={-66} rx={64} ry={46} fill="#e7dcc3" stroke={DARK} strokeWidth={3.5} />
    <path d="M-30 -68q36 40 70 4" stroke={DARK} strokeWidth={3} fill="none" opacity={0.5} />
    <g transform={`rotate(${peck * 70 - surprised * 14} 42 -80)`}>
      <path d="M34 -72Q64 -126 64 -146" stroke="#e7dcc3" strokeWidth={26} fill="none" strokeLinecap="round" />
      <circle cx={70} cy={-154} r={25} fill="#e7dcc3" stroke={DARK} strokeWidth={3.5} />
      <path d="M50 -174q6 -28 18 -8q10 -26 20 -2q10 -8 6 12Z" fill="#b9503a" stroke={DARK} strokeWidth={3} />
      <path d="M90 -158l32 11l-32 9Z" fill={GOLD} stroke={DARK} strokeWidth={3} />
      <circle cx={76} cy={-160} r={4 + surprised * 4} fill={DARK} />
    </g>
  </g>
);

/** feed → change  毎日のえさが、ある日止まる。刃物などは描かない */
export const ChickenDays: Scene = ({ b }) => {
  const stop = b.at(1, 0.8);
  const period = 1.1;
  const t = b.since(0);
  const throwing = b.on(1) ? 0 : (t % period) / period;
  const days = Math.min(12, Math.floor(t / (period * 0.5)));
  const peck = b.on(1) ? 0 : Math.max(0, Math.sin(Math.PI * ((throwing * 2) % 1)));
  return (
    <g>
      <Ground />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${650 + i * 100} 235)`} opacity={i < days ? 1 : 0.14}>
          <rect x={-40} y={-42} width={80} height={84} rx={12} fill={i < days ? "rgba(192,138,74,0.35)" : PANEL} stroke={DIM} strokeWidth={5} />
          {i < days && <path d="M-18 0L-4 16L22 -14" stroke={INK} strokeWidth={10} fill="none" strokeLinecap="round" />}
        </g>
      ))}
      <Actor x={340} scale={1.35} mood={b.on(1) ? "calm" : "smile"} reach={b.on(1) ? 0 : Math.sin(Math.PI * Math.min(1, throwing * 2))} />
      {!b.on(1) &&
        [0, 1, 2, 3].map((i) => {
          const p = Math.max(0, Math.min(1, throwing * 1.5 - i * 0.12));
          return <circle key={i} cx={520 + (520 + i * 36) * p} cy={520 + 225 * p - Math.sin(Math.PI * p) * (190 - i * 18)} r={13} fill={GOLD} />;
        })}
      {!b.on(1) && [1080, 1140, 1210].map((x) => <circle key={x} cx={x} cy={FLOOR - 10} r={13} fill={GOLD} opacity={t > 1 ? 1 : 0} />)}
      <Hen x={1390} peck={peck} surprised={stop} />
      <Word x={890} y={420} text={b.label(0)} size={84} color={GOLD} opacity={b.at(0, 0.5, 0.5) * (1 - stop)} />
      {/* 影が静かに差す */}
      <rect x={0} y={170} width={1920} height={640} fill="#050403" opacity={0.42 * stop} />
      <Word x={890} y={440} text={b.label(1)} size={110} color={ALERT} opacity={b.at(1, 0.6, 0.3)} />
      <Mark x={1570} y={380} text="?" scale={b.pop(1, 0.5)} />
    </g>
  );
};

/** build → expect → gap */
export const BridgeGap: Scene = ({ b }) => {
  const built = b.at(0, 3, 0.2) * 7;
  const expect = b.at(1, 1.4);
  const gap = b.at(2, 0.8);
  const deck = 600;
  const walk = Math.min(1, 0.55 * b.at(0, 3, 0.4) + 0.45 * b.at(1, 2));
  const x = lerp(230, 970, walk);
  return (
    <g>
      <path d={`M80 ${FLOOR + 20}q240 -30 480 0t480 0t480 0t480 0`} stroke={FAINT} strokeWidth={6} fill="none" />
      {Array.from({ length: 7 }, (_, i) => {
        const o = Math.max(0, Math.min(1, built - i));
        return o > 0 ? (
          <g key={i} opacity={o} transform={`translate(0 ${(1 - o) * 90})`}>
            <rect x={150 + i * 130} y={deck} width={122} height={42} rx={8} fill={GOLD} stroke={DARK} strokeWidth={5} />
            <path d={`M${211 + i * 130} ${deck + 42}V686`} stroke="#7a5433" strokeWidth={18} />
          </g>
        ) : null;
      })}
      {Array.from({ length: 5 }, (_, i) => (
        <rect key={i} x={1060 + i * 150} y={deck} width={122} height={42} rx={8} fill="none" stroke={INK} strokeWidth={6} strokeDasharray="16 12" opacity={Math.max(0, Math.min(1, expect * 5 - i)) * (1 - gap)} transform={`translate(0 ${gap * 150})`} />
      ))}
      <Word x={480} y={756} text={b.label(0)} size={76} opacity={b.at(0, 0.5, 0.5)} />
      <Word x={1450} y={500} text={b.label(1)} size={92} color={GOLD} opacity={expect * (1 - gap)} />
      <Word x={1450} y={500} text={b.label(2)} size={110} color={ALERT} opacity={b.at(2, 0.5, 0.3)} />
      <Actor x={x} y={deck} scale={1.15} walking={!b.on(2) && walk < 0.995} seconds={b.since(0)} mood={gap > 0.3 ? "surprise" : "smile"} reach={expect * (1 - gap) * 0.8} />
      <Mark x={x + 210} y={330} text="?" scale={b.pop(2, 0.4)} />
    </g>
  );
};

/** pile → search → blank */
export const LedgerBlank: Scene = ({ b }) => {
  const sheets = 2 + Math.round(b.at(0, 2.6, 0.2) * 7);
  const search = b.at(1, 1.8);
  const blank = b.at(2, 0.8);
  const sheet = (x: number, y: number, marked: boolean, key: number) => (
    <g key={key} transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={360} height={380} rx={14} fill="#d9ccae" stroke={DARK} strokeWidth={6} />
      {marked &&
        [0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3].map((c) => <path key={`${r}${c}`} d={`M${40 + c * 76} ${62 + r * 80}l16 18l30 -34`} stroke="#6a4a2a" strokeWidth={10} fill="none" strokeLinecap="round" />),
        )}
    </g>
  );
  return (
    <g>
      <Ground />
      <Actor x={190} scale={1.3} mood={blank > 0.5 ? "confused" : "smile"} reach={search * 0.6} />
      {Array.from({ length: sheets }, (_, i) => sheet(420 + i * 22, 300 - i * 11, i === sheets - 1, i))}
      <Word x={690} y={715 + 40} text={b.label(0)} size={84} color={GOLD} />
      <g transform={`translate(${lerp(1900, 1300, blank)} 0)`} opacity={blank}>
        <rect x={0} y={260} width={420} height={440} rx={14} fill="rgba(231,220,195,0.05)" stroke={INK} strokeWidth={9} strokeDasharray="28 20" />
        <Word x={210} y={520} text="?" size={170} color={DIM} />
      </g>
      <Word x={1510} y={755} text={b.label(1)} size={84} color={ALERT} opacity={b.at(2, 0.5, 0.5)} />
      <g transform={`translate(${lerp(760, 1420, search) + Math.sin(search * 9) * 40 * (1 - blank)} ${420 + Math.sin(search * 6) * 80})`} opacity={b.at(1, 0.3)}>
        <circle r={100} fill="rgba(192,138,74,0.2)" stroke={GOLD} strokeWidth={18} />
        <path d="M74 74L170 170" stroke={GOLD} strokeWidth={30} strokeLinecap="round" />
      </g>
    </g>
  );
};

const Telescope: React.FC<{ x: number; y: number; lift: number }> = ({ x, y, lift }) => (
  <g transform={`translate(${x} ${y}) rotate(${lerp(40, -8, lift)})`}>
    <rect x={-20} y={-26} width={150} height={52} rx={10} fill="#40505e" stroke={DARK} strokeWidth={6} />
    <rect x={120} y={-36} width={70} height={72} rx={10} fill={GOLD} stroke={DARK} strokeWidth={6} />
  </g>
);

/** call_black → foresaw → turn_white  同じ鳥の色が、見ていた人には白くなる */
export const SwanTaleb: Scene = ({ b }) => {
  const t = b.frame / b.fps;
  const turn = b.at(2, 1.1);
  const look = b.at(1, 0.7);
  return (
    <g>
      <Water t={t} from={640} to={1280} y={660} />
      <Ground />
      <g transform={`translate(960 ${668 + Math.sin(t * 1.5) * 6})`}>
        <Swan tone={turn} scale={2.5} />
      </g>
      {[150, 330].map((x, i) => (
        <Actor key={x} x={x} scale={1.05} mood={b.on(0) ? "surprise" : "calm"} raise={i ? 0 : b.at(0, 0.5, 0.2)} reach={i ? b.at(0, 0.5, 0.3) : 0} />
      ))}
      <Word x={300} y={290} text={b.label(0)} size={76} />
      <Bubble x={480} y={400} text="黒!" scale={b.pop(0, 0.4) * (1 - 0.4 * turn)} tail="left" color={DIM} size={72} />
      <Actor x={1660} scale={1.3} flip mood={turn > 0.5 ? "smile" : "calm"} reach={look} shirt="#7a5433" />
      <g transform="translate(1560 530) scale(-1 1)" opacity={look}>
        <Telescope x={0} y={0} lift={look} />
      </g>
      <Stroke d="M1340 520L1120 440" progress={look} color={GOLD} width={7} dashed />
      <Word x={1660} y={290} text={b.label(1)} size={84} color={GOLD} opacity={b.at(1, 0.4)} />
      <Bubble x={1360} y={300} text="白" scale={b.pop(2, 0.5)} tail="right" color={INK} size={90} />
    </g>
  );
};

/** impact → seen_white → society */
export const SwanSociety: Scene = ({ b }) => {
  const t = b.frame / b.fps;
  const impact = b.at(0, 1.2, 0.2);
  const white = b.at(1, 1);
  const society = b.at(2, 1);
  return (
    <g>
      <Water t={t} from={140} to={860} y={640} />
      <Water t={t} from={1060} to={1780} y={640} />
      <path d="M960 220V470" stroke={FAINT} strokeWidth={6} strokeDasharray="12 16" />
      {[500, 1420].map((x, i) => (
        <g key={x} transform={`translate(${x} ${648 + Math.sin(t * 1.5 + i) * 5})`} opacity={impact}>
          <path d={`M-290 10q90 ${-150 * impact} 170 -20`} stroke={ALERT} strokeWidth={14} fill="none" strokeLinecap="round" opacity={1 - 0.5 * society} />
          <Swan tone={i === 0 ? white : 0} scale={1.9} />
        </g>
      ))}
      <Word x={500} y={290} text={b.label(0)} size={76} opacity={b.at(1, 0.5)} />
      <Word x={1420} y={290} text={b.label(1)} size={76} opacity={b.at(1, 0.5, 0.4)} />
      <g opacity={white}>
        <Actor x={150} y={640} scale={0.9} mood="calm" reach={1} />
        <Telescope x={240} y={490} lift={1} />
      </g>
      <Actor x={1780} y={640} scale={0.9} flip mood={b.at(1, 0.1, 0.4) > 0 ? "surprise" : "calm"} raise={b.at(1, 0.5, 0.4)} />
      {[780, 900, 1020, 1140].map((x, i) => (
        <Actor key={x} x={x} y={FLOOR + 20} scale={0.7} mood="confused" flip={i > 1} opacity={b.at(2, 0.4, i * 0.15)} />
      ))}
      <Word x={960} y={480} text={b.label(2)} size={90} color={GOLD} opacity={b.at(2, 0.5, 0.5)} />
    </g>
  );
};

/** scale → swiss → virus → oil  三つの例を、黒から白の帯に置く */
export const SwanScale: Scene = ({ b }) => {
  const t = b.frame / b.fps;
  const grow = b.at(0, 0.9, 0.2);
  const birds = [
    { i: 1, x: 420, tone: 0, label: b.label(0) },
    { i: 2, x: 1500, tone: 1, label: b.label(1) },
    { i: 3, x: 960, tone: 0.55 * b.at(3, 1.4, 0.4), label: b.label(2) },
  ];
  return (
    <g>
      <defs>
        <linearGradient id="swan-scale">
          <stop offset="0" stopColor="#050403" />
          <stop offset="1" stopColor="#eee6d3" />
        </linearGradient>
      </defs>
      <rect x={220} y={600} width={1480 * grow} height={56} rx={28} fill="url(#swan-scale)" stroke={DIM} strokeWidth={5} />
      <Word x={170} y={740} text="黒" size={80} color={DIM} anchor="start" opacity={grow} />
      <Word x={1750} y={740} text="白" size={80} color={INK} anchor="end" opacity={grow} />
      {birds.map((bird) => {
        const land = b.at(bird.i, 0.8);
        const y = lerp(180, 560, land) + Math.sin(t * 1.5 + bird.i) * 4;
        return (
          <g key={bird.i} opacity={land}>
            <g transform={`translate(${bird.x} ${y})`}>
              <Swan tone={bird.tone} scale={2} />
            </g>
            <Word x={bird.x} y={740} text={bird.label} size={80} color={GOLD} />
          </g>
        );
      })}
      <Mark x={1120} y={300} text="?" scale={b.pop(3, 1.3)} color={GOLD} />
    </g>
  );
};

const Ship: React.FC = () => (
  <g stroke={DARK} strokeWidth={6}>
    <path d="M-190 -70H190L130 0H-120Z" fill="#7a5433" />
    <path d="M0 -70V-420" stroke={INK} strokeWidth={10} />
    <path d="M12 -400Q150 -300 12 -170Z" fill="#e7dcc3" />
    <path d="M-12 -370Q-130 -280 -12 -170Z" fill="#cbbd9c" />
    <path d="M0 -420l60 18l-60 18Z" fill={GOLD} />
  </g>
);

/** live → ship → surprise  鳥は前からいて、変わるのは見る側 */
export const ShoreSwan: Scene = ({ b }) => {
  const t = b.frame / b.fps;
  const sail = b.at(1, 3.2);
  const surprise = b.pop(2);
  return (
    <g>
      <path d="M0 560Q200 480 420 540T860 520V620H0Z" fill="rgba(110,130,90,0.22)" />
      <Water t={t * 0.7} from={80} to={1860} y={650} />
      {[
        { x: 380, y: 668, s: 2.2, p: 0 },
        { x: 700, y: 704, s: 1.6, p: 2 },
        { x: 190, y: 720, s: 1.2, p: 4 },
      ].map((bird, i) => (
        <g key={i} transform={`translate(${bird.x + Math.sin(t * 0.35 + bird.p) * 46} ${bird.y + Math.sin(t * 1.2 + bird.p) * 5})`}>
          <Swan tone={0} scale={bird.s} />
        </g>
      ))}
      <Word x={450} y={330} text={b.label(0)} size={84} color={GOLD} opacity={b.at(0, 0.8, 0.5)} />
      <g transform={`translate(${lerp(2250, 1470, sail)} ${660 + Math.sin(t * 1.1) * 7}) rotate(${Math.sin(t * 0.8) * 2})`}>
        <Ship />
        {[-110, 70].map((x, i) => (
          <Actor key={x} x={x} y={-70} scale={0.55} flip mood={surprise > 0.2 ? "surprise" : "calm"} raise={Math.min(1, surprise) * (i ? 0.4 : 1)} />
        ))}
      </g>
      <Word x={1100} y={420} text={b.label(1)} size={84} opacity={b.at(2, 0.5)} />
      <Mark x={1100} y={330} text="!" scale={surprise} color={GOLD} />
    </g>
  );
};
