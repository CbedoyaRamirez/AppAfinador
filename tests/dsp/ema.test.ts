import { describe, expect, it } from "vitest";
import { Ema } from "@/dsp/ema";

describe("Ema (RN-04)", () => {
  it("starts at the first sample", () => {
    const ema = new Ema(0.3);
    expect(ema.value).toBeNull();
    expect(ema.next(10)).toBe(10);
  });

  it("applies y = α·x + (1 − α)·y", () => {
    const ema = new Ema(0.3);
    ema.next(10);
    expect(ema.next(20)).toBeCloseTo(13, 9);
    expect(ema.next(20)).toBeCloseTo(15.1, 9);
  });

  it("resets to an empty state", () => {
    const ema = new Ema(0.5);
    ema.next(4);
    ema.reset();
    expect(ema.value).toBeNull();
    expect(ema.next(-8)).toBe(-8);
  });

  it("accepts α only in [0.1, 0.9]", () => {
    expect(() => new Ema(0.05)).toThrow(RangeError);
    expect(() => new Ema(0.95)).toThrow(RangeError);
    const ema = new Ema(0.3);
    expect(() => {
      ema.alpha = 1;
    }).toThrow(RangeError);
    ema.alpha = 0.9;
    expect(ema.alpha).toBe(0.9);
  });
});
