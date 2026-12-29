import { describe, expect, it } from "vitest";
import { McLeodPitchDetector } from "@/dsp/mpm";
import { harmonic, RICH_HARMONICS, whiteNoise, WEAK_FUNDAMENTAL } from "@tests/fixtures/signals";

// RNF-01 compute budget: < 5 ms per analysis; CLAUDE.md DSP rule 3: no allocation.
const SR = 48000;
const RUNS = 200;
const BUDGET_MS = 5;

function medianMs(fn: () => void): number {
  for (let i = 0; i < 20; i++) fn(); // warm-up / JIT
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return times[RUNS >> 1]!;
}

describe("MPM performance (RNF-01)", () => {
  const cases = [
    { label: "W=4096 B0 harmonics", w: 4096, signal: harmonic(30.87, SR, 4096, RICH_HARMONICS) },
    { label: "W=2048 C8 weak fundamental", w: 2048, signal: harmonic(4186, SR, 2048, WEAK_FUNDAMENTAL) },
    { label: "W=4096 white noise (worst case)", w: 4096, signal: whiteNoise(4096) },
  ] as const;

  for (const { label, w, signal } of cases) {
    it(`${label}: median detect() < ${BUDGET_MS} ms`, () => {
      const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: w, fMin: 25, fMax: 4500 });
      const ms = medianMs(() => d.detect(signal));
      console.log(`${label}: ${ms.toFixed(3)} ms`);
      expect(ms).toBeLessThan(BUDGET_MS);
    });
  }

  it("keeps the same internal buffers and result object across calls", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 4096, fMin: 25, fMax: 4500 });
    const internals = d as unknown as Record<string, unknown>;
    const names = ["nsdf", "m", "keyMaxima", "approxHeights", "autocorrelator", "result"];
    const before = names.map((n) => internals[n]);
    const first = d.detect(harmonic(55, SR, 4096, RICH_HARMONICS));
    for (let i = 0; i < 50; i++) d.detect(harmonic(41.2 + i, SR, 4096, RICH_HARMONICS, i));
    d.detect(whiteNoise(4096, 3));
    const last = d.detect(harmonic(98, SR, 4096, RICH_HARMONICS));
    expect(names.map((n) => internals[n])).toEqual(before);
    names.forEach((n, i) => expect(internals[n]).toBe(before[i]));
    expect(last).toBe(first);
  });
});
