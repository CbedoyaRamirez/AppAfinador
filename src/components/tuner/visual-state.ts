import type { Reading } from "@/dsp/reading-pipeline";

export type VisualState = "idle" | "in-tune" | "flat" | "sharp";

/** Display state for a reading; "in-tune" only after RN-05 holds for 300 ms. */
export function visualState(reading: Reading | null): VisualState {
  if (!reading || reading.status !== "pitch" || reading.centsSmoothed === null) return "idle";
  if (reading.inTune) return "in-tune";
  return reading.centsSmoothed < 0 ? "flat" : "sharp";
}

/** Exponential approach with time constant `tauMs` (critically damped feel). */
export function approach(current: number, target: number, dtMs: number, tauMs: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}
