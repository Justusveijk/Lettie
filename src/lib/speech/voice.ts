import { existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import type { OfflineTts } from "sherpa-onnx-node";

/**
 * Lettie's own voice: the open speech model Supertonic 3, run on our own server, so the text of a
 * letter goes to no other company. Justus chose speaker 4 by ear ("Free 1, calm", 27 Dec 2026).
 * scripts/get-voice.mjs fetches the model before a build. Without it there is no voice here, and the
 * app falls back to the phone's own.
 */
const SPEAKER = 4;
const SPEED = 0.95;
/** More steps sound a little cleaner and take longer in proportion. */
const STEPS = Number(process.env.LETTIE_VOICE_STEPS) || 8;

/** The model speaks softly (-24 LUFS); this brings it to the level of other speech on a phone. */
const LOUDER = 2.2;

const file = (name: string) => join(process.cwd(), "voice-model", name);

let loading: Promise<OfflineTts> | null = null;

function voice(): Promise<OfflineTts> {
  loading ??= (async () => {
    const { default: sherpa } = await import("sherpa-onnx-node");
    return sherpa.OfflineTts.createAsync({
      model: {
        supertonic: {
          durationPredictor: file("duration_predictor.int8.onnx"),
          textEncoder: file("text_encoder.int8.onnx"),
          vectorEstimator: file("vector_estimator.int8.onnx"),
          vocoder: file("vocoder.int8.onnx"),
          ttsJson: file("tts.json"),
          unicodeIndexer: file("unicode_indexer.bin"),
          voiceStyle: file("voice.bin"),
        },
        numThreads: Math.min(4, availableParallelism()),
        debug: false,
        provider: "cpu",
      },
    });
  })().catch((err) => {
    loading = null; // try again at the next request
    throw err;
  });
  return loading;
}

export const hasVoice = () => existsSync(file("vocoder.int8.onnx"));

/** One piece of text (see speechParts) as a WAV file. */
export async function speak(text: string): Promise<Buffer> {
  const tts = await voice();
  const { samples, sampleRate } = await tts.generateAsync({
    text,
    enableExternalBuffer: false,
    generationConfig: { sid: SPEAKER, speed: SPEED, numSteps: STEPS, extra: { lang: "nl" } },
  });
  if (!samples.length) throw new Error("the voice made no sound");
  return wav(halve(samples).map((s) => s * LOUDER), sampleRate / 2);
}

/** 22 kHz is plenty for speech and halves the download. The filter keeps "s" sounds from turning harsh. */
const FILTER = (() => {
  const half = 15;
  const taps = Array.from({ length: 2 * half + 1 }, (_, i) => {
    const x = i - half;
    const sinc = x === 0 ? 0.5 : Math.sin((Math.PI * x) / 2) / (Math.PI * x);
    return sinc * (0.54 + 0.46 * Math.cos((Math.PI * x) / half));
  });
  const sum = taps.reduce((a, b) => a + b, 0);
  return taps.map((t) => t / sum);
})();

export function halve(x: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(x.length / 2));
  const half = (FILTER.length - 1) / 2;
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let k = 0; k < FILTER.length; k++) sum += FILTER[k] * (x[2 * i + k - half] ?? 0);
    out[i] = sum;
  }
  return out;
}

export function wav(samples: Float32Array, rate: number): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return b;
}
