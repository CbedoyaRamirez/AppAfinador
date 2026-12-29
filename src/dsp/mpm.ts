import { Autocorrelator } from "./autocorrelation";
import { parabolicOffset, parabolicPeakValue } from "./interpolation";
import type { PitchDetectorConfig, PitchResult } from "./types";

export const DEFAULT_MPM_K = 0.9;

/** Golden-section iterations: brackets the peak to 2·0.618^40 ≈ 1e-8 samples. */
const GOLDEN_ITERATIONS = 40;
const INV_PHI = (Math.sqrt(5) - 1) / 2;

/** Lowest clarity threshold the user can configure (SPEC RN-03). */
const MIN_USEFUL_CLARITY = 0.5;
/** Max shortfall of a sampled lobe height vs its true peak (≈0.2 measured at C8). */
const UNDERSAMPLING_MARGIN = 0.3;
/** Upper bound on continuous refinements per frame (CPU budget, RNF-01). */
const MAX_REFINEMENTS = 8;

/**
 * McLeod Pitch Method (ARCHITECTURE §3.1).
 *
 * NSDF n(τ) = 2·r(τ) / m(τ), with r(τ) from FFT autocorrelation and m(τ) computed
 * incrementally. Integer-lag NSDF locates the candidate lobes; each candidate is
 * then refined on the continuous, band-limited NSDF (r evaluated from the power
 * spectrum). This matters near the top of the range: at C8 a period is only
 * ~11 samples and peaks are under-sampled, so a parabola misjudges both their
 * height (causing octave errors) and their position.
 *
 * All buffers are allocated in `configure`; `detect` allocates nothing.
 */
export class McLeodPitchDetector {
  private config!: Required<PitchDetectorConfig>;
  private autocorrelator!: Autocorrelator;
  private nsdf!: Float64Array;
  private m!: Float64Array;
  private keyMaxima!: Int32Array;
  private approxHeights!: Float64Array;
  private readonly result: PitchResult = { frequency: 0, clarity: 0, tau: 0 };
  private peakTau = 0;
  private peakHeight = 0;

  constructor(config: PitchDetectorConfig) {
    this.configure(config);
  }

  get windowSize(): number {
    return this.config.windowSize;
  }

  /** Validates and applies a config; reallocates buffers only when the window size changes. */
  configure(config: PitchDetectorConfig): void {
    const k = config.k ?? DEFAULT_MPM_K;
    if (!(k > 0 && k <= 1)) throw new RangeError(`k must be in (0, 1], got ${k}`);
    if (!(config.fMin > 0 && config.fMin < config.fMax)) {
      throw new RangeError(`Invalid range fMin=${config.fMin}, fMax=${config.fMax}`);
    }
    if (!(config.windowSize >= 64)) throw new RangeError(`windowSize too small: ${config.windowSize}`);
    const resized = !this.config || this.config.windowSize !== config.windowSize;
    this.config = { ...config, k };
    if (resized) {
      const half = config.windowSize >> 1;
      this.autocorrelator = new Autocorrelator(config.windowSize);
      this.nsdf = new Float64Array(half + 1);
      this.m = new Float64Array(half + 1);
      this.keyMaxima = new Int32Array(half + 1);
      this.approxHeights = new Float64Array(half + 1);
    }
  }

