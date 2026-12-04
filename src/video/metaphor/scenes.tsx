/**
 * 比喩ミニアニメの場面。1920x1080 の座標で、字幕より上(y < 810)に描く。
 * cues は actions と同じ順の、動作が始まるフレーム。
 */
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import type { MetaphorScene } from "../../domain/beats";
import { colors, sans, serif } from "../theme";
import { Barrel, Person } from "./parts";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const METAPHOR_NOTE = "比喩の表現です(実際の出来事の再現ではありません)";
const floor = 740;

interface SceneProps {
  frame: number;
  cues: number[];
  tag?: string;
}

/** walk_in → arrive → sit_on_barrel → wobble_and_reveal_fuse */
const BarrelSit: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [walk, arrive, sit, reveal] = cues;
  const barrelX = 1100;
  const stopX = barrelX - 270;
  const walkX = interpolate(frame, [walk, Math.max(walk + 1, arrive)], [-160, stopX], clamp);
  const walking = frame > walk && frame < arrive;
  const phase = walking ? ((frame - walk) / fps) * Math.PI * 3.2 : 0;
  // ひょいと跳んで樽に座る
  const hop = spring({ frame: frame - sit, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 0.8) });
  const x = walkX + (barrelX - stopX) * hop;
  const seatY = floor - 222 + 80;
  const y = floor + (seatY - floor) * hop - Math.sin(Math.PI * hop) * 80 - (walking ? Math.abs(Math.sin(phase)) * 10 : 0);
  const since = Math.max(0, frame - reveal) / fps;
  const wobble = frame >= reveal ? Math.sin(since * 11) * 3.2 * Math.exp(-since * 1.1) : 0;
  const fuse = interpolate(frame, [reveal, reveal + fps], [0, 1], clamp);
  const spark = fuse >= 1 ? 1 + Math.sin(frame * 0.9) * 0.18 : 0;
  return (
    <g transform={`rotate(${wobble} ${barrelX} ${floor})`}>
      <g transform={`translate(${barrelX} ${floor})`}>
        <Barrel />
      </g>
      {/* 導火線は「潜んでいる危険」。爆発は描かない */}
      <path d={`M${barrelX + 120} ${floor - 100}C${barrelX + 230} ${floor - 110} ${barrelX + 180} ${floor - 10} ${barrelX + 340} ${floor - 18}`} stroke="#b9a987" strokeWidth={9} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - fuse} opacity={fuse > 0 ? 1 : 0} />
      {spark > 0 && (
        <g transform={`translate(${barrelX + 340} ${floor - 18}) scale(${spark})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M0 -14V-34" stroke="#f0a24a" strokeWidth={6} strokeLinecap="round" transform={`rotate(${i * 45})`} />
          ))}
          <circle r={11} fill="#ffd27a" />
        </g>
      )}
      {frame >= walk && (
        <g transform={`translate(${x} ${y})`}>
          <Person walk={phase} seated={hop} calm={hop > 0.95} />
        </g>
      )}
    </g>
  );
};

/**
 * walk_in → release → bounce(着地の瞬間)
 * 模式化した球が高所から落ち、一度だけ跳ねて止まる。生き物は落とさない。
 */
const DropBounce: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, release] = cues;
  // 手を離してから着地までは、短すぎず長すぎない時間にする
  const impact = Math.max(release + Math.round(fps * 0.5), cues[2]);
  const ledgeTop = 410;
  const scale = 0.78;
  const personX = interpolate(frame, [enter, Math.max(enter + 1, Math.min(release - 8, enter + fps * 1.6))], [285, 390], clamp);
  const walking = frame >= enter && personX < 389.5;
  const phase = walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0;
  const reach = interpolate(frame, [release - fps * 0.6, release - 4], [0, 1], clamp);
  const r = 40;
  // 球は手の位置に合わせる(下ろした腕から、前に伸ばした腕へ)
  const hand = { x: personX + scale * (78 + 54 * reach), y: ledgeTop - scale * (104 + 72 * reach) };
  const ground = floor - r;
  const start = { x: 390 + scale * 132, y: ledgeTop - scale * 176 };
  const land = { x: 800, y: ground };
  const rest = { x: 1330, y: ground };
  const apex = 190;
  const bounceFrames = Math.round(fps * 1.3);

  const position = (f: number) => {
    if (f < release) return { x: hand.x, y: hand.y };
    if (f < impact) {
      const t = (f - release) / (impact - release);
      return { x: start.x + (land.x - start.x) * t, y: start.y + (land.y - start.y) * t * t };
    }
    const t = Math.min(1, (f - impact) / bounceFrames);
    // 一度だけの跳ね返り。着地した後は跳ねずに止まる
    return { x: land.x + (rest.x - land.x) * t, y: ground - apex * 4 * t * (1 - t) };
  };
  const ball = position(frame);
  const squash = frame >= impact && frame < impact + 6 ? 1 - 0.28 * (1 - (frame - impact) / 6) : 1;
  const trail: string[] = [];
  for (let f = release; f <= Math.min(frame, impact + bounceFrames); f += 1) {
    const p = position(f);
    trail.push(`${trail.length ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  }
  const marked = interpolate(frame, [impact + bounceFrames / 2 - 4, impact + bounceFrames / 2 + 8], [0, 1], clamp);
  return (
    <g>
      <path d={`M230 ${floor}V${ledgeTop}H460V${floor}`} fill="rgba(231,220,195,0.07)" stroke={colors.inkDim} strokeWidth={5} />
      {frame >= enter && (
        <g transform={`translate(${personX} ${ledgeTop}) scale(${scale})`}>
          <Person walk={phase} reach={reach} />
        </g>
      )}
      {/* 落ちた道筋が、値動きの形になる */}
      {trail.length > 1 && <path d={trail.join("")} fill="none" stroke={colors.accent} strokeWidth={5} strokeDasharray="14 12" />}
      {/* 元の高さと比べて、跳ね返りが小さいことを示す */}
      <path d={`M${start.x} ${start.y}H1560`} stroke={colors.inkFaint} strokeWidth={3} strokeDasharray="6 12" opacity={marked} />
      <text x={1560} y={start.y - 18} textAnchor="end" fontFamily={serif} fontSize={36} fill={colors.inkDim} opacity={marked}>
        元の高さ
      </text>
      <text x={(land.x + rest.x) / 2} y={ground - apex - r - 26} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={44} fill="#d0705a" opacity={marked}>
        跳ね返り
      </text>
      {frame >= enter && (
        <g transform={`translate(${ball.x} ${ball.y + r * (1 - squash)}) scale(${2 - squash} ${squash})`}>
          <circle r={r} fill="#b06a4c" stroke="#1b1613" strokeWidth={5} />
          <path d={`M${-r * 0.7} -8Q0 ${r * 0.35} ${r * 0.7} -8`} fill="none" stroke="#1b1613" strokeWidth={3} opacity={0.6} />
        </g>
      )}
    </g>
  );
};

/**
 * walk_in → time_passes → stick_tag
 * 値動きの図に、時間がたって結末が見えてから名札を貼る。
 */
const NameTag: React.FC<SceneProps> = ({ frame, cues, tag: label = "跳ね返り" }) => {
  const { fps } = useVideoConfig();
  const [enter, passes, stick] = cues;
  const personX = interpolate(frame, [enter, enter + fps * 1.6], [200, 900], clamp);
  const walking = frame > enter && personX < 899.5;
  const reach = interpolate(frame, [stick - fps * 0.5, stick], [0, 1], clamp);
  const placed = spring({ frame: frame - stick, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 0.7) });
  const known = interpolate(frame, [enter + 4, enter + fps], [0, 1], clamp);
  const later = interpolate(frame, [passes, passes + fps * 1.6], [0, 1], clamp);
  const board = { x: 940, y: 250, w: 820, h: 440 };
  const hand = { x: personX + 0.9 * 132, y: floor - 0.9 * 176 };
  // 名札は手元から、先に起きた戻りの位置へ
  const target = { x: 1310, y: 420 };
  const tag = { x: hand.x + 40 + (target.x - hand.x - 40) * placed, y: hand.y + (target.y - hand.y) * placed - Math.sin(Math.PI * placed) * 70 };
  return (
    <g>
      <rect x={board.x} y={board.y} width={board.w} height={board.h} fill="rgba(231,220,195,0.06)" stroke={colors.inkDim} strokeWidth={5} />
      <path d="M1070 330L1160 460L1230 580L1310 500" fill="none" stroke={colors.ink} strokeWidth={9} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - known} />
      <path d="M1310 500L1430 560L1560 610L1710 655" fill="none" stroke="#d0705a" strokeWidth={9} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - later} opacity={later > 0 ? 1 : 0} />
      {/* 時間の経過を示す時計 */}
      <g transform="translate(1670 330)" opacity={interpolate(frame, [passes - 8, passes], [0, 1], clamp)}>
        <circle r={48} fill={colors.night} stroke={colors.accent} strokeWidth={5} />
        <path d="M0 0V-34" stroke={colors.ink} strokeWidth={6} strokeLinecap="round" transform={`rotate(${later * 720})`} />
        <path d="M0 0V-22" stroke={colors.ink} strokeWidth={8} strokeLinecap="round" transform={`rotate(${later * 60})`} />
      </g>
      <g transform={`translate(${personX} ${floor}) scale(0.9)`}>
        <Person walk={walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0} reach={reach} />
      </g>
      {placed > 0.9 && (
        <g>
          <path d="M1310 454V500" stroke="#e7dcc3" strokeWidth={4} />
          <circle cx={1310} cy={500} r={13} fill={colors.accent} />
        </g>
      )}
      {frame >= enter && (
        <g transform={`translate(${tag.x} ${tag.y}) rotate(${-8 * placed})`}>
          <path d="M-96 -34H80L112 0L80 34H-96Z" fill="#e7dcc3" stroke="#1b1613" strokeWidth={4} />
          <circle cx={80} r={7} fill="#1b1613" />
          <text x={-14} y={13} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={Math.min(38, 168 / label.length)} fill="#8c2f1e" opacity={placed}>
            {label}
          </text>
        </g>
      )}
    </g>
  );
};

