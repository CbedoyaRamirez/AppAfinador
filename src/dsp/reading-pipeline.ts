import { DEFAULT_EMA_ALPHA, Ema } from "./ema";
import { centsBetween, DEFAULT_A4, midiToFrequency, type Note, noteFromFrequency } from "./note-math";
import { StabilityTracker } from "./stability";

/**
 * Turns raw detector messages into UI readings (ARCHITECTURE §3.5).
 * Pure and time-injected: callers pass `nowMs` so tests are deterministic.
 */

export type RawReading =
  | { type: "pitch"; frequency: number; clarity: number; rmsDb: number }
  | { type: "unclear"; rmsDb: number; clarity: number }
  | { type: "silence"; rmsDb: number };

export interface Target {
  /** Stable identity: a change of id resets smoothing (RN-04). */
  id: string;
  midi: number;
  frequency: number;
}

/** Picks the reference the detected frequency is compared against. */
export type TargetResolver = (frequency: number, a4: number) => Target;

/** Chromatic mode: the nearest equal-tempered note. */
export const chromaticResolver: TargetResolver = (frequency, a4) => {
  const { midi } = noteFromFrequency(frequency, a4);
  return { id: `midi:${midi}`, midi, frequency: midiToFrequency(midi, a4) };
};

export interface PipelineOptions {
  a4: number;
  emaAlpha: number;
  /** RN-05 */
  inTuneCents: number;
  inTuneMs: number;
  /** RN-04: silence longer than this ends the current run. */
  silenceResetMs: number;
  /** RF-H31 */
  stabilityMs: number;
  stableStdCents: number;
}

export const DEFAULT_PIPELINE_OPTIONS: PipelineOptions = {
  a4: DEFAULT_A4,
  emaAlpha: DEFAULT_EMA_ALPHA,
  inTuneCents: 2,
  inTuneMs: 300,
  silenceResetMs: 200,
  stabilityMs: 300,
  stableStdCents: 3,
};

export interface Reading {
  status: RawReading["type"];
  timeMs: number;
  frequency: number | null;
  clarity: number | null;
  rmsDb: number;
  note: Note | null;
  target: Target | null;
  /** Deviation from the target, unsmoothed. Unbounded in guided modes. */
  centsRaw: number | null;
  centsSmoothed: number | null;
  /** Median cents over the stability window, when stable. */
  stableCents: number | null;
  stable: boolean;
  inTune: boolean;
}

export class ReadingPipeline {
  private options: PipelineOptions;
  private readonly ema: Ema;
  private stability: StabilityTracker;
  private targetId: string | null = null;
  private lastPitchMs: number | null = null;
  private inTuneSince: number | null = null;

  constructor(
    private resolver: TargetResolver,
    options: Partial<PipelineOptions> = {},
  ) {
    this.options = { ...DEFAULT_PIPELINE_OPTIONS, ...options };
    this.ema = new Ema(this.options.emaAlpha);
    this.stability = new StabilityTracker(this.options.stabilityMs);
  }

  setOptions(options: Partial<PipelineOptions>): void {
    const next = { ...this.options, ...options };
    if (next.emaAlpha !== this.options.emaAlpha) this.ema.alpha = next.emaAlpha;
    if (next.stabilityMs !== this.options.stabilityMs) this.stability = new StabilityTracker(next.stabilityMs);
    const retune = next.a4 !== this.options.a4;
    this.options = next;
    if (retune) this.reset();
  }

  setResolver(resolver: TargetResolver): void {
    this.resolver = resolver;
    this.reset();
  }

  reset(): void {
    this.ema.reset();
    this.stability.reset();
    this.targetId = null;
    this.lastPitchMs = null;
    this.inTuneSince = null;
  }

  push(raw: RawReading, nowMs: number): Reading {
    if (raw.type !== "pitch") {
      if (this.lastPitchMs !== null && nowMs - this.lastPitchMs > this.options.silenceResetMs) this.reset();
      return {
        status: raw.type,
        timeMs: nowMs,
        frequency: null,
        clarity: raw.type === "unclear" ? raw.clarity : null,
        rmsDb: raw.rmsDb,
        note: null,
        target: null,
        centsRaw: null,
        centsSmoothed: null,
        stableCents: null,
        stable: false,
        inTune: false,
      };
    }

    const { a4, inTuneCents, inTuneMs, silenceResetMs, stableStdCents } = this.options;
    if (this.lastPitchMs !== null && nowMs - this.lastPitchMs > silenceResetMs) this.reset();
    this.lastPitchMs = nowMs;

    const target = this.resolver(raw.frequency, a4);
    if (target.id !== this.targetId) {
      this.ema.reset();
      this.stability.reset();
      this.inTuneSince = null;
      this.targetId = target.id;
    }

    const centsRaw = centsBetween(raw.frequency, target.frequency);
    const centsSmoothed = this.ema.next(centsRaw);
    this.stability.push(nowMs, centsRaw);
    const stable = this.stability.isStable(nowMs, stableStdCents);

    if (Math.abs(centsSmoothed) <= inTuneCents) this.inTuneSince ??= nowMs;
    else this.inTuneSince = null;
    const inTune = this.inTuneSince !== null && nowMs - this.inTuneSince >= inTuneMs;

    return {
      status: "pitch",
      timeMs: nowMs,
      frequency: raw.frequency,
      clarity: raw.clarity,
      rmsDb: raw.rmsDb,
      note: noteFromFrequency(raw.frequency, a4),
      target,
      centsRaw,
      centsSmoothed,
      stableCents: stable ? this.stability.stats().median : null,
      stable,
      inTune,
    };
  }
}
