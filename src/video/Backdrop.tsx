import { useMemo } from "react";
import { AbsoluteFill, random } from "remotion";
import { colors } from "./theme";

/** 紙の粒子。乱数の種を固定しているので毎回同じ画になる。 */
function usePaperTexture(): string {
  return useMemo(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const data = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const v = random(`grain-${i}`);
      data.data.set([231, 220, 195, v > 0.5 ? Math.floor((v - 0.5) * 34) : 0], i * 4);
    }
    ctx.putImageData(data, 0, 0);
    return canvas.toDataURL();
  }, []);
}

export const Backdrop: React.FC = () => {
  const grain = usePaperTexture();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, ${colors.nightWarm}, ${colors.night} 72%)` }}>
      <AbsoluteFill style={{ backgroundImage: `url(${grain})`, opacity: 0.55 }} />
    </AbsoluteFill>
  );
};
