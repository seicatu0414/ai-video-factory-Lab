/** 長尺のサムネイル2案(極端にカジュアル / 極端にお堅い)と比較シート。絵はすべてコードで描く。 */
import { AbsoluteFill, Img, staticFile } from "remotion";
import { balancedWrap, charLength } from "../../shared/text";
import type { ThumbnailCompareProps, ThumbnailVariantProps } from "../../shared/video";
import { Person } from "../metaphor/parts";
import { Swan } from "../stage/kit";
import { sans, serif, useFonts } from "../theme";

const linesOf = (headline: string, perLine: number) => headline.split("\n").flatMap((t) => balancedWrap(t, perLine, 3));
const longest = (lines: string[]) => Math.max(1, ...lines.map(charLength));

/** 大きな短い言葉・驚いた人物・値下がりの矢印。強いコントラスト */
export const ThumbnailCasual: React.FC<ThumbnailVariantProps> = ({ headline, tag, motif, style }) => {
  useFonts(headline + tag);
  const lines = linesOf(headline, 6);
  const size = Math.min(230, Math.floor(790 / longest(lines)), Math.floor(450 / lines.length));
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${style.background[0]}, ${style.background[1]})` }}>
      <svg viewBox="0 0 1280 720" style={{ width: "100%", height: "100%" }}>
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} d="M0 0L1100 -90L1100 90Z" fill="#ffffff" opacity={i % 2 ? 0.2 : 0} transform={`translate(1040 330) rotate(${i * 20})`} />
        ))}
        <path d="M430 560L620 520L720 590L880 540L990 668" stroke={style.stroke} strokeWidth={58} fill="none" strokeLinejoin="round" />
        <path d="M430 560L620 520L720 590L880 540L990 668" stroke={style.accent} strokeWidth={34} fill="none" strokeLinejoin="round" />
        <path d="M1030 712L934 690L1000 618Z" fill={style.accent} stroke={style.stroke} strokeWidth={12} strokeLinejoin="round" />
        {(motif === "swan" ? [[1215, 560, -30], [850, 668, 16]] : [[610, 74, -18], [760, 150, 24], [1215, 560, -30]]).map(([x, y, r]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}>
            <rect x={-56} y={-32} width={112} height={64} rx={6} fill="#bfe3a6" stroke={style.stroke} strokeWidth={7} />
            <text y={17} textAnchor="middle" fontSize={48} fontWeight={700} fontFamily={sans} fill={style.stroke}>
              ¥
            </text>
          </g>
        ))}
        {motif === "storybook" && (
          <g>
            {/* 借金の風船と、傾いて倒れかけた紙の家 */}
            <path d="M770 420 Q760 520 800 600" stroke={style.stroke} strokeWidth={6} fill="none" />
            <ellipse cx={770} cy={330} rx={92} ry={108} fill="#9d4a35" stroke={style.stroke} strokeWidth={10} />
            <text x={770} y={356} textAnchor="middle" fontFamily={sans} fontWeight={700} fontSize={64} fill="#fff6e6">借金</text>
            {[
              [600, 630, -14, "fp_bakery"],
              [760, 650, 18, "fp_house_a"],
              [900, 640, -24, "fp_bank"],
            ].map(([x, y, r, id]) => (
              <image key={String(id)} href={staticFile(`avf/objects/${id}/cutout.png`)} x={Number(x) - 90} y={Number(y) - 170} width={180} height={180} transform={`rotate(${r} ${x} ${y})`} />
            ))}
          </g>
        )}
        <g transform="translate(1055 748) scale(2.02)">
          <Person mood="surprise" raise={1} shirt="#2f6fd0" />
        </g>
        <text x={1196} y={170} textAnchor="middle" fontFamily={sans} fontWeight={700} fontSize={170} fill={style.accent} stroke="#ffffff" strokeWidth={22} paintOrder="stroke" transform="rotate(12 1196 130)">
          !?
        </text>
        {motif === "swan" && (
          <g transform="translate(726 222) scale(1.55)">
            <Swan tone={0} />
          </g>
        )}
        <g transform="translate(46 34) rotate(-3)">
          <rect width={charLength(tag) * 70 + 60} height={104} rx={20} fill={style.stroke} />
          <text x={30} y={76} fontFamily={sans} fontWeight={700} fontSize={70} fill={style.background[0]}>
            {tag}
          </text>
        </g>
        <g transform="rotate(-3 440 330)">
          {lines.map((l, i) => (
            <text key={l} x={48} y={170 + size * 0.98 + i * size * 1.1} fontFamily={sans} fontWeight={700} fontSize={size} fill={style.headline} stroke={style.stroke} strokeWidth={size * 0.17} strokeLinejoin="round" paintOrder="stroke">
              {l}
            </text>
          ))}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

/** 黒と金、余白、整ったデータ線。小さな表示でも題名が読める大きさにする */
export const ThumbnailFormal: React.FC<ThumbnailVariantProps> = ({ headline, tag, english, motif, style }) => {
  useFonts(headline + tag + (english ?? ""));
  const lines = linesOf(headline, 9);
  const size = Math.min(176, Math.floor(1070 / longest(lines)), Math.floor(300 / lines.length));
  const top = 190;
  const afterHeadline = top + size * 1.2 * lines.length;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 30% 35%, ${style.background[0]}, ${style.background[1]} 78%)` }}>
      <svg viewBox="0 0 1280 720" style={{ width: "100%", height: "100%" }}>
        <rect x={26} y={26} width={1228} height={668} fill="none" stroke={style.accent} strokeWidth={3} />
        <rect x={40} y={40} width={1200} height={640} fill="none" stroke={style.accent} strokeWidth={1} opacity={0.6} />
        {[560, 600, 640].map((y) => (
          <path key={y} d={`M96 ${y}H880`} stroke={style.accent} strokeWidth={1} opacity={0.22} />
        ))}
        <path d="M96 628L190 612L262 620L350 590L424 600L520 566L600 574L690 534L742 546L800 636L842 622L880 650" stroke={style.accent} strokeWidth={5} fill="none" strokeLinejoin="round" />
        <circle cx={800} cy={636} r={9} fill={style.headline} />
        {motif === "swan" && (
          <g transform="translate(1062 612) scale(1.75)">
            <Swan tone={0} />
            <path d="M-130 20q60 -12 120 0t120 0" stroke={style.accent} strokeWidth={1.8} fill="none" />
            <path d="M-90 38q50 -10 100 0t90 0" stroke={style.accent} strokeWidth={1.2} fill="none" opacity={0.6} />
          </g>
        )}
        {motif === "storybook" && (
          <g>
            <image href={staticFile("avf/objects/fp_bank/cutout.png")} x={930} y={380} width={250} height={250} opacity={0.92} />
            <image href={staticFile("avf/objects/fp_musicbox/cutout.png")} x={980} y={150} width={170} height={170} opacity={0.85} />
          </g>
        )}
        {english && (
          <text x={98} y={132} fontFamily={serif} fontWeight={500} fontSize={54} letterSpacing={14} fill={style.accent}>
            {english}
          </text>
        )}
        {lines.map((l, i) => (
          <text key={l} x={90} y={top + size * 0.98 + i * size * 1.2} fontFamily={serif} fontWeight={700} fontSize={size} fill={style.headline}>
            {l}
          </text>
        ))}
        <path d={`M96 ${afterHeadline + 38}H560`} stroke={style.accent} strokeWidth={3} />
        <text x={96} y={afterHeadline + 118} fontFamily={serif} fontWeight={700} fontSize={Math.min(68, Math.floor(900 / Math.max(1, charLength(tag))))} fill={style.headline}>
          {tag}
        </text>
      </svg>
    </AbsoluteFill>
  );
};

