import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import type { StorybookScene } from "../../domain/storybook";
import { Caption, Design, makeSB, PaperFinish, type SB } from "./kit";
import { SCENES } from "./scenes/index";
import { NIGHT, type Cam } from "./v2/popup";
import { SETS, type SetId } from "./v2/sets";

export interface SceneProps {
  b: SB;
  W: number;
  H: number;
  frame: number;
}

export interface SetTone {
  up?: number;
  boom?: number;
  bust?: number;
  fold?: number;
  dim?: number;
  /** 旧名: 色あせ(=bust) */
  fade?: number;
  cam?: Partial<Cam>;
}

export interface SceneDef {
  /** 舞台セット。"town:boom" のように姿を付けられる */
  background: string;
  tone?: (b: SB) => SetTone;
  Body: React.FC<SceneProps>;
  portrait?: boolean;
}

export const StorybookView: React.FC<{
  scene: StorybookScene;
  background?: { asset: string; video?: string };
  caption?: string;
  labels?: string[];
  frame: number;
  cues: number[];
}> = ({ scene, caption, labels, frame, cues }) => {
  const { fps, width, height } = useVideoConfig();
  const def = SCENES[scene];
  const portrait = height > width;
  const W = portrait ? 1080 : 1920;
  const H = portrait ? 1920 : 1080;
  const b = makeSB(frame, fps, cues, labels ?? []);
  const [setId, look] = def.background.split(":") as [SetId, string | undefined];
  const tone = def.tone?.(b) ?? {};
  // ゆっくり漂うカメラ。層ごとの視差で奥行きが出る
  const drift: Cam = { x: Math.sin(frame / 260) * 36, y: Math.sin(frame / 330) * 8, zoom: 1.02 };
  const cam: Cam = { ...drift, ...(tone.cam ?? {}) };
  const Set = SETS[setId] ?? SETS.blank;
  const state = {
    frame,
    cam,
    up: tone.up ?? 1,
    boom: Math.max(tone.boom ?? 0, look === "boom" ? 1 : 0),
    bust: Math.max(tone.bust ?? tone.fade ?? 0, look === "bust" ? 1 : 0),
    fold: tone.fold ?? 0,
    dim: tone.dim ?? 0,
  };
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Design w={W} h={H}>
        {portrait ? (
          <div style={{ position: "absolute", left: (W - 1920) / 2, top: 170, width: 1920, height: 1080, transform: "scale(1.35)", transformOrigin: "50% 0%" }}>
            <Set {...state} W={1920} H={1080} />
          </div>
        ) : (
          <Set {...state} W={W} H={H} />
        )}
        <def.Body b={b} W={W} H={H} frame={frame} />
        <PaperFinish w={W} h={H} />
        <Caption text={caption} w={W} frame={frame} y={portrait ? 250 : 70} />
      </Design>
    </AbsoluteFill>
  );
};
