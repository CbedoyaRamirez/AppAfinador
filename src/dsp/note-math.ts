/**
 * Equal-temperament note math (SPEC RN-01, RN-02).
 * All frequencies are derived from f(n) = A4 · 2^((n − 69) / 12); nothing is tabulated.
 */

export const A4_MIDI = 69;
export const DEFAULT_A4 = 440;

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

export interface Note {
  /** Nearest MIDI note number. */
  midi: number;
  /** Pitch-class name, e.g. "C#". */
  name: string;
  octave: number;
  /** Deviation from the nearest note, in [-50, +50]. */
  cents: number;
}

export function midiToFrequency(midi: number, a4: number = DEFAULT_A4): number {
  return a4 * 2 ** ((midi - A4_MIDI) / 12);
}

/** Fractional MIDI number of a frequency. */
export function frequencyToMidi(frequency: number, a4: number = DEFAULT_A4): number {
  return A4_MIDI + 12 * Math.log2(frequency / a4);
}

export function centsBetween(frequency: number, reference: number): number {
  return 1200 * Math.log2(frequency / reference);
}

export function pitchClassName(midi: number, preferFlats = false): string {
  const pc = ((midi % 12) + 12) % 12;
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[pc] ?? "?";
}

export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Scientific pitch name, e.g. 61 → "C#4" (or "Db4"). */
export function noteName(midi: number, preferFlats = false): string {
  return `${pitchClassName(midi, preferFlats)}${octaveOf(midi)}`;
}

export function noteFromFrequency(frequency: number, a4: number = DEFAULT_A4): Note {
  const exact = frequencyToMidi(frequency, a4);
  const midi = Math.round(exact);
  return {
    midi,
    name: pitchClassName(midi),
    octave: octaveOf(midi),
    cents: 100 * (exact - midi),
  };
}
