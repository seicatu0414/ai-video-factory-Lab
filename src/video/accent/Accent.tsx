/**
 * 余白で動く小さな絵。300x300 の座標に、コードで描くオリジナル素材。
 * 図の要素が現れる間は動きを遅くして薄くし、主役の情報を優先する。
 */
import { useVideoConfig } from "remotion";
import type { AccentId } from "../../shared/accent";
import { Person } from "../metaphor/parts";
import { colors, serif } from "../theme";

const ink = colors.ink;
const dim = colors.inkDim;
const gold = colors.accent;
const dark = "#1b1613";
const wave = Math.PI * 2;

/** t 秒の周期 period 内の位置(0〜1) */
const cycle = (t: number, period: number, offset = 0) => (((t / period + offset) % 1) + 1) % 1;
const smooth = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

const Water: React.FC<{ t: number; y?: number }> = ({ t, y = 232 }) => (
  <g stroke={dim} strokeWidth={4} fill="none" strokeLinecap="round">
    {[0, 1, 2].map((i) => {
      const shift = Math.sin(t * 1.1 + i * 2) * 14;
      return <path key={i} d={`M${30 + i * 18 + shift} ${y + i * 18}q26 -10 52 0t52 0t52 0t52 0`} opacity={0.85 - i * 0.22} />;
    })}
  </g>
);

const Bird: React.FC<{ t: number; comb?: boolean; fan?: boolean }> = ({ t, comb, fan }) => {
  // ときどき首を下げてついばむ
  const p = cycle(t, 2.6);
  const peck = p < 0.4 ? Math.sin(Math.PI * (p / 0.4)) : 0;
  return (
    <g>
      <path d="M30 262H270" stroke={dim} strokeWidth={4} />
      {[206, 226, 244].map((x, i) => (
        <circle key={x} cx={x} cy={256} r={5} fill={gold} opacity={p > 0.3 + i * 0.12 && i === 0 ? 0.25 : 1} />
      ))}
      {fan &&
        [-62, -38, -14, 10, 34].map((a, i) => (
          <path key={a} d="M0 0Q-26 -66 0 -104Q26 -66 0 0Z" transform={`translate(104 196) rotate(${a - 14 + Math.sin(t * 1.7 + i) * 3})`} fill={i % 2 ? "#7a5433" : "#94693c"} stroke={dark} strokeWidth={4} />
        ))}
      {!fan && <path d="M92 190q-44 -52 -52 -6q22 -6 40 26Z" fill="#e7dcc3" stroke={dark} strokeWidth={4} />}
      <path d="M120 232V260M160 232V260M108 260h22M148 260h22" stroke={gold} strokeWidth={7} strokeLinecap="round" />
      <ellipse cx={134} cy={202} rx={fan ? 62 : 54} ry={fan ? 46 : 40} fill={fan ? "#5c4029" : "#e7dcc3"} stroke={dark} strokeWidth={4} />
      <path d="M108 200q30 34 62 4" stroke={dark} strokeWidth={4} fill="none" opacity={0.5} />
      <g transform={`rotate(${peck * 68} 172 190)`}>
        <path d="M166 196Q190 150 192 128" stroke={fan ? "#8d6440" : "#e7dcc3"} strokeWidth={24} fill="none" strokeLinecap="round" />
        <circle cx={196} cy={122} r={22} fill={fan ? "#a9784c" : "#e7dcc3"} stroke={dark} strokeWidth={4} />
        <path d="M214 118l28 10l-28 8Z" fill={gold} stroke={dark} strokeWidth={3} />
        {(comb || fan) && <path d={fan ? "M212 134q8 22 -6 30q-8 -14 -2 -30Z" : "M180 104q6 -24 16 -6q10 -22 18 -2q8 -6 6 10Z"} fill="#b9503a" stroke={dark} strokeWidth={3} />}
        <circle cx={202} cy={117} r={4} fill={dark} />
      </g>
    </g>
  );
};

