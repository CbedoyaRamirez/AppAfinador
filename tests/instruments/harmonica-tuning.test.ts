import { describe, expect, it } from "vitest";
import { centsBetween, midiToFrequency } from "@/dsp/note-math";
import { classifyBend, findMatches } from "@/instruments/harmonica/bend-classifier";
import { buildChromatic } from "@/instruments/harmonica/chromatic";
import { buildRichter } from "@/instruments/harmonica/richter";
import { effectiveTemperament, targetFrequency, TEMPERAMENTS } from "@/instruments/harmonica/temperament";

const c = buildRichter("C");
const reed = (hole: number, action: "blow" | "draw") => c.reeds.find((r) => r.hole === hole && r.action === action)!;

describe("temperaments (SPEC §4.4, RN-H03)", () => {
  // Offsets vs ET by role, from SPEC §4.4.
  const EXPECTED: [number, "blow" | "draw", number, number][] = [
    // hole, action, just5, just7
    [1, "blow", 0, 0],
    [2, "blow", -13.69, -13.69],
    [3, "blow", 1.96, 1.96],
    [2, "draw", 1.96, 1.96],
    [1, "draw", 3.91, 3.91],
    [3, "draw", -11.73, -11.73],
    [5, "draw", -1.96, -29.22],
    [6, "draw", 5.87, 5.87],
    [9, "draw", -1.96, -29.22],
    [10, "draw", 5.87, 5.87],
    [7, "draw", -11.73, -11.73],
  ];

  it.each(EXPECTED)("hole %i %s: just5 %f, just7 %f", (hole, action, j5, j7) => {
    expect(TEMPERAMENTS.just5(reed(hole, action))).toBeCloseTo(j5, 2);
    expect(TEMPERAMENTS.just7(reed(hole, action))).toBeCloseTo(j7, 2);
    expect(TEMPERAMENTS.equal(reed(hole, action))).toBe(0);
  });

  it("applies offsets relative to the key in every key", () => {
    const g = buildRichter("G");
    const draw5 = g.reeds.find((r) => r.hole === 5 && r.action === "draw")!;
    expect(TEMPERAMENTS.just7(draw5)).toBeCloseTo(-29.22, 2);
  });

  it("targetFrequency = f_ET · 2^(offset/1200) with the A4 reference", () => {
    const r = reed(5, "draw");
    expect(targetFrequency(r, 440, "equal")).toBeCloseTo(698.46, 2);
    expect(centsBetween(targetFrequency(r, 440, "just7"), midiToFrequency(r.midi, 440))).toBeCloseTo(-29.22, 2);
    expect(targetFrequency(reed(1, "blow"), 442, "just5")).toBeCloseTo(midiToFrequency(60, 442), 9);
  });

  it("forces equal temperament on chromatic models", () => {
    expect(effectiveTemperament("chromatic12", "just7")).toBe("equal");
    expect(effectiveTemperament("diatonic", "just7")).toBe("just7");
  });
});

describe("classifyBend (RF-H20…H22)", () => {
  it("CA-H01: 369.99 Hz on hole 2 is a ½-step draw bend (F#4), 0 ¢", () => {
    const m = classifyBend(369.99, 2, c, 440);
    expect(m).toMatchObject({ kind: "bend", action: "draw", steps: 1, midi: 66 });
    if (m.kind !== "out-of-hole") expect(Math.abs(m.cents)).toBeLessThan(1);
  });

  it("recognises naturals and deeper bends with residual cents", () => {
    expect(classifyBend(392 * 2 ** (8 / 1200), 2, c, 440)).toMatchObject({ kind: "natural", action: "draw", steps: 0 });
    expect(classifyBend(329.63, 2, c, 440)).toMatchObject({ kind: "natural", action: "blow" });
    const whole = classifyBend(349.23 * 2 ** (-20 / 1200), 2, c, 440);
    expect(whole).toMatchObject({ kind: "bend", steps: 2 });
    if (whole.kind !== "out-of-hole") expect(whole.cents).toBeCloseTo(-20, 0);
    expect(classifyBend(415.3, 3, c, 440)).toMatchObject({ kind: "bend", steps: 3, midi: 68 });
    expect(classifyBend(1864.66, 10, c, 440)).toMatchObject({ kind: "bend", action: "blow", steps: 2 });
  });

  it("marks pitches more than 50 ¢ from every note of the hole as out-of-hole", () => {
    // Hole 4 overdraw-ish region / unrelated note.
    expect(classifyBend(midiToFrequency(78, 440), 4, c, 440)).toMatchObject({ kind: "out-of-hole" });
  });

  it("supports slide notes on chromatic harmonicas", () => {
    const c12 = buildChromatic(12);
    expect(classifyBend(midiToFrequency(61, 440), 1, c12, 440)).toMatchObject({ kind: "natural", action: "blow", slide: true });
  });
});

describe("findMatches (RF-H11)", () => {
  it("highlights both holes that share a pitch (G4 = blow 3 = draw 2)", () => {
    const m = findMatches(392, c, 440).map((x) => `${x.hole}${x.action}${x.steps}`);
    expect(m.sort()).toEqual(["2draw0", "3blow0"]);
  });

  it("includes bends and returns nothing off-scale", () => {
    expect(findMatches(440, c, 440).map((x) => `${x.hole}${x.action}${x.steps}`)).toEqual(["3draw2"]);
    // Eb4 does not exist on a C Richter (no overblows in scope).
    expect(findMatches(midiToFrequency(63, 440), c, 440)).toEqual([]);
    expect(findMatches(100, c, 440)).toEqual([]);
  });
});
