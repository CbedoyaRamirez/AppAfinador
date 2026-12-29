import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Layer rule (ARCHITECTURE §1): dsp/ and instruments/ stay pure so they run
// unchanged in Node (Vitest) and inside the AudioWorklet.
const pureLayerRestrictions = {
  patterns: [
    {
      group: ["react", "react-dom", "react/*", "next", "next/*"],
      message: "Pure layers must not depend on React/Next.",
    },
    {
      group: ["@/audio/*", "@/components/*", "@/state/*", "@/app/*"],
      message: "Pure layers may only import from dsp/, instruments/ and lib/.",
    },
  ],
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["src/dsp/**/*.ts", "src/instruments/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", pureLayerRestrictions],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "Pure layer: no DOM access." },
        { name: "document", message: "Pure layer: no DOM access." },
        { name: "navigator", message: "Pure layer: no DOM access." },
        { name: "AudioContext", message: "Pure layer: no Web Audio access." },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "public/worklets/**",
  ]),
]);

export default eslintConfig;
