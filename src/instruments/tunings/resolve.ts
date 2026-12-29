import { centsBetween, midiToFrequency } from "@/dsp/note-math";
import type { TargetResolver } from "@/dsp/reading-pipeline";
import type { StringedTuning } from "./types";

/** Closest string to `frequency`, in cents (SPEC RF-T11). */
export function nearestString(
  frequency: number,
  tuning: StringedTuning,
  a4: number,
): { index: number; cents: number } {
  let index = 0;
  let cents = Number.POSITIVE_INFINITY;
  tuning.strings.forEach((midi, i) => {
    const c = centsBetween(frequency, midiToFrequency(midi, a4));
    if (Math.abs(c) < Math.abs(cents)) {
      index = i;
      cents = c;
    }
  });
  return { index, cents };
}

/**
 * Guided-mode resolver: auto-detects the nearest string, or always targets
 * `lockedIndex` when set (RF-T12). Target ids are `string-<index>` (low → high).
 */
export function guidedResolver(tuning: StringedTuning, lockedIndex: number | null): TargetResolver {
  if (lockedIndex !== null && (lockedIndex < 0 || lockedIndex >= tuning.strings.length)) {
    throw new RangeError(`String ${lockedIndex} out of range for ${tuning.id}`);
  }
  return (frequency, a4) => {
    const index = lockedIndex ?? nearestString(frequency, tuning, a4).index;
    const midi = tuning.strings[index]!;
    return { id: `string-${index}`, midi, frequency: midiToFrequency(midi, a4) };
  };
}
