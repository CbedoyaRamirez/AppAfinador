import { midiToFrequency } from "@/dsp/note-math";
import type { HarmonicaModel, Reed, TemperamentId } from "./types";

/**
 * RN-H03: just-intonation offsets computed from ratios, never tabulated.
 * offset = 1200·log2(ratio) − 100·semitones. Blow reeds are tuned to the I chord,
 * draw reeds to the V chord, whose root is the just fifth (3/2) of the key.
 */
type Interval = { ratio: number; semitones: number };

const FIFTH: Interval = { ratio: 3 / 2, semitones: 7 };

/** Blow degrees relative to the key root. */
const BLOW_INTERVALS: Record<number, Interval> = {
  0: { ratio: 1, semitones: 0 },
  4: { ratio: 5 / 4, semitones: 4 },
  7: FIFTH,
};

/** Draw degrees relative to the V root. `seventh` differs between 5- and 7-limit. */
function drawIntervals(seventh: number): Record<number, Interval> {
  return {
    7: { ratio: 1, semitones: 0 }, // V root
    11: { ratio: 5 / 4, semitones: 4 }, // 3rd of V
    2: { ratio: 3 / 2, semitones: 7 }, // 5th of V
    5: { ratio: seventh, semitones: 10 }, // 7th of V
    9: { ratio: 9 / 8, semitones: 2 }, // 9th of V
  };
}

function offset({ ratio, semitones }: Interval): number {
  return 1200 * Math.log2(ratio) - 100 * semitones;
}

function justTemperament(seventh: number): (reed: Reed) => number {
  const draw = drawIntervals(seventh);
  return (reed) => {
    if (reed.action === "blow") {
      const i = BLOW_INTERVALS[reed.degree];
      return i ? offset(i) : 0;
    }
    const i = draw[reed.degree];
    return i ? offset(FIFTH) + offset(i) : 0;
  };
}

export const TEMPERAMENTS: Readonly<Record<TemperamentId, (reed: Reed) => number>> = {
  equal: () => 0,
  just5: justTemperament(16 / 9),
  just7: justTemperament(7 / 4),
};

export const TEMPERAMENT_LABELS: Readonly<Record<TemperamentId, string>> = {
  equal: "Igual",
  just5: "Justa 5-limit",
  just7: "Justa 7-limit",
};

/** Chromatic harmonicas are always compared in equal temperament (SPEC RF-H03). */
export function effectiveTemperament(model: HarmonicaModel, id: TemperamentId): TemperamentId {
  return model === "diatonic" ? id : "equal";
}

/** f_target = f_ET · 2^(offset/1200). */
export function targetFrequency(reed: Reed, a4: number, temperament: TemperamentId): number {
  return midiToFrequency(reed.midi, a4) * 2 ** (TEMPERAMENTS[temperament](reed) / 1200);
}
