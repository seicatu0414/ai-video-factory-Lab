/** 比喩ミニアニメの共通部品。人物と小道具はコードで描くオリジナル。 */
import { serif } from "../theme";

export const skin = "#e6cba8";
export const coat = "#6d8090";
export const trouser = "#454f5c";
export const hair = "#4a3426";
export const line = "#1b1613";

export type Mood = "calm" | "smile" | "surprise" | "confused" | "worry";

/** 表情。目と口の位置は、顔の向き(右寄り)に合わせる */
const Face: React.FC<{ mood: Mood }> = ({ mood }) => {
  const stroke = { fill: "none", stroke: line, strokeWidth: 5, strokeLinecap: "round" } as const;
  if (mood === "calm") {
    return (
      <g {...stroke}>
        <path d="M-4 10q12 -10 24 0" />
        <path d="M40 10q12 -10 24 0" />
        <path d="M20 38q12 12 24 0" />
      </g>
    );
  }
  if (mood === "smile") {
    return (
      <g>
        <circle cx={10} cy={8} r={7} fill={line} />
        <circle cx={50} cy={8} r={7} fill={line} />
        <path d="M16 34q16 20 32 0" {...stroke} />
      </g>
    );
  }
  if (mood === "surprise") {
    return (
      <g>
        <circle cx={10} cy={6} r={11} fill="#fff" stroke={line} strokeWidth={4} />
        <circle cx={50} cy={6} r={11} fill="#fff" stroke={line} strokeWidth={4} />
        <circle cx={11} cy={6} r={5} fill={line} />
        <circle cx={51} cy={6} r={5} fill={line} />
        <ellipse cx={32} cy={44} rx={11} ry={15} fill={line} />
        <path d="M-6 -20l24 -6M42 -26l24 6" {...stroke} />
      </g>
    );
  }
  if (mood === "confused") {
    return (
      <g>
        <circle cx={10} cy={8} r={7} fill={line} />
        <circle cx={50} cy={8} r={7} fill={line} />
        <path d="M-4 -18l26 6M40 -22l26 -4" {...stroke} />
        <path d="M16 42q8 -8 16 0t16 0" {...stroke} />
      </g>
    );
  }
  return (
    <g>
      <circle cx={10} cy={10} r={7} fill={line} />
      <circle cx={50} cy={10} r={7} fill={line} />
      <path d="M-4 -8l24 -12M42 -20l24 12" {...stroke} />
      <path d="M18 46q14 -14 28 0" {...stroke} />
    </g>
  );
};

/**
 * 約2.3頭身の人物。足の裏の中央が原点。
 * walk は歩きの位相(0なら立ち姿)、seated は座り具合、reach は右腕を前に伸ばす具合、
 * raise は両腕を上げる具合。mood を省くと従来の表情になる。
 */
export const Person: React.FC<{ walk?: number; seated?: number; reach?: number; calm?: boolean; raise?: number; mood?: Mood; shirt?: string }> = ({
  walk = 0,
  seated = 0,
  reach = 0,
  calm = false,
  raise = 0,
  mood,
  shirt = coat,
}) => {
  const swing = Math.sin(walk) * 24 * (walk ? 1 : 0) * (1 - seated);
  const leg = (side: 1 | -1) => {
    // 座ると腿は手前に向くので短く見え、すねが前に垂れる
    const hip = side * swing - seated * side * 7;
    const thigh = 46 * (1 - 0.65 * seated);
    const shin = 40 + 34 * seated;
    return (
      <g transform={`translate(${side * (22 + 40 * seated)} -92) rotate(${hip})`}>
        <path d={`M0 0V${thigh}`} stroke={trouser} strokeWidth={30 + 8 * seated} strokeLinecap="round" />
        <g transform={`translate(0 ${thigh})`}>
          <path d={`M0 0V${shin}`} stroke={trouser} strokeWidth={28} strokeLinecap="round" />
          <path d={`M${-6 - 6 * seated} ${shin + 4}h${30 - 6 * seated}`} stroke={line} strokeWidth={20 + 6 * seated} strokeLinecap="round" />
        </g>
      </g>
    );
  };
  const arm = (side: 1 | -1) => {
    const rest = -side * 14 - side * swing * 0.8 - seated * side * 10;
    const forward = side === 1 ? rest + (-88 - rest) * reach : rest;
    const angle = forward + (-side * 148 - forward) * raise;
    return (
      <g transform={`translate(${side * 52} -176) rotate(${angle})`}>
        <path d={`M0 0L${side * 6 * (1 - reach)} 62`} stroke={shirt} strokeWidth={24} strokeLinecap="round" />
        <circle cx={side * 7 * (1 - reach)} cy={72} r={13} fill={skin} stroke={line} strokeWidth={3} />
      </g>
    );
  };
  return (
    <g>
      {seated < 0.5 && leg(-1)}
      {arm(-1)}
      <path d="M-58 -90Q-62 -196 0 -200Q62 -196 58 -90Q0 -74 -58 -90Z" fill={shirt} stroke={line} strokeWidth={4} />
      <path d="M0 -196V-96" stroke={line} strokeWidth={3} opacity={0.5} />
      {seated < 0.5 ? (
        leg(1)
      ) : (
        <>
          {leg(-1)}
          {leg(1)}
        </>
      )}
      {raise > 0.2 ? null : arm(1)}
      <g transform="translate(0 -272)">
        <circle r={82} fill={skin} stroke={line} strokeWidth={4} />
        <path d="M-82 -6Q-86 -92 4 -90Q80 -88 82 -14Q44 -26 26 -50Q-6 -18 -82 -6Z" fill={hair} stroke={line} strokeWidth={4} />
        {/* 座ると正面を向く */}
        <g transform={`translate(${-30 * seated} 0)`}>
          {mood || calm ? (
            <Face mood={mood ?? "calm"} />
          ) : (
            <g fill={line}>
              <circle cx={10} cy={8} r={7} />
              <circle cx={50} cy={8} r={7} />
              <path d="M22 40h20" stroke={line} strokeWidth={5} strokeLinecap="round" />
            </g>
          )}
        </g>
      </g>
      {/* 上げた腕は頭の手前に描く */}
      {raise > 0.2 ? arm(1) : null}
    </g>
  );
};

/** 火薬樽。底の中央が原点、高さ 230 */
export const Barrel: React.FC = () => (
  <g>
    <path d="M-112 -222Q-150 -111 -112 0H112Q150 -111 112 -222Z" fill="#7a5433" stroke={line} strokeWidth={5} />
    {[-66, -22, 22, 66].map((x) => (
      <path key={x} d={`M${x} -220Q${x * 1.28} -111 ${x} -2`} stroke={line} strokeWidth={2.5} fill="none" opacity={0.55} />
    ))}
    {[-188, -40].map((y) => (
      <path key={y} d={`M-124 ${y}Q0 ${y + 16} 124 ${y}`} stroke="#2f2a26" strokeWidth={16} fill="none" />
    ))}
    <ellipse cx={0} cy={-222} rx={112} ry={18} fill="#8d6440" stroke={line} strokeWidth={5} />
    <rect x={-56} y={-142} width={112} height={62} fill="#e7dcc3" stroke={line} strokeWidth={4} />
    <text x={0} y={-97} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={42} fill="#8c2f1e">
      火薬
    </text>
  </g>
);
