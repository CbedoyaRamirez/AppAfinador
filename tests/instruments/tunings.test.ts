import { describe, expect, it } from "vitest";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import { FILTER_PRESETS } from "@/dsp/presets";
import { INSTRUMENTS, TUNINGS, getTuning, tuningsFor } from "@/instruments/tunings/catalog";
import { guidedResolver, nearestString } from "@/instruments/tunings/resolve";

// Oracle: docs/SPEC.md §3.3 (low → high).
const EXPECTED: Record<string, string> = {
  "guitar6-standard": "E2 A2 D3 G3 B3 E4",
  "guitar6-drop-d": "D2 A2 D3 G3 B3 E4",
  "guitar6-drop-c": "C2 G2 C3 F3 A3 D4",
  "guitar6-open-g": "D2 G2 D3 G3 B3 D4",
  "guitar6-open-d": "D2 A2 D3 F#3 A3 D4",
  "guitar6-dadgad": "D2 A2 D3 G3 A3 D4",
  "guitar6-half-step-down": "D#2 G#2 C#3 F#3 A#3 D#4",
  "guitar7-standard": "B1 E2 A2 D3 G3 B3 E4",
  "guitar7-drop-a": "A1 E2 A2 D3 G3 B3 E4",
  "guitar8-standard": "F#1 B1 E2 A2 D3 G3 B3 E4",
  "bass4-standard": "E1 A1 D2 G2",
  "bass4-drop-d": "D1 A1 D2 G2",
  "bass5-standard": "B0 E1 A1 D2 G2",
  "bass6-standard": "B0 E1 A1 D2 G2 C3",
};

describe("tuning catalog (SPEC §3.3, RF-T10)", () => {
  it("contains exactly the 14 specified tunings", () => {
    expect(TUNINGS.map((t) => t.id).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.entries(EXPECTED))("%s matches the SPEC", (id, notes) => {
    const tuning = getTuning(id);
    expect(tuning.strings.map((m) => noteName(m)).join(" ")).toBe(notes);
  });

  it("matches SPEC frequencies for the extremes (A4 = 440)", () => {
    expect(midiToFrequency(getTuning("bass5-standard").strings[0]!, 440)).toBeCloseTo(30.87, 2);
    expect(midiToFrequency(getTuning("guitar8-standard").strings[0]!, 440)).toBeCloseTo(46.25, 2);
    expect(midiToFrequency(getTuning("guitar6-standard").strings[5]!, 440)).toBeCloseTo(329.63, 2);
  });

  it("assigns string counts consistent with each instrument", () => {
    for (const t of TUNINGS) {
      const instrument = INSTRUMENTS.find((i) => i.id === t.instrument);
      expect(instrument, t.id).toBeDefined();
      expect(t.strings.length, t.id).toBe(instrument!.strings);
      expect([...t.strings].sort((a, b) => a - b), `${t.id} low → high`).toEqual([...t.strings]);
    }
  });

  it("uses the filter preset of RF-T14 for each instrument family", () => {
    for (const t of TUNINGS) {
      const expected = t.instrument.startsWith("bass")
        ? "bass"
        : t.instrument === "guitar6"
          ? "guitar"
          : "guitar-extended";
      expect(t.filterPreset, t.id).toBe(expected);
    }
  });

  it("every preset can detect the lowest string of its tunings", () => {
    for (const t of TUNINGS) {
      const preset = FILTER_PRESETS[t.filterPreset];
      const lowest = midiToFrequency(t.strings[0]!, 432);
      const highest = midiToFrequency(t.strings.at(-1)!, 445);
      expect(lowest, t.id).toBeGreaterThanOrEqual(preset.fMin);
      expect(highest, t.id).toBeLessThanOrEqual(preset.fMax);
      expect(lowest, t.id).toBeGreaterThan(preset.highpassHz);
      // ≥ 2 periods of the lowest note fit in the window at 44.1 kHz (RN-07).
      expect(preset.windowSize / 44100, t.id).toBeGreaterThanOrEqual(2 / lowest);
    }
  });

  it("lists tunings per instrument and rejects unknown ids", () => {
    expect(tuningsFor("guitar6")).toHaveLength(7);
    expect(tuningsFor("bass4")).toHaveLength(2);
    expect(() => getTuning("nope")).toThrow();
  });
});

describe("nearestString / guidedResolver (RF-T11, RF-T12)", () => {
  const standard = getTuning("guitar6-standard");

  it("picks the closest string and reports cents against it (CA-T05)", () => {
    const r = nearestString(80, standard, 440);
    expect(r.index).toBe(0);
    expect(r.cents).toBeCloseTo(-51.32, 2);
  });

  it("finds each open string exactly", () => {
    standard.strings.forEach((midi, i) => {
      const r = nearestString(midiToFrequency(midi, 440), standard, 440);
      expect(r.index).toBe(i);
      expect(r.cents).toBeCloseTo(0, 9);
    });
  });

  it("auto mode resolves to the nearest string with a stable id", () => {
    const resolve = guidedResolver(standard, null);
    const t = resolve(112, 440);
    expect(t).toMatchObject({ id: "string-1", midi: 45 });
    expect(t.frequency).toBeCloseTo(110, 9);
  });

  it("locked mode always targets the chosen string, even far away", () => {
    const resolve = guidedResolver(standard, 5);
    const t = resolve(82.41, 440);
    expect(t).toMatchObject({ id: "string-5", midi: 64 });
  });

  it("follows the A4 reference", () => {
    // A2 at A4 = 432 is 108 Hz.
    const t = guidedResolver(standard, null)(108, 432);
    expect(t.midi).toBe(45);
    expect(t.frequency).toBeCloseTo(108, 9);
  });

  it("rejects an out-of-range locked string", () => {
    expect(() => guidedResolver(standard, 6)).toThrow(RangeError);
  });
});