const Swan: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <g transform={`translate(${Math.sin(t * 0.55) * 14} ${Math.sin(t * 1.5) * 4})`}>
      <path d="M70 214Q60 160 118 168Q150 134 188 168Q218 184 206 214Q150 244 70 214Z" fill="#0c0a09" stroke={ink} strokeWidth={4} />
      <path d="M108 186q34 -30 74 6" stroke={dim} strokeWidth={4} fill="none" />
      <g transform={`rotate(${Math.sin(t * 0.9) * 4} 196 190)`}>
        <path d="M194 194C244 168 190 124 214 98C224 86 244 90 244 106" stroke="#0c0a09" strokeWidth={20} fill="none" strokeLinecap="round" />
        <path d="M194 194C244 168 190 124 214 98C224 86 244 90 244 106" stroke={ink} strokeWidth={2.5} fill="none" strokeDasharray="2 7" opacity={0.7} />
        <path d="M238 104l30 14l-30 6Z" fill="#c4503a" stroke={dark} strokeWidth={3} />
        <circle cx={232} cy={100} r={3.5} fill={ink} />
      </g>
    </g>
    <Water t={t} />
  </g>
);

const Ship: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <g transform={`translate(0 ${Math.sin(t * 1.4) * 5}) rotate(${Math.sin(t * 0.9) * 4} 150 220)`}>
      <path d="M62 184H238L206 228H96Z" fill="#7a5433" stroke={dark} strokeWidth={5} />
      <path d="M150 184V60" stroke={ink} strokeWidth={6} />
      <path d={`M156 70Q${222 + Math.sin(t * 2) * 8} 108 156 166Z`} fill="#e7dcc3" stroke={dark} strokeWidth={4} />
      <path d={`M144 88Q${92 + Math.sin(t * 2 + 1) * 7} 124 144 166Z`} fill="#cbbd9c" stroke={dark} strokeWidth={4} />
      <path d="M150 60l30 8l-30 8Z" fill={gold} />
    </g>
    <Water t={t} y={230} />
  </g>
);

const Book: React.FC<{ t: number }> = ({ t }) => {
  const p = cycle(t, 3.2);
  const turn = smooth((p - 0.55) / 0.4);
  const x = 150 + 100 * Math.cos(Math.PI * turn);
  const lift = Math.sin(Math.PI * turn) * 46;
  return (
    <g stroke={dark} strokeWidth={4}>
      <path d="M38 108Q94 86 150 112Q206 86 262 108V232Q206 210 150 236Q94 210 38 232Z" fill="#e7dcc3" />
      <path d="M150 112V236" />
      <g stroke="#8c7c60" strokeWidth={4} fill="none">
        {[134, 158, 182].map((y) => (
          <path key={y} d={`M60 ${y}q34 -10 68 4M172 ${y + 4}q34 -14 68 -4`} />
        ))}
      </g>
      {turn > 0 && turn < 1 && <path d={`M150 112Q${(150 + x) / 2} ${96 - lift} ${x} ${108 - lift * 0.6}V${232 - lift * 0.6}Q${(150 + x) / 2} ${214 - lift} 150 236Z`} fill="#f6efe0" />}
    </g>
  );
};

const Bills: React.FC<{ t: number }> = ({ t }) => (
  <g>
    {[0, 1, 2, 3].map((i) => {
      const p = cycle(t, 5 + i * 0.7, i * 0.27);
      const x = 52 + i * 62 + Math.sin(t * 1.3 + i * 2.1) * 22;
      const y = -20 + p * 330;
      const flip = Math.cos(t * 2 + i);
      return (
        <g key={i} transform={`translate(${x} ${y}) rotate(${Math.sin(t * 1.6 + i) * 24}) scale(1 ${0.35 + Math.abs(flip) * 0.65})`} opacity={Math.min(1, Math.min(p, 1 - p) * 6)}>
          <rect x={-38} y={-22} width={76} height={44} rx={4} fill="#8fa07a" stroke={dark} strokeWidth={3} />
          <circle r={13} fill="none" stroke={dark} strokeWidth={2.5} />
          <text y={9} textAnchor="middle" fontFamily={serif} fontSize={24} fontWeight={700} fill={dark}>
            $
          </text>
        </g>
      );
    })}
    <path d="M30 280H270" stroke={dim} strokeWidth={4} />
  </g>
);

const Coins: React.FC<{ t: number }> = ({ t }) => {
  const period = 1.1;
  const count = Math.floor(t / period) % 7;
  const p = cycle(t, period);
  const base = 250;
  const target = base - count * 22;
  return (
    <g stroke={dark} strokeWidth={3}>
      <path d="M40 266H260" stroke={dim} strokeWidth={4} />
      {Array.from({ length: count }, (_, i) => (
        <ellipse key={i} cx={150 + (i % 2 ? 5 : -4)} cy={base - i * 22} rx={56} ry={15} fill={gold} />
      ))}
      <ellipse cx={150} cy={40 + (target - 40) * Math.min(1, p * 1.6) ** 2} rx={56} ry={15} fill="#e0ac66" />
    </g>
  );
};

