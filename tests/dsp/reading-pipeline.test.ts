import { describe, expect, it } from "vitest";
import { midiToFrequency } from "@/dsp/note-math";
import { chromaticResolver, ReadingPipeline, type RawReading, type TargetResolver } from "@/dsp/reading-pipeline";
import { detune } from "@tests/fixtures/signals";

const HOP_MS = 10.67;

function pitch(frequency: number): RawReading {
  return { type: "pitch", frequency, clarity: 0.98, rmsDb: -20 };
}
const SILENCE: RawReading = { type: "silence", rmsDb: -70 };
const UNCLEAR: RawReading = { type: "unclear", rmsDb: -30, clarity: 0.4 };

/** Feeds `raw` every hop for `durationMs`; returns the last reading and timestamp. */
function feed(p: ReadingPipeline, raw: RawReading, durationMs: number, start: number) {
  let t = start;
  let last = p.push(raw, t);
  for (t = start + HOP_MS; t <= start + durationMs; t += HOP_MS) last = p.push(raw, t);
  return { last, t: t - HOP_MS };
}

describe("ReadingPipeline (RN-02, RN-04, RN-05)", () => {
  it("maps a frequency to the nearest note in chromatic mode", () => {
    const p = new ReadingPipeline(chromaticResolver);
    const r = p.push(pitch(detune(440, 12)), 0);
    expect(r.status).toBe("pitch");
    expect(r.note).toMatchObject({ midi: 69, name: "A", octave: 4 });
    expect(r.target?.midi).toBe(69);
    expect(r.centsRaw).toBeCloseTo(12, 6);
    expect(r.centsSmoothed).toBeCloseTo(12, 6);
  });

  it("smooths cents with the EMA (α = 0.3)", () => {
    const p = new ReadingPipeline(chromaticResolver, { emaAlpha: 0.3 });
    p.push(pitch(440), 0);
    const r = p.push(pitch(detune(440, 10)), HOP_MS);
    expect(r.centsRaw).toBeCloseTo(10, 6);
    expect(r.centsSmoothed).toBeCloseTo(3, 6);
  });

  it("resets the EMA when the target note changes", () => {
    const p = new ReadingPipeline(chromaticResolver);
    p.push(pitch(detune(440, -20)), 0);
    const r = p.push(pitch(detune(midiToFrequency(70), 15)), HOP_MS);
    expect(r.target?.midi).toBe(70);
    expect(r.centsSmoothed).toBeCloseTo(15, 6);
  });

  it("keeps state across short dropouts but resets after > 200 ms of silence", () => {
    const p = new ReadingPipeline(chromaticResolver, { emaAlpha: 0.3 });
    p.push(pitch(440), 0);
    p.push(SILENCE, 50);
    p.push(UNCLEAR, 100);
    expect(p.push(pitch(detune(440, 10)), 150).centsSmoothed).toBeCloseTo(3, 6);

    const s = p.push(SILENCE, 200);
    expect(s.status).toBe("silence");
    expect(s.note).toBeNull();
    expect(p.push(pitch(detune(440, 10)), 420).centsSmoothed).toBeCloseTo(10, 6);
  });

  it("flags in-tune only after |cents| ≤ 2 for 300 ms (RN-05)", () => {
    const p = new ReadingPipeline(chromaticResolver);
    const early = feed(p, pitch(detune(440, 1.5)), 200, 0);
    expect(early.last.inTune).toBe(false);
    const later = feed(p, pitch(detune(440, 1.5)), 120, early.t + HOP_MS);
    expect(later.last.inTune).toBe(true);
  });

  it("drops in-tune as soon as the needle leaves ±2 cents", () => {
    const p = new ReadingPipeline(chromaticResolver, { emaAlpha: 0.9 });
    const { t } = feed(p, pitch(440), 320, 0);
    expect(p.push(pitch(440), t + HOP_MS).inTune).toBe(true);
    expect(p.push(pitch(detune(440, 8)), t + 2 * HOP_MS).inTune).toBe(false);
  });

  it("reports stability after 300 ms with σ < 3 cents (RF-H31)", () => {
    const p = new ReadingPipeline(chromaticResolver);
    let r = p.push(pitch(detune(440, 4)), 0);
    expect(r.stable).toBe(false);
    for (let i = 1, t = HOP_MS; t <= 320; i++, t += HOP_MS) {
      r = p.push(pitch(detune(440, i % 2 === 0 ? 3 : 5)), t);
    }
    expect(r.stable).toBe(true);
    // Median of an alternating 3/5 ¢ series lies within [3, 5].
    expect(r.stableCents).toBeGreaterThanOrEqual(3 - 1e-9);
    expect(r.stableCents).toBeLessThanOrEqual(5 + 1e-9);
  });

  it("honours an A4 change (RN-01)", () => {
    const p = new ReadingPipeline(chromaticResolver);
    p.setOptions({ a4: 432 });
    const r = p.push(pitch(432), 0);
    expect(r.note?.midi).toBe(69);
    expect(r.centsRaw).toBeCloseTo(0, 9);
  });

  it("uses an injected resolver (guided mode, CA-T05)", () => {
    const lowE: TargetResolver = (_f, a4) => ({ id: "string-6", midi: 40, frequency: midiToFrequency(40, a4) });
    const p = new ReadingPipeline(lowE);
    const r = p.push(pitch(80), 0);
    expect(r.target?.id).toBe("string-6");
    expect(r.centsRaw).toBeCloseTo(-51.32, 2);
  });

  it("reports unclear frames without a note", () => {
    const p = new ReadingPipeline(chromaticResolver);
    const r = p.push(UNCLEAR, 0);
    expect(r).toMatchObject({ status: "unclear", note: null, target: null, inTune: false, stable: false });
    expect(r.centsSmoothed).toBeNull();
  });

  it("reset() clears all state", () => {
    const p = new ReadingPipeline(chromaticResolver, { emaAlpha: 0.3 });
    p.push(pitch(440), 0);
    p.reset();
    expect(p.push(pitch(detune(440, 10)), HOP_MS).centsSmoothed).toBeCloseTo(10, 6);
  });
});
