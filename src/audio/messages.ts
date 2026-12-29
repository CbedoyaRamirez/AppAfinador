/** Message contract between the main thread and the pitch worklet (ARCHITECTURE §3.3). */

export const PITCH_PROCESSOR_NAME = "pitch-processor";
export const PITCH_PROCESSOR_URL = "/worklets/pitch-processor.js";

/** Samples between analyses (RN-07). */
export const HOP_SIZE = 512;
/** Web Audio render quantum. */
export const RENDER_QUANTUM = 128;

export interface DetectorSettings {
  windowSize: 2048 | 4096;
  fMin: number;
  fMax: number;
  /** MPM key-maximum constant. */
  k: number;
  /** RN-03 */
  clarityThreshold: number;
  /** RN-03, dBFS */
  gateDb: number;
}

export type ToWorkletMessage =
  | { type: "configure"; settings: DetectorSettings }
  | { type: "mute"; value: boolean };

/** `t` is the audio-clock time (seconds) at the end of the analysed hop. */
export type FromWorkletMessage =
  | { type: "pitch"; frequency: number; clarity: number; rmsDb: number; t: number }
  | { type: "unclear"; clarity: number; rmsDb: number; t: number }
  | { type: "silence"; rmsDb: number; t: number };

export const DEFAULT_DETECTOR_SETTINGS: DetectorSettings = {
  windowSize: 4096,
  fMin: 25,
  fMax: 4500,
  k: 0.9,
  clarityThreshold: 0.85,
  gateDb: -50,
};
