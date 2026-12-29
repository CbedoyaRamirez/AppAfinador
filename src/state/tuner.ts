"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getTuning, tuningsFor } from "@/instruments/tunings/catalog";
import type { InstrumentId } from "@/instruments/tunings/types";

export type TunerMode = "chromatic" | "guided";
/** RF-T13 */
export type StringState = "untested" | "flat" | "sharp" | "in-tune";

interface TunerStore {
  mode: TunerMode;
  instrumentId: InstrumentId;
  tuningId: string;
  /** null = auto-detect the string (RF-T11). */
  lockedString: number | null;
  stringStates: StringState[];
  setMode: (mode: TunerMode) => void;
  setInstrument: (id: InstrumentId) => void;
  setTuning: (id: string) => void;
  lockString: (index: number | null) => void;
  setStringState: (index: number, state: StringState) => void;
}

function freshStates(tuningId: string): StringState[] {
  return getTuning(tuningId).strings.map(() => "untested");
}

export const useTuner = create<TunerStore>()(
  persist(
    (set, get) => ({
      mode: "guided",
      instrumentId: "guitar6",
      tuningId: "guitar6-standard",
      lockedString: null,
      stringStates: freshStates("guitar6-standard"),
      setMode: (mode) => set({ mode }),
      setInstrument: (instrumentId) => {
        const tuningId = tuningsFor(instrumentId)[0]!.id;
        set({ instrumentId, tuningId, lockedString: null, stringStates: freshStates(tuningId) });
      },
      setTuning: (tuningId) => set({ tuningId, lockedString: null, stringStates: freshStates(tuningId) }),
      lockString: (lockedString) => set({ lockedString }),
      setStringState: (index, state) => {
        const current = get().stringStates;
        if (current[index] === state) return;
        const next = current.slice();
        next[index] = state;
        set({ stringStates: next });
      },
    }),
    {
      name: "afinador-tuner",
      version: 1,
      skipHydration: true,
      partialize: ({ mode, instrumentId, tuningId }) => ({ mode, instrumentId, tuningId }),
      merge: (persisted, current) => {
        const p = persisted as Partial<TunerStore>;
        const tuningId = p.tuningId && safeTuning(p.tuningId) ? p.tuningId : current.tuningId;
        return {
          ...current,
          ...p,
          tuningId,
          instrumentId: getTuning(tuningId).instrument,
          stringStates: freshStates(tuningId),
        };
      },
    },
  ),
);

function safeTuning(id: string): boolean {
  try {
    getTuning(id);
    return true;
  } catch {
    return false;
  }
}
