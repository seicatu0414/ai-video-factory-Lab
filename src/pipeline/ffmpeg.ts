import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

/** Remotion に同梱の FFmpeg を使う。FFMPEG_PATH / FFPROBE_PATH で差し替え可能。 */
export function ffBinary(name: "ffmpeg" | "ffprobe"): string {
  const override = process.env[`${name.toUpperCase()}_PATH`];
  if (override) return override;
  const target =
    process.platform === "win32"
      ? "win32-x64-msvc"
      : process.platform === "darwin"
        ? `darwin-${process.arch}`
        : `linux-${process.arch}-gnu`;
  const dir = path.dirname(require.resolve(`@remotion/compositor-${target}/package.json`));
  const file = path.join(dir, process.platform === "win32" ? `${name}.exe` : name);
  if (!existsSync(file)) throw new Error(`${name} が見つかりません。${name.toUpperCase()}_PATH を指定してください。`);
  return file;
}

export function run(name: "ffmpeg" | "ffprobe", args: string[]): Promise<{ stdout: string; stderr: string }> {
  const file = ffBinary(name);
  const env = { ...process.env, LD_LIBRARY_PATH: path.dirname(file), DYLD_LIBRARY_PATH: path.dirname(file) };
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 64 * 1024 * 1024, env, windowsHide: true }, (error, stdout, stderr) => {
      if (error) reject(new Error(`${name} が失敗しました: ${stderr.slice(-2000) || error.message}`));
      else resolve({ stdout, stderr });
    });
  });
}

export interface MediaInfo {
  video?: { codec: string; width: number; height: number; fps: number; frames: number; durationSec: number };
  audio?: { codec: string; sampleRate: number; channels: number; durationSec: number };
  durationSec: number;
}

export async function probe(file: string): Promise<MediaInfo> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]);
  const data = JSON.parse(stdout) as { streams: Record<string, string>[]; format: { duration: string } };
  const v = data.streams.find((s) => s.codec_type === "video");
  const a = data.streams.find((s) => s.codec_type === "audio");
  const ratio = (r: string) => {
    const [n, d] = r.split("/").map(Number);
    return d ? n / d : n;
  };
  return {
    durationSec: Number(data.format.duration),
    video: v && {
      codec: v.codec_name,
      width: Number(v.width),
      height: Number(v.height),
      fps: ratio(v.avg_frame_rate),
      frames: Number(v.nb_frames),
      durationSec: Number(v.duration),
    },
    audio: a && {
      codec: a.codec_name,
      sampleRate: Number(a.sample_rate),
      channels: Number(a.channels),
      durationSec: Number(a.duration),
    },
  };
}
