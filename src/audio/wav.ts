/** 浮動小数(-1..1)のモノラル/ステレオ PCM と WAV の相互変換。 */

export interface Pcm {
  sampleRate: number;
  channels: Float32Array[];
}

export function decodeWav(buf: Buffer): Pcm {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("WAV形式ではありません");
  }
  let offset = 12;
  let format: { channels: number; sampleRate: number; bits: number; code: number } | undefined;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      format = {
        code: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === "data") {
      if (!format) throw new Error("WAVの fmt チャンクがありません");
      if (format.bits !== 16 || (format.code !== 1 && format.code !== 0xfffe)) {
        throw new Error(`16bit PCM 以外は未対応です (code=${format.code}, bits=${format.bits})`);
      }
      const available = Math.min(size, buf.length - body);
      const frames = Math.floor(available / (2 * format.channels));
      const channels = Array.from({ length: format.channels }, () => new Float32Array(frames));
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < format.channels; c++) {
          channels[c][i] = buf.readInt16LE(body + (i * format.channels + c) * 2) / 32768;
        }
      }
      return { sampleRate: format.sampleRate, channels };
    }
    offset = body + size + (size % 2);
  }
  throw new Error("WAVの data チャンクがありません");
}

export function encodeWav({ sampleRate, channels }: Pcm): Buffer {
  const n = channels.length;
  const frames = channels[0].length;
  const buf = Buffer.alloc(44 + frames * n * 2);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write("WAVEfmt ", 8, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(n, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * n * 2, 28);
  buf.writeUInt16LE(n * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(frames * n * 2, 40);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < n; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]));
      buf.writeInt16LE(Math.round(v * 32767), 44 + (i * n + c) * 2);
    }
  }
  return buf;
}

export const durationSec = (pcm: Pcm): number => pcm.channels[0].length / pcm.sampleRate;
