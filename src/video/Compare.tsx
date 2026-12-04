/** 作り直しの前後を左右に並べる確認用の映像。音声は作り直し後のもの。 */
import { AbsoluteFill, OffthreadVideo, staticFile } from "remotion";
import type { CompareProps } from "../shared/video";
import { sans, useFonts } from "./theme";

export const Compare: React.FC<CompareProps> = ({ title, before, after }) => {
  useFonts(title);
  return (
    <AbsoluteFill style={{ background: "#2b2b2b" }}>
      <div style={{ position: "absolute", top: 14, width: "100%", textAlign: "center", fontFamily: sans, fontSize: 30, color: "#fff" }}>{title}</div>
      {[
        { src: before, label: "作り直し前", left: 0, muted: true },
        { src: after, label: "作り直し後", left: 960, muted: false },
      ].map((side) => (
        <div key={side.label} style={{ position: "absolute", left: side.left, top: 70, width: 960 }}>
          <div style={{ height: 40, textAlign: "center", fontFamily: sans, fontSize: 26, color: "#ffd9a0" }}>{side.label}</div>
          <OffthreadVideo src={staticFile(side.src)} muted={side.muted} style={{ width: 956, height: 538, marginLeft: 2 }} />
        </div>
      ))}
    </AbsoluteFill>
  );
};
