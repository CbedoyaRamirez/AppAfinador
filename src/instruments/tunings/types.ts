import type { FilterPresetId } from "@/dsp/presets";

export type InstrumentId = "guitar6" | "guitar7" | "guitar8" | "bass4" | "bass5" | "bass6";

export interface Instrument {
  id: InstrumentId;
  /** UI label (es). */
  label: string;
  strings: number;
}

export interface StringedTuning {
  id: string;
  instrument: InstrumentId;
  /** UI label (es). */
  label: string;
  /** MIDI note numbers, low → high. Frequencies are derived from A4 (SPEC §3.3 note). */
  strings: readonly number[];
  filterPreset: FilterPresetId;
}