  /**
   * Detects the fundamental of `x` (length = windowSize).
   * Returns the shared result object, or null when no periodicity is found in range.
   */
  detect(x: Float32Array): PitchResult | null {
    const { windowSize: w, sampleRate, fMin, fMax, k } = this.config;
    if (x.length !== w) throw new RangeError(`Expected ${w} samples, got ${x.length}`);

    const half = w >> 1;
    const tauMin = Math.max(2, Math.floor(sampleRate / fMax));
    const tauMax = Math.min(half - 2, Math.ceil(sampleRate / fMin));
    if (tauMin >= tauMax) return null;

    const r = this.autocorrelator.compute(x);
    if (!(r[0]! > 0)) return null;

    // m(0) = 2·Σx²; m(τ) = m(τ−1) − x[τ−1]² − x[W−τ]²
    const { nsdf, m } = this;
    m[0] = 2 * r[0]!;
    nsdf[0] = 1;
    for (let tau = 1; tau <= half; tau++) {
      const a = x[tau - 1]!;
      const b = x[w - tau]!;
      m[tau] = m[tau - 1]! - (a * a + b * b);
      nsdf[tau] = m[tau]! > 0 ? (2 * r[tau]!) / m[tau]! : 0;
    }

    const count = this.findKeyMaxima(tauMin, tauMax);
    if (count === 0) return null;

    // Cheap parabolic heights first; the true (refined) peak is never lower than
    // its highest sample, so these are only used to find the tallest lobe.
    let tallest = 0;
    for (let i = 0; i < count; i++) {
      const t = this.keyMaxima[i]!;
      const a = nsdf[t - 1]!;
      const b = nsdf[t]!;
      const c = nsdf[t + 1]!;
      this.approxHeights[i] = Math.max(b, parabolicPeakValue(a, b, c, parabolicOffset(a, b, c)));
      if (this.approxHeights[i]! > this.approxHeights[tallest]!) tallest = i;
    }
    this.refinePeak(this.keyMaxima[tallest]!);
    const tallestTau = this.peakTau;
    const highest = Math.max(this.approxHeights[tallest]!, this.peakHeight);
    if (!(highest > 0)) return null;
    // Not periodic enough for any allowed clarity threshold: skip the scan.
    if (highest < MIN_USEFUL_CLARITY) return this.emit(tallestTau, highest);

    // First lobe whose refined height reaches k·highest is the fundamental period.
    // Lobes whose sampled height is far below the threshold cannot qualify even
    // after refinement, so they are skipped (keeps noisy frames cheap).
    const threshold = k * highest;
    let refined = 0;
    for (let i = 0; i < count && refined < MAX_REFINEMENTS; i++) {
      if (this.approxHeights[i]! < threshold - UNDERSAMPLING_MARGIN) continue;
      refined++;
      this.refinePeak(this.keyMaxima[i]!);
      if (this.peakHeight >= threshold) return this.emit(this.peakTau, this.peakHeight);
    }
    return this.emit(tallestTau, highest);
  }

  private emit(tau: number, clarity: number): PitchResult {
    this.result.tau = tau;
    this.result.frequency = this.config.sampleRate / tau;
    this.result.clarity = Math.min(1, clarity);
    return this.result;
  }

  /**
   * MPM key maxima: the highest NSDF sample in each positive lobe after the first
   * negative-going zero crossing. Only lobes whose peak lies in [tauMin, tauMax] count.
   */
  private findKeyMaxima(tauMin: number, tauMax: number): number {
    const nsdf = this.nsdf;
    const limit = tauMax + 1;
    let tau = 1;
    while (tau < limit && nsdf[tau]! > 0) tau++;

    let count = 0;
    let best = -1;
    for (; tau < limit; tau++) {
      const v = nsdf[tau]!;
      const prev = nsdf[tau - 1]!;
      if (v > 0) {
        if (prev <= 0) best = tau; // positive-going crossing: new lobe
        else if (best >= 0 && v > nsdf[best]!) best = tau;
      } else if (prev > 0 && best >= 0) {
        if (best >= tauMin) this.keyMaxima[count++] = best;
        best = -1;
      }
    }
    // Lobe still open at the end of the search range.
    if (best >= tauMin && best < limit - 1) this.keyMaxima[count++] = best;
    return count;
  }

  /** Continuous NSDF: band-limited r(τ) over linearly interpolated m(τ). */
  private nsdfAt(tau: number): number {
    const i = Math.floor(tau);
    const frac = tau - i;
    const mTau = this.m[i]! + frac * (this.m[i + 1]! - this.m[i]!);
    return mTau > 0 ? (2 * this.autocorrelator.evaluate(tau)) / mTau : 0;
  }

  /** Golden-section search for the lobe maximum in [t − 1, t + 1]; sets peakTau/peakHeight. */
  private refinePeak(t: number): void {
    let lo = t - 1;
    let hi = t + 1;
    let x1 = hi - INV_PHI * (hi - lo);
    let x2 = lo + INV_PHI * (hi - lo);
    let f1 = this.nsdfAt(x1);
    let f2 = this.nsdfAt(x2);
    for (let i = 0; i < GOLDEN_ITERATIONS; i++) {
      if (f1 < f2) {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + INV_PHI * (hi - lo);
        f2 = this.nsdfAt(x2);
      } else {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - INV_PHI * (hi - lo);
        f1 = this.nsdfAt(x1);
      }
    }
    this.peakTau = (lo + hi) / 2;
    this.peakHeight = Math.max(f1, f2);
  }
}
