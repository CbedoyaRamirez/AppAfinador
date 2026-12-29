/** Shared DSP types. */

export interface PitchDetectorConfig {
  sampleRate: number;
  /** Analysis window in samples (RN-07: 2048 or 4096). */
  windowSize: number;
  /** Lowest detectable fundamental, Hz. */
  fMin: number;
  /** Highest detectable fundamental, Hz. */
  fMax: number;
  /** MPM key-maximum selection constant in (0, 1]. Default 0.9. */
  k?: number;
}

/** Detector output. The detector reuses one instance across calls. */
export interface PitchResult {
  frequency: number;
  /** NSDF peak value in [0, 1] (SPEC glossary: claridad). */
  clarity: number;
  /** Period in samples (sub-sample precision). */
  tau: number;
}