/** walk_in → depart → run → reach  動き出した乗り物を追いかける */
const CatchRide: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, depart, run, reachAt] = cues;
  const since = Math.max(0, frame - depart) / fps;
  // 乗り物はゆっくり動き出して加速する
  const car = Math.min(2400, 760 + 52 * since * since);
  const wait = interpolate(frame, [enter, enter + fps * 1.4], [140, 470], clamp);
  const chase = interpolate(frame, [run, run + fps * 3.5], [0, 620], clamp);
  const running = frame > run && frame < run + fps * 3.5;
  const walking = frame > enter && wait < 469.5;
  const phase = walking || running ? ((frame - enter) / fps) * Math.PI * (running ? 5.4 : 3.2) : 0;
  const reach = interpolate(frame, [Math.max(run, reachAt - fps * 0.4), Math.max(run + 1, reachAt)], [0, 1], clamp);
  return (
    <g>
      <g transform={`translate(${car} ${floor})`}>
        <rect x={0} y={-330} width={400} height={270} rx={34} fill="#7d6a4a" stroke="#1b1613" strokeWidth={6} />
        {[40, 160, 280].map((x) => (
          <rect key={x} x={x} y={-290} width={84} height={90} rx={10} fill="#e7dcc3" stroke="#1b1613" strokeWidth={4} />
        ))}
        <text x={200} y={-112} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={52} fill="#f6efe0">
          上昇
        </text>
        {[90, 310].map((x) => (
          <g key={x} transform={`translate(${x} -34) rotate(${(car - 760) * 1.6})`}>
            <circle r={34} fill="#2f2a26" stroke="#1b1613" strokeWidth={5} />
            <path d="M-24 0H24M0 -24V24" stroke={colors.inkDim} strokeWidth={5} />
          </g>
        ))}
      </g>
      <g transform={`translate(${wait + chase} ${floor - (running ? Math.abs(Math.sin(phase)) * 16 : 0)}) rotate(${running ? 8 : 0}) scale(0.9)`}>
        <Person walk={phase} reach={reach} />
      </g>
    </g>
  );
};

