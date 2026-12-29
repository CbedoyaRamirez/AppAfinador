import { describe, expect, it } from "vitest";
import {
  centsBetween,
  frequencyToMidi,
  midiToFrequency,
  noteFromFrequency,
  noteName,
} from "@/dsp/note-math";

// Oracle: docs/ARCHITECTURE.md §6.1 (A4 = 440 Hz), MIDI 12 (C0) … 119 (B8).
const TABLE: readonly (readonly number[])[] = [
  [16.35, 17.32, 18.35, 19.45, 20.6, 21.83, 23.12, 24.5, 25.96, 27.5, 29.14, 30.87],
  [32.7, 34.65, 36.71, 38.89, 41.2, 43.65, 46.25, 49.0, 51.91, 55.0, 58.27, 61.74],
  [65.41, 69.3, 73.42, 77.78, 82.41, 87.31, 92.5, 98.0, 103.83, 110.0, 116.54, 123.47],
  [130.81, 138.59, 146.83, 155.56, 164.81, 174.61, 185.0, 196.0, 207.65, 220.0, 233.08, 246.94],
  [261.63, 277.18, 293.66, 311.13, 329.63, 349.23, 369.99, 392.0, 415.3, 440.0, 466.16, 493.88],
  [523.25, 554.37, 587.33, 622.25, 659.26, 698.46, 739.99, 783.99, 830.61, 880.0, 932.33, 987.77],
  [1046.5, 1108.73, 1174.66, 1244.51, 1318.51, 1396.91, 1479.98, 1567.98, 1661.22, 1760.0, 1864.66, 1975.53],
  [2093.0, 2217.46, 2349.32, 2489.02, 2637.02, 2793.83, 2959.96, 3135.96, 3322.44, 3520.0, 3729.31, 3951.07],
  [4186.01, 4434.92, 4698.64, 4978.03, 5274.04, 5587.65, 5919.91, 6271.93, 6644.88, 7040.0, 7458.62, 7902.13],
];

describe("midiToFrequency (RN-02)", () => {
  it("matches the full C0–B8 table within 0.005 Hz", () => {
    TABLE.forEach((row, octave) =>
      row.forEach((hz, pc) => {
        const midi = 12 * (octave + 1) + pc;
        expect(Math.abs(midiToFrequency(midi, 440) - hz)).toBeLessThanOrEqual(0.005);
      }),
    );
  });

  it("scales with the A4 reference (RN-01, RN-08)", () => {
    expect(midiToFrequency(69, 432)).toBe(432);
    expect(midiToFrequency(23, 432)).toBeCloseTo(30.306, 3);
    expect(midiToFrequency(23, 445)).toBeCloseTo(31.218, 3);
    expect(midiToFrequency(96, 445)).toBeCloseTo(2116.79, 2);
  });
});

describe("frequencyToMidi", () => {
  it("round-trips every note at 432/440/445", () => {
    for (const a4 of [432, 440, 445]) {
      for (let m = 12; m <= 119; m++) {
        expect(frequencyToMidi(midiToFrequency(m, a4), a4)).toBeCloseTo(m, 9);
      }
    }
  });
});

describe("centsBetween", () => {
  it("is 100 per semitone and 1200 per octave", () => {
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 9);
    expect(centsBetween(midiToFrequency(70, 440), 440)).toBeCloseTo(100, 9);
    expect(centsBetween(440, 440)).toBe(0);
  });
  it("reports calibration offsets (ARCH §6.2)", () => {
    expect(centsBetween(432, 440)).toBeCloseTo(-31.77, 2);
    expect(centsBetween(445, 440)).toBeCloseTo(19.56, 2);
  });
});

describe("noteFromFrequency (RN-02)", () => {
  it("names E2 at 82.41 Hz with ~0 cents", () => {
    const n = noteFromFrequency(82.4069, 440);
    expect(n).toMatchObject({ midi: 40, name: "E", octave: 2 });
    expect(Math.abs(n.cents)).toBeLessThan(0.01);
  });

  it("names B0 and C7", () => {
    expect(noteFromFrequency(30.87, 440)).toMatchObject({ midi: 23, name: "B", octave: 0 });
    expect(noteFromFrequency(2093, 440)).toMatchObject({ midi: 96, name: "C", octave: 7 });
  });

  it("keeps cents within [-50, +50]", () => {
    for (let c = -49; c <= 49; c += 7) {
      const n = noteFromFrequency(440 * 2 ** (c / 1200), 440);
      expect(n.midi).toBe(69);
      expect(n.cents).toBeCloseTo(c, 6);
    }
  });

  it("uses the A4 reference", () => {
    const n = noteFromFrequency(432, 432);
    expect(n).toMatchObject({ midi: 69, name: "A", octave: 4 });
    expect(n.cents).toBeCloseTo(0, 9);
  });
});

describe("noteName", () => {
  it("uses sharps by default and flats on request", () => {
    expect(noteName(61)).toBe("C#4");
    expect(noteName(61, true)).toBe("Db4");
    expect(noteName(23)).toBe("B0");
    expect(noteName(12)).toBe("C0");
    expect(noteName(119)).toBe("B8");
  });
});
