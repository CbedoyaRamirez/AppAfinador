// Development runner: rebuilds the worklet on change and runs `next dev`.
import { spawn } from "node:child_process";
import * as esbuild from "esbuild";
import { workletBuildOptions } from "./build-worklet.mjs";

const ctx = await esbuild.context(workletBuildOptions);
await ctx.rebuild();
await ctx.watch();

const next = spawn("npx", ["next", "dev", ...process.argv.slice(2)], { stdio: "inherit", shell: true });

const shutdown = async (code = 0) => {
  await ctx.dispose();
  next.kill();
  process.exit(code);
};
next.on("exit", (code) => shutdown(code ?? 0));
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
