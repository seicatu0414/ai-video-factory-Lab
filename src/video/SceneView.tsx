import { StorybookView } from "./storybook/StorybookView";
import { createContext, useContext } from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useVideoConfig } from "remotion";
import { balancedWrap } from "../shared/text";
import type { SceneArt } from "../shared/video";
import { Accent } from "./accent/Accent";
import { Backdrop } from "./Backdrop";
import { BeatView } from "./BeatView";
import { Motif } from "./Motif";
import { appear, clamp01, colors, sans, serif } from "./theme";

interface Props {
  art: SceneArt;
  /** シーン開始からのフレーム。クロスフェード中は長さを超えることがある */
  frame: number;
  durationFrames: number;
}

/** 補助アニメがある画面では、図版の領域を空けて重ならないようにする */
const Reserve = createContext(false);

/** 字幕を避けた図版領域 */
function useStage() {
  const { width, height, fps } = useVideoConfig();
  const portrait = height > width;
  const reserve = useContext(Reserve);
  const stage = portrait
    ? { left: width * 0.045, top: height * 0.125, width: width * 0.91, height: height * (reserve ? 0.37 : 0.5) }
    : { left: width * (reserve ? 0.04 : 0.07), top: height * 0.09, width: width * (reserve ? 0.73 : 0.86), height: height * 0.65 };
  // 図版の文字はスマートフォンでも読める大きさにする
  return { width, height, fps, portrait, stage, unit: (Math.min(width, height) / 1080) * (portrait ? 1.28 : 1.18) };
}

const Lines: React.FC<{ text: string; perLine: number; style: React.CSSProperties }> = ({ text, perLine, style }) => (
  <div style={style}>
    {balancedWrap(text, perLine, 6).map((l, i) => (
      <div key={i} style={{ whiteSpace: "nowrap" }}>
        {l}
      </div>
    ))}
  </div>
);

const Rule: React.FC<{ progress: number; width: number }> = ({ progress, width }) => (
  <div style={{ width: width * progress, height: 2, background: colors.accent, margin: "0 auto", opacity: 0.85 }} />
);

