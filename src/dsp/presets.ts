/**
 * Filter + detector presets per context (ARCHITECTURE §2.2, SPEC RF-T04, RF-T14, RN-07).
 * Pure data: consumed by the audio graph (filters) and the worklet (detector range).
 */

export type FilterPresetId = "chromatic" | "guitar" | "guitar-extended" | "bass" | "harmonica";

export interface FilterPreset {
  id: FilterPresetId;
  highpassHz: number;
  /** null = low-pass bypassed. */
  lowpassHz: number | null;
  windowSize: 2048 | 4096;
  fMin: number;
  fMax: number;
}

export const FILTER_PRESETS: Readonly<Record<FilterPresetId, FilterPreset>> = {
  chromatic: { id: "chromatic", highpassHz: 25, lowpassHz: null, windowSize: 4096, fMin: 25, fMax: 4500 },
  guitar: { id: "guitar", highpassHz: 50, lowpassHz: 1500, windowSize: 2048, fMin: 55, fMax: 1400 },
  "guitar-extended": {
    id: "guitar-extended",
    highpassHz: 35,
    lowpassHz: 1500,
    windowSize: 4096,
    fMin: 40,
    fMax: 1400,
  },
  bass: { id: "bass", highpassHz: 25, lowpassHz: 400, windowSize: 4096, fMin: 27, fMax: 400 },
  // Lowest: chromatic 16 C3 (128.4 Hz at A4 = 432). Highest: F# diatonic F#7 (2994 Hz at 445).
  harmonica: { id: "harmonica", highpassHz: 90, lowpassHz: null, windowSize: 2048, fMin: 110, fMax: 3300 },
};