/** walk_in → door_appears → reach  反発が、取り戻せる入り口に見える */
const OpenDoor: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, appears, reachAt] = cues;
  const arrive = interpolate(frame, [enter, enter + fps * 1.3], [160, 520], clamp);
  const approach = interpolate(frame, [Math.max(appears + 6, reachAt - fps * 1.2), Math.max(appears + 7, reachAt)], [0, 500], clamp);
  const walking = (frame > enter && arrive < 519.5) || (approach > 0 && approach < 499.5);
  const door = interpolate(frame, [appears, appears + fps * 0.6], [0, 1], clamp);
  const reach = interpolate(frame, [reachAt - 4, reachAt + fps * 0.5], [0, 1], clamp);
  return (
    <g>
      {/* 入り口は「見える」だけなので、輪郭を点線にする */}
      <g opacity={door} transform={`translate(1230 ${floor})`}>
        <path d="M-130 0V-330Q-130 -450 0 -450Q130 -450 130 -330V0Z" fill="rgba(240,190,110,0.2)" stroke={colors.accent} strokeWidth={7} strokeDasharray="22 14" />
        <circle cx={-70} cy={-190} r={14} fill={colors.accent} />
        <text x={0} y={-300} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={50} fill={colors.ink}>
          取り戻す?
        </text>
      </g>
      <g transform={`translate(${arrive + approach} ${floor}) scale(0.9)`}>
        <Person walk={walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0} reach={reach} />
      </g>
    </g>
  );
};