const Domino: React.FC<{ t: number }> = ({ t }) => {
  const p = cycle(t, 6);
  return (
    <g>
      <path d="M20 250H280" stroke={dim} strokeWidth={4} />
      {[0, 1, 2, 3, 4].map((i) => {
        const fall = smooth((p - 0.12 - i * 0.12) / 0.14) * (1 - smooth((p - 0.9) / 0.1));
        const angle = fall * (i === 4 ? 90 : 56);
        const x = 44 + i * 50;
        return <rect key={i} x={x} y={150} width={22} height={100} rx={3} fill={fall > 0.1 ? "#d0705a" : "#e7dcc3"} stroke={dark} strokeWidth={4} transform={`rotate(${angle} ${x + 22} 250)`} />;
      })}
    </g>
  );
};

const House: React.FC<{ t: number }> = ({ t }) => {
  const rise = Math.sin(t * 1.2) * 18;
  return (
    <g stroke={dark} strokeWidth={5}>
      <path d="M30 262H270" stroke={dim} strokeWidth={4} />
      <path d="M70 262V166H190V262Z" fill="#e7dcc3" />
      <path d="M52 174L130 102L208 174Z" fill="#9d4a35" />
      <rect x={112} y={206} width={36} height={56} fill="#7a5433" />
      <rect x={84} y={186} width={22} height={22} fill={gold} opacity={0.5 + 0.5 * Math.abs(Math.sin(t * 0.8))} />
      <g transform={`translate(240 ${128 - rise})`}>
        <path d="M0 -42L28 -6H12V34H-12V-6H-28Z" fill={gold} />
      </g>
    </g>
  );
};

const OilDrum: React.FC<{ t: number }> = ({ t }) => {
  const p = cycle(t, 1.8);
  return (
    <g stroke={dark} strokeWidth={5}>
      <path d="M30 262H270" stroke={dim} strokeWidth={4} />
      <path d="M70 100Q56 180 70 258H170Q184 180 170 100Z" fill="#4f5d66" />
      <ellipse cx={120} cy={100} rx={50} ry={12} fill="#66757f" />
      <path d="M64 150q56 14 112 0M64 214q56 14 112 0" fill="none" stroke="#2f2a26" strokeWidth={9} />
      <path d="M170 122h42v16" fill="none" stroke={dim} strokeWidth={8} />
      <path d="M212 146q-12 18 0 24q12 -6 0 -24Z" fill="#0c0a09" stroke={dim} strokeWidth={2} transform={`translate(0 ${p * p * 78})`} opacity={p < 0.92 ? 1 : 0} />
      <ellipse cx={212} cy={260} rx={18 + 16 * smooth(p)} ry={7} fill="#0c0a09" stroke={dim} strokeWidth={2} />
    </g>
  );
};

const Umbrella: React.FC<{ t: number }> = ({ t }) => (
  <g>
    {Array.from({ length: 9 }, (_, i) => {
      const p = cycle(t, 1.5, (i * 0.37) % 1);
      const x = 20 + i * 32;
      const covered = x > 64 && x < 236;
      const y = p * (covered ? 76 : 270);
      return <path key={i} d={`M${x} ${y}l-6 18`} stroke="#8fa6b8" strokeWidth={5} strokeLinecap="round" />;
    })}
    <g transform="translate(126 280) scale(0.44)">
      <Person calm />
    </g>
    <g transform={`rotate(${Math.sin(t * 1.1) * 3} 160 200)`}>
      <path d="M160 108V214" stroke={ink} strokeWidth={6} strokeLinecap="round" />
      <path d="M60 114Q160 10 260 114Q235 96 210 114Q185 96 160 114Q135 96 110 114Q85 96 60 114Z" fill={gold} stroke={dark} strokeWidth={5} />
    </g>
    <path d="M30 282H270" stroke={dim} strokeWidth={4} />
  </g>
);

