import { afterAll, describe, expect, it } from "vitest";
import { McLeodPitchDetector } from "@/dsp/mpm";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import {
  centsError,
  detune,
  harmonic,
  RICH_HARMONICS,
  sine,
  WEAK_FUNDAMENTAL,
} from "@tests/fixtures/signals";

// RNF-02 / RF-T03: ±1 cent across B0 (MIDI 23) … C8 (MIDI 108).
const TOLERANCE_CENTS = 1;
const SAMPLE_RATES = [44100, 48000] as const;
const DETUNES = [-37, 0, 23] as const;
const SIGNALS = ["sine", "harmonics", "weak-fundamental"] as const;
type SignalKind = (typeof SIGNALS)[number];

/** RN-07: 4096-sample window below 80 Hz, 2048 above. */
function windowFor(f: number): number {
  return f < 80 ? 4096 : 2048;
}

function makeSignal(kind: SignalKind, f: number, sr: number, n: number, seed: number): Float32Array {
  switch (kind) {
    case "sine":
      return sine(f, sr, n, seed * 0.37);
    case "harmonics":
      return harmonic(f, sr, n, RICH_HARMONICS, seed);
    case "weak-fundamental":
      return harmonic(f, sr, n, WEAK_FUNDAMENTAL, seed);
  }
}

const detectors = new Map<string, McLeodPitchDetector>();
function detectorFor(sr: number, w: number): McLeodPitchDetector {
  const key = `${sr}:${w}`;
  let d = detectors.get(key);
  if (!d) {
    d = new McLeodPitchDetector({ sampleRate: sr, windowSize: w, fMin: w === 4096 ? 25 : 45, fMax: 4500 });
    detectors.set(key, d);
  }
  return d;
}

function measure(kind: SignalKind, f: number, sr: number, seed: number): number {
  const w = windowFor(f);
  const r = detectorFor(sr, w).detect(makeSignal(kind, f, sr, w, seed));
  return r ? centsError(r.frequency, f) : Number.POSITIVE_INFINITY;
}

const errorsByOctave = new Map<number, number[]>();

describe("MPM accuracy matrix (RNF-02, RF-T03)", () => {
  for (const sr of SAMPLE_RATES) {
    for (const kind of SIGNALS) {
      it(`${kind} @ ${sr} Hz: every note B0–C8 × {-37, 0, +23} ¢ within ±${TOLERANCE_CENTS} ¢`, () => {
        const failures: string[] = [];
        for (let midi = 23; midi <= 108; midi++) {
          for (const c of DETUNES) {
            const f = detune(midiToFrequency(midi, 440), c);
            const err = measure(kind, f, sr, midi * 31 + c);
            const octave = Math.floor(midi / 12) - 1;
            const list = errorsByOctave.get(octave) ?? [];
            list.push(Math.abs(err));
            errorsByOctave.set(octave, list);
            if (!(Math.abs(err) <= TOLERANCE_CENTS)) {
              failures.push(`${noteName(midi)}${c >= 0 ? "+" : ""}${c}¢ (${f.toFixed(2)} Hz): ${err.toFixed(3)} ¢`);
            }
          }
        }
        expect(failures).toEqual([]);
      });
    }
  }

  it("named case: B0 = 30.87 Hz (5-string bass) within ±1 ¢", () => {
    for (const sr of SAMPLE_RATES) {
      for (const kind of SIGNALS) {
        expect(Math.abs(measure(kind, 30.8677, sr, 3))).toBeLessThanOrEqual(TOLERANCE_CENTS);
      }
    }
  });

  it("named case: C7 = 2093 Hz (harmonica) within ±1 ¢", () => {
    for (const sr of SAMPLE_RATES) {
      for (const kind of SIGNALS) {
        expect(Math.abs(measure(kind, 2093.005, sr, 5))).toBeLessThanOrEqual(TOLERANCE_CENTS);
      }
    }
  });
});

afterAll(() => {
  const rows = [...errorsByOctave.entries()]
    .sort(([a], [b]) => a - b)
    .map(([octave, errs]) => {
      const sorted = [...errs].sort((a, b) => a - b);
      const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? Number.NaN;
      return { octave, n: errs.length, maxCents: +Math.max(...errs).toFixed(4), p95Cents: +p95.toFixed(4) };
    });
  console.table(rows);
});
