import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { ambientPad, applyGain, dbToGain, integratedLufs, normalize } from "../audio/dsp";
import { decodeWav, durationSec, encodeWav, type Pcm } from "../audio/wav";
import type { Config } from "../core/config";
import { hashFile, hashOf, readJson, readJsonIfExists, writeAtomic, writeJson } from "../core/fsx";
import { cacheDir, projectPaths, ROOT } from "../core/paths";
import type { Variant } from "../domain/project";
import type { Sentence } from "../domain/schema";
import type { TTSProvider } from "../providers/tts";
import { mixChapterMusic, readMusicDesign, type MusicResult } from "./music";
import { buildTimeline, toSrt, type Timeline } from "./timeline";

export interface SentenceAudio {
  sceneId: string;
  index: number;
  file: string;
  durationSec: number;
  /** 音量をそろえる前の測定値 */
  sourceLufs: number;
  gainDb: number;
  /** 合成直後の音声で振幅が上限に達したサンプル数 */
  clippedSamples?: number;
  cached: boolean;
  spoken: string;
  /** この文の読み上げに使った区分と話速 */
  pace?: string;
  speed?: number;
}

export interface AudioManifest {
  variant: string;
  provider: string;
  placeholder: boolean;
  credit: string;
  inputHash: string;
  /** 合成に使った話者とパラメータ */
  voice?: Record<string, unknown>;
  sentences: SentenceAudio[];
  mixFile: string;
  mixLufs: number;
  bgm: { source: string; license: string } | null;
  /** 章ごとのBGMを使った場合の内訳 */
  music?: MusicResult;
}

export function pronunciationDictionary(): [string, string][] {
  const file = path.join(ROOT, "config", "pronunciation.json");
  const words = readJsonIfExists<{ words: Record<string, string> }>(file)?.words ?? {};
  // 長い語を先に置換する
  return Object.entries(words).sort((a, b) => b[0].length - a[0].length);
}

export function spokenText(sentence: Sentence, dictionary: [string, string][]): string {
  if (sentence.reading) return sentence.reading;
  return dictionary.reduce((text, [from, to]) => text.split(from).join(to), sentence.text);
}

export const audioDir = (slug: string, variant: string) => path.join(projectPaths(slug).audio, variant);
export const timelineFile = (slug: string, variant: string) => path.join(audioDir(slug, variant), "timeline.json");
export const audioManifestFile = (slug: string, variant: string) => path.join(audioDir(slug, variant), "manifest.json");

/** 一文の音量を測り、全体で同じ大きさになるようにする。 */
const VOICE_LUFS = -18;

