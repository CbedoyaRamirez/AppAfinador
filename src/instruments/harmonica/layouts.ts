import { buildChromatic } from "./chromatic";
import { buildRichter } from "./richter";
import type { HarmonicaKey, HarmonicaLayout, HarmonicaModel } from "./types";

export { HARMONICA_KEYS, KEY_OFFSETS } from "./keys";

export const HARMONICA_MODELS: readonly { id: HarmonicaModel; label: string }[] = [
  { id: "diatonic", label: "Diatónica 10 celdas" },
  { id: "chromatic12", label: "Cromática 12 celdas" },
  { id: "chromatic16", label: "Cromática 16 celdas" },
];

/** Chromatic models exist in C only (SPEC §7); `key` applies to the diatonic. */
export function buildLayout(model: HarmonicaModel, key: HarmonicaKey): HarmonicaLayout {
  switch (model) {
    case "diatonic":
      return buildRichter(key);
    case "chromatic12":
      return buildChromatic(12);
    case "chromatic16":
      return buildChromatic(16);
  }
}
