import { describe, expect, it } from "vitest";
import { intoToneRange, TONE_MAX_MIDI, TONE_MIN_MIDI } from "@/components/audio/ReferenceTone";

describe("reference tone range (RF-U05: C2–C7)", () => {
  it("spans C2 (36) to C7 (96)", () => {
    expect([TONE_MIN_MIDI, TONE_MAX_MIDI]).toEqual([36, 96]);
  });

  it("lifts low strings by whole octaves and keeps the rest", () => {
    expect(intoToneRange(23)).toBe(47); // B0 → B2
    expect(intoToneRange(28)).toBe(40); // E1 → E2
    expect(intoToneRange(36)).toBe(36);
    expect(intoToneRange(64)).toBe(64);
  });
});
