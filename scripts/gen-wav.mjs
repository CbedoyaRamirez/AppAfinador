// Writes a synthetic 16-bit mono WAV (fundamental + harmonics) used by the
// Chromium fake-audio-capture smoke test (ARCHITECTURE §7.2).
// Usage: node scripts/gen-wav.mjs <out.wav> <frequencyHz> [seconds]
import fs from "node:fs";
import path from "node:path";

export function writeWav(file, frequency, seconds = 6, sampleRate = 48000) {
  const n = Math.round(seconds * sampleRate);
  const amps = [1, 0.5, 0.33, 0.25, 0.2];
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    let v = 0;
    amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * frequency * (k + 1) * i) / sampleRate)));
    data.writeInt16LE(Math.round((v / 2.28) * 0.5 * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([header, data]));
}

if (process.argv[1]?.endsWith("gen-wav.mjs") && process.argv[2]) {
  writeWav(process.argv[2], Number(process.argv[3] ?? 110), Number(process.argv[4] ?? 6));
  console.log(`wrote ${process.argv[2]}`);
}
