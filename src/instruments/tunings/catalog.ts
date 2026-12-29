import type { FilterPresetId } from "@/dsp/presets";
import type { Instrument, InstrumentId, StringedTuning } from "./types";

/** SPEC §3.3. Strings as MIDI numbers, low → high. */

export const INSTRUMENTS: readonly Instrument[] = [
  { id: "guitar6", label: "Guitarra 6 cuerdas", strings: 6 },
  { id: "guitar7", label: "Guitarra 7 cuerdas", strings: 7 },
  { id: "guitar8", label: "Guitarra 8 cuerdas", strings: 8 },
  { id: "bass4", label: "Bajo 4 cuerdas", strings: 4 },
  { id: "bass5", label: "Bajo 5 cuerdas", strings: 5 },
  { id: "bass6", label: "Bajo 6 cuerdas", strings: 6 },
];

const PRESET: Record<InstrumentId, FilterPresetId> = {
  guitar6: "guitar",
  guitar7: "guitar-extended",
  guitar8: "guitar-extended",
  bass4: "bass",
  bass5: "bass",
  bass6: "bass",
};

function tuning(id: string, instrument: InstrumentId, label: string, strings: number[]): StringedTuning {
  return { id, instrument, label, strings, filterPreset: PRESET[instrument] };
}

// E2 A2 D3 G3 B3 E4
const GUITAR_STANDARD = [40, 45, 50, 55, 59, 64];

export const TUNINGS: readonly StringedTuning[] = [
  tuning("guitar6-standard", "guitar6", "Estándar (E A D G B E)", GUITAR_STANDARD),
  tuning("guitar6-drop-d", "guitar6", "Drop D", [38, 45, 50, 55, 59, 64]),
  tuning("guitar6-drop-c", "guitar6", "Drop C", [36, 43, 48, 53, 57, 62]),
  tuning("guitar6-open-g", "guitar6", "Open G", [38, 43, 50, 55, 59, 62]),
  tuning("guitar6-open-d", "guitar6", "Open D", [38, 45, 50, 54, 57, 62]),
  tuning("guitar6-dadgad", "guitar6", "DADGAD", [38, 45, 50, 55, 57, 62]),
  tuning("guitar6-half-step-down", "guitar6", "Medio tono abajo (Eb)", [39, 44, 49, 54, 58, 63]),
  tuning("guitar7-standard", "guitar7", "Estándar (B)", [35, ...GUITAR_STANDARD]),
  tuning("guitar7-drop-a", "guitar7", "Drop A", [33, ...GUITAR_STANDARD]),
  tuning("guitar8-standard", "guitar8", "Estándar (F#)", [30, 35, ...GUITAR_STANDARD]),
  tuning("bass4-standard", "bass4", "Estándar (E A D G)", [28, 33, 38, 43]),
  tuning("bass4-drop-d", "bass4", "Drop D", [26, 33, 38, 43]),
  tuning("bass5-standard", "bass5", "Estándar (B E A D G)", [23, 28, 33, 38, 43]),
  tuning("bass6-standard", "bass6", "Estándar (B E A D G C)", [23, 28, 33, 38, 43, 48]),
];

export function getTuning(id: string): StringedTuning {
  const found = TUNINGS.find((t) => t.id === id);
  if (!found) throw new Error(`Unknown tuning: ${id}`);
  return found;
}

export function tuningsFor(instrument: InstrumentId): StringedTuning[] {
  return TUNINGS.filter((t) => t.instrument === instrument);
}