/** walk_in → knock → search  底に見える床をたたき、何が変わったかを調べる */
const CheckBottom: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, knock, search] = cues;
  const top = 600;
  const personX = interpolate(frame, [enter, enter + fps * 1.5], [250, 820], clamp);
  const walking = frame > enter && personX < 819.5;
  const taps = [knock, knock + Math.round(fps * 0.45)];
  const stamp = taps.reduce((a, t) => a + (frame >= t - 6 && frame < t ? ((frame - t + 6) / 6) * -26 : 0), 0);
  const look = interpolate(frame, [search, search + fps * 0.6], [0, 1], clamp);
  const sweep = Math.sin(Math.max(0, frame - search) / fps * 2.4) * 60 * look;
  return (
    <g>
      <rect x={560} y={top} width={800} height={floor - top} fill="rgba(231,220,195,0.07)" stroke={colors.inkDim} strokeWidth={5} />
      <text x={1250} y={top + 90} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={54} fill={colors.ink}>
        底?
      </text>
      {taps.map((t, i) => {
        const r = interpolate(frame, [t, t + fps * 0.6], [0, 1], clamp);
        return r > 0 && r < 1 ? <ellipse key={i} cx={personX} cy={top} rx={40 + 150 * r} ry={8 + 22 * r} fill="none" stroke={colors.accent} strokeWidth={5} opacity={1 - r} /> : null;
      })}
      <g transform={`translate(${personX} ${top + stamp}) scale(0.78)`}>
        <Person walk={walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0} reach={look * 0.6} />
      </g>
      <g opacity={look} transform={`translate(${personX + 260 + sweep} ${top - 40})`}>
        <circle r={52} fill="rgba(240,220,180,0.14)" stroke={colors.accent} strokeWidth={9} />
        <path d="M-38 -38L-92 -92" stroke={colors.accent} strokeWidth={14} strokeLinecap="round" />
        <text y={20} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={56} fill={colors.ink}>
          ?
        </text>
      </g>
    </g>
  );
};

