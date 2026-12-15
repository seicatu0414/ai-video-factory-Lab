import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { subtitleLayout, type SegmentProps } from "../shared/video";
import { SceneView } from "./SceneView";
import { appear, colors, sans, serif, useFonts } from "./theme";

export const Segment: React.FC<SegmentProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  useFonts(JSON.stringify(props));
  const portrait = height > width;
  const unit = Math.min(width, height) / 1080;
  const { current, previous, crossfadeFrames, durationFrames, subtitles } = props;
  const mix = previous && crossfadeFrames > 0 ? appear(frame, 0, crossfadeFrames) : 1;
  const cue = subtitles.find((c) => frame >= c.from && frame < c.to);
  const { fontSize } = subtitleLayout(width, height);
  const black = Math.max(
    props.fadeIn ? 1 - appear(frame, 0, 18) : 0,
    props.fadeOut ? appear(frame, durationFrames - 30, 29) : 0,
  );

  return (
    <AbsoluteFill style={{ background: colors.night }}>
      {previous && mix < 1 && (
        <SceneView art={previous} frame={previous.durationFrames + frame} durationFrames={previous.durationFrames} />
      )}
      <AbsoluteFill style={{ opacity: mix }}>
        <SceneView art={current} frame={frame} durationFrames={durationFrames} />
      </AbsoluteFill>
      {current.heading && (
        <div
          style={{
            position: "absolute",
            left: width * (portrait ? 0.07 : 0.045),
            top: height * (portrait ? 0.075 : 0.045),
            fontFamily: serif,
            fontSize: 30 * unit,
            color: current.visual.type === "storybook" ? "#3f2f22" : colors.inkDim,
            letterSpacing: "0.16em",
            borderLeft: `3px solid ${colors.accent}`,
            paddingLeft: 18 * unit,
            ...(current.visual.type === "storybook" ? { background: "rgba(244,234,214,0.88)", padding: `${6 * unit}px ${16 * unit}px ${6 * unit}px ${18 * unit}px`, boxShadow: "2px 3px 6px rgba(58,40,24,0.3)" } : {}),
            opacity: props.headingFade === false ? 1 : appear(frame, 6),
          }}
        >
          {current.heading}
        </div>
      )}
      {cue && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            // Shorts は下部の操作UIに隠れない高さに置く
            ...(portrait ? { top: height * 0.655 } : { bottom: height * 0.055 }),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            opacity: interpolate(frame, [cue.from, cue.from + 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          }}
        >
          <div style={{ background: "rgba(8,7,6,0.72)", padding: `${fontSize * 0.22}px ${fontSize * 0.55}px`, borderRadius: 6, textAlign: "center" }}>
            {cue.lines.map((l, i) => (
              <div key={i} style={{ fontFamily: sans, fontWeight: 500, fontSize, lineHeight: 1.55, color: "#f6efe0", whiteSpace: "nowrap" }}>
                {l}
              </div>
            ))}
          </div>
        </div>
      )}
      {props.watermark && (
        <div
          style={{
            position: "absolute",
            right: width * 0.035,
            top: height * (portrait ? 0.035 : 0.045),
            fontFamily: sans,
            fontSize: 24 * unit,
            color: colors.inkDim,
            border: `1px solid ${colors.inkFaint}`,
            padding: `${3 * unit}px ${12 * unit}px`,
          }}
        >
          {props.watermark}
        </div>
      )}
      {black > 0 && <AbsoluteFill style={{ background: "#000", opacity: black }} />}
    </AbsoluteFill>
  );
};
