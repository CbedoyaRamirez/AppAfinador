import { MIN_DBFS, rms, toDbfs } from "@/dsp/level";
import { McLeodPitchDetector } from "@/dsp/mpm";
import {
  DEFAULT_DETECTOR_SETTINGS,
  HOP_SIZE,
  type DetectorSettings,
  type FromWorkletMessage,
  type ToWorkletMessage,
} from "../messages";

const RING_CAPACITY = 8192;

/**
 * Audio-thread logic of the pitch worklet, free of AudioWorklet globals so it can
 * be tested in Node (ARCHITECTURE §3.3). Buffers are allocated on configure only.
 */
export class PitchProcessorCore {
  private settings: DetectorSettings = DEFAULT_DETECTOR_SETTINGS;
  private readonly detector: McLeodPitchDetector;
  private readonly ring = new Float32Array(RING_CAPACITY);
  private window: Float32Array;
  private writeIndex = 0;
  private filled = 0;
  private samplesSinceHop = 0;
  private muted = false;

  constructor(
    private readonly sampleRate: number,
    private readonly post: (message: FromWorkletMessage) => void,
  ) {
    this.detector = new McLeodPitchDetector(this.detectorConfig(this.settings));
    this.window = new Float32Array(this.settings.windowSize);
  }

  handleMessage(message: ToWorkletMessage): void {
    switch (message.type) {
      case "configure":
        this.settings = message.settings;
        this.detector.configure(this.detectorConfig(message.settings));
        if (this.window.length !== message.settings.windowSize) {
          this.window = new Float32Array(message.settings.windowSize);
        }
        break;
      case "mute":
        this.muted = message.value;
        break;
    }
  }

  /** Consumes one render quantum; `currentTime` is the audio time of its first sample. */
  process(input: Float32Array, currentTime: number): void {
    const n = input.length;
    for (let i = 0; i < n; i++) {
      this.ring[this.writeIndex] = input[i]!;
      this.writeIndex = (this.writeIndex + 1) % RING_CAPACITY;
    }
    this.filled = Math.min(RING_CAPACITY, this.filled + n);
    this.samplesSinceHop += n;
    while (this.samplesSinceHop >= HOP_SIZE) {
      this.samplesSinceHop -= HOP_SIZE;
      const hopEnd = currentTime + (n - this.samplesSinceHop) / this.sampleRate;
      this.analyze(hopEnd);
    }
  }

  private analyze(t: number): void {
    const w = this.settings.windowSize;
    if (this.filled < w) {
      this.post({ type: "silence", rmsDb: MIN_DBFS, t });
      return;
    }
    // Copy the newest `w` samples (hop end = current write position).
    let start = (this.writeIndex - w + RING_CAPACITY) % RING_CAPACITY;
    for (let i = 0; i < w; i++) {
      this.window[i] = this.ring[start]!;
      start = start + 1 === RING_CAPACITY ? 0 : start + 1;
    }

    const rmsDb = toDbfs(rms(this.window));
    if (this.muted || rmsDb < this.settings.gateDb) {
      this.post({ type: "silence", rmsDb, t });
      return;
    }
    const result = this.detector.detect(this.window);
    if (!result || result.clarity < this.settings.clarityThreshold) {
      this.post({ type: "unclear", clarity: result?.clarity ?? 0, rmsDb, t });
      return;
    }
    this.post({ type: "pitch", frequency: result.frequency, clarity: result.clarity, rmsDb, t });
  }

  private detectorConfig(s: DetectorSettings) {
    return { sampleRate: this.sampleRate, windowSize: s.windowSize, fMin: s.fMin, fMax: s.fMax, k: s.k };
  }
}
