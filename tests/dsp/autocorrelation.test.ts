import { describe, expect, it } from "vitest";
import { Autocorrelator } from "@/dsp/autocorrelation";
import { whiteNoise } from "@tests/fixtures/signals";

function directAutocorrelation(x: Float32Array, maxLag: number): Float64Array {
  const r = new Float64Array(maxLag + 1);
  for (let tau = 0; tau <= maxLag; tau++) {
    let s = 0;
    for (let j = 0; j + tau < x.length; j++) s += (x[j] ?? 0) * (x[j + tau] ?? 0);
    r[tau] = s;
  }
  return r;
}

describe("Autocorrelator (FFT-based, ADR-01)", () => {
  it.each([256, 2048, 4096])("matches direct autocorrelation for W=%i", (w) => {
    const x = whiteNoise(w, w);
    const ac = new Autocorrelator(w);
    const r = ac.compute(x);
    const expected = directAutocorrelation(x, w - 1);
    const scale = expected[0] ?? 1;
    for (let tau = 0; tau < w; tau++) {
      expect(Math.abs((r[tau] ?? 0) - (expected[tau] ?? 0)) / scale).toBeLessThan(1e-9);
    }
  });

  it("returns the same buffer on every call (no allocation)", () => {
    const ac = new Autocorrelator(512);
    const a = ac.compute(whiteNoise(512, 1));
    const b = ac.compute(whiteNoise(512, 2));
    expect(a).toBe(b);
  });

  it("rejects inputs of the wrong length", () => {
    expect(() => new Autocorrelator(512).compute(new Float32Array(100))).toThrow();
  });
});
