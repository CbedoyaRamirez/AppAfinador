import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine, type EngineState } from "@/audio/engine";
import type { ToWorkletMessage } from "@/audio/messages";
import { FILTER_PRESETS } from "@/dsp/presets";

/** Minimal Web Audio fakes: enough to drive the engine lifecycle (ARCH §2.4). */
class FakeParam {
  value: number;
  constructor(v = 0) {
    this.value = v;
  }
  setTargetAtTime(v: number) {
    this.value = v;
  }
}
class FakeNode {
  connect<T>(next: T): T {
    return next;
  }
  disconnect() {}
}
class FakeGain extends FakeNode {
  gain: FakeParam;
  constructor(_ctx: unknown, opts: { gain?: number } = {}) {
    super();
    this.gain = new FakeParam(opts.gain ?? 1);
  }
}
class FakeBiquad extends FakeNode {
  frequency: FakeParam;
  constructor(_ctx: unknown, opts: { frequency?: number } = {}) {
    super();
    this.frequency = new FakeParam(opts.frequency ?? 350);
  }
}
const posted: ToWorkletMessage[] = [];
const worklets: FakeWorklet[] = [];
class FakeWorklet extends FakeNode {
  port = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    postMessage: (m: ToWorkletMessage) => posted.push(m),
  };
  constructor() {
    super();
    worklets.push(this);
  }
}
class FakeContext {
  sampleRate = 48000;
  currentTime = 1.5;
  state = "running";
  destination = new FakeNode();
  audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
  resume = vi.fn().mockResolvedValue(undefined);
  suspend = vi.fn().mockResolvedValue(undefined);
  close = vi.fn(async () => {
    this.state = "closed";
  });
  createMediaStreamSource() {
    return new FakeNode();
  }
}

const track = { stop: vi.fn() };
const stream = { getTracks: () => [track] };
let visibility = "visible";
const listeners: Record<string, () => void> = {};

beforeEach(() => {
  posted.length = 0;
  worklets.length = 0;
  visibility = "visible";
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("AudioWorkletNode", FakeWorklet);
  vi.stubGlobal("GainNode", FakeGain);
  vi.stubGlobal("BiquadFilterNode", FakeBiquad);
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } });
  vi.stubGlobal("document", {
    get visibilityState() {
      return visibility;
    },
    addEventListener: (type: string, fn: () => void) => (listeners[type] = fn),
    removeEventListener: (type: string) => delete listeners[type],
  });
});
afterEach(() => vi.unstubAllGlobals());

const USER = { clarityThreshold: 0.85, gateDb: -50 };

describe("AudioEngine lifecycle (ARCH §2.4)", () => {
  it("goes idle → requesting-permission → running and configures the worklet", async () => {
    const engine = new AudioEngine();
    const states: EngineState["status"][] = [];
    engine.onState((s) => states.push(s.status));
    await engine.start(FILTER_PRESETS.bass, USER);
    expect(states).toEqual(["idle", "requesting-permission", "running"]);
    expect(engine.current.sampleRate).toBe(48000);
    expect(posted.at(-1)).toEqual({
      type: "configure",
      settings: { windowSize: 4096, fMin: 27, fMax: 400, k: 0.9, clarityThreshold: 0.85, gateDb: -50 },
    });
  });

  it("forwards worklet messages with the audio time at receipt", async () => {
    const engine = new AudioEngine();
    const received: [unknown, number][] = [];
    engine.onMessage((m, t) => received.push([m, t]));
    await engine.start(FILTER_PRESETS.guitar, USER);
    const msg = { type: "silence", rmsDb: -80, t: 1.4 };
    worklets.at(-1)!.port.onmessage!({ data: msg });
    expect(received).toEqual([[msg, 1.5]]);
  });

  it("reports a typed error when permission is denied", async () => {
    const denied = Object.assign(new Error("no"), { name: "NotAllowedError" });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(denied) } });
    const engine = new AudioEngine();
    await engine.start(FILTER_PRESETS.guitar, USER);
    expect(engine.current).toEqual({ status: "error", error: "denied", sampleRate: null });
  });

  it("reports unsupported when AudioWorklet is missing", async () => {
    vi.stubGlobal("AudioWorkletNode", undefined);
    const engine = new AudioEngine();
    await engine.start(FILTER_PRESETS.guitar, USER);
    expect(engine.current.error).toBe("unsupported");
  });

  it("re-sends the configuration on preset and user-setting changes", async () => {
    const engine = new AudioEngine();
    await engine.start(FILTER_PRESETS.guitar, USER);
    engine.setPreset(FILTER_PRESETS.chromatic);
    expect(posted.at(-1)).toMatchObject({ type: "configure", settings: { windowSize: 4096, fMin: 25 } });
    engine.setUserSettings({ clarityThreshold: 0.7, gateDb: -60 });
    expect(posted.at(-1)).toMatchObject({ settings: { clarityThreshold: 0.7, gateDb: -60 } });
    engine.setMuted(true);
    expect(posted.at(-1)).toEqual({ type: "mute", value: true });
  });

  it("suspends when hidden and resumes when visible", async () => {
    const engine = new AudioEngine();
    await engine.start(FILTER_PRESETS.guitar, USER);
    visibility = "hidden";
    listeners.visibilitychange!();
    await vi.waitFor(() => expect(engine.current.status).toBe("suspended"));
    visibility = "visible";
    listeners.visibilitychange!();
    await vi.waitFor(() => expect(engine.current.status).toBe("running"));
  });

  it("stops: releases the microphone and closes the context", async () => {
    const engine = new AudioEngine();
    await engine.start(FILTER_PRESETS.guitar, USER);
    await engine.stop();
    expect(track.stop).toHaveBeenCalled();
    expect(engine.current.status).toBe("idle");
    expect(engine.audioTime).toBeNull();
    expect(listeners.visibilitychange).toBeUndefined();
  });
});
