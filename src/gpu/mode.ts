/**
 * 描画の処理方式。作品の仕様(解像度・fps・画質目標)とは別に、PCごとの設定として扱う。
 * 実測して決めた値は config/machine.json(Git 管理外)に置き、config/local.json で手動の上書きもできる。
 */
import path from "node:path";
import type { Config } from "../core/config";
import { ROOT } from "../core/paths";

export interface RenderMode {
  /** Chromium の描画。default はブラウザ任せ、swangle は CPU、angle は GPU */
  gl: "default" | "angle" | "swangle";
  encoder: "cpu" | "nvenc";
  /** NVENC は CRF を指定できないので、ビットレートで画質をそろえる */
  videoBitrate: string | null;
  concurrency: number | null;
}

export const machineFile = () => path.join(ROOT, "config", "machine.json");

export const modeOf = (config: Config): RenderMode => ({
  gl: config.video.gl,
  encoder: config.video.encoder,
  videoBitrate: config.video.videoBitrate,
  concurrency: config.video.concurrency,
});

/** どの PC でも使える CPU の方式。GPU の処理に失敗した場合の戻り先 */
export const cpuMode = (mode: RenderMode): RenderMode => ({ gl: "default", encoder: "cpu", videoBitrate: null, concurrency: mode.concurrency });

export const usesGpu = (mode: RenderMode) => mode.gl === "angle" || mode.encoder === "nvenc";

/** renderMedia に渡す指定 */
export function mediaOptions(mode: RenderMode, crf: number) {
  const encode =
    mode.encoder === "nvenc"
      ? { videoBitrate: (mode.videoBitrate ?? "6M") as `${number}M`, hardwareAcceleration: "required" as const }
      : { crf };
  return {
    ...encode,
    concurrency: mode.concurrency,
    ...(mode.gl === "default" ? {} : { chromiumOptions: { gl: mode.gl } }),
  };
}

/**
 * 区間のキャッシュを分ける鍵。並列数は出力を変えないので含めない。
 * 圧縮方式の違う区間は無劣化で連結できないため、方式が変われば作り直す。
 */
export function modeKey(mode: RenderMode): Record<string, string> {
  return {
    ...(mode.gl === "default" ? {} : { gl: mode.gl }),
    ...(mode.encoder === "cpu" ? {} : { encoder: mode.encoder, videoBitrate: mode.videoBitrate ?? "6M" }),
  };
}

export const modeLabel = (mode: RenderMode) =>
  [
    `描画 ${mode.gl === "default" ? "既定" : mode.gl === "angle" ? "GPU(angle)" : "CPU(swangle)"}`,
    `圧縮 ${mode.encoder === "nvenc" ? `NVENC ${mode.videoBitrate ?? "6M"}` : "CPU(libx264)"}`,
    `並列数 ${mode.concurrency ?? "自動"}`,
  ].join(" / ");
