import { describe, expect, it } from "vitest";
import { LatencyMeter } from "@/audio/latency";

describe("LatencyMeter (RNF-01, ARCH §7.3)", () => {
  it("reports null percentiles before any sample", () => {
    expect(new LatencyMeter().snapshot()).toEqual({ count: 0, p50: null, p95: null });
  });

  it("computes p50 and p95 over recorded latencies", () => {
    const m = new LatencyMeter(200);
    for (let i = 1; i <= 100; i++) m.record(i);
    const s = m.snapshot();
    expect(s.count).toBe(100);
    expect(s.p50).toBe(50);
    expect(s.p95).toBe(95);
  });

  it("keeps only the most recent samples", () => {
    const m = new LatencyMeter(10);
    for (let i = 0; i < 10; i++) m.record(1000);
    for (let i = 0; i < 10; i++) m.record(5);
    expect(m.snapshot()).toEqual({ count: 10, p50: 5, p95: 5 });
  });

  it("ignores invalid samples", () => {
    const m = new LatencyMeter();
    m.record(Number.NaN);
    m.record(-3);
    expect(m.snapshot().count).toBe(0);
  });
});
