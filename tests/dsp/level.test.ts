import { describe, expect, it } from "vitest";
import { MIN_DBFS, rms, toDbfs } from "@/dsp/level";
import { atDbfs, sine } from "@tests/fixtures/signals";

describe("level (RN-03)", () => {
  it("computes RMS of a full-scale sine as 1/√2", () => {
    expect(rms(sine(440, 48000, 48000))).toBeCloseTo(Math.SQRT1_2, 4);
  });

  it("converts to dBFS", () => {
    expect(toDbfs(1)).toBe(0);
    expect(toDbfs(0.1)).toBeCloseTo(-20, 9);
    expect(toDbfs(rms(atDbfs(sine(100, 48000, 4800), -50)))).toBeCloseTo(-50, 6);
  });

  it("floors silence at MIN_DBFS instead of -Infinity", () => {
    expect(toDbfs(0)).toBe(MIN_DBFS);
    expect(toDbfs(rms(new Float32Array(1024)))).toBe(MIN_DBFS);
  });
});