function Stage({ children }: { children: React.ReactNode }) {
  const { stage } = useStage();
  return (
    <div
      style={{ position: "absolute", ...stage, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}
    >
      {children}
    </div>
  );
}

const fitSize = (text: string, maxWidth: number, ideal: number) =>
  Math.min(ideal, Math.floor(maxWidth / Math.max(1, [...text].length * 1.04)));

const Content: React.FC<Props> = ({ art, frame, durationFrames }) => {
  const { fps, portrait, stage, unit } = useStage();
  const v = art.visual;
  const progress = frame / Math.max(1, durationFrames);
  /** 要素を順に出すための間隔。シーンの前半で出し切る */
  const step = (count: number) => Math.min(fps * 2.2, (durationFrames * 0.6) / Math.max(1, count));
  const zoomIn = art.index % 2 === 0;
  const scale = zoomIn ? 1 + 0.07 * progress : 1.07 - 0.07 * progress;
  const panX = ((art.index % 3) - 1) * 22 * unit * (progress - 0.5);
  const titleStyle: React.CSSProperties = {
    fontFamily: serif,
    fontSize: 40 * unit,
    color: colors.inkDim,
    letterSpacing: "0.18em",
    marginBottom: 40 * unit,
    textAlign: "center",
  };

  if (art.image) {
    const caption = v.type === "image" ? v.caption : "";
    return (
      <Stage>
        <div
          style={{
            position: "relative",
            width: "100%",
            height: stage.height - 70 * unit,
            overflow: "hidden",
            border: `2px solid ${colors.inkFaint}`,
            outline: `1px solid ${colors.inkFaint}`,
            outlineOffset: 10 * unit,
            background: "#0b0a09",
          }}
        >
          {/* 余白は同じ画像をぼかして埋め、本体は切り抜かずに全体を見せる */}
          <Img
            src={staticFile(art.image)}
            style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: "blur(28px) brightness(0.35) sepia(0.4)", transform: "scale(1.15)" }}
          />
          <Img
            src={staticFile(art.image)}
            style={{
              position: "absolute",
              width: "100%",
              height: "100%",
              objectFit: "contain",
              filter: "sepia(0.22) saturate(0.78) brightness(0.9)",
              transform: `translateX(${panX}px) scale(${scale})`,
            }}
          />
          {art.illustrative && (
            <div style={{ position: "absolute", top: 12 * unit, right: 14 * unit, fontFamily: sans, fontSize: 24 * unit, color: colors.ink, background: "rgba(0,0,0,0.65)", padding: `${4 * unit}px ${12 * unit}px` }}>
              イメージ
            </div>
          )}
        </div>
        <div style={{ marginTop: 22 * unit, width: "100%", textAlign: "center", fontFamily: serif, color: colors.inkDim, opacity: appear(frame, fps * 0.8) }}>
          <div style={{ fontSize: 30 * unit }}>{caption}</div>
          {art.credit && <div style={{ fontFamily: sans, fontSize: 19 * unit, color: colors.inkFaint, marginTop: 4 * unit }}>{art.credit}</div>}
        </div>
      </Stage>
    );
  }

  if (v.type === "storybook") {
    return <StorybookView scene={v.scene} background={v.background} caption={v.caption} labels={v.labels} frame={frame} cues={art.cues ?? []} />;
  }

  switch (v.type) {
    case "chrono":
    case "relation":
    case "bars":
    case "series":
    case "units":
    case "table":
    case "sketch":
    case "fork":
    case "perspectives":
    case "document":
    case "metaphor":
    case "scene":
      return <BeatView visual={v} frame={frame} cues={art.cues ?? []} reserve={Boolean(art.accent)} />;

    case "image":
    case "illustration":
      return (
        <Stage>
          <div style={{ width: "100%", height: stage.height - 80 * unit, transform: `translateX(${panX}px) scale(${scale})` }}>
            <Motif name={v.motif} frame={frame} fps={fps} />
          </div>
          {v.caption && (
            <div style={{ ...titleStyle, marginBottom: 0, marginTop: 20 * unit, fontSize: 32 * unit, opacity: appear(frame, fps) }}>{v.caption}</div>
          )}
        </Stage>
      );

    case "title":
      return (
        <>
          {v.motif && (
            <div style={{ position: "absolute", ...stage, opacity: 0.2, transform: `scale(${1.04 + 0.08 * progress})` }}>
              <Motif name={v.motif} frame={frame} fps={fps} />
            </div>
          )}
          <Stage>
            <div style={{ ...titleStyle, opacity: appear(frame, 4) }}>{v.kicker}</div>
            <div
              style={{
                fontFamily: serif,
                fontWeight: 700,
                color: colors.ink,
                fontSize: fitSize(v.word, stage.width, 150 * unit),
                whiteSpace: "nowrap",
                textShadow: "0 4px 30px rgba(0,0,0,0.9)",
                opacity: appear(frame, 10, 28),
                transform: `scale(${0.97 + 0.05 * progress})`,
              }}
            >
              {v.word}
            </div>
            <div style={{ margin: `${30 * unit}px 0` }}>
              <Rule progress={appear(frame, 22, 40)} width={520 * unit} />
            </div>
            {v.sub && <div style={{ fontFamily: serif, fontSize: 40 * unit, color: colors.inkDim, opacity: appear(frame, 36), textAlign: "center" }}>{v.sub}</div>}
          </Stage>
        </>
      );

    case "keyword":
      return (
        <Stage>
          <div style={{ fontFamily: serif, fontWeight: 700, color: colors.ink, fontSize: fitSize(v.word, stage.width, 110 * unit), whiteSpace: "nowrap", opacity: appear(frame, 6) }}>
            {v.word}
          </div>
          <div style={{ margin: `${36 * unit}px 0` }}>
            <Rule progress={appear(frame, 16, 40)} width={400 * unit} />
          </div>
          <Lines
            text={v.definition}
            perLine={portrait ? 16 : 28}
            style={{ fontFamily: serif, fontSize: 46 * unit, color: colors.inkDim, lineHeight: 1.8, textAlign: "center", opacity: appear(frame, 28) }}
          />
        </Stage>
      );

    case "quote":
      return (
        <Stage>
          <div style={{ fontFamily: serif, fontSize: 130 * unit, color: colors.accent, height: 110 * unit, opacity: appear(frame, 2) }}>“</div>
          <Lines
            text={v.text}
            perLine={portrait ? 15 : 24}
            style={{ fontFamily: serif, fontWeight: 700, fontSize: 56 * unit, color: colors.ink, lineHeight: 1.7, textAlign: "center", opacity: appear(frame, 10, 30) }}
          />
          <div style={{ marginTop: 40 * unit, fontFamily: serif, fontSize: 32 * unit, color: colors.inkDim, opacity: appear(frame, 34), textAlign: "center" }}>
            ― {v.attribution}
          </div>
        </Stage>
      );

    case "timeline": {
      const gap = step(v.events.length);
      const lineProgress = clamp01(frame / (gap * v.events.length));
      return (
        <Stage>
          <div style={titleStyle}>{v.title}</div>
          <div style={{ position: "relative", display: "flex", flexDirection: portrait ? "column" : "row", gap: portrait ? 44 * unit : 0, width: "100%" }}>
            <div
              style={{
                position: "absolute",
                background: colors.inkFaint,
                ...(portrait
                  ? { left: 60 * unit, top: 0, width: 2, height: `${lineProgress * 100}%` }
                  : { left: 0, top: 104 * unit, height: 2, width: `${lineProgress * 100}%` }),
              }}
            />
            {v.events.map((e, i) => {
              const o = appear(frame, 8 + i * gap);
              return (
                <div
                  key={i}
                  style={{
                    flex: portrait ? undefined : 1,
                    display: "flex",
                    flexDirection: portrait ? "row" : "column",
                    alignItems: "center",
                    opacity: o,
                    transform: `translateY(${(1 - o) * 16}px)`,
                  }}
                >
                  {!portrait && <div style={{ height: 76 * unit, fontFamily: serif, fontWeight: 700, fontSize: 46 * unit, color: colors.ink, whiteSpace: "nowrap" }}>{e.when}</div>}
                  <div style={{ width: 20 * unit, height: 20 * unit, borderRadius: "50%", background: colors.accent, margin: portrait ? `0 ${34 * unit}px 0 ${50 * unit}px` : `${18 * unit}px 0`, flex: "none" }} />
                  <div style={{ textAlign: portrait ? "left" : "center" }}>
                    {portrait && <div style={{ fontFamily: serif, fontWeight: 700, fontSize: 48 * unit, color: colors.ink }}>{e.when}</div>}
                    <Lines
                      text={e.label}
                      perLine={portrait ? 17 : Math.max(7, Math.floor(stage.width / v.events.length / (36 * unit)) - 1)}
                      style={{ fontFamily: serif, fontSize: (portrait ? 38 : 33) * unit, color: colors.inkDim, lineHeight: 1.6, marginTop: 8 * unit }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Stage>
      );
    }

    case "diagram": {
      const gap = step(v.nodes.length);
      const boxWidth = portrait ? stage.width * 0.78 : (stage.width - (v.nodes.length - 1) * 80 * unit) / v.nodes.length;
      return (
        <Stage>
          <div style={portrait ? { ...titleStyle, fontSize: 52 * unit, color: colors.ink, marginBottom: 30 * unit } : titleStyle}>{v.title}</div>
          <div style={{ display: "flex", flexDirection: portrait ? "column" : "row", alignItems: "center" }}>
            {v.nodes.map((n, i) => (
              <div key={i} style={{ display: "flex", flexDirection: portrait ? "column" : "row", alignItems: "center" }}>
                {i > 0 && (
                  <div style={{ fontFamily: serif, fontSize: (portrait ? 40 : 54) * unit, lineHeight: portrait ? 1.15 : undefined, color: colors.accent, width: portrait ? undefined : 80 * unit, textAlign: "center", opacity: appear(frame, 8 + i * gap - 10) }}>
                    {portrait ? "↓" : "→"}
                  </div>
                )}
                <div
                  style={{
                    width: boxWidth,
                    minHeight: (portrait ? 122 : 220) * unit,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: `2px solid ${colors.inkFaint}`,
                    outline: `1px solid ${colors.inkFaint}`,
                    outlineOffset: 6 * unit,
                    background: "rgba(0,0,0,0.28)",
                    opacity: appear(frame, 8 + i * gap),
                  }}
                >
                  <Lines
                    text={n}
                    perLine={Math.max(5, Math.floor(boxWidth / ((portrait ? 62 : 42) * unit)))}
                    style={{ fontFamily: serif, fontWeight: portrait ? 700 : 400, fontSize: (portrait ? 58 : 40) * unit, color: colors.ink, lineHeight: portrait ? 1.4 : 1.6, textAlign: "center" }}
                  />
                </div>
              </div>
            ))}
          </div>
          {v.note && <div style={{ marginTop: 40 * unit, fontFamily: sans, fontSize: 26 * unit, color: colors.inkFaint }}>{v.note}</div>}
        </Stage>
      );
    }

    case "chart": {
      const w = 1000;
      const h = portrait ? 800 : 460;
      const min = Math.min(...v.points);
      const max = Math.max(...v.points);
      const x = (i: number) => 40 + (i / (v.points.length - 1)) * (w - 80);
      const y = (p: number) => h - 50 - ((p - min) / (max - min || 1)) * (h - 120);
      const drawn = interpolate(frame, [10, Math.max(11, durationFrames * 0.75)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      const d = v.points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join("");
      return (
        <Stage>
          <div style={titleStyle}>{v.title}</div>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: stage.height - 190 * unit }}>
            {[0, 1, 2, 3].map((i) => (
              <path key={i} d={`M40 ${50 + (i * (h - 100)) / 3}H${w - 40}`} stroke={colors.inkFaint} strokeWidth={1} strokeDasharray="3 9" />
            ))}
            <path d={`M40 30V${h - 40}H${w - 30}`} stroke={colors.inkDim} strokeWidth={2} fill="none" />
            <path d={d} stroke={colors.ink} strokeWidth={5} fill="none" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - drawn} />
            {v.marks.map((m) => {
              const at = m.index / (v.points.length - 1);
              if (m.index < 0 || m.index >= v.points.length) return null;
              // 谷の点は下に書く。上に書くと前後の線に重なる
              const trough = [v.points[m.index - 1], v.points[m.index + 1]].every((n) => n === undefined || n > v.points[m.index]);
              return (
                <g key={m.index} opacity={clamp01((drawn - at + 0.06) * 16)}>
                  <circle cx={x(m.index)} cy={y(v.points[m.index])} r={10} fill={colors.accent} />
                  <text x={Math.min(w - 120, Math.max(120, x(m.index)))} y={y(v.points[m.index]) + (trough ? 44 : -24)} textAnchor="middle" fill={colors.ink} fontFamily={serif} fontSize={32}>
                    {m.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <div style={{ marginTop: 16 * unit, fontFamily: sans, fontSize: 26 * unit, color: colors.inkFaint }}>{v.note}</div>
        </Stage>
      );
    }
  }
};

export const SceneView: React.FC<Props> = (props) => (
  <AbsoluteFill>
    <Backdrop />
    <Reserve.Provider value={Boolean(props.art.accent)}>
      <Content {...props} />
    </Reserve.Provider>
    {props.art.accent && <Accent id={props.art.accent} frame={props.frame} cues={props.art.cues ?? []} at={props.art.accentAt} />}
  </AbsoluteFill>
);
