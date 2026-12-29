// Generates the PWA icons (gauge arc + in-tune needle) as PNGs with no
// dependencies: 4× supersampled rasterisation + zlib PNG encoding.
// Usage: node scripts/gen-icons.mjs   → public/icons/*.png
import fs from "node:fs";
import zlib from "node:zlib";

const BG = [7, 8, 10];
const INK = [244, 241, 234];
const GREEN = [61, 255, 143];
const SS = 4;

/** Returns the color at (x, y) in a unit square [0,1]², or null for background. */
function shade(x, y, pad) {
  const s = 1 - 2 * pad;
  const u = (x - pad) / s;
  const v = (y - pad) / s;
  const cx = 0.5;
  const cy = 0.7;
  const dx = u - cx;
  const dy = v - cy;
  const r = Math.hypot(dx, dy);
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0° = up
  // Arc: radius 0.42, thickness 0.05, ±62°
  if (Math.abs(r - 0.42) < 0.03 && Math.abs(angle) <= 62) return Math.abs(angle) <= 6 ? GREEN : INK;
  // Ticks every 15°
  for (let a = -60; a <= 60; a += 15) {
    if (Math.abs(angle - a) < 1.6 && r > 0.3 && r < 0.37) return INK;
  }
  // Needle: vertical bar from pivot to the arc
  if (Math.abs(dx) < 0.028 && dy < 0 && dy > -0.38) return GREEN;
  // Pivot
  if (r < 0.06) return GREEN;
  return null;
}

function render(size, pad) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size, pad) ?? BG;
          acc[0] += c[0];
          acc[1] += c[1];
          acc[2] += c[2];
        }
      }
      const i = (y * size + x) * 4;
      px[i] = Math.round(acc[0] / (SS * SS));
      px[i + 1] = Math.round(acc[1] / (SS * SS));
      px[i + 2] = Math.round(acc[2] / (SS * SS));
      px[i + 3] = 255;
    }
  }
  return encodePng(size, size, px);
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

fs.mkdirSync("public/icons", { recursive: true });
const icons = [
  ["icon-192.png", 192, 0.08],
  ["icon-512.png", 512, 0.08],
  // Maskable: content inside the 80% safe zone.
  ["icon-maskable-512.png", 512, 0.18],
  ["apple-touch-icon.png", 180, 0.1],
];
for (const [name, size, pad] of icons) {
  fs.writeFileSync(`public/icons/${name}`, render(size, pad));
  console.log(`public/icons/${name}`);
}
