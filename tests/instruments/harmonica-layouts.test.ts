import { describe, expect, it } from "vitest";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import { deriveBends } from "@/instruments/harmonica/bends";
import { buildChromatic } from "@/instruments/harmonica/chromatic";
import { buildLayout, HARMONICA_KEYS, KEY_OFFSETS } from "@/instruments/harmonica/layouts";
import { buildRichter } from "@/instruments/harmonica/richter";
import type { HarmonicaLayout, ReedAction } from "@/instruments/harmonica/types";

const names = (layout: HarmonicaLayout, action: ReedAction, slide = false) =>
  layout.reeds.filter((r) => r.action === action && r.slide === slide).map((r) => noteName(r.midi, true)).join(" ");

const bendNames = (layout: HarmonicaLayout, hole: number) =>
  layout.bends
    .filter((b) => b.hole === hole)
    .map((b) => `${b.action}${b.steps}:${noteName(b.midi, true)}`)
    .join(" ");

describe("Richter diatonic (SPEC §4.2, RF-H01)", () => {
  const c = buildRichter("C");

  it("has the C layout of SPEC §4.2", () => {
    expect(names(c, "blow")).toBe("C4 E4 G4 C5 E5 G5 C6 E6 G6 C7");
    expect(names(c, "draw")).toBe("D4 G4 B4 D5 F5 A5 B5 D6 F6 A6");
  });

  it("has 20 reeds ordered hole by hole, blow then draw (RF-H30, CA-H06)", () => {
    expect(c.reeds).toHaveLength(20);
    expect(c.reeds.slice(0, 4).map((r) => `${r.hole}${r.action}`)).toEqual(["1blow", "1draw", "2blow", "2draw"]);
    expect(c.reeds.every((r) => !r.slide)).toBe(true);
  });

  it("derives every bend of SPEC §4.2 (RN-H01)", () => {
    expect(bendNames(c, 1)).toBe("draw1:Db4");
    expect(bendNames(c, 2)).toBe("draw1:Gb4 draw2:F4");
    expect(bendNames(c, 3)).toBe("draw1:Bb4 draw2:A4 draw3:Ab4");
    expect(bendNames(c, 4)).toBe("draw1:Db5");
    expect(bendNames(c, 5)).toBe("");
    expect(bendNames(c, 6)).toBe("draw1:Ab5");
    expect(bendNames(c, 7)).toBe("");
    expect(bendNames(c, 8)).toBe("blow1:Eb6");
    expect(bendNames(c, 9)).toBe("blow1:Gb6");
    expect(bendNames(c, 10)).toBe("blow1:B6 blow2:Bb6");
  });

  it("matches SPEC frequencies for hole 2 draw and its bends", () => {
    const hz = (m: number) => midiToFrequency(m, 440);
    expect(hz(c.reeds.find((r) => r.hole === 2 && r.action === "draw")!.midi)).toBeCloseTo(392.0, 2);
    expect(c.bends.filter((b) => b.hole === 2).map((b) => +hz(b.midi).toFixed(2))).toEqual([369.99, 349.23]);
  });

  it("transposes to all 12 keys (RN-H02)", () => {
    expect(HARMONICA_KEYS).toHaveLength(12);
    for (const key of HARMONICA_KEYS) {
      const layout = buildRichter(key);
      const blow1 = layout.reeds[0]!;
      expect(blow1.midi, key).toBe(60 + KEY_OFFSETS[key]);
      expect(layout.bends.length, key).toBe(c.bends.length);
      expect(layout.reeds.every((r, i) => r.midi - c.reeds[i]!.midi === KEY_OFFSETS[key])).toBe(true);
    }
  });

  it("spans G3 196.00 Hz (G harp) to F#7 2959.96 Hz (F# harp)", () => {
    expect(midiToFrequency(buildRichter("G").reeds[0]!.midi, 440)).toBeCloseTo(196.0, 2);
    const fs = buildRichter("F#").reeds.find((r) => r.hole === 10 && r.action === "blow")!;
    expect(midiToFrequency(fs.midi, 440)).toBeCloseTo(2959.96, 2);
  });

  it("CA-H02: A harp hole 1 blow A3 220 Hz, hole 10 blow A6 1760 Hz", () => {
    const a = buildRichter("A");
    expect(midiToFrequency(a.reeds[0]!.midi, 440)).toBeCloseTo(220, 6);
    expect(midiToFrequency(a.reeds.find((r) => r.hole === 10 && r.action === "blow")!.midi, 440)).toBeCloseTo(1760, 6);
  });

  it("stores scale degrees relative to the key for temperaments", () => {
    for (const key of HARMONICA_KEYS) {
      const degrees = buildRichter(key)
        .reeds.filter((r) => r.hole <= 3)
        .map((r) => r.degree);
      expect(degrees, key).toEqual([0, 2, 4, 7, 7, 11]);
    }
  });
});

