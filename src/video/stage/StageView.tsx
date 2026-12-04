/** 出来事アニメの画面。上に短い見出し、中央いっぱいに場面、下に注記。 */
import { AbsoluteFill } from "remotion";
import { useVideoConfig } from "remotion";
import { STAGE_NOTE, stageSpec, type StageScene } from "../../domain/stage";
import { appear, colors, sans, serif } from "../theme";
import { makeBeat, type Beat } from "./kit";
import { BridgeGap, ChickenDays, LedgerBlank, OilTank, ShoreSwan, SwanScale, SwanSociety, SwanTaleb } from "./life";
import { BlockTower, BreakerStop, CrashBoard, DominoChain, DominoSpare, FloorRemoved, HouseBalloon, LeverageTower, RescuePool, RiskGauge, RulerGap, SellSlope, SpreadWiden } from "./market";
import { ExplainBuild, FogFactors, FogSigns, MemoryLayers, PrepareSpace, ResultReveal, RoadCollapse, RoadOpen, StoryThread, WalkStop } from "./mind";

const BODIES: Record<StageScene, React.FC<{ b: Beat }>> = {
  crash_board: CrashBoard,
  risk_gauge: RiskGauge,
  fog_signs: FogSigns,
  block_tower: BlockTower,
  sell_slope: SellSlope,
  breaker_stop: BreakerStop,
  domino_spare: DominoSpare,
  domino_chain: DominoChain,
  rescue_pool: RescuePool,
  floor_removed: FloorRemoved,
  leverage_tower: LeverageTower,
  spread_widen: SpreadWiden,
  house_balloon: HouseBalloon,
  ruler_gap: RulerGap,
  fog_factors: FogFactors,
  oil_tank: OilTank,
  road_collapse: RoadCollapse,
  memory_layers: MemoryLayers,
  result_reveal: ResultReveal,
  story_thread: StoryThread,
  explain_build: ExplainBuild,
  walk_stop: WalkStop,
  chicken_days: ChickenDays,
  bridge_gap: BridgeGap,
  ledger_blank: LedgerBlank,
  swan_taleb: SwanTaleb,
  swan_society: SwanSociety,
  swan_scale: SwanScale,
  road_open: RoadOpen,
  prepare_space: PrepareSpace,
  shore_swan: ShoreSwan,
};

export const StageView: React.FC<{ scene: StageScene; caption?: string; labels?: string[]; frame: number; cues: number[] }> = ({ scene, caption, labels, frame, cues }) => {
  const { fps } = useVideoConfig();
  const spec = stageSpec(scene);
  const Body = BODIES[scene];
  const beat = makeBeat(frame, fps, cues, labels ?? spec.labels);
  return (
    <AbsoluteFill>
      {caption && (
        <div style={{ position: "absolute", top: 62, width: "100%", textAlign: "center", fontFamily: serif, fontWeight: 700, fontSize: 70, color: colors.ink, letterSpacing: "0.1em", opacity: appear(frame, 4) }}>{caption}</div>
      )}
      <svg viewBox="0 0 1920 1080" style={{ position: "absolute", width: "100%", height: "100%", fontFamily: serif }}>
        <Body b={beat} />
      </svg>
      <div style={{ position: "absolute", top: "73.6%", width: "100%", textAlign: "center", fontFamily: sans, fontSize: 30, color: colors.inkDim }}>{spec.note ?? STAGE_NOTE}</div>
    </AbsoluteFill>
  );
};
