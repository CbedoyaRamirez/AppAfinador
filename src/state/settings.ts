"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_EMA_ALPHA } from "@/dsp/ema";
import { DEFAULT_A4 } from "@/dsp/note-math";
import type { ToneWave } from "@/audio/tone-generator";
import type { TemperamentId } from "@/instruments/harmonica/types";

/** User preferences (SPEC RF-U07), persisted locally. */
export interface Settings {
  a4: number;
  gateDb: number;
  clarityThreshold: number;
  emaAlpha: number;
  display: "needle" | "strobe";
  theme: "dark" | "light";
  showSpectrum: boolean;
  inputGainDb: number;
  /** Diatonic harmonica reference (RF-H03). */
  temperament: TemperamentId;
  /** RF-U03: large readout, hidden secondary controls, screen kept awake. */
  stageMode: boolean;
  /** RF-U05 */
  toneWave: ToneWave;
  toneVolume: number;
}

export const A4_RANGE = { min: 432, max: 445, step: 0.5 } as const;
export const GATE_RANGE = { min: -80, max: -20, step: 1 } as const;
export const CLARITY_RANGE = { min: 0.5, max: 0.99, step: 0.01 } as const;
export const INPUT_GAIN_RANGE = { min: 0, max: 24, step: 1 } as const;

export const DEFAULT_SETTINGS: Settings = {
  a4: DEFAULT_A4,
  gateDb: -50,
  clarityThreshold: 0.85,
  emaAlpha: DEFAULT_EMA_ALPHA,
  display: "needle",
  theme: "dark",
  showSpectrum: false,
  inputGainDb: 0,
  temperament: "equal",
  stageMode: false,
  toneWave: "sine",
  toneVolume: 0.5,
};

interface SettingsStore extends Settings {
  update: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
    }),
    {
      name: "afinador-settings",
      version: 1,
      // Static export prerenders with defaults; rehydrate on the client after mount.
      skipHydration: true,
      partialize: (s): Settings => ({
        a4: s.a4,
        gateDb: s.gateDb,
        clarityThreshold: s.clarityThreshold,
        emaAlpha: s.emaAlpha,
        display: s.display,
        theme: s.theme,
        showSpectrum: s.showSpectrum,
        inputGainDb: s.inputGainDb,
        temperament: s.temperament,
        stageMode: s.stageMode,
        toneWave: s.toneWave,
        toneVolume: s.toneVolume,
      }),
      migrate: (persisted) => ({ ...DEFAULT_SETTINGS, ...(persisted as Partial<Settings>) }),
    },
  ),
);
