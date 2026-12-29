import { mulberry32 } from "./prng";

/** Pure sine with peak amplitude 1. */
export function sine(frequency: number, sampleRate: number, length: number, phase = 0): Float32Array {
  const out = new Float32Array(length);
  const w = (2 * Math.PI * frequency) / sampleRate;
  for (let i = 0; i < length; i++) out[i] = Math.sin(w * i + phase);
  return out;
}

/**
 * Sum of harmonics: amplitudes[0] is the fundamental, amplitudes[k] is harmonic k+1.
 * Phases are seeded-random so the detector is not tuned to one waveform shape.
 */
export function harmonic(
  frequency: number,
  sampleRate: number,
  length: number,
  amplitudes: readonly number[],
  seed = 1,
): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(length);
  amplitudes.forEach((amp, k) => {
    const f = frequency * (k + 1);
    if (f >= sampleRate / 2) return;
    const w = (2 * Math.PI * f) / sampleRate;
    const phase = rand() * 2 * Math.PI;
    for (let i = 0; i < length; i++) out[i] = (out[i] ?? 0) + amp * Math.sin(w * i + phase);
  });
  return normalize(out);
}

/** Harmonics 2–6 with decreasing amplitude (SPEC RNF-02). */
export const RICH_HARMONICS = [1, 0.5, 0.33, 0.25, 0.2, 0.17] as const;

/** Fundamental weaker than its overtones, typical of bass strings (RNF-03). */
export const WEAK_FUNDAMENTAL = [0.3, 1, 0.7, 0.5, 0.35, 0.2] as const;

export function whiteNoise(length: number, seed = 7): Float32Array {
  const rand = mulberry32(seed);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rand() * 2 - 1;
  return out;
}

export function rms(signal: Float32Array): number {
  let sum = 0;
  for (const v of signal) sum += v * v;
  return Math.sqrt(sum / signal.length);
}

/** Scales a signal so its RMS equals the given dBFS. */
export function atDbfs(signal: Float32Array, dbfs: number): Float32Array {
  const target = 10 ** (dbfs / 20);
  const current = rms(signal);
  const out = new Float32Array(signal.length);
  const g = current > 0 ? target / current : 0;
  for (let i = 0; i < signal.length; i++) out[i] = (signal[i] ?? 0) * g;
  return out;
}

/** Adds noise to a signal at the given SNR (dB). */
export function withNoise(signal: Float32Array, snrDb: number, seed = 11): Float32Array {
  const noise = whiteNoise(signal.length, seed);
  const gain = rms(signal) / (rms(noise) * 10 ** (snrDb / 20));
  const out = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) out[i] = (signal[i] ?? 0) + gain * (noise[i] ?? 0);
  return out;
}

function normalize(signal: Float32Array): Float32Array {
  let peak = 0;
  for (const v of signal) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < signal.length; i++) signal[i] = (signal[i] ?? 0) / peak;
  return signal;
}

/** Frequency `cents` away from `f`. */
export function detune(f: number, cents: number): number {
  return f * 2 ** (cents / 1200);
}

/** Error in cents between a measured and an expected frequency. */
export function centsError(measured: number, expected: number): number {
  return 1200 * Math.log2(measured / expected);
}
