import { describe, expect, it } from "vitest";
import { McLeodPitchDetector } from "@/dsp/mpm";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import { chromaticResolver, ReadingPipeline } from "@/dsp/reading-pipeline";
import {
  centsError,
  harmonic,
  RICH_HARMONICS,
  sine,
  WEAK_FUNDAMENTAL,
  whiteNoise,
  withNoise,
} from "@tests/fixtures/signals";

const SR = 48000;
const DEFAULT_CLARITY_THRESHOLD = 0.85; // RN-03

function detector(w: number): McLeodPitchDetector {
  return new McLeodPitchDetector({ sampleRate: SR, windowSize: w, fMin: w === 4096 ? 25 : 45, fMax: 4500 });
}

describe("MPM robustness (RNF-02, RNF-03, RN-03)", () => {
  // Noise criterion (ARCHITECTURE §7.1, approved 2026-12-29): judged on the value the
  // app displays — the 300 ms median of the ReadingPipeline — because single-frame
  // ±1 ¢ at 20 dB is below the Cramér–Rao bound at B0 (σ ≈ 0.57 ¢ for W = 4096).
  const NOISE_NOTES = [30.87, 41.2, 82.41, 196, 440, 2093] as const;
  const NOISE_CRITERIA = [
    { snrDb: 30, p95Cents: 1 },
    { snrDb: 20, p95Cents: 1.5 },
  ] as const;
  const SEEDS = 20;
  const HOP = 512;
  const HOPS = Math.ceil((0.3 * SR) / HOP) + 2;

  for (const { snrDb, p95Cents } of NOISE_CRITERIA) {
    it(`displayed reading within ±${p95Cents} ¢ (p95) at ${snrDb} dB SNR, no gross errors`, () => {
      for (const f of NOISE_NOTES) {
        const w = f < 80 ? 4096 : 2048;
        const d = detector(w);
        const errors: number[] = [];
        for (let seed = 1; seed <= SEEDS; seed++) {
          const len = w + HOP * HOPS;
          const x = withNoise(harmonic(f, SR, len, RICH_HARMONICS, seed), snrDb, seed + 500);
          const pipeline = new ReadingPipeline(chromaticResolver);
          let reading = null;
          for (let h = 0; h < HOPS; h++) {
            const r = d.detect(x.subarray(h * HOP, h * HOP + w));
            expect(r, `${f} Hz seed ${seed}`).not.toBeNull();
            expect(r!.clarity).toBeGreaterThanOrEqual(DEFAULT_CLARITY_THRESHOLD);
            expect(Math.abs(centsError(r!.frequency, f)), `gross error ${f} Hz`).toBeLessThan(50);
            reading = pipeline.push(
              { type: "pitch", frequency: r!.frequency, clarity: r!.clarity, rmsDb: -20 },
              (h * HOP * 1000) / SR,
            );
          }
          expect(reading?.stable, `${f} Hz seed ${seed} stable`).toBe(true);
          const displayedHz = reading!.target!.frequency * 2 ** (reading!.stableCents! / 1200);
          errors.push(Math.abs(centsError(displayedHz, f)));
        }
        errors.sort((a, b) => a - b);
        const p95 = errors[Math.ceil(SEEDS * 0.95) - 1]!;
        expect(p95, `${f} Hz @ ${snrDb} dB`).toBeLessThanOrEqual(p95Cents);
      }
    }, 60_000);
  }

  it("makes zero octave errors with a weak fundamental from B0 to C8", () => {
    const octaveErrors: string[] = [];
    for (let midi = 23; midi <= 108; midi++) {
      const f = midiToFrequency(midi, 440);
      const w = f < 80 ? 4096 : 2048;
      for (let seed = 1; seed <= 3; seed++) {
        const r = detector(w).detect(harmonic(f, SR, w, WEAK_FUNDAMENTAL, seed * 101 + midi));
        const err = r ? centsError(r.frequency, f) : Number.NaN;
        if (!(Math.abs(err) < 600)) octaveErrors.push(`${noteName(midi)} seed ${seed}: ${err.toFixed(1)} ¢`);
      }
    }
    expect(octaveErrors).toEqual([]);
  });

  it("gives no reading for silence", () => {
    expect(detector(2048).detect(new Float32Array(2048))).toBeNull();
    expect(detector(4096).detect(new Float32Array(4096))).toBeNull();
  });

  it("reports clarity below the default threshold for pure noise", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = detector(2048).detect(whiteNoise(2048, seed));
      expect(r === null || r.clarity < DEFAULT_CLARITY_THRESHOLD, `seed ${seed}`).toBe(true);
    }
  });

  it("handles a pure sine at the lowest guaranteed note with the minimum periods", () => {
    const r = detector(4096).detect(sine(30.8677, SR, 4096, 1.1));
    expect(Math.abs(centsError(r!.frequency, 30.8677))).toBeLessThanOrEqual(1);
  });
});
