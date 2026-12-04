import "@fontsource/noto-serif-jp/500.css";
import "@fontsource/noto-serif-jp/700.css";
import "@fontsource/noto-sans-jp/500.css";
import "@fontsource/noto-sans-jp/700.css";
import { useEffect, useState } from "react";
import { continueRender, delayRender, interpolate } from "remotion";

export const colors = {
  night: "#131110",
  nightWarm: "#221d18",
  ink: "#e7dcc3",
  inkDim: "#a7997d",
  inkFaint: "#6d624f",
  accent: "#c08a4a",
  red: "#9d4a35",
};

export const serif = '"Noto Serif JP", serif';
export const sans = '"Noto Sans JP", sans-serif';

/** 画面に出る文字を含むフォント分割ファイルの読み込みを待ってから描画する。 */
export function useFonts(text: string): void {
  const [handle] = useState(() => delayRender("fonts", { timeoutInMilliseconds: 120_000 }));
  useEffect(() => {
    const sample = `${text}0123456789年月第章出典イメージ概念図「」、。比喩の表現です(実際の出来事の再現ではありません)火薬元の高さ跳ね返り上昇取り戻す底?白安心日目$!?`;
    Promise.all(
      [`500 40px ${serif}`, `700 40px ${serif}`, `500 40px ${sans}`, `700 40px ${sans}`].map((f) =>
        document.fonts.load(f, sample),
      ),
    )
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle));
  }, [handle, text]);
}

export const appear = (frame: number, start: number, length = 20) =>
  interpolate(frame, [start, start + length], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
