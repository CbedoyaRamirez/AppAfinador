import { deriveBends } from "./bends";
import { KEY_OFFSETS } from "./keys";
import type { HarmonicaKey, HarmonicaLayout, Reed } from "./types";

// SPEC §4.2: Richter in C, holes 1–10.
const BLOW_C = [60, 64, 67, 72, 76, 79, 84, 88, 91, 96];
const DRAW_C = [62, 67, 71, 74, 77, 81, 83, 86, 89, 93];

/** 10-hole Richter diatonic in any key (RF-H01, RN-H02). */
export function buildRichter(key: HarmonicaKey): HarmonicaLayout {
  const offset = KEY_OFFSETS[key];
  const reeds: Reed[] = [];
  const bends = [];
  for (let i = 0; i < 10; i++) {
    const hole = i + 1;
    const blow = BLOW_C[i]! + offset;
    const draw = DRAW_C[i]! + offset;
    reeds.push({ hole, action: "blow", slide: false, midi: blow, degree: BLOW_C[i]! % 12 });
    reeds.push({ hole, action: "draw", slide: false, midi: draw, degree: DRAW_C[i]! % 12 });
    bends.push(...deriveBends(hole, blow, draw));
  }
  return { model: "diatonic", key, holes: 10, reeds, bends };
}
