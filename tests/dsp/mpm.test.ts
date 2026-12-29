import { describe, expect, it } from "vitest";
import { McLeodPitchDetector } from "@/dsp/mpm";
import { centsError, sine } from "@tests/fixtures/signals";

const SR = 48000;

describe("McLeodPitchDetector API (RF-T01)", () => {
  it("detects A4 and reports clarity near 1 for a pure sine", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500 });
    const r = d.detect(sine(440, SR, 2048));
    expect(r).not.toBeNull();
    expect(Math.abs(centsError(r!.frequency, 440))).toBeLessThan(1);
    expect(r!.clarity).toBeGreaterThan(0.95);
    expect(r!.tau).toBeCloseTo(SR / 440, 1);
  });

  it("returns null for silence", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500 });
    expect(d.detect(new Float32Array(2048))).toBeNull();
  });

  it("never reports a frequency outside [fMin, fMax]", () => {
    // A 3000 Hz sine is also periodic at 1000 Hz; the bound limits the lag search.
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 200, fMax: 1000 });
    for (const f of [3000, 150, 90]) {
      const r = d.detect(sine(f, SR, 2048));
      if (r) {
        expect(r.frequency).toBeGreaterThanOrEqual(200 * 0.97);
        expect(r.frequency).toBeLessThanOrEqual(1000 * 1.03);
      }
    }
  });

  it("reuses the same result object (no allocation per call)", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500 });
    const a = d.detect(sine(440, SR, 2048));
    const b = d.detect(sine(220, SR, 2048));
    expect(a).toBe(b);
    expect(Math.abs(centsError(b!.frequency, 220))).toBeLessThan(1);
  });

  it("can be reconfigured to a larger window", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500 });
    d.configure({ sampleRate: SR, windowSize: 4096, fMin: 25, fMax: 4500 });
    expect(d.windowSize).toBe(4096);
    const r = d.detect(sine(41.2, SR, 4096));
    expect(Math.abs(centsError(r!.frequency, 41.2))).toBeLessThan(1);
  });

  it("rejects input of the wrong length and invalid configs", () => {
    const d = new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500 });
    expect(() => d.detect(new Float32Array(1000))).toThrow(RangeError);
    expect(
      () => new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 500, fMax: 100 }),
    ).toThrow(RangeError);
    expect(
      () => new McLeodPitchDetector({ sampleRate: SR, windowSize: 2048, fMin: 40, fMax: 4500, k: 1.5 }),
    ).toThrow(RangeError);
  });
});
