import { describe, expect, it } from "vitest";
import { buildChromatic } from "@/instruments/harmonica/chromatic";
import {
  adjustmentHint,
  classifyDeviation,
  createReedCheck,
  REED_CHECK,
  reedCheckReducer,
  type ReedCheckState,
} from "@/instruments/harmonica/reed-check";
import { buildReport, reportToJson } from "@/instruments/harmonica/report";
import { buildRichter } from "@/instruments/harmonica/richter";
import { targetFrequency } from "@/instruments/harmonica/temperament";

const HOP_MS = 10.67;
const c = buildRichter("C");

/** Feeds a constant frequency (or silence) for `ms`; returns state and end time. */
function play(state: ReedCheckState, frequency: number | null, ms: number, start: number) {
  let s = state;
  let t = start;
  for (; t <= start + ms; t += HOP_MS) s = reedCheckReducer(s, { type: "reading", now: t, frequency });
  return { state: s, t };
}

const detuned = (hz: number, cents: number) => hz * 2 ** (cents / 1200);

describe("classifyDeviation (RF-H32)", () => {
  it.each([
    [0, "optimal"],
    [5, "optimal"],
    [-5, "optimal"],
    [5.01, "acceptable"],
    [-10, "acceptable"],
    [10.01, "out-of-tune"],
    [-29, "out-of-tune"],
  ] as const)("%f ¢ → %s", (cents, status) => {
    expect(classifyDeviation(cents)).toBe(status);
  });
});

