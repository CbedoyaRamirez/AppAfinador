"use client";

import { LatencyMeter } from "@/audio/latency";
import type { Reading } from "@/dsp/reading-pipeline";

/**
 * Continuous channel (ARCHITECTURE §4.1, ADR-05): the newest reading lives in a
 * mutable slot read by requestAnimationFrame loops, so React never re-renders
 * at the worklet's ~90 Hz message rate.
 */
interface LiveSlot {
  reading: Reading | null;
  /** Increments on every publish; consumers compare to detect fresh data. */
  version: number;
  /** performance.now() when the message arrived. */
  receivedAt: number;
  /** Audio-thread queueing delay of that message, ms. */
  queueMs: number;
}

const slot: LiveSlot = { reading: null, version: 0, receivedAt: 0, queueMs: 0 };
let lastPaintedVersion = 0;

export const latencyMeter = new LatencyMeter();

export function publishReading(reading: Reading, queueMs: number): void {
  slot.reading = reading;
  slot.version++;
  slot.receivedAt = performance.now();
  slot.queueMs = queueMs;
}

export function getLiveReading(): Readonly<LiveSlot> {
  return slot;
}

/** Called by the frame that first paints a reading: records end-to-end latency. */
export function markPainted(version: number, now: number): void {
  if (version === lastPaintedVersion || version !== slot.version) return;
  lastPaintedVersion = version;
  latencyMeter.record(slot.queueMs + (now - slot.receivedAt));
}

export function clearLiveReading(): void {
  slot.reading = null;
  slot.version++;
}
