"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_EMA_ALPHA } from "@/dsp/ema";
import { DEFAULT_A4 } from "@/dsp/note-math";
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
}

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
      }),
      migrate: (persisted) => ({ ...DEFAULT_SETTINGS, ...(persisted as Partial<Settings>) }),
    },
  ),
);