/** 左を向いた白鳥(または黒い白鳥)。水面の位置が原点 */
const SwanShape: React.FC<{ dark?: boolean }> = ({ dark }) => {
  const body = dark ? "#0c0a09" : "#eee6d3";
  const edge = dark ? "#e7dcc3" : "#1b1613";
  return (
    <g>
      <path d="M-70 -8Q-84 -62 -26 -54Q8 -92 48 -56Q84 -40 70 -8Q10 18 -70 -8Z" fill={body} stroke={edge} strokeWidth={4} />
      <path d="M-24 -34q34 -30 74 6" stroke={edge} strokeWidth={3.5} fill="none" opacity={0.6} />
      <path d="M-50 -34C-102 -58 -50 -100 -74 -124C-86 -136 -106 -130 -106 -114" stroke={edge} strokeWidth={24} fill="none" strokeLinecap="round" />
      <path d="M-50 -34C-102 -58 -50 -100 -74 -124C-86 -136 -106 -130 -106 -114" stroke={body} strokeWidth={17} fill="none" strokeLinecap="round" />
      <path d="M-106 -118l-30 16l30 6Z" fill={dark ? "#c4503a" : "#d08a3a"} stroke="#1b1613" strokeWidth={3} />
      <circle cx={-100} cy={-122} r={4} fill={edge} />
    </g>
  );
};

/** walk_in → count_white → black_arrives  白い鳥を数えていた人の前に、黒い一羽が現れる */
const SwanArrives: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, count, arrive] = cues;
  const personX = interpolate(frame, [enter, enter + fps * 1.5], [120, 360], clamp);
  const walking = frame > enter && personX < 359.5;
  const t = frame / fps;
  const water = 680;
  const come = spring({ frame: frame - arrive, fps, config: { damping: 200 }, durationInFrames: Math.round(fps * 2.2) });
  const surprised = interpolate(frame, [arrive + fps * 0.9, arrive + fps * 1.3], [0, 1], clamp);
  return (
    <g>
      <path d={`M520 ${water - 6}H1760V${floor}H520Z`} fill="rgba(120,150,170,0.16)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${560 + i * 240 + Math.sin(t * 1.2 + i) * 16} ${water + 24 + (i % 2) * 18}q30 -12 60 0t60 0`} stroke={colors.inkFaint} strokeWidth={4} fill="none" />
      ))}
      {[0, 1, 2].map((i) => {
        const x = 700 + i * 250;
        const shown = interpolate(frame, [count + i * fps * 0.55, count + i * fps * 0.55 + 10], [0, 1], clamp);
        return (
          <g key={i}>
            <g transform={`translate(${x} ${water + Math.sin(t * 1.5 + i) * 5})`}>
              <SwanShape />
            </g>
            <g opacity={shown}>
              <circle cx={x - 10} cy={460} r={34} fill={colors.night} stroke={colors.accent} strokeWidth={4} />
              <text x={x - 10} y={475} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={40} fill={colors.ink}>
                白
              </text>
            </g>
          </g>
        );
      })}
      {frame >= arrive && (
        <g transform={`translate(${1980 - 480 * come} ${water + 8 + Math.sin(t * 1.5 + 2) * 5}) scale(1.35)`}>
          <SwanShape dark />
        </g>
      )}
      <text x={1500} y={420} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={120} fill={colors.accent} opacity={surprised}>
        !
      </text>
      {frame >= enter && (
        <g transform={`translate(${personX} ${floor - surprised * Math.sin(Math.PI * surprised) * 24}) scale(0.9)`}>
          <Person walk={walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0} reach={surprised * 0.8} />
        </g>
      )}
    </g>
  );
};