/** 大きい表示、スマートフォン相当、一覧の最小表示を、暗い背景と明るい背景で並べる */
export const ThumbnailCompare: React.FC<ThumbnailCompareProps> = ({ title, items }) => {
  useFonts(title + items.map((i) => i.label).join(""));
  const rows = [
    { width: 640, background: "#2b2b2b", color: "#ddd", note: "大きい表示 640px" },
    { width: 320, background: "#0f0f0f", color: "#ddd", note: "スマートフォン相当 320px(暗い画面)" },
    { width: 168, background: "#ffffff", color: "#222", note: "一覧の小さい表示 168px(明るい画面)" },
  ];
  return (
    <AbsoluteFill style={{ background: "#2b2b2b", fontFamily: sans }}>
      <div style={{ height: 50, color: "#fff", fontSize: 24, padding: "10px 20px" }}>{title}</div>
      {rows.map((r) => (
        <div key={r.width} style={{ background: r.background, padding: "10px 20px 16px", height: (r.width * 9) / 16 + 70 }}>
          <div style={{ color: r.color, fontSize: 18, height: 30 }}>{r.note}</div>
          <div style={{ display: "flex", gap: 40 }}>
            {items.map((item) => (
              <div key={item.label} style={{ width: 640 }}>
                <Img src={item.image} style={{ width: r.width, height: (r.width * 9) / 16, display: "block" }} />
                <div style={{ color: r.color, fontSize: 17, marginTop: 4 }}>{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