const Magnifier: React.FC<{ t: number }> = ({ t }) => {
  const x = 140 + Math.sin(t * 1.1) * 62;
  const y = 146 + Math.sin(t * 2.2) * 24;
  return (
    <g>
      <rect x={48} y={52} width={188} height={210} rx={8} fill="rgba(231,220,195,0.08)" stroke={dim} strokeWidth={4} />
      {[90, 118, 146, 174, 202, 230].map((l, i) => (
        <path key={l} d={`M72 ${l}H${i % 2 ? 188 : 212}`} stroke={dim} strokeWidth={5} strokeLinecap="round" />
      ))}
      <g transform={`translate(${x} ${y})`}>
        <circle r={46} fill="rgba(192,138,74,0.22)" stroke={gold} strokeWidth={9} />
        <path d="M33 33L76 76" stroke={gold} strokeWidth={14} strokeLinecap="round" />
      </g>
    </g>
  );
};

const Talk: React.FC<{ t: number }> = ({ t }) => (
  <g>
    {[0, 1].map((i) => {
      const p = cycle(t, 3.6, i * 0.5);
      const show = smooth(p / 0.12) * (1 - smooth((p - 0.72) / 0.18));
      const left = i === 0;
      return (
        <g key={i} transform={`translate(${left ? 108 : 192} ${left ? 104 : 196}) scale(${0.85 + 0.15 * show})`} opacity={0.25 + 0.75 * show}>
          <path d={`M-80 -46H80Q92 -46 92 -34V26Q92 38 80 38H${left ? -30 : 66}L${left ? -62 : 62} 66L${left ? -56 : 30} 38H-80Q-92 38 -92 26V-34Q-92 -46 -80 -46Z`} fill="rgba(231,220,195,0.1)" stroke={left ? ink : gold} strokeWidth={5} />
          {[-36, 0, 36].map((x, k) => (
            <circle key={x} cx={x} cy={-4} r={9} fill={left ? ink : gold} opacity={cycle(t, 1.2, -k * 0.18) < 0.5 ? 1 : 0.35} />
          ))}
        </g>
      );
    })}
  </g>
);

const Hourglass: React.FC<{ t: number }> = ({ t }) => {
  const period = 8;
  const p = cycle(t, period);
  const flow = Math.min(1, p / 0.86);
  const flip = smooth((p - 0.86) / 0.14) * 180;
  return (
    <g transform={`rotate(${flip} 150 156)`}>
      <path d="M86 56H214M86 256H214" stroke={gold} strokeWidth={12} strokeLinecap="round" />
      <path d="M96 62C96 120 144 136 144 156C144 176 96 192 96 250M204 62C204 120 156 136 156 156C156 176 204 192 204 250" fill="none" stroke={ink} strokeWidth={5} />
      <path d={`M${110 + 28 * flow} ${88 + 56 * flow}H${190 - 28 * flow}L150 152Z`} fill={gold} opacity={flow < 0.98 ? 0.9 : 0} />
      {flow < 0.98 && <path d="M150 154V244" stroke={gold} strokeWidth={4} strokeDasharray="6 8" strokeDashoffset={-t * 60} />}
      <path d={`M108 248Q150 ${248 - 74 * flow} 192 248Z`} fill={gold} opacity={0.9} />
    </g>
  );
};

const Thinker: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <g transform={`translate(112 282) rotate(${Math.sin(t * 0.8) * 2.5}) scale(0.56)`}>
      <Person reach={0.12 + 0.06 * Math.sin(t * 1.3)} />
    </g>
    {[0, 1, 2].map((i) => {
      const on = smooth((cycle(t, 4) - i * 0.18) / 0.12) * (1 - smooth((cycle(t, 4) - 0.85) / 0.12));
      return <circle key={i} cx={178 + i * 18} cy={116 - i * 20} r={5 + i * 3} fill={ink} opacity={on} />;
    })}
    <g transform={`translate(238 52) scale(${0.92 + 0.08 * Math.sin(t * 2.2)})`}>
      <circle r={38} fill="rgba(231,220,195,0.1)" stroke={gold} strokeWidth={5} />
      <text y={17} textAnchor="middle" fontFamily={serif} fontSize={50} fontWeight={700} fill={ink}>
        ?
      </text>
    </g>
    <path d="M30 284H270" stroke={dim} strokeWidth={4} />
  </g>
);