/** walk_in → feed_daily → day_comes  えさやりが続き、ある日だけ手が止まる。刃物などは描かない */
const TurkeyDays: React.FC<SceneProps> = ({ frame, cues }) => {
  const { fps } = useVideoConfig();
  const [enter, feed, change] = cues;
  const personX = interpolate(frame, [enter, enter + fps * 1.5], [160, 470], clamp);
  const walking = frame > enter && personX < 469.5;
  const stopped = frame >= change;
  const feeding = frame >= feed && !stopped;
  const sinceFeed = Math.max(0, Math.min(frame, change) - feed);
  const period = fps * 0.9;
  const throwing = feeding ? (sinceFeed % period) / period : 0;
  // 日数は早送りで増え、最後は 1001 で止まる
  const day = stopped ? 1001 : Math.max(1, Math.min(1000, Math.round(1 + 999 * (sinceFeed / Math.max(1, change - feed)) ** 1.4)));
  const peck = feeding ? Math.max(0, Math.sin(Math.PI * ((throwing * 2) % 1))) : 0;
  const shock = interpolate(frame, [change + 6, change + 16], [0, 1], clamp);
  const trust = interpolate(Math.min(frame, change), [feed, Math.max(feed + 1, change)], [0.06, 1], clamp);
  const marks = Math.min(24, Math.floor((sinceFeed / Math.max(1, change - feed)) * 24 + (frame >= feed ? 1 : 0)));
  return (
    <g>
      {/* えさをもらえた日が、一日ずつ積み重なる */}
      {Array.from({ length: 24 }, (_, i) => (
        <g key={i} transform={`translate(${250 + i * 48} 220)`} opacity={i < marks ? 1 : 0.16}>
          <rect x={-19} y={-26} width={38} height={52} rx={7} fill={i < marks ? "rgba(192,138,74,0.4)" : "rgba(231,220,195,0.1)"} stroke={colors.inkDim} strokeWidth={3} />
          {i < marks && <path d="M-9 0l7 8l13 -16" stroke={colors.ink} strokeWidth={5} fill="none" strokeLinecap="round" />}
        </g>
      ))}
      <g transform="translate(1450 220)" opacity={shock}>
        <rect x={-34} y={-42} width={68} height={84} rx={10} fill="rgba(208,112,90,0.35)" stroke="#d0705a" strokeWidth={6} />
        <path d="M-16 -18L16 18M16 -18L-16 18" stroke="#d0705a" strokeWidth={10} strokeLinecap="round" />
      </g>
      <g transform="translate(1690 260)">
        <rect x={-150} y={-70} width={300} height={170} rx={16} fill="rgba(231,220,195,0.08)" stroke={stopped ? "#d0705a" : colors.inkDim} strokeWidth={5} />
        <text y={22} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={80} fill={stopped ? "#d0705a" : colors.ink}>
          {day}
        </text>
        <text y={78} textAnchor="middle" fontFamily={serif} fontSize={34} fill={colors.inkDim}>
          日目
        </text>
      </g>
      <g transform="translate(1690 450)">
        <text x={0} y={0} textAnchor="middle" fontFamily={serif} fontSize={34} fill={colors.inkDim}>
          安心
        </text>
        <rect x={-34} y={24} width={68} height={230} fill="rgba(231,220,195,0.06)" stroke={colors.inkDim} strokeWidth={4} />
        <rect x={-34} y={24 + 230 * (1 - trust * (1 - shock))} width={68} height={230 * trust * (1 - shock)} fill={colors.accent} opacity={0.85} />
      </g>
      {feeding &&
        [0, 1, 2, 3].map((i) => {
          const p = Math.max(0, Math.min(1, throwing * 1.5 - i * 0.12));
          return <circle key={i} cx={650 + (240 + i * 34) * p} cy={525 + 207 * p - Math.sin(Math.PI * p) * (180 - i * 18)} r={13} fill={colors.accent} />;
        })}
      {frame >= feed && [880, 930, 990].map((x) => <circle key={x} cx={x} cy={floor - 10} r={13} fill={colors.accent} opacity={stopped ? 0 : 1} />)}
      <g transform={`translate(1180 ${floor - shock * Math.sin(Math.PI * shock) * 80}) scale(1.85)`}>
        {[-64, -34, -4, 26, 56].map((a, i) => (
          <path key={a} d="M0 0Q-30 -78 0 -122Q30 -78 0 0Z" transform={`translate(34 -84) rotate(${a + 18 + shock * (i - 2) * 10})`} fill={i % 2 ? "#7a5433" : "#94693c"} stroke="#1b1613" strokeWidth={4} />
        ))}
        <path d="M-14 -34V0M30 -34V0M-30 0h30M16 0h30" stroke={colors.accent} strokeWidth={8} strokeLinecap="round" />
        <ellipse cx={8} cy={-76} rx={74} ry={52} fill="#5c4029" stroke="#1b1613" strokeWidth={4} />
        <g transform={`rotate(${-peck * 62} -34 -92)`}>
          <path d="M-30 -86Q-62 -140 -64 -164" stroke="#8d6440" strokeWidth={28} fill="none" strokeLinecap="round" />
          <circle cx={-70} cy={-172} r={26} fill="#a9784c" stroke="#1b1613" strokeWidth={4} />
          <path d="M-90 -178l-34 12l34 10Z" fill={colors.accent} stroke="#1b1613" strokeWidth={3} />
          <path d="M-88 -154q-10 26 8 36q10 -16 2 -36Z" fill="#b9503a" stroke="#1b1613" strokeWidth={3} />
          <circle cx={-76} cy={-178} r={5 + shock * 4} fill="#1b1613" />
        </g>
      </g>
      <text x={940} y={400} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={170} fill="#d0705a" opacity={shock}>
        !?
      </text>
      {frame >= enter && (
        <g transform={`translate(${personX} ${floor}) scale(1.3)`}>
          <Person walk={walking ? ((frame - enter) / fps) * Math.PI * 3.2 : 0} reach={feeding ? Math.sin(Math.PI * Math.min(1, throwing * 2)) * 0.9 : 0} mood={stopped ? "calm" : "smile"} />
        </g>
      )}
    </g>
  );
};

