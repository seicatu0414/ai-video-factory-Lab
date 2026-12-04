import { AbsoluteFill, Img, staticFile } from "remotion";
import { balancedWrap, charLength } from "../shared/text";
import type { ContactSheetProps, ThumbnailProps } from "../shared/video";
import { Backdrop } from "./Backdrop";
import { Motif } from "./Motif";
import { colors, sans, serif, useFonts } from "./theme";

export const Thumbnail: React.FC<ThumbnailProps> = ({ text, term, art, width, height }) => {
  useFonts(text + term);
  // 改行は台本側の指定(\n)を優先する
  const lines = text.split("\n").flatMap((part) => balancedWrap(part, 9, 3));
  const longest = Math.max(...lines.map(charLength));
  const size = Math.min((width * 0.64) / longest, (height * 0.6) / lines.length);
  const motif = art.visual.type === "image" || art.visual.type === "illustration" || art.visual.type === "title" ? art.visual.motif : undefined;
  return (
    <AbsoluteFill>
      <Backdrop />
      {art.image ? (
        <Img src={staticFile(art.image)} style={{ position: "absolute", right: 0, width: "62%", height: "100%", objectFit: "cover", filter: "sepia(0.35) brightness(0.8) contrast(1.15)" }} />
      ) : (
        <div style={{ position: "absolute", right: -width * 0.1, top: height * 0.08, width: width * 0.72, height: height * 0.84, opacity: 0.9 }}>
          <Motif name={motif ?? "orbit"} frame={0} fps={30} />
        </div>
      )}
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${colors.night} 32%, rgba(19,17,16,0.78) 55%, rgba(19,17,16,0.05) 88%)` }} />
      <div style={{ position: "absolute", left: width * 0.055, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: sans, fontWeight: 700, fontSize: height * 0.055, color: colors.accent, letterSpacing: "0.12em", marginBottom: height * 0.03 }}>{term}</div>
        {lines.map((l, i) => (
          <div key={i} style={{ fontFamily: serif, fontWeight: 700, fontSize: size, lineHeight: 1.28, color: "#fbf4e4", whiteSpace: "nowrap", textShadow: "0 6px 24px #000, 0 2px 4px #000" }}>
            {l}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", inset: height * 0.025, border: `2px solid ${colors.inkFaint}` }} />
    </AbsoluteFill>
  );
};

export const ContactSheet: React.FC<ContactSheetProps> = ({ title, frames, columns, cellWidth, cellHeight }) => {
  useFonts(title + frames.map((f) => f.label).join(""));
  return (
    <AbsoluteFill style={{ background: "#2b2b2b", padding: 12 }}>
      <div style={{ height: 40, fontFamily: sans, fontSize: 22, color: "#fff" }}>{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, ${cellWidth}px)`, gap: 8 }}>
        {frames.map((f, i) => (
          <div key={i}>
            <Img src={f.image} style={{ width: cellWidth, height: cellHeight, objectFit: "contain", background: "#000", display: "block" }} />
            <div style={{ height: 28, fontFamily: sans, fontSize: 15, color: "#ddd", overflow: "hidden", whiteSpace: "nowrap" }}>{f.label}</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
