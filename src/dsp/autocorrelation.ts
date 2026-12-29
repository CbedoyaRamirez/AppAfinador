import { FFT, nextPowerOfTwo } from "./fft";

/**
 * Linear (non-circular) autocorrelation r(τ) = Σ x[j]·x[j+τ] via FFT, O(N log N).
 * Zero-pads to ≥ 2W so the circular result equals the linear one. All buffers
 * are preallocated; `compute` returns the same internal array on every call.
 *
 * The power spectrum of the last `compute` is kept so r can also be evaluated at
 * fractional lags (`evaluate`): r is band-limited, so its trigonometric
 * interpolation is exact up to window effects (ARCHITECTURE §3.1, plan B).
 */
export class Autocorrelator {
  readonly windowSize: number;
  private readonly fftSize: number;
  private readonly fft: FFT;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly power: Float64Array;
  private readonly result: Float64Array;

  constructor(windowSize: number) {
    this.windowSize = windowSize;
    this.fftSize = nextPowerOfTwo(2 * windowSize);
    this.fft = new FFT(this.fftSize);
    this.re = new Float64Array(this.fftSize);
    this.im = new Float64Array(this.fftSize);
    this.power = new Float64Array(this.fftSize / 2 + 1);
    this.result = new Float64Array(windowSize);
  }

  /** Returns r(τ) for τ = 0 … W−1. The returned buffer is reused between calls. */
  compute(x: Float32Array | Float64Array): Float64Array {
    const w = this.windowSize;
    if (x.length !== w) throw new RangeError(`Expected ${w} samples, got ${x.length}`);
    const { re, im, power } = this;
    for (let i = 0; i < w; i++) re[i] = x[i]!;
    re.fill(0, w);
    im.fill(0);
    this.fft.forward(re, im);
    for (let i = 0; i < re.length; i++) {
      re[i] = re[i]! * re[i]! + im[i]! * im[i]!;
      im[i] = 0;
    }
    for (let k = 0; k < power.length; k++) power[k] = re[k]!;
    this.fft.inverse(re, im);
    for (let tau = 0; tau < w; tau++) this.result[tau] = re[tau]!;
    return this.result;
  }

  /**
   * r(τ) at a fractional lag, from the last `compute`:
   * r(τ) = (1/N)·[P0 + 2·Σ Pk·cos(2πkτ/N) + P(N/2)·cos(πτ)]. O(N/2), no allocation.
   */
  evaluate(tau: number): number {
    const n = this.fftSize;
    const half = n >> 1;
    const p = this.power;
    const theta = (2 * Math.PI * tau) / n;
    const twoCos = 2 * Math.cos(theta);
    // Chebyshev recurrence: cos((k+1)θ) = 2cosθ·cos(kθ) − cos((k−1)θ)
    let prev = 1;
    let curr = Math.cos(theta);
    let sum = p[0]!;
    for (let k = 1; k < half; k++) {
      sum += 2 * p[k]! * curr;
      const next = twoCos * curr - prev;
      prev = curr;
      curr = next;
    }
    sum += p[half]! * curr;
    return sum / n;
  }
}