const Moon: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <g transform={`translate(0 ${Math.sin(t * 0.6) * 5})`}>
      <path d="M176 60A92 92 0 1 0 214 214A74 74 0 0 1 176 60Z" fill="#e0c48a" stroke={dark} strokeWidth={4} />
    </g>
    {[[238, 78], [262, 150], [60, 62], [44, 232], [240, 252]].map(([x, y], i) => {
      const s = 0.55 + 0.45 * Math.abs(Math.sin(t * 1.1 + i * 1.7));
      return <path key={i} d="M0 -16L4 -4L16 0L4 4L0 16L-4 4L-16 0L-4 -4Z" transform={`translate(${x} ${y}) scale(${s})`} fill={ink} opacity={s} />;
    })}
  </g>
);

const BODIES: Record<AccentId, React.FC<{ t: number }>> = {
  swan: Swan,
  turkey: ({ t }) => <Bird t={t} fan />,
  chicken: ({ t }) => <Bird t={t} comb />,
  ship: Ship,
  book: Book,
  bills: Bills,
  coins: Coins,
  domino: Domino,
  house: House,
  oildrum: OilDrum,
  umbrella: Umbrella,
  magnifier: Magnifier,
  talk: Talk,
  hourglass: Hourglass,
  thinker: Thinker,
  moon: Moon,
};

/** cue の前後で 0(静か)〜1(通常)になる係数 */
export function quietness(frame: number, cues: number[]): number {
  let level = 1;
  for (const cue of cues) {
    const into = smooth((frame - (cue - 10)) / 8);
    const out = smooth((frame - (cue + 34)) / 14);
    level = Math.min(level, 1 - into * (1 - out));
  }
  return level;
}

/** 情報が出る間は時間の進みを遅くする */
export function accentTime(frame: number, cues: number[], fps: number): number {
  if (frame <= 0) return frame / fps;
  let sum = 0;
  for (let f = 0; f < frame; f++) sum += 0.15 + 0.85 * quietness(f, cues);
  return sum / fps;
}

/** 出来事が起きてから、動きが一段落するまでの秒数 */
export const ACTION_SEC: Record<AccentId, number> = {
  swan: 6,
  turkey: 2.4,
  chicken: 2.4,
  ship: 6,
  book: 3.1,
  bills: 3.4,
  coins: 5.6,
  domino: 4.6,
  house: 1.35,
  oildrum: 1.6,
  umbrella: 5,
  magnifier: 4.2,
  talk: 2.4,
  hourglass: 6.4,
  thinker: 3,
  moon: 6,
};

/** 登場(静止)→出来事(一度だけ動く)→余韻(止まる)の時刻。単位は秒 */
export function eventTime(frame: number, at: number, fps: number, length: number): number {
  const since = (frame - at) / fps;
  // 起きる前は、わずかに息づくだけにする
  if (since <= 0) return Math.max(0, frame / fps) * 0.02;
  const lead = Math.max(0, at / fps) * 0.02;
  // 終わりに向けて、なめらかに止まる
  return lead + (since < length * 0.75 ? since : length * 0.75 + length * 0.25 * (1 - Math.exp(-(since - length * 0.75) / (length * 0.25))));
}

export const Accent: React.FC<{ id: AccentId; frame: number; cues: number[]; at?: number }> = ({ id, frame, cues, at }) => {
  const { width, height, fps } = useVideoConfig();
  const portrait = height > width;
  // 画面の切り替わり直後も、主役の見出しや図が出るまで控えめにする
  const watch = [8, ...cues];
  const calm = quietness(frame, watch);
  const Body = BODIES[id];
  const box = portrait
    ? { left: width * 0.5 - 190, top: height * 0.488, width: 380, height: height * 0.162 }
    : { left: width * 0.79, top: height * 0.38, width: width * 0.195, height: height * 0.37 };
  const trigger = at ?? Math.max(...watch);
  const hit = Math.max(0, frame - trigger) / fps;
  const emphasis = frame >= trigger ? Math.exp(-hit * 2.6) * Math.sin(Math.min(Math.PI, hit * 7)) : 0;
  const opacity = frame < trigger ? 0.42 : 0.62 + 0.38 * Math.max(calm * 0.5, Math.exp(-hit));
  return (
    <svg viewBox="0 0 300 300" style={{ position: "absolute", ...box, opacity, overflow: "hidden", transform: `scale(${1 + 0.16 * emphasis})` }}>
      <Body t={eventTime(frame, trigger, fps, ACTION_SEC[id])} />
    </svg>
  );
};
