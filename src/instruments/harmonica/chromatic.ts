import type { HarmonicaLayout, Reed } from "./types";

// RN-H04: solo tuning, per group of 4 holes (semitones above the group's C).
const BLOW = [0, 4, 7, 12];
const DRAW = [2, 5, 9, 11];

/** Chromatic in C (RF-H02): 12 holes from C4, 16 holes from C3. Slide = +1 semitone. */
export function buildChromatic(holes: 12 | 16): HarmonicaLayout {
  const start = holes === 12 ? 60 : 48;
  const reeds: Reed[] = [];
  for (const slide of [false, true]) {
    for (let i = 0; i < holes; i++) {
      const base = start + 12 * Math.floor(i / 4);
      const shift = slide ? 1 : 0;
      const blow = base + BLOW[i % 4]! + shift;
      const draw = base + DRAW[i % 4]! + shift;
      reeds.push({ hole: i + 1, action: "blow", slide, midi: blow, degree: blow % 12 });
      reeds.push({ hole: i + 1, action: "draw", slide, midi: draw, degree: draw % 12 });
    }
  }
  return { model: holes === 12 ? "chromatic12" : "chromatic16", key: "C", holes, reeds, bends: [] };
}
