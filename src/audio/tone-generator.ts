/**
 * Reference tone (SPEC RF-U05, ARCHITECTURE §2.3):
 * OscillatorNode → GainNode (20 ms linear fades) → destination. Detection is
 * muted while the tone sounds and for 100 ms after, so the speaker does not
 * feed back into the tuner.
 */

export const FADE_S = 0.02;
export const TAIL_MS = 100;

export type ToneWave = "sine" | "triangle";

export interface ToneOptions {
  type: ToneWave;
  /** Linear gain 0–1. */
  volume: number;
}

export class ToneGenerator {
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private unmuteTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly getContext: () => AudioContext,
    private readonly setMuted: (muted: boolean) => void,
  ) {}

  get playing(): boolean {
    return this.osc !== null;
  }

  /** Exposed for tests. */
  nodes(): { osc: OscillatorNode; gain: GainNode } | null {
    return this.osc && this.gain ? { osc: this.osc, gain: this.gain } : null;
  }

  play(frequency: number, { type, volume }: ToneOptions): void {
    if (this.unmuteTimer !== null) {
      clearTimeout(this.unmuteTimer);
      this.unmuteTimer = null;
    }
    const ctx = this.getContext();
    const now = ctx.currentTime;
    if (this.osc && this.gain) {
      this.osc.type = type;
      this.osc.frequency.setValueAtTime(frequency, now);
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.linearRampToValueAtTime(volume, now + FADE_S);
      return;
    }
    this.setMuted(true);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + FADE_S);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    this.osc = osc;
    this.gain = gain;
  }

  stop(): void {
    const { osc, gain } = this;
    if (!osc || !gain) return;
    const now = this.getContext().currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_S);
    osc.stop(now + FADE_S);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    this.osc = null;
    this.gain = null;
    this.unmuteTimer = setTimeout(() => {
      this.unmuteTimer = null;
      this.setMuted(false);
    }, FADE_S * 1000 + TAIL_MS);
  }
}
