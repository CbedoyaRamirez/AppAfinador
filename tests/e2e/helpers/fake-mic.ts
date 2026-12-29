import type { Page } from "@playwright/test";

export interface FakeMicOptions {
  frequency?: number;
  type?: OscillatorType;
  /** Linear gain of the tone. */
  gain?: number;
  /** Replace the tone with white noise at this linear gain. */
  noise?: number;
  /** Make getUserMedia reject with this DOMException name. */
  fail?: string;
}

/**
 * Deterministic microphone for every engine (ADR-10): getUserMedia returns the
 * MediaStream of an OscillatorNode (or noise) the test controls via setTone().
 */
export async function installFakeMic(page: Page, options: FakeMicOptions = {}): Promise<void> {
  await page.addInitScript((opts: FakeMicOptions) => {
    type FakeWindow = Window & { __fakeMic?: { setTone: (f: number, g?: number) => void; setGain: (g: number) => void } };
    const md = navigator.mediaDevices ?? ({} as MediaDevices);
    Object.defineProperty(navigator, "mediaDevices", { value: md, configurable: true });
    md.getUserMedia = async () => {
      if (opts.fail) throw new DOMException("fake failure", opts.fail);
      const ctx = new AudioContext();
      await ctx.resume();
      const gain = new GainNode(ctx, { gain: opts.noise ?? opts.gain ?? 0.3 });
      const dest = ctx.createMediaStreamDestination();
      let osc: OscillatorNode | null = null;
      if (opts.noise !== undefined) {
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let seed = 7;
        for (let i = 0; i < data.length; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          data[i] = (seed / 4294967296) * 2 - 1;
        }
        const src = new AudioBufferSourceNode(ctx, { buffer, loop: true });
        src.connect(gain);
        src.start();
      } else {
        osc = new OscillatorNode(ctx, { type: opts.type ?? "sawtooth", frequency: opts.frequency ?? 440 });
        osc.connect(gain);
        osc.start();
      }
      gain.connect(dest);
      (window as FakeWindow).__fakeMic = {
        setTone: (f, g) => {
          osc?.frequency.setValueAtTime(f, ctx.currentTime);
          if (g !== undefined) gain.gain.setValueAtTime(g, ctx.currentTime);
        },
        setGain: (g) => gain.gain.setValueAtTime(g, ctx.currentTime),
      };
      return dest.stream;
    };
  }, options);
}

export async function setTone(page: Page, frequency: number, gain?: number): Promise<void> {
  await page.evaluate(
    ([f, g]) => (window as Window & { __fakeMic?: { setTone: (f: number, g?: number) => void } }).__fakeMic?.setTone(f!, g),
    [frequency, gain] as const,
  );
}

export async function setGain(page: Page, gain: number): Promise<void> {
  await page.evaluate((g) => (window as Window & { __fakeMic?: { setGain: (g: number) => void } }).__fakeMic?.setGain(g), gain);
}

/** Persists settings before the app loads (zustand persist format, version 1). */
export async function presetSettings(page: Page, state: Record<string, unknown>): Promise<void> {
  await page.addInitScript((s) => {
    localStorage.setItem("afinador-settings", JSON.stringify({ state: s, version: 1 }));
  }, state);
}

export async function startMic(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Activar micrófono" }).click();
}