describe("reed check state machine (RF-H30…H32, ARCH §5.1)", () => {
  it("starts with every reed pending and nothing listening", () => {
    const s = createReedCheck(c, 440, "equal");
    expect(s.results).toHaveLength(20);
    expect(s.results.every((r) => r.status === "pending")).toBe(true);
    expect(s.current).toBeNull();
  });

  it("measures a reed after 300 ms of stable pitch and advances (median cents)", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    expect(s.current).toBe(0);
    const target = s.results[0]!.targetHz;
    ({ state: s } = play(s, detuned(target, 3), REED_CHECK.stableMs + 20, 0));
    expect(s.results[0]).toMatchObject({ status: "optimal" });
    expect(s.results[0]!.cents).toBeCloseTo(3, 1);
    expect(s.results[0]!.measuredHz).toBeCloseTo(detuned(target, 3), 2);
    expect(s.current).toBe(1);
  });

  it("needs a break before the next reed: a sustained shared pitch is not re-used", () => {
    // Hole 2 draw and hole 3 blow are both G4 on a C harp.
    const index = c.reeds.findIndex((r) => r.hole === 2 && r.action === "draw");
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", index, now: 0 });
    let t: number;
    ({ state: s, t } = play(s, 392, 900, 0));
    expect(s.results[index]!.status).toBe("optimal");
    expect(s.current).toBe(index + 1);
    expect(s.results[index + 1]!.status).toBe("pending");
    // One silent frame re-arms; then the new reed is measured.
    ({ state: s, t } = play(s, null, 0, t + HOP_MS));
    ({ state: s } = play(s, 392, 320, t + HOP_MS));
    expect(s.results[index + 1]!.status).toBe("optimal");
  });

  it("does not accept an unstable pitch (σ ≥ 3 ¢)", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    const target = s.results[0]!.targetHz;
    for (let i = 0, t = 0; t < 1000; i++, t += HOP_MS) {
      s = reedCheckReducer(s, { type: "reading", now: t, frequency: detuned(target, i % 2 ? 8 : -8) });
    }
    expect(s.results[0]!.status).toBe("pending");
    expect(s.current).toBe(0);
  });

  it("CA-H05: blocks a reed with no valid reading within 3 s and moves on", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    ({ state: s } = play(s, null, 2900, 0));
    expect(s.results[0]!.status).toBe("pending");
    s = reedCheckReducer(s, { type: "tick", now: 3001 });
    expect(s.results[0]).toMatchObject({ status: "blocked", measuredHz: null, cents: null });
    expect(s.current).toBe(1);
  });

  it("blocks a reed whose pitch stays more than 50 ¢ off for 300 ms", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    const target = s.results[0]!.targetHz;
    ({ state: s } = play(s, detuned(target, 80), 320, 0));
    expect(s.results[0]!.status).toBe("blocked");
  });

  it("CA-H03 / CA-H04: draw 5 at −29.22 ¢ is optimal in just7 and out of tune in ET", () => {
    const index = c.reeds.findIndex((r) => r.hole === 5 && r.action === "draw");
    const f = 698.4565 * 2 ** (-29.22 / 1200);
    for (const [temperament, expected] of [
      ["just7", "optimal"],
      ["equal", "out-of-tune"],
    ] as const) {
      let s = reedCheckReducer(createReedCheck(c, 440, temperament), { type: "start", index, now: 0 });
      ({ state: s } = play(s, f, 320, 0));
      expect(s.results[index]!.status, temperament).toBe(expected);
      if (temperament === "equal") expect(s.results[index]!.cents).toBeCloseTo(-29.22, 1);
    }
  });

  it("lets the user retry and skip reeds", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    s = reedCheckReducer(s, { type: "skip", now: 10 });
    expect(s.current).toBe(1);
    expect(s.results[0]!.status).toBe("pending");
    const t1 = s.results[1]!.targetHz;
    ({ state: s } = play(s, detuned(t1, 20), 320, 10));
    expect(s.results[1]!.status).toBe("out-of-tune");
    s = reedCheckReducer(s, { type: "retry", index: 1, now: 500 });
    expect(s.current).toBe(1);
    expect(s.results[1]!.status).toBe("pending");
    ({ state: s } = play(s, t1, 320, 500));
    expect(s.results[1]!.status).toBe("optimal");
    // Next pending after 1 is 2; skipped reed 0 is revisited at the end.
    expect(s.current).toBe(2);
  });

  it("finishes when no reed is pending; CA-H06 report has 20 / 64 reeds", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    let t = 0;
    while (s.current !== null) {
      const target = s.results[s.current]!.targetHz;
      ({ state: s, t } = play(s, null, 0, t + HOP_MS));
      ({ state: s, t } = play(s, target, 320, t + HOP_MS));
    }
    expect(s.results.every((r) => r.status === "optimal")).toBe(true);
    const report = buildReport(s, { model: "diatonic", key: "C", a4: 440, temperament: "equal", createdAt: new Date("2026-12-29T12:00:00Z") });
    expect(report.reeds).toHaveLength(20);
    expect(report.summary).toEqual({ pending: 0, optimal: 20, acceptable: 0, "out-of-tune": 0, blocked: 0 });

    const c16 = createReedCheck(buildChromatic(16), 440, "equal");
    expect(buildReport(c16, { model: "chromatic16", key: "C", a4: 440, temperament: "equal", createdAt: new Date() }).reeds).toHaveLength(64);
  });

  it("uses the temperament target for each reed", () => {
    const s = createReedCheck(c, 442, "just5");
    expect(s.results[2]!.targetHz).toBeCloseTo(targetFrequency(c.reeds[2]!, 442, "just5"), 9);
  });

  it("ignores readings while idle", () => {
    const s = createReedCheck(c, 440, "equal");
    expect(reedCheckReducer(s, { type: "reading", now: 0, frequency: 261.6 })).toBe(s);
    expect(reedCheckReducer(s, { type: "tick", now: 5000 })).toBe(s);
  });

  it("stop pauses without losing results", () => {
    let s = reedCheckReducer(createReedCheck(c, 440, "equal"), { type: "start", now: 0 });
    ({ state: s } = play(s, s.results[0]!.targetHz, 320, 0));
    s = reedCheckReducer(s, { type: "stop" });
    expect(s.current).toBeNull();
    expect(s.results[0]!.status).toBe("optimal");
  });
});

describe("adjustmentHint (RF-H32)", () => {
  it("suggests filing the tip to raise and the base to lower", () => {
    const base = { reed: c.reeds[0]!, targetHz: 261.63, measuredHz: 250 };
    expect(adjustmentHint({ ...base, status: "out-of-tune", cents: -20 })).toMatch(/punta/);
    expect(adjustmentHint({ ...base, status: "out-of-tune", cents: 20 })).toMatch(/base/);
    expect(adjustmentHint({ ...base, status: "optimal", cents: 1 })).toBeNull();
  });
});

describe("report JSON (RF-H34)", () => {
  it("is versioned and round-trips", () => {
    const s = createReedCheck(c, 440, "just7");
    const report = buildReport(s, { model: "diatonic", key: "C", a4: 440, temperament: "just7", createdAt: new Date("2026-12-29T12:00:00Z") });
    const parsed = JSON.parse(reportToJson(report));
    expect(parsed).toMatchObject({ schemaVersion: 1, model: "diatonic", key: "C", a4: 440, temperament: "just7", createdAt: "2026-12-29T12:00:00.000Z" });
    expect(parsed.reeds[0]).toMatchObject({ hole: 1, action: "blow", slide: false, note: "C4", midi: 60, status: "pending", measuredHz: null });
    expect(parsed.reeds[0].targetHz).toBeCloseTo(261.63, 2);
  });
});
