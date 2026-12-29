/** Harmonica domain model (ARCHITECTURE §5). Pitches are MIDI numbers; Hz derive from A4. */

export type HarmonicaKey = "G" | "Ab" | "A" | "Bb" | "B" | "C" | "Db" | "D" | "Eb" | "E" | "F" | "F#";
export type HarmonicaModel = "diatonic" | "chromatic12" | "chromatic16";
export type ReedAction = "blow" | "draw";

export interface Reed {
  /** 1-based hole number. */
  hole: number;
  action: ReedAction;
  /** Slide pressed (chromatic only). */
  slide: boolean;
  midi: number;
  /** Semitones above the key root, mod 12 (used by temperaments). */
  degree: number;
}

export interface Bend {
  hole: number;
  /** Which reed is bent (the higher one of the hole). */
  action: ReedAction;
  steps: 1 | 2 | 3;
  midi: number;
}

export interface HarmonicaLayout {
  model: HarmonicaModel;
  key: HarmonicaKey;
  holes: number;
  /** Check order (RF-H30): hole by hole, blow then draw; chromatic repeats with slide in. */
  reeds: readonly Reed[];
  bends: readonly Bend[];
}

export type TemperamentId = "equal" | "just5" | "just7";