const SCENE_BODIES: Record<MetaphorScene, React.FC<SceneProps>> = {
  barrel_sit: BarrelSit,
  drop_bounce: DropBounce,
  name_tag: NameTag,
  catch_ride: CatchRide,
  open_door: OpenDoor,
  check_bottom: CheckBottom,
  swan_arrives: SwanArrives,
  turkey_days: TurkeyDays,
};

/** 上に短い見出し、下で人物と小道具が動く(illustration-with-caption) */
export const MetaphorStage: React.FC<SceneProps & { scene: MetaphorScene; caption: string }> = ({ scene, caption, frame, cues, tag }) => {
  // 見出しは主な動作が始まるころに出す
  const show = interpolate(frame, [Math.max(0, cues[1] - 20), Math.max(1, cues[1])], [0, 1], clamp);
  const Body = SCENE_BODIES[scene];
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 70, width: "100%", textAlign: "center", fontFamily: serif, fontWeight: 700, fontSize: 76, color: colors.ink, letterSpacing: "0.12em", opacity: show }}>
        {caption}
      </div>
      <svg viewBox="0 0 1920 1080" style={{ position: "absolute", width: "100%", height: "100%" }}>
        <path d={`M180 ${floor + 4}H1740`} stroke={colors.inkFaint} strokeWidth={4} />
        <g transform={scene === "name_tag" ? `translate(1300 ${floor}) scale(1.15) translate(-1300 ${-floor})` : undefined}>
          <Body frame={frame} cues={cues} tag={tag} />
        </g>
      </svg>
      <div style={{ position: "absolute", top: "71.7%", width: "100%", textAlign: "center", fontFamily: sans, fontSize: 26, color: colors.inkDim }}>
        {METAPHOR_NOTE}
      </div>
    </AbsoluteFill>
  );
};
