/** コードで描く版画風イラスト。外部素材も生成AIも使わない。 */
import { random } from "remotion";
import type { MOTIFS } from "../domain/schema";
import { colors } from "./theme";

type Name = (typeof MOTIFS)[number];

const line = { fill: "none", stroke: colors.ink, strokeLinecap: "round" as const };

function wave(y: number, amp: number, length: number, phase: number, x0 = 0, x1 = 1000): string {
  let d = "";
  for (let x = x0; x <= x1; x += 10) {
    d += `${d ? "L" : "M"}${x} ${(y + Math.sin((x + phase) / length) * amp).toFixed(1)}`;
  }
  return d;
}

const Water: React.FC<{ t: number; top: number }> = ({ t, top }) => (
  <g>
    {Array.from({ length: 22 }, (_, i) => {
      const y = top + i * i * 0.34 + i * 5;
      const inset = random(`w-${i}`) * 180;
      return (
        <path
          key={i}
          {...line}
          d={wave(y, 1 + i * 0.22, 22 + i * 2, t * (6 + i) + i * 90, 40 + inset, 960 - inset * 0.6)}
          strokeWidth={0.8 + i * 0.05}
          strokeDasharray={`${40 + random(`a-${i}`) * 120} ${6 + random(`b-${i}`) * 30}`}
          opacity={0.75 - i * 0.022}
        />
      );
    })}
  </g>
);

const Moon: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <g>
    <circle cx={x} cy={y} r={r} {...line} strokeWidth={1.6} opacity={0.8} />
    {Array.from({ length: 17 }, (_, i) => {
      const dy = -r + ((i + 0.5) * 2 * r) / 17;
      const half = Math.sqrt(r * r - dy * dy);
      return <path key={i} d={`M${x - half * 0.2} ${y + dy} L${x + half} ${y + dy}`} {...line} strokeWidth={0.9} opacity={0.35} />;
    })}
  </g>
);

const Swan: React.FC<{ t: number }> = ({ t }) => {
  const bob = Math.sin(t * 0.9) * 3;
  const outline =
    "M300 196 C318 188 322 172 338 160 C374 134 424 152 424 200 C424 252 362 276 362 322 C362 346 380 356 406 354 " +
    "C440 322 516 306 590 322 C650 336 704 310 752 270 C748 300 740 318 722 334 C748 330 766 322 780 312 " +
    "C758 380 690 424 570 430 C470 436 374 428 336 392 C296 354 306 302 344 262 C372 232 386 208 372 192 " +
    "C362 180 346 184 340 196 C332 212 316 214 300 196 Z";
  return (
    <g>
      <Moon x={760} y={140} r={72} />
      <g transform={`translate(0 ${bob})`}>
        <path d={outline} fill="#070606" stroke={colors.ink} strokeWidth={2.4} strokeLinejoin="round" />
        {/* くちばし */}
        <path d="M300 196 C292 200 276 214 262 226 C284 224 304 216 316 204 Z" fill={colors.red} stroke={colors.ink} strokeWidth={1.4} />
        <circle cx={338} cy={180} r={3.6} fill={colors.ink} />
        {/* 羽の線 */}
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            d={`M${448 + i * 18} ${352 + i * 3} C${540 + i * 14} ${330 + i * 7} ${650 + i * 7} ${352 - i} ${724 + i * 3} ${296 + i * 6}`}
            {...line}
            strokeWidth={1.1}
            opacity={0.62 - i * 0.045}
          />
        ))}
      </g>
      <Water t={t} top={432} />
    </g>
  );
};

const Mountains: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <Moon x={230} y={130} r={56} />
    {[0, 1, 2].map((layer) => {
      const base = 270 + layer * 105;
      const pts = Array.from({ length: 11 }, (_, i) => ({
        x: i * 100,
        y: base - random(`m-${layer}-${i}`) * (150 - layer * 35),
      }));
      const d = pts.map((p, i) => `${i ? "L" : "M"}${p.x + t * (layer + 1) * 0.8} ${p.y}`).join("");
      return (
        <g key={layer} opacity={0.45 + layer * 0.2}>
          <path d={`${d}L1040 600L-40 600Z`} fill={colors.night} stroke={colors.ink} strokeWidth={1.6} />
          {pts.flatMap((p, i) =>
            Array.from({ length: 7 }, (_, k) => (
              <path
                key={`${i}-${k}`}
                d={`M${p.x + k * 9 + t * (layer + 1) * 0.8} ${p.y + 12 + k * 7} l-${14 + k * 3} ${30 + k * 5}`}
                {...line}
                strokeWidth={0.8}
                opacity={0.45}
              />
            )),
          )}
        </g>
      );
    })}
  </g>
);

