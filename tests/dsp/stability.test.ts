import { describe, expect, it } from "vitest";
import { StabilityTracker } from "@/dsp/stability";

const HOP_MS = 10.67;

/** Pushes one reading per hop for `durationMs`; returns the last timestamp. */
function feed(
  tracker: StabilityTracker,
  value: (i: number) => number,
  durationMs: number,
  start = 0,
): number {
  let last = start;
  for (let i = 0, t = start; t <= start + durationMs; i++, t += HOP_MS) {
    tracker.push(t, value(i));
    last = t;
  }
  return last;
}

describe("StabilityTracker (RN-05, RF-H31)", () => {
  it("is not stable before covering the window", () => {
    const s = new StabilityTracker(300);
    const end = feed(s, () => 0, 200);
    expect(s.isStable(end, 3)).toBe(false);
  });

  it("is stable after 300 ms of a steady value", () => {
    const s = new StabilityTracker(300);
    const end = feed(s, () => 1.5, 320);
    expect(s.isStable(end, 3)).toBe(true);
    const stats = s.stats();
    expect(stats.mean).toBeCloseTo(1.5, 9);
    expect(stats.std).toBeCloseTo(0, 9);
    expect(stats.median).toBeCloseTo(1.5, 9);
  });

  it("is unstable when the spread exceeds the threshold", () => {
    const s = new StabilityTracker(300);
    const end = feed(s, (i) => (i % 2 === 0 ? -5 : 5), 320);
    expect(s.isStable(end, 3)).toBe(false);
    expect(s.stats().std).toBeCloseTo(5, 0);
  });

  it("only keeps samples inside the sliding window", () => {
    const s = new StabilityTracker(300);
    feed(s, () => 40, 300);
    const end = feed(s, () => 2, 320, 310);
    expect(s.stats().mean).toBeCloseTo(2, 9);
    expect(s.isStable(end, 3)).toBe(true);
  });

  it("computes the median of an even-sized window", () => {
    const s = new StabilityTracker(1000);
    [4, 1, 3, 2].forEach((v, i) => s.push(i, v));
    expect(s.stats().median).toBe(2.5);
  });

  it("starts a new run after reset", () => {
    const s = new StabilityTracker(300);
    const end = feed(s, () => 0, 320);
    s.reset();
    s.push(end + HOP_MS, 0);
    expect(s.isStable(end + HOP_MS, 3)).toBe(false);
    expect(s.stats().count).toBe(1);
  });

  it("reports NaN statistics when empty", () => {
    const s = new StabilityTracker(300);
    expect(s.stats().count).toBe(0);
    expect(s.stats().mean).toBeNaN();
    expect(s.isStable(0, 3)).toBe(false);
  });
});
