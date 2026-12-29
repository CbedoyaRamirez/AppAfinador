import type { Bend } from "./types";

/**
 * RN-H01: the higher reed of a hole bends down to one semitone above the lower
 * one. Holes 1–6 bend on draw, 7–10 on blow (whichever reed is higher).
 */
export function deriveBends(hole: number, blow: number, draw: number): Bend[] {
  const action = draw > blow ? "draw" : "blow";
  const high = Math.max(blow, draw);
  const count = Math.abs(draw - blow) - 1;
  const bends: Bend[] = [];
  for (let steps = 1; steps <= count && steps <= 3; steps++) {
    bends.push({ hole, action, steps: steps as Bend["steps"], midi: high - steps });
  }
  return bends;
}
