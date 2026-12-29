import type { HarmonicaKey } from "./types";

/** RN-H02: semitone offset from C (G is the lowest harp, F# the highest). */
export const KEY_OFFSETS: Readonly<Record<HarmonicaKey, number>> = {
  G: -5,
  Ab: -4,
  A: -3,
  Bb: -2,
  B: -1,
  C: 0,
  Db: 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  "F#": 6,
};

export const HARMONICA_KEYS = Object.keys(KEY_OFFSETS) as HarmonicaKey[];
