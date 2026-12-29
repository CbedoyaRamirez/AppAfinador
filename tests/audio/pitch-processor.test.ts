import { describe, expect, it } from "vitest";
import {
  DEFAULT_DETECTOR_SETTINGS,
  HOP_SIZE,
  RENDER_QUANTUM,
  type DetectorSettings,
  type FromWorkletMessage,
} from "@/audio/messages";
import { PitchProcessorCore } from "@/audio/worklet/pitch-core";
import { atDbfs, centsError, harmonic, RICH_HARMONICS, whiteNoise } from "@tests/fixtures/signals";

const SR = 48000;

function run(core: PitchProcessorCore, signal: Float32Array, startTime = 0): void {
  for (let i = 0; i + RENDER_QUANTUM <= signal.length; i += RENDER_QUANTUM) {
    core.process(signal.subarray(i, i + RENDER_QUANTUM), startTime + i / SR);
  }
}

function setup(settings: Partial<DetectorSettings> = {}) {
  const messages: FromWorkletMessage[] = [];
  const core = new PitchProcessorCore(SR, (m) => messages.push(m));
  core.handleMessage({ type: "configure", settings: { ...DEFAULT_DETECTOR_SETTINGS, windowSize: 2048, ...settings } });
  return { core, messages };
}

describe("PitchProcessorCore (ARCH §3.3, RN-03, RN-07)", () => {
  it("emits one message per 512-sample hop", () => {
    const { core, messages } = setup();
    run(core, atDbfs(harmonic(220, SR, HOP_SIZE * 20, RICH_HARMONICS), -20));
    expect(messages).toHaveLength(20);
  });

  it("detects pitch once the window is full, and stamps the hop end time", () => {
    const { core, messages } = setup();
    const signal = atDbfs(harmonic(196, SR, HOP_SIZE * 12, RICH_HARMONICS), -20);
    run(core, signal, 1);
    const pitched = messages.filter((m) => m.type === "pitch");
    expect(pitched.length).toBeGreaterThanOrEqual(8);
    const last = messages.at(-1)!;
    expect(last.type).toBe("pitch");
    if (last.type === "pitch") {
      expect(Math.abs(centsError(last.frequency, 196))).toBeLessThan(1);
      expect(last.rmsDb).toBeCloseTo(-20, 0);
      // Last hop ends after 12 hops of audio starting at t = 1 s.
      expect(last.t).toBeCloseTo(1 + (HOP_SIZE * 12) / SR, 6);
    }
  });

  it("reports silence below the noise gate", () => {
    const { core, messages } = setup({ gateDb: -50 });
    run(core, atDbfs(harmonic(220, SR, HOP_SIZE * 8, RICH_HARMONICS), -60));
    expect(messages.every((m) => m.type === "silence")).toBe(true);
  });

  it("reports unclear frames for noise above the gate", () => {
    const { core, messages } = setup({ gateDb: -50 });
    run(core, atDbfs(whiteNoise(HOP_SIZE * 10), -20));
    const tail = messages.slice(4);
    expect(tail.every((m) => m.type === "unclear")).toBe(true);
  });

  it("goes silent while muted and resumes afterwards (RF-U05)", () => {
    const { core, messages } = setup();
    const signal = atDbfs(harmonic(220, SR, HOP_SIZE * 8, RICH_HARMONICS), -20);
    core.handleMessage({ type: "mute", value: true });
    run(core, signal);
    expect(messages.every((m) => m.type === "silence")).toBe(true);
    core.handleMessage({ type: "mute", value: false });
    messages.length = 0;
    run(core, signal);
    expect(messages.at(-1)?.type).toBe("pitch");
  });

  it("applies a new window size and range on configure", () => {
    const { core, messages } = setup();
    core.handleMessage({ type: "configure", settings: { ...DEFAULT_DETECTOR_SETTINGS, windowSize: 4096, fMin: 25 } });
    run(core, atDbfs(harmonic(30.87, SR, 4096 + HOP_SIZE * 4, RICH_HARMONICS), -20));
    const last = messages.at(-1)!;
    expect(last.type).toBe("pitch");
    if (last.type === "pitch") expect(Math.abs(centsError(last.frequency, 30.87))).toBeLessThan(1);
  });

  it("does not report pitch before the window holds real audio", () => {
    const { core, messages } = setup();
    run(core, atDbfs(harmonic(440, SR, HOP_SIZE * 2, RICH_HARMONICS), -20));
    // 1024 samples < 2048-sample window: the zero-padded start must not fake a reading.
    expect(messages.some((m) => m.type === "pitch")).toBe(false);
  });

  it("ignores render quanta of unexpected length without throwing", () => {
    const { core, messages } = setup();
    expect(() => core.process(new Float32Array(0), 0)).not.toThrow();
    expect(messages).toHaveLength(0);
  });
});