export async function synthesizeVariant(
  config: Config,
  tts: TTSProvider,
  slug: string,
  variant: Variant,
  options: { force?: boolean; forceScenes?: string[]; log?: (m: string) => void } = {},
): Promise<{ manifest: AudioManifest; timeline: Timeline }> {
  const log = options.log ?? (() => {});
  const { script, name } = variant;
  await tts.prepare();
  const dictionary = pronunciationDictionary();
  const sentences: SentenceAudio[] = [];
  const voices: Pcm[] = [];
  let generated = 0;

  for (const scene of script.scenes) {
    const force = options.force || options.forceScenes?.includes(scene.id);
    const speed = scene.pace ? config.tts.pace[scene.pace] : config.tts.speedScale;
    for (const [index, sentence] of scene.narration.entries()) {
      const spoken = spokenText(sentence, dictionary);
      // 話者IDと全パラメータをキーに含め、古い声を再利用しない
      const key = hashOf({ ...tts.signature(speed), spoken });
      const cacheFile = path.join(cacheDir("tts"), `${key}.wav`);
      if (force) rmSync(cacheFile, { force: true });
      let cached = existsSync(cacheFile);
      if (cached) {
        try {
          decodeWav(readFileSync(cacheFile));
        } catch {
          cached = false;
        }
      }
      if (!cached) {
        writeAtomic(cacheFile, await tts.synthesize(spoken, speed));
        generated++;
      }
      const pcm = decodeWav(readFileSync(cacheFile));
      if (pcm.sampleRate !== config.audio.sampleRate) {
        throw new Error(`音声のサンプリング周波数が想定外です: ${pcm.sampleRate}`);
      }
      const sourceLufs = integratedLufs(pcm);
      if (!Number.isFinite(sourceLufs)) throw new Error(`無音の音声が生成されました: ${name} ${scene.id} 「${sentence.text}」`);
      const gainDb = Math.max(-12, Math.min(12, VOICE_LUFS - sourceLufs));
      const adjusted = applyGain(pcm, dbToGain(gainDb));
      const relative = `audio/${name}/${scene.id}-${String(index + 1).padStart(2, "0")}.wav`;
      writeAtomic(path.join(projectPaths(slug).root, relative), encodeWav(adjusted));
      voices.push(adjusted);
      sentences.push({
        sceneId: scene.id,
        index,
        file: relative,
        durationSec: durationSec(adjusted),
        sourceLufs: Number(sourceLufs.toFixed(2)),
        gainDb: Number(gainDb.toFixed(2)),
        clippedSamples: pcm.channels[0].reduce((n, v) => n + (Math.abs(v) >= 0.999 ? 1 : 0), 0),
        cached,
        spoken,
        ...(scene.pace ? { pace: scene.pace } : {}),
        speed,
      });
    }
  }
  log(`  音声 ${name}: ${sentences.length} 文 (新規生成 ${generated}, 再利用 ${sentences.length - generated})`);

  const timeline = buildTimeline(config, name, script, sentences);
  const rate = config.audio.sampleRate;
  const total = Math.round((timeline.totalFrames / timeline.fps) * rate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const timed = timeline.scenes.flatMap((s) => s.sentences);
  voices.forEach((voice, i) => {
    const offset = Math.round(timed[i].startSec * rate);
    const data = voice.channels[0];
    for (let n = 0; n < data.length && offset + n < total; n++) {
      left[offset + n] += data[n];
      right[offset + n] += data[n];
    }
  });

  let bgm: AudioManifest["bgm"] = null;
  const bgmConfig = config.audio.bgm;
  let bgmHash = "none";
  let music: MusicResult | undefined;
  // 設計ファイルがある動画は曲を使う。Shorts は長尺と別の設計ファイルで指定する
  const chapterPlan = bgmConfig.enabled ? readMusicDesign(slug, name) : undefined;
  if (chapterPlan) {
    music = await mixChapterMusic(config, slug, variant, chapterPlan, timeline, [left, right], VOICE_LUFS, log);
    bgmHash = music.hash;
    bgm = music.tracks.length
      ? { source: music.tracks.map((t) => `${t.title} / ${t.author}`).join("、"), license: [...new Set(music.tracks.map((t) => t.license))].join("、") }
      : null;
  } else if (bgmConfig.enabled) {
    let loop: Pcm;
    if (bgmConfig.file) {
      const file = path.resolve(ROOT, bgmConfig.file);
      const rights = readJsonIfExists<{ license?: string; commercialAllowed?: boolean; source?: string }>(`${file}.license.json`);
      if (!rights?.license || rights.commercialAllowed !== true) {
        throw new Error(`BGMの権利情報がありません。${file}.license.json に license / source / commercialAllowed:true を記録してください。`);
      }
      loop = decodeWav(readFileSync(file));
      if (loop.sampleRate !== rate) throw new Error(`BGMは ${rate}Hz の16bit WAVにしてください。`);
      bgmHash = hashFile(file);
      bgm = { source: rights.source ?? bgmConfig.file, license: rights.license };
    } else {
      const seed = parseInt(hashOf(`${slug}/${name}`).slice(0, 6), 16);
      loop = ambientPad(rate, total / rate, seed);
      bgmHash = `generated:${seed % 3}`;
      bgm = { source: "本ソフトウェアが合成した環境音", license: "自作(外部素材なし)" };
    }
    const musicLufs = integratedLufs(loop);
    if (Number.isFinite(musicLufs)) {
      const gain = dbToGain(VOICE_LUFS - bgmConfig.levelBelowVoiceDb - musicLufs);
      const fade = Math.min(total >> 1, rate * 2);
      for (const [c, out] of [left, right].entries()) {
        const data = loop.channels[Math.min(c, loop.channels.length - 1)];
        for (let i = 0; i < total; i++) {
          const envelope = Math.min(1, i / fade, (total - i) / fade);
          out[i] += data[i % data.length] * gain * envelope;
        }
      }
    }
  }

  const mix = normalize({ sampleRate: rate, channels: [left, right] }, config.audio.targetLufs, config.audio.peakCeilingDb);
  const mixFile = `audio/${name}/mix.wav`;
  writeAtomic(path.join(projectPaths(slug).root, mixFile), encodeWav(mix));
  const manifest: AudioManifest = {
    variant: name,
    provider: tts.name,
    placeholder: tts.placeholder,
    credit: tts.placeholder ? "" : config.tts.credit,
    inputHash: hashOf({
      sentences: sentences.map((s) => ({ f: s.file, spoken: s.spoken, speed: s.speed })),
      voice: tts.signature(),
      audio: config.audio,
      timeline,
      bgmHash,
    }),
    voice: tts.signature(),
    sentences,
    mixFile,
    mixLufs: Number(integratedLufs(mix).toFixed(2)),
    bgm,
    ...(music ? { music } : {}),
  };
  writeJson(audioManifestFile(slug, name), manifest);
  writeJson(timelineFile(slug, name), timeline);
  writeAtomic(path.join(audioDir(slug, name), "subtitles.srt"), toSrt(timeline));
  return { manifest, timeline };
}

/** 台本が音声より新しくなっていないか確かめて読み込む。 */
export function loadAudio(slug: string, variant: Variant): { manifest: AudioManifest; timeline: Timeline } {
  const mf = audioManifestFile(slug, variant.name);
  if (!existsSync(mf)) throw new Error(`音声がありません。先に audio を実行してください (${variant.name})`);
  const manifest = readJson<AudioManifest>(mf);
  const timeline = readJson<Timeline>(timelineFile(slug, variant.name));
  const dictionary = pronunciationDictionary();
  const expected = variant.script.scenes.flatMap((s) =>
    s.narration.map((n, i) => `${s.id}/${i}/${n.text}/${spokenText(n, dictionary)}/${s.pace ?? ""}`),
  );
  const actual = timeline.scenes.flatMap((s) =>
    s.sentences.map((n) => {
      const made = manifest.sentences.find((m) => m.file === n.file);
      return `${s.id}/${n.index}/${n.text}/${made?.spoken}/${made?.pace ?? ""}`;
    }),
  );
  if (expected.join("\n") !== actual.join("\n")) {
    throw new Error(`台本が音声生成後に変更されています。audio を再実行してください (${variant.name})`);
  }
  return { manifest, timeline };
}
