import fs from "node:fs";
import path from "node:path";
// @ts-expect-error -- plain ESM script without type declarations
import { writeWav } from "../../scripts/gen-wav.mjs";

/** Generates the WAV fixture for the Chromium fake-capture project. */
export default function globalSetup(): void {
  const file = path.resolve("test-results/fixtures/a2-110hz.wav");
  if (!fs.existsSync(file)) (writeWav as (f: string, hz: number, s: number) => void)(file, 110, 8);
  if (!fs.existsSync("out/sw.js")) {
    throw new Error("out/ is missing or stale: run `npm run build` (or `npm run e2e`) before Playwright.");
  }
}
