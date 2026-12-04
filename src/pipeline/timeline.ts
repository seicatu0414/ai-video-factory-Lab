import type { Config } from "../core/config";
import type { Script } from "../domain/schema";
import { charLength, subtitleChunks } from "../shared/text";
import { subtitleLayout, type SubtitleCue } from "../shared/video";

export interface TimedSentence {
  index: number;
  text: string;
  startSec: number;
  endSec: number;
  /** output/<slug>/ からの相対パス */
  file: string;
}

export interface TimedScene {
  id: string;
  startFrame: number;
  durationFrames: number;
  sentences: TimedSentence[];
}

export interface Timeline {
  variant: string;
  fps: number;
  totalFrames: number;
  width: number;
  height: number;
  crossfadeFrames: number;
  scenes: TimedScene[];
}

export interface Timing {
  leadInSec: number;
  sentencePauseSec: number;
  scenePauseSec: number;
  tailSec: number;
  crossfadeSec: number;
}

export function timingFor(config: Config, kind: Script["kind"]): Timing {
  return kind === "long" ? config.video : config.shortsVideo;
}

/**
 * 音声の長さからシーンの開始フレームと長さを決める。
 * シーン境界をフレームにそろえるので、区間ごとに描画して連結しても同期がずれない。
 */
export function buildTimeline(
  config: Config,
  variant: string,
  script: Script,
  audio: { sceneId: string; index: number; file: string; durationSec: number }[],
): Timeline {
  const { fps } = config.video;
  const timing = timingFor(config, script.kind);
  const size = script.kind === "long" ? config.video.long : config.video.short;
  let startFrame = 0;
  const scenes = script.scenes.map((scene, s): TimedScene => {
    const sceneStart = startFrame / fps;
    let t = sceneStart + (s === 0 ? timing.leadInSec : 0);
    const sentences = scene.narration.map((n, i): TimedSentence => {
      const a = audio.find((x) => x.sceneId === scene.id && x.index === i);
      if (!a) throw new Error(`音声がありません: ${variant} ${scene.id} #${i + 1}`);
      const timed = { index: i, text: n.text, startSec: t, endSec: t + a.durationSec, file: a.file };
      const last = i === scene.narration.length - 1;
      const pause =
        n.pauseAfterSec ??
        (last
          ? s === script.scenes.length - 1
            ? timing.tailSec
            : timing.scenePauseSec
          : timing.sentencePauseSec);
      t = timed.endSec + pause;
      return timed;
    });
    const durationFrames = Math.max(1, Math.ceil((t - sceneStart) * fps - 1e-6));
    const result = { id: scene.id, startFrame, durationFrames, sentences };
    startFrame += durationFrames;
    return result;
  });
  return {
    variant,
    fps,
    totalFrames: startFrame,
    ...size,
    crossfadeFrames: Math.round(timing.crossfadeSec * fps),
    scenes,
  };
}

/** シーン内の相対フレームで字幕の表示区間を返す。 */
export function subtitleCues(timeline: Timeline, scene: TimedScene): SubtitleCue[] {
  const { fps, width, height } = timeline;
  const { perLine } = subtitleLayout(width, height);
  const frame = (sec: number) =>
    Math.min(scene.durationFrames, Math.max(0, Math.round(sec * fps) - scene.startFrame));
  return scene.sentences.flatMap((s) => {
    const chunks = subtitleChunks(s.text, perLine);
    const total = chunks.reduce((a, c) => a + charLength(c.join("")), 0);
    let done = 0;
    return chunks.map((lines) => {
      const from = s.startSec + ((s.endSec - s.startSec) * done) / total;
      done += charLength(lines.join(""));
      const to = s.startSec + ((s.endSec - s.startSec) * done) / total;
      return { from: frame(from), to: frame(done === total ? to + 0.2 : to), lines };
    });
  });
}

export function toSrt(timeline: Timeline): string {
  const stamp = (frame: number) => {
    const ms = Math.round((frame / timeline.fps) * 1000);
    const part = (v: number, w = 2) => String(v).padStart(w, "0");
    return `${part(Math.floor(ms / 3600000))}:${part(Math.floor(ms / 60000) % 60)}:${part(Math.floor(ms / 1000) % 60)},${part(ms % 1000, 3)}`;
  };
  return timeline.scenes
    .flatMap((scene) =>
      subtitleCues(timeline, scene).map((c) => ({
        ...c,
        from: c.from + scene.startFrame,
        to: c.to + scene.startFrame,
      })),
    )
    .map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.lines.join("\n")}\n`)
    .join("\n");
}
