/** レンダラーに渡すデータ。1区間 = 1シーン。 */
import type { AccentId } from "./accent";
import type { AnyVisual } from "./beats";

export interface SceneArt {
  visual: AnyVisual;
  /** 図解の要素が現れるフレーム(shared/beats の cueTargets と同じ順) */
  cues?: number[];
  /** バンドルの公開フォルダ内の画像名。無ければ版画風イラストを描く */
  image: string | null;
  credit: string | null;
  /** 余白の補助アニメ。あるときは図版の領域を狭めて場所を空ける */
  accent?: AccentId;
  /** 補助アニメが動き出すフレーム(語りの言葉に合わせる) */
  accentAt?: number;
  /** AI生成画像には「イメージ」と表示する */
  illustrative: boolean;
  /** 動き方をシーンごとに変えるための番号 */
  index: number;
  heading: string | null;
}

export interface SubtitleCue {
  from: number;
  to: number;
  lines: string[];
}

export type SegmentProps = {
  width: number;
  height: number;
  fps: number;
  durationFrames: number;
  crossfadeFrames: number;
  current: SceneArt;
  previous: (SceneArt & { durationFrames: number }) | null;
  subtitles: SubtitleCue[];
  fadeIn: boolean;
  fadeOut: boolean;
  /** 同じシーン内でビートが変わる場合は、章の見出しを出し直さない */
  headingFade?: boolean;
  /** 画面隅の小さな表示(サンプル、仮音声など) */
  watermark: string | null;
};

export type ThumbnailProps = {
  text: string;
  term: string;
  art: SceneArt;
  width: number;
  height: number;
};

export type ThumbnailStyle = {
  background: [string, string];
  headline: string;
  stroke: string;
  accent: string;
};

export type ThumbnailVariantProps = {
  headline: string;
  tag: string;
  english?: string;
  motif: "swan" | "chart" | "storybook";
  style: ThumbnailStyle;
  width: number;
  height: number;
};

export type ThumbnailCompareProps = {
  title: string;
  items: { image: string; label: string }[];
};

export type CompareProps = {
  title: string;
  /** 公開フォルダ内の切り出し済み動画の名前 */
  before: string;
  after: string;
};

export type ContactSheetProps = {
  title: string;
  frames: { image: string; label: string }[];
  columns: number;
  cellWidth: number;
  cellHeight: number;
};

export const subtitleLayout = (width: number, height: number) =>
  width >= height
    ? { perLine: 28, fontSize: Math.round(height * 0.048) }
    : { perLine: 15, fontSize: Math.round(width * 0.056) };
