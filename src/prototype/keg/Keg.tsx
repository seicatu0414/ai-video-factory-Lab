/**
 * 比喩ミニアニメの試作:「火薬の樽の上に座っているようだ」の1場面を、語りの音声と字幕つきで確認する。
 * 2026-11-26 に運営者が承認し、場面の描画は本編と共通の src/video/metaphor/ を使う。
 */
import { AbsoluteFill, Audio, Composition, registerRoot, Sequence, staticFile, useCurrentFrame } from "remotion";
import { subtitleChunks } from "../../shared/text";
import { Backdrop } from "../../video/Backdrop";
import { MetaphorStage } from "../../video/metaphor/scenes";
import { colors, sans, useFonts } from "../../video/theme";

export type KegProps = {
  sentence: string;
  leadFrames: number;
  voiceFrames: number;
  durationFrames: number;
  /** 動作のきっかけ(語りの言葉が読まれるフレーム) */
  cues: { walk: number; arrive: number; sit: number; reveal: number };
};

const Scene: React.FC<KegProps> = (props) => {
  const frame = useCurrentFrame();
  useFonts(JSON.stringify(props) + "火薬の樽の上に");
  const { cues } = props;
  const cue = subtitleChunks(props.sentence, 28);
  const total = cue.reduce((a, c) => a + c.join("").length, 0);
  let done = 0;
  const current =
    cue.find((c) => {
      done += c.join("").length;
      return frame - props.leadFrames < (props.voiceFrames * done) / total;
    }) ?? cue[cue.length - 1];

  return (
    <AbsoluteFill style={{ background: colors.night }}>
      <Backdrop />
      <MetaphorStage scene="barrel_sit" caption="火薬の樽の上に" frame={frame} cues={[cues.walk, cues.arrive, cues.sit, cues.reveal]} />
      {frame >= props.leadFrames - 4 && (
        <div style={{ position: "absolute", bottom: 60, width: "100%", display: "flex", justifyContent: "center" }}>
          <div style={{ background: "rgba(8,7,6,0.72)", padding: "12px 28px", borderRadius: 6, textAlign: "center" }}>
            {current.map((l, i) => (
              <div key={i} style={{ fontFamily: sans, fontWeight: 500, fontSize: 52, lineHeight: 1.55, color: "#f6efe0", whiteSpace: "nowrap" }}>
                {l}
              </div>
            ))}
          </div>
        </div>
      )}
      <Sequence from={props.leadFrames}>
        <Audio src={staticFile("voice.wav")} />
      </Sequence>
    </AbsoluteFill>
  );
};

const defaults: KegProps = { sentence: "", leadFrames: 18, voiceFrames: 150, durationFrames: 210, cues: { walk: 0, arrive: 60, sit: 90, reveal: 150 } };

registerRoot(() => (
  <Composition
    id="Keg"
    component={Scene}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={defaults.durationFrames}
    defaultProps={defaults}
    calculateMetadata={({ props }) => ({ durationInFrames: props.durationFrames })}
  />
));
