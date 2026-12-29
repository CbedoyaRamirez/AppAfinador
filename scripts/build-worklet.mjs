// Bundles the pitch AudioWorklet (and the pure src/dsp code it imports) into
// public/worklets/pitch-processor.js. Next.js does not bundle worklets (ADR-04).
// Usage: node scripts/build-worklet.mjs [--watch]
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

export const workletBuildOptions = {
  entryPoints: ["src/audio/worklet/pitch-processor.ts"],
  outfile: "public/worklets/pitch-processor.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  sourcemap: false,
  tsconfig: "tsconfig.json",
  logLevel: "info",
};

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMain) {
  if (process.argv.includes("--watch")) {
    const ctx = await esbuild.context(workletBuildOptions);
    await ctx.watch();
  } else {
    await esbuild.build(workletBuildOptions);
  }
}
