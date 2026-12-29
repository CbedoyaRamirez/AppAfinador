import { centsBetween, midiToFrequency, noteFromFrequency } from "@/dsp/note-math";
import type { HarmonicaLayout, ReedAction } from "./types";

export interface HoleNote {
  hole: number;
  action: ReedAction;
  slide: boolean;
  /** 0 = natural reed note. */
  steps: 0 | 1 | 2 | 3;
  midi: number;
}

export type BendMatch =
  | ({ kind: "natural" | "bend"; cents: number } & HoleNote)
  | { kind: "out-of-hole"; nearestMidi: number; cents: number };

/** Every playable note of a hole: naturals, slide notes and bends (ET). */
export function holeNotes(layout: HarmonicaLayout, hole: number): HoleNote[] {
  const notes: HoleNote[] = layout.reeds
    .filter((r) => r.hole === hole)
    .map((r) => ({ hole, action: r.action, slide: r.slide, steps: 0, midi: r.midi }));
  for (const b of layout.bends) {
    if (b.hole === hole) notes.push({ hole, action: b.action, slide: false, steps: b.steps, midi: b.midi });
  }
  return notes;
}

/**
 * RF-H20…H22: snaps the pitch to the nearest note playable on `hole` (ET) and
 * reports the residual cents; beyond ±50 ¢ of all of them it is "out-of-hole".
 */
export function classifyBend(frequency: number, hole: number, layout: HarmonicaLayout, a4: number): BendMatch {
  let best: HoleNote | null = null;
  let bestCents = Number.POSITIVE_INFINITY;
  for (const n of holeNotes(layout, hole)) {
    const c = centsBetween(frequency, midiToFrequency(n.midi, a4));
    if (Math.abs(c) < Math.abs(bestCents)) {
      best = n;
      bestCents = c;
    }
  }
  if (!best || Math.abs(bestCents) > 50) {
    const nearest = noteFromFrequency(frequency, a4);
    return { kind: "out-of-hole", nearestMidi: nearest.midi, cents: nearest.cents };
  }
  return { ...best, kind: best.steps === 0 ? "natural" : "bend", cents: bestCents };
}

/** RF-H11: all hole notes equal to the nearest semitone of `frequency` (duplicates included). */
export function findMatches(frequency: number, layout: HarmonicaLayout, a4: number): HoleNote[] {
  const { midi } = noteFromFrequency(frequency, a4);
  const matches: HoleNote[] = [];
  for (let hole = 1; hole <= layout.holes; hole++) {
    for (const n of holeNotes(layout, hole)) if (n.midi === midi) matches.push(n);
  }
  return matches;
}
