/**
 * GPU の確認用。本編の描画コードとは別にまとめるので、ここを変えても本編の区間は作り直さない。
 * Probe は描画に使われている装置名を記録し、Heavy は負荷の高い演出の試作(粒子・ぼかし・発光)。
 */
import { useEffect, useRef, useState } from "react";
import { AbsoluteFill, Composition, continueRender, delayRender, random, registerRoot, useCurrentFrame, useVideoConfig } from "remotion";

const Probe: React.FC = () => {
  const [handle] = useState(() => delayRender("probe"));
  useEffect(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "WebGL を使えません";
    console.log(`GPU_RENDERER:${name}`);
    continueRender(handle);
  }, [handle]);
  return <AbsoluteFill style={{ background: "#131110" }} />;
};

/** 暴落の場面を想定した高負荷の試作。落ちる紙片1500枚と、ぼかし・発光の重ね合わせ */
const Heavy: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, width, height);
    for (let i = 0; i < 1500; i++) {
      const speed = 3 + random(`s${i}`) * 9;
      const y = ((random(`y${i}`) * height + frame * speed) % (height + 80)) - 40;
      const x = random(`x${i}`) * width + Math.sin(frame / 20 + i) * 40;
      c.save();
      c.translate(x, y);
      c.rotate(frame / 15 + i);
      c.shadowColor = "rgba(240,190,110,0.8)";
      c.shadowBlur = 18;
      c.fillStyle = i % 5 ? "rgba(231,220,195,0.75)" : "rgba(208,112,90,0.85)";
      c.fillRect(-14, -9, 28, 18);
      c.restore();
    }
  }, [frame, width, height]);
  return (
    <AbsoluteFill style={{ background: "#131110" }}>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: ((i * 520 + frame * (3 + i)) % (width + 600)) - 300,
            top: 150 + i * 190,
            width: 560,
            height: 340,
            borderRadius: "50%",
            background: i % 2 ? "rgba(192,138,74,0.5)" : "rgba(157,74,53,0.5)",
            filter: "blur(70px)",
          }}
        />
      ))}
      <canvas ref={canvas} width={width} height={height} />
      <svg viewBox="0 0 1920 1080" style={{ position: "absolute", width: "100%", height: "100%", filter: "drop-shadow(0 0 24px #d0705a)" }}>
        <path d="M120 320L520 260L800 380L1040 300L1300 760L1500 700L1800 900" stroke="#d0705a" strokeWidth={22} fill="none" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - Math.min(1, frame / 90)} />
      </svg>
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <>
    <Composition id="Probe" component={Probe} width={320} height={180} fps={30} durationInFrames={1} />
    <Composition id="Heavy" component={Heavy} width={1920} height={1080} fps={30} durationInFrames={150} />
  </>
);

registerRoot(Root);