const Orbit: React.FC<{ t: number }> = ({ t }) => (
  <g transform="translate(500 300)">
    {[250, 200, 148, 96].map((r, i) => {
      const angle = t * (0.12 + i * 0.07) + i * 1.9;
      return (
        <g key={r} transform={`rotate(${-18 + i * 13 + t * (i % 2 ? 0.5 : -0.5)})`}>
          <ellipse rx={r} ry={r * (0.92 - i * 0.14)} {...line} strokeWidth={1.4} opacity={0.75} />
          <circle cx={Math.cos(angle) * r} cy={Math.sin(angle) * r * (0.92 - i * 0.14)} r={7 + i} fill={i === 1 ? colors.accent : colors.ink} />
        </g>
      );
    })}
    <circle r={34} {...line} strokeWidth={2} />
    {Array.from({ length: 72 }, (_, i) => (
      <path key={i} d={`M0 -272 v${i % 6 === 0 ? 20 : 9}`} transform={`rotate(${i * 5 + t * 0.4})`} {...line} strokeWidth={1} opacity={0.5} />
    ))}
  </g>
);

const Book: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <path d="M500 170 C420 120 270 118 170 150 L170 450 C270 418 420 420 500 470 C580 420 730 418 830 450 L830 150 C730 118 580 120 500 170 Z" {...line} strokeWidth={2.6} />
    <path d="M500 170 L500 470 M150 166 L150 474 C262 442 414 444 500 494 C586 444 738 442 850 474 L850 166" {...line} strokeWidth={1.4} opacity={0.7} />
    {[0, 1].flatMap((side) =>
      Array.from({ length: 12 }, (_, i) => {
        const x = side ? 540 : 214;
        const y = 188 + i * 19;
        const w = 130 + random(`bk-${side}-${i}`) * 110;
        return <path key={`${side}-${i}`} d={wave(y, 1.4, 14, side * 40 + i * 33, x, x + Math.round(w))} {...line} strokeWidth={1.2} opacity={0.5} />;
      }),
    )}
    <path d={`M500 170 C${540 + Math.sin(t) * 14} 100 ${640} ${96 + Math.sin(t * 0.7) * 8} 700 128`} {...line} strokeWidth={1.4} opacity={0.6} />
  </g>
);

const Stairs: React.FC<{ t: number }> = ({ t }) => (
  <g>
    {Array.from({ length: 9 }, (_, i) => {
      const x = 140 + i * 74;
      const y = 500 - i * 36;
      return (
        <g key={i}>
          <path d={`M${x} ${y} h74 v-36`} {...line} strokeWidth={2.2} />
          {Array.from({ length: 8 }, (_, k) => (
            <path key={k} d={`M${x + k * 9} ${y + 6} l-10 ${36 + k * 2}`} {...line} strokeWidth={0.8} opacity={0.35} />
          ))}
        </g>
      );
    })}
    <path d="M730 212 v-120 a52 52 0 0 1 104 0 v84 h-30" {...line} strokeWidth={2} />
    <circle cx={782} cy={118} r={10 + Math.sin(t) * 2} fill={colors.accent} opacity={0.75} />
  </g>
);

export const Motif: React.FC<{ name: Name; frame: number; fps: number; style?: React.CSSProperties }> = ({
  name,
  frame,
  fps,
  style,
}) => {
  const t = frame / fps;
  return (
    <svg viewBox="0 0 1000 600" style={{ width: "100%", height: "100%", ...style }}>
      {name === "water" && (
        <g>
          <Moon x={500} y={170} r={88} />
          <Water t={t} top={300} />
        </g>
      )}
      {name === "swan" && <Swan t={t} />}
      {name === "mountains" && <Mountains t={t} />}
      {name === "orbit" && <Orbit t={t} />}
      {name === "book" && <Book t={t} />}
      {name === "stairs" && <Stairs t={t} />}
    </svg>
  );
};
