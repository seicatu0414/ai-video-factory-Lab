import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { encodeWav } from "../audio/wav";
import { expandEnv, type Config } from "../core/config";
import { fetchRetry } from "../core/net";

export interface TTSProvider {
  readonly name: string;
  /** 仮音声。公開用の動画には使えない */
  readonly placeholder: boolean;
  /** 音声に影響する設定。キャッシュキーと制作記録に使う。prepare の後に呼ぶ */
  signature(speed?: number): Record<string, unknown>;
  prepare(): Promise<void>;
  /** speed を省略すると基準の話速を使う */
  synthesize(text: string, speed?: number): Promise<Buffer>;
}

/** 長尺と Shorts に共通の AudioQuery の指定値。変えられるのは話速だけ */
export function voiceQuery(config: Config, speed?: number) {
  const t = config.tts;
  return {
    speedScale: speed ?? t.speedScale,
    pitchScale: t.pitchScale,
    intonationScale: t.intonationScale,
    volumeScale: t.volumeScale,
    pauseLengthScale: t.pauseLengthScale,
    prePhonemeLength: t.prePhonemeLength,
    postPhonemeLength: t.postPhonemeLength,
  };
}

export class VoicevoxTTS implements TTSProvider {
  readonly name = "voicevox";
  readonly placeholder = false;
  private engineVersion = "unknown";
  private styleId: number | undefined;
  private unsupported: string[] = [];

  /** styleIdOverride は話者の試聴ファイルを作る場合にだけ指定する */
  constructor(
    private readonly config: Config,
    private readonly styleIdOverride?: number,
  ) {}

  signature(speed?: number) {
    const t = this.config.tts;
    return {
      provider: this.name,
      engine: this.engineVersion,
      speakerName: t.speakerName,
      styleName: t.styleName,
      speaker: this.styleId,
      ...voiceQuery(this.config, speed),
      rate: this.config.audio.sampleRate,
    };
  }

  private async version(): Promise<string | undefined> {
    try {
      // 合成直後のエンジンは応答が遅れることがあるので、停止と誤認しない長さで待つ
      const res = await fetch(`${this.config.tts.baseUrl}/version`, { signal: AbortSignal.timeout(10_000) });
      return res.ok ? String(await res.json()) : undefined;
    } catch {
      return undefined;
    }
  }

  /** エンジンが起動していなければ、ローカルのエンジンを起動して待つ。 */
  private async connect(): Promise<void> {
    // 長い音量処理の後は、使い回した接続が切れていて一度目だけ失敗することがある
    let version = (await this.version()) ?? (await this.version());
    if (!version) {
      const { engineDir, baseUrl, autoStart } = this.config.tts;
      const url = new URL(baseUrl);
      const exe = path.join(expandEnv(engineDir), process.platform === "win32" ? "run.exe" : "run");
      const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
      if (!autoStart || !local || !existsSync(exe)) {
        throw new Error(
          `VOICEVOX エンジンに接続できません (${baseUrl})。エンジンを起動するか、config の tts.engineDir を確認してください。` +
            `動作確認だけなら --tts mock を使えます。`,
        );
      }
      console.log("  VOICEVOX エンジンを起動しています...");
      const gpu = this.config.tts.useGpu ? ["--use_gpu"] : [];
      const child = spawn(exe, ["--host", "127.0.0.1", "--port", url.port || "50021", ...gpu], {
        cwd: path.dirname(exe),
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.unref();
      for (let i = 0; i < 90 && !version; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        version = await this.version();
      }
      if (!version) throw new Error("VOICEVOX エンジンが90秒以内に起動しませんでした。");
    }
    this.engineVersion = version;
  }

  async speakers(): Promise<{ name: string; id: number; style: string }[]> {
    await this.connect();
    const res = await fetchRetry(`${this.config.tts.baseUrl}/speakers`);
    const list = (await res.json()) as { name: string; styles: { name: string; id: number }[] }[];
    return list.flatMap((s) => s.styles.map((st) => ({ name: s.name, id: st.id, style: st.name })));
  }

  /** 話者名とスタイル名から ID を確定する。見つからなくても別の声には切り替えない */
  async prepare(): Promise<void> {
    if (this.styleIdOverride !== undefined) {
      await this.connect();
      this.styleId = this.styleIdOverride;
      return;
    }
    const { speakerName, styleName } = this.config.tts;
    const found = (await this.speakers()).find((s) => s.name === speakerName && s.style === styleName);
    if (!found) {
      throw new Error(
        `指定の声「${speakerName}(${styleName})」がエンジンにありません。別の声には自動で切り替えません。` +
          `接続先 ${this.config.tts.baseUrl} と VOICEVOX の話者一覧を確認してください。`,
      );
    }
    this.styleId = found.id;
  }

  async synthesize(text: string, speed?: number): Promise<Buffer> {
    if (this.styleId === undefined) await this.prepare();
    const { baseUrl } = this.config.tts;
    const speaker = String(this.styleId);
    const queryUrl = `${baseUrl}/audio_query?${new URLSearchParams({ text, speaker })}`;
    const query = (await (await fetchRetry(queryUrl, { method: "POST" })).json()) as Record<string, unknown>;
    const wanted = voiceQuery(this.config, speed);
    for (const [key, value] of Object.entries(wanted)) {
      if (!(key in query) && !this.unsupported.includes(key)) {
        this.unsupported.push(key);
        console.warn(`  注意: このエンジンは ${key} に対応していません (指定値 ${value} は反映されません)`);
      }
    }
    Object.assign(query, wanted, { outputSamplingRate: this.config.audio.sampleRate, outputStereo: false });
    const res = await fetchRetry(
      `${baseUrl}/synthesis?speaker=${speaker}`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(query) },
      { timeoutMs: 180_000 },
    );
    return Buffer.from(await res.arrayBuffer());
  }

  /** エンジンが対応していない指定値 */
  get ignoredSettings(): string[] {
    return this.unsupported;
  }
}

/** テストと環境構築前の確認用。文字数に応じた長さの控えめな信号音を返す。 */
export class MockTTS implements TTSProvider {
  readonly name = "mock";
  readonly placeholder = true;
  constructor(private readonly config: Config) {}

  signature(speed?: number) {
    return { provider: this.name, speed: speed ?? this.config.tts.speedScale, rate: this.config.audio.sampleRate, v: 1 };
  }

  async prepare(): Promise<void> {}

  async synthesize(text: string, speed?: number): Promise<Buffer> {
    const rate = this.config.audio.sampleRate;
    const seconds = Math.max(
      0.5,
      ([...text].length * 60) / (this.config.quality.charsPerMinute * (speed ?? this.config.tts.speedScale)),
    );
    const samples = new Float32Array(Math.round(seconds * rate));
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const syllable = Math.max(0, Math.sin(Math.PI * ((t * 6) % 1)));
      const edge = Math.min(1, t / 0.03, (seconds - t) / 0.03);
      samples[i] = 0.12 * edge * syllable * Math.sin(2 * Math.PI * 180 * t);
    }
    return encodeWav({ sampleRate: rate, channels: [samples] });
  }
}

export function createTTS(config: Config): TTSProvider {
  return config.tts.provider === "mock" ? new MockTTS(config) : new VoicevoxTTS(config);
}
