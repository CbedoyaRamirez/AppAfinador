/**
 * Sliding time-window statistics over a continuous run of readings
 * (SPEC RN-05: in tune for 300 ms; RF-H31: stable reed reading, σ < 3 ¢).
 * Fixed-capacity ring buffer; no allocation per push.
 */

export interface StabilityStats {
  count: number;
  mean: number;
  std: number;
  median: number;
}

export class StabilityTracker {
  readonly windowMs: number;
  private readonly times: Float64Array;
  private readonly values: Float64Array;
  private readonly scratch: Float64Array;
  private head = 0;
  private count = 0;
  private runStart: number | null = null;

  /** `capacity` must exceed the readings per window (~29 at a 10.7 ms hop). */
  constructor(windowMs: number, capacity = 256) {
    this.windowMs = windowMs;
    this.times = new Float64Array(capacity);
    this.values = new Float64Array(capacity);
    this.scratch = new Float64Array(capacity);
  }

  push(timeMs: number, value: number): void {
    if (this.runStart === null) this.runStart = timeMs;
    const cap = this.times.length;
    const idx = (this.head + this.count) % cap;
    this.times[idx] = timeMs;
    this.values[idx] = value;
    if (this.count < cap) this.count++;
    else this.head = (this.head + 1) % cap;
    this.prune(timeMs);
  }

  /** True when the current run covers the whole window and σ < maxStd. */
  isStable(nowMs: number, maxStd: number): boolean {
    if (this.runStart === null || this.count === 0) return false;
    if (nowMs - this.runStart < this.windowMs) return false;
    return this.stats().std < maxStd;
  }

  stats(): StabilityStats {
    const n = this.count;
    if (n === 0) return { count: 0, mean: Number.NaN, std: Number.NaN, median: Number.NaN };
    const cap = this.values.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += this.values[(this.head + i) % cap]!;
    const mean = sum / n;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const v = this.values[(this.head + i) % cap]!;
      this.scratch[i] = v;
      sq += (v - mean) * (v - mean);
    }
    const sorted = this.scratch.subarray(0, n).sort();
    const mid = n >> 1;
    const median = n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    return { count: n, mean, std: Math.sqrt(sq / n), median };
  }

  /** Ends the current run (e.g. on silence or note change). */
  reset(): void {
    this.head = 0;
    this.count = 0;
    this.runStart = null;
  }

  private prune(nowMs: number): void {
    const cap = this.times.length;
    while (this.count > 0 && nowMs - this.times[this.head]! > this.windowMs) {
      this.head = (this.head + 1) % cap;
      this.count--;
    }
  }
}
