import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FADE_S, TAIL_MS, ToneGenerator } from "@/audio/tone-generator";

/** Records AudioParam automation so the envelope can be asserted (RF-U05). */
class FakeParam {
  events: [string, number, number][] = [];
  value = 0;
  setValueAtTime(v: number, t: number) {
    this.events.push(["set", v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(["ramp", v, t]);
  }
  cancelScheduledValues() {}
}
class FakeOsc {
  type = "sine";
  frequency = new FakeParam();
  started = false;
  stoppedAt: number | null = null;
  connect<T>(n: T) {
    return n;
  }
  disconnect() {}
  start() {
    this.started = true;
  }
  stop(t: number) {
    this.stoppedAt = t;
  }
}
class FakeGain {
  gain = new FakeParam();
  connect<T>(n: T) {
    return n;
  }
  disconnect() {}
}
const ctx = {
  currentTime: 2,
  destination: {},
  createOscillator: () => new FakeOsc(),
  createGain: () => new FakeGain(),
};

describe("ToneGenerator (RF-U05, ARCH §2.3)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fades in over 20 ms and mutes detection while playing", () => {
    const mute = vi.fn();
    const tone = new ToneGenerator(() => ctx as unknown as AudioContext, mute);
    tone.play(110, { type: "triangle", volume: 0.5 });
    expect(tone.playing).toBe(true);
    expect(mute).toHaveBeenCalledWith(true);
    const { osc, gain } = tone.nodes()!;
    expect((osc as unknown as FakeOsc).type).toBe("triangle");
    expect((osc as unknown as FakeOsc).started).toBe(true);
    expect((osc.frequency as unknown as FakeParam).events[0]).toEqual(["set", 110, 2]);
    expect((gain.gain as unknown as FakeParam).events).toEqual([
      ["set", 0, 2],
      ["ramp", 0.5, 2 + FADE_S],
    ]);
  });

  it("retunes in place when already playing", () => {
    const tone = new ToneGenerator(() => ctx as unknown as AudioContext, vi.fn());
    tone.play(110, { type: "sine", volume: 0.5 });
    const first = tone.nodes()!.osc;
    tone.play(220, { type: "sine", volume: 0.5 });
    expect(tone.nodes()!.osc).toBe(first);
    expect((first.frequency as unknown as FakeParam).events.at(-1)).toEqual(["set", 220, 2]);
  });

  it("fades out, stops the oscillator and unmutes after the tail", () => {
    const mute = vi.fn();
    const tone = new ToneGenerator(() => ctx as unknown as AudioContext, mute);
    tone.play(440, { type: "sine", volume: 0.4 });
    const { osc, gain } = tone.nodes()!;
    tone.stop();
    expect(tone.playing).toBe(false);
    expect((gain.gain as unknown as FakeParam).events.at(-1)).toEqual(["ramp", 0, 2 + FADE_S]);
    expect((osc as unknown as FakeOsc).stoppedAt).toBeCloseTo(2 + FADE_S, 9);
    vi.advanceTimersByTime(FADE_S * 1000 + TAIL_MS - 1);
    expect(mute).not.toHaveBeenCalledWith(false);
    vi.advanceTimersByTime(2);
    expect(mute).toHaveBeenLastCalledWith(false);
  });

  it("cancels a pending unmute when replayed quickly", () => {
    const mute = vi.fn();
    const tone = new ToneGenerator(() => ctx as unknown as AudioContext, mute);
    tone.play(440, { type: "sine", volume: 0.4 });
    tone.stop();
    tone.play(330, { type: "sine", volume: 0.4 });
    vi.advanceTimersByTime(1000);
    expect(mute).not.toHaveBeenCalledWith(false);
  });

  it("stop is a no-op when idle", () => {
    const mute = vi.fn();
    new ToneGenerator(() => ctx as unknown as AudioContext, mute).stop();
    expect(mute).not.toHaveBeenCalled();
  });
});
