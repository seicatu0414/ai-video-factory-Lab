import { Composition, registerRoot, Still } from "remotion";
import type { ContactSheetProps, SegmentProps, ThumbnailProps } from "../shared/video";
import { Compare } from "./Compare";
import { ThumbnailCasual, ThumbnailCompare, ThumbnailFormal } from "./thumbnail/Thumbnails";
import { Segment } from "./Segment";
import { ContactSheet, Thumbnail } from "./Stills";
import { StyleTest, type StyleTestProps } from "./storybook/v2/StyleTest";

const emptyArt = {
  visual: { type: "illustration" as const, motif: "water" as const },
  image: null,
  credit: null,
  illustrative: false,
  index: 0,
  heading: null,
};

const segmentDefaults: SegmentProps = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationFrames: 90,
  crossfadeFrames: 0,
  current: emptyArt,
  previous: null,
  subtitles: [],
  fadeIn: false,
  fadeOut: false,
  watermark: null,
};

const styleTestDefaults: StyleTestProps = {
  mode: "layers",
  pieces: { house1: "", house2: "", bank: "", tree: "", flatbg: "" },
  aspects: { house1: 1, house2: 1, bank: 1, tree: 1 },
};

const Root: React.FC = () => (
  <>
    {/* 画風の合成テスト用(本編の描画では使わない) */}
    <Composition id="StyleTest" component={StyleTest} width={1920} height={1080} fps={30} durationInFrames={270} defaultProps={styleTestDefaults} />
    <Composition
      id="Segment"
      component={Segment}
      width={segmentDefaults.width}
      height={segmentDefaults.height}
      fps={segmentDefaults.fps}
      durationInFrames={segmentDefaults.durationFrames}
      defaultProps={segmentDefaults}
      calculateMetadata={({ props }) => ({
        width: props.width,
        height: props.height,
        fps: props.fps,
        durationInFrames: props.durationFrames,
      })}
    />
    <Still
      id="Thumbnail"
      component={Thumbnail}
      width={1280}
      height={720}
      defaultProps={{ text: "", term: "", art: emptyArt, width: 1280, height: 720 } satisfies ThumbnailProps}
      calculateMetadata={({ props }) => ({ width: props.width, height: props.height })}
    />
    <Composition
      id="Compare"
      component={Compare}
      width={1920}
      height={660}
      fps={30}
      durationInFrames={30}
      defaultProps={{ title: "", before: "", after: "" }}
    />
    {[
        { id: "ThumbnailCasual", component: ThumbnailCasual },
        { id: "ThumbnailFormal", component: ThumbnailFormal },
      ].map((t) => (
        <Still
          key={t.id}
          id={t.id}
          component={t.component}
          width={1280}
          height={720}
          defaultProps={{ headline: "", tag: "", motif: "chart" as const, style: { background: ["#000", "#000"] as [string, string], headline: "#fff", stroke: "#000", accent: "#fff" }, width: 1280, height: 720 }}
        />
      ))}
    <Still id="ThumbnailCompare" component={ThumbnailCompare} width={1360} height={900} defaultProps={{ title: "", items: [] }} />
    <Still
      id="ContactSheet"
      component={ContactSheet}
      width={1000}
      height={600}
      defaultProps={{ title: "", frames: [], columns: 4, cellWidth: 480, cellHeight: 270 } satisfies ContactSheetProps}
      calculateMetadata={({ props }) => {
        const rows = Math.max(1, Math.ceil(props.frames.length / props.columns));
        return {
          width: props.columns * (props.cellWidth + 8) + 16,
          height: 24 + 40 + rows * (props.cellHeight + 36),
        };
      }}
    />
  </>
);

registerRoot(Root);
