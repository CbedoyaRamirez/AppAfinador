import { centsBetween } from "@/dsp/note-math";
import { targetFrequency } from "./temperament";
import type { HarmonicaLayout, Reed, TemperamentId } from "./types";

/**
 * Reed Health Check (SPEC RF-H30…H32, ARCHITECTURE §5.1).
 * Pure reducer with injected time: (state, event) → state.
 */

export type ReedStatus = "pending" | "optimal" | "acceptable" | "out-of-tune" | "blocked";

export interface ReedResult {
  reed: Reed;
  targetHz: number;
  status: ReedStatus;
  measuredHz: number | null;
  cents: number | null;
}

interface Sample {
  t: number;
  cents: number;
}

export interface ReedCheckState {
  results: ReedResult[];
  /** Index of the reed being listened to; null = idle / finished. */
  current: number | null;
  listenStart: number | null;
  runStart: number | null;
  samples: Sample[];
  offTargetSince: number | null;
  /**
   * False right after an automatic advance: samples are ignored until one
   * silent/unclear frame, so a note still sounding from the previous reed (e.g.
   * hole 2 draw = hole 3 blow = G4) is never credited to the next reed.
   */
  armed: boolean;
}

export type ReedCheckEvent =
  | { type: "start"; now: number; index?: number }
  | { type: "reading"; now: number; frequency: number | null }
  | { type: "tick"; now: number }
  | { type: "retry"; now: number; index: number }
  | { type: "skip"; now: number }
  | { type: "stop" };

export const REED_CHECK = {
  stableMs: 300,
  maxStdCents: 3,
  timeoutMs: 3000,
  offTargetCents: 50,
  optimalCents: 5,
  acceptableCents: 10,
} as const;

export function classifyDeviation(cents: number): Exclude<ReedStatus, "pending" | "blocked"> {
  const abs = Math.abs(cents);
  if (abs <= REED_CHECK.optimalCents) return "optimal";
  if (abs <= REED_CHECK.acceptableCents) return "acceptable";
  return "out-of-tune";
}

export function createReedCheck(layout: HarmonicaLayout, a4: number, temperament: TemperamentId): ReedCheckState {
  return {
    results: layout.reeds.map((reed) => ({
      reed,
      targetHz: targetFrequency(reed, a4, temperament),
      status: "pending",
      measuredHz: null,
      cents: null,
    })),
    current: null,
    listenStart: null,
    runStart: null,
    samples: [],
    offTargetSince: null,
    armed: true,
  };
}

export function reedCheckReducer(state: ReedCheckState, event: ReedCheckEvent): ReedCheckState {
  switch (event.type) {
    case "start": {
      const index = event.index ?? nextPending(state.results, -1);
      return index === null ? { ...state, current: null } : listen(state, index, event.now, true);
    }
    case "retry": {
      const results = state.results.slice();
      results[event.index] = { ...results[event.index]!, status: "pending", measuredHz: null, cents: null };
      return listen({ ...state, results }, event.index, event.now, true);
    }
    case "skip": {
      if (state.current === null) return state;
      const next = nextPending(state.results, state.current, state.current);
      return next === null ? idle(state) : listen(state, next, event.now, true);
    }
    case "stop":
      return idle(state);
    case "tick":
      return timedOut(state, event.now) ? finish(state, "blocked", null, event.now) : state;
    case "reading":
      return onReading(state, event.now, event.frequency);
  }
}

function onReading(state: ReedCheckState, now: number, frequency: number | null): ReedCheckState {
  if (state.current === null) return state;
  if (timedOut(state, now)) return finish(state, "blocked", null, now);
  if (frequency === null) return { ...state, samples: [], runStart: null, offTargetSince: null, armed: true };
  if (!state.armed) return state;

  const target = state.results[state.current]!.targetHz;
  const cents = centsBetween(frequency, target);
  if (Math.abs(cents) > REED_CHECK.offTargetCents) {
    const since = state.offTargetSince ?? now;
    if (now - since >= REED_CHECK.stableMs) return finish(state, "blocked", null, now);
    return { ...state, samples: [], runStart: null, offTargetSince: since };
  }

  const runStart = state.runStart ?? now;
  const samples = [...state.samples.filter((s) => now - s.t <= REED_CHECK.stableMs), { t: now, cents }];
  if (now - runStart >= REED_CHECK.stableMs) {
    const values = samples.map((s) => s.cents);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const std = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    if (std < REED_CHECK.maxStdCents) {
      const median = medianOf(values);
      return finish(state, classifyDeviation(median), { cents: median, hz: target * 2 ** (median / 1200) }, now);
    }
  }
  return { ...state, samples, runStart, offTargetSince: null };
}

function timedOut(state: ReedCheckState, now: number): boolean {
  return state.current !== null && state.listenStart !== null && now - state.listenStart >= REED_CHECK.timeoutMs;
}

function finish(
  state: ReedCheckState,
  status: ReedStatus,
  measured: { cents: number; hz: number } | null,
  now: number,
): ReedCheckState {
  const index = state.current!;
  const results = state.results.slice();
  results[index] = { ...results[index]!, status, cents: measured?.cents ?? null, measuredHz: measured?.hz ?? null };
  const next = nextPending(results, index);
  return next === null ? idle({ ...state, results }) : listen({ ...state, results }, next, now, false);
}

/** `armed`: true for user-initiated steps, false after an automatic advance. */
function listen(state: ReedCheckState, index: number, now: number, armed: boolean): ReedCheckState {
  return { ...state, current: index, listenStart: now, runStart: null, samples: [], offTargetSince: null, armed };
}

function idle(state: ReedCheckState): ReedCheckState {
  return { ...state, current: null, listenStart: null, runStart: null, samples: [], offTargetSince: null, armed: true };
}

/** First pending reed after `from`, wrapping around; `exclude` is never chosen. */
function nextPending(results: readonly ReedResult[], from: number, exclude = -1): number | null {
  const n = results.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step + n) % n;
    if (i !== exclude && results[i]!.status === "pending") return i;
  }
  return null;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** RF-H32: what to do with an out-of-tune reed. */
export function adjustmentHint(result: ReedResult): string | null {
  if (result.status !== "out-of-tune" || result.cents === null) return null;
  return result.cents < 0
    ? "Grave: lima la punta de la lengüeta para subirla."
    : "Aguda: lima la base de la lengüeta (cerca del remache) para bajarla.";
}
