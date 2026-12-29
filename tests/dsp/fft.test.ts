import { describe, expect, it } from "vitest";
import { FFT, isPowerOfTwo, nextPowerOfTwo } from "@/dsp/fft";
import { mulberry32 } from "@tests/fixtures/prng";

function naiveDft(re: Float64Array, im: Float64Array): [Float64Array, Float64Array] {
  const n = re.length;
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  // Twiddle table indexed by (k·t) mod n keeps the O(N²) reference fast enough.
  const cosT = new Float64Array(n);
  const sinT = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    cosT[i] = Math.cos((-2 * Math.PI * i) / n);
    sinT[i] = Math.sin((-2 * Math.PI * i) / n);
  }
  for (let k = 0; k < n; k++) {
    let sr = 0;
    let si = 0;
    for (let t = 0; t < n; t++) {
      const idx = (k * t) % n;
      const c = cosT[idx] ?? 0;
      const s = sinT[idx] ?? 0;
      sr += (re[t] ?? 0) * c - (im[t] ?? 0) * s;
      si += (re[t] ?? 0) * s + (im[t] ?? 0) * c;
    }
    outRe[k] = sr;
    outIm[k] = si;
  }
  return [outRe, outIm];
}

function randomSignal(n: number, seed: number): [Float64Array, Float64Array] {
  const rand = mulberry32(seed);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = rand() * 2 - 1;
    im[i] = rand() * 2 - 1;
  }
  return [re, im];
}

function maxAbsDiff(a: Float64Array, b: Float64Array): number {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
  return m;
}

describe("power-of-two helpers", () => {
  it("detects and rounds up powers of two", () => {
    expect(isPowerOfTwo(1024)).toBe(true);
    expect(isPowerOfTwo(1000)).toBe(false);
    expect(nextPowerOfTwo(1000)).toBe(1024);
    expect(nextPowerOfTwo(4096)).toBe(4096);
    expect(nextPowerOfTwo(8193)).toBe(16384);
  });
});

describe("FFT (ADR-01)", () => {
  it("rejects sizes that are not powers of two", () => {
    expect(() => new FFT(1000)).toThrow();
  });

  it.each([256, 512, 2048, 8192])("matches a naive DFT at N=%i (error < 1e-4)", (n) => {
    const [re, im] = randomSignal(n, n);
    const [expRe, expIm] = naiveDft(re, im);
    new FFT(n).forward(re, im);
    expect(maxAbsDiff(re, expRe)).toBeLessThan(1e-4);
    expect(maxAbsDiff(im, expIm)).toBeLessThan(1e-4);
  });

  it("satisfies Parseval's theorem", () => {
    const n = 4096;
    const [re, im] = randomSignal(n, 3);
    let timeEnergy = 0;
    for (let i = 0; i < n; i++) timeEnergy += (re[i] ?? 0) ** 2 + (im[i] ?? 0) ** 2;
    new FFT(n).forward(re, im);
    let freqEnergy = 0;
    for (let i = 0; i < n; i++) freqEnergy += (re[i] ?? 0) ** 2 + (im[i] ?? 0) ** 2;
    expect(freqEnergy / n).toBeCloseTo(timeEnergy, 6);
  });

  it("inverse(forward(x)) returns x", () => {
    const n = 1024;
    const [re, im] = randomSignal(n, 5);
    const origRe = re.slice();
    const origIm = im.slice();
    const fft = new FFT(n);
    fft.forward(re, im);
    fft.inverse(re, im);
    expect(maxAbsDiff(re, origRe)).toBeLessThan(1e-12);
    expect(maxAbsDiff(im, origIm)).toBeLessThan(1e-12);
  });
});
