/**
 * Rolling latency statistics (RNF-01). Latency per reading =
 * (audio clock at receipt − hop end) + (paint time − receipt time), in ms (ARCH §7.3).
 */

export interface LatencySnapshot {
  count: number;
  p50: number | null;
  p95: number | null;
}

export class LatencyMeter {
  private readonly samples: Float64Array;
  private readonly scratch: Float64Array;
  private next = 0;
  private count = 0;

  constructor(capacity = 256) {
    this.samples = new Float64Array(capacity);
    this.scratch = new Float64Array(capacity);
  }

  record(ms: number): void {
    if (!(ms >= 0)) return;
    this.samples[this.next] = ms;
    this.next = (this.next + 1) % this.samples.length;
    this.count = Math.min(this.count + 1, this.samples.length);
  }

  snapshot(): LatencySnapshot {
    if (this.count === 0) return { count: 0, p50: null, p95: null };
    this.scratch.set(this.samples.subarray(0, this.count));
    const sorted = this.scratch.subarray(0, this.count).sort();
    const at = (q: number) => sorted[Math.min(this.count - 1, Math.ceil(q * this.count) - 1)]!;
    return { count: this.count, p50: at(0.5), p95: at(0.95) };
  }

  reset(): void {
    this.next = 0;
    this.count = 0;
  }
}