describe("deriveBends (RN-H01)", () => {
  it("bends the higher reed down to one semitone above the lower", () => {
    expect(deriveBends(3, 67, 71).map((b) => [b.action, b.steps, b.midi])).toEqual([
      ["draw", 1, 70],
      ["draw", 2, 69],
      ["draw", 3, 68],
    ]);
    expect(deriveBends(10, 96, 93).map((b) => [b.action, b.steps, b.midi])).toEqual([
      ["blow", 1, 95],
      ["blow", 2, 94],
    ]);
    expect(deriveBends(5, 76, 77)).toEqual([]);
  });
});

describe("chromatic (SPEC §4.5, RF-H02)", () => {
  it("12-hole: 48 reeds, C4 … C#7, solo pattern, slide +1", () => {
    const c12 = buildChromatic(12);
    expect(c12.reeds).toHaveLength(48);
    expect(names(c12, "blow")).toBe("C4 E4 G4 C5 C5 E5 G5 C6 C6 E6 G6 C7");
    expect(names(c12, "draw")).toBe("D4 F4 A4 B4 D5 F5 A5 B5 D6 F6 A6 B6");
    expect(names(c12, "blow", true)).toBe("Db4 F4 Ab4 Db5 Db5 F5 Ab5 Db6 Db6 F6 Ab6 Db7");
    expect(names(c12, "draw", true)).toBe("Eb4 Gb4 Bb4 C5 Eb5 Gb5 Bb5 C6 Eb6 Gb6 Bb6 C7");
    const max = Math.max(...c12.reeds.map((r) => r.midi));
    expect(midiToFrequency(max, 440)).toBeCloseTo(2217.46, 2);
    expect(c12.bends).toEqual([]);
  });

  it("16-hole: 64 reeds, adds the C3 octave below", () => {
    const c16 = buildChromatic(16);
    expect(c16.reeds).toHaveLength(64);
    const first = c16.reeds.filter((r) => r.hole <= 4 && !r.slide).map((r) => noteName(r.midi));
    expect(first).toEqual(["C3", "D3", "E3", "F3", "G3", "A3", "C4", "B3"]);
    expect(midiToFrequency(c16.reeds[0]!.midi, 440)).toBeCloseTo(130.81, 2);
    const upper = c16.reeds.filter((r) => r.hole > 4).map((r) => [r.hole - 4, r.action, r.slide, r.midi]);
    const c12 = buildChromatic(12).reeds.map((r) => [r.hole, r.action, r.slide, r.midi]);
    expect(upper).toEqual(c12);
  });

  it("orders the check pass slide-out first, then slide-in (RF-H30)", () => {
    const c12 = buildChromatic(12);
    expect(c12.reeds.slice(0, 24).every((r) => !r.slide)).toBe(true);
    expect(c12.reeds.slice(24).every((r) => r.slide)).toBe(true);
  });
});

describe("buildLayout", () => {
  it("builds each model", () => {
    expect(buildLayout("diatonic", "D").reeds).toHaveLength(20);
    expect(buildLayout("chromatic12", "D").key).toBe("C");
    expect(buildLayout("chromatic16", "C").holes).toBe(16);
  });
});

describe("harmonica filter preset covers every layout (ARCH §2.2)", () => {
  it("includes the lowest and highest playable note at A4 = 432…445", async () => {
    const { FILTER_PRESETS } = await import("@/dsp/presets");
    const preset = FILTER_PRESETS.harmonica;
    const layouts = [
      ...HARMONICA_KEYS.map((k) => buildRichter(k)),
      buildChromatic(12),
      buildChromatic(16),
    ];
    for (const layout of layouts) {
      const midis = [...layout.reeds.map((r) => r.midi), ...layout.bends.map((b) => b.midi)];
      const low = midiToFrequency(Math.min(...midis), 432);
      const high = midiToFrequency(Math.max(...midis), 445);
      expect(low, `${layout.model} ${layout.key}`).toBeGreaterThanOrEqual(preset.fMin);
      expect(low).toBeGreaterThan(preset.highpassHz * 1.2);
      expect(high, `${layout.model} ${layout.key}`).toBeLessThanOrEqual(preset.fMax);
    }
  });
});
