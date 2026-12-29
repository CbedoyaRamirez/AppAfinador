"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  createReedCheck,
  reedCheckReducer,
  type ReedCheckEvent,
  type ReedCheckState,
} from "@/instruments/harmonica/reed-check";
import { buildLayout } from "@/instruments/harmonica/layouts";
import type { HarmonicaKey, HarmonicaModel, TemperamentId } from "@/instruments/harmonica/types";

export type SlideView = "auto" | "out" | "in";

interface HarmonicaStore {
  model: HarmonicaModel;
  key: HarmonicaKey;
  /** Which slide position the hole map shows (RF-H12). */
  slideView: SlideView;
  /** Hole followed by the bend tracker; null = follow the detected hole. */
  selectedHole: number | null;
  setModel: (model: HarmonicaModel) => void;
  setKey: (key: HarmonicaKey) => void;
  setSlideView: (view: SlideView) => void;
  selectHole: (hole: number | null) => void;
}

export const useHarmonica = create<HarmonicaStore>()(
  persist(
    (set) => ({
      model: "diatonic",
      key: "C",
      slideView: "auto",
      selectedHole: null,
      setModel: (model) => set({ model, selectedHole: null }),
      setKey: (key) => set({ key, selectedHole: null }),
      setSlideView: (slideView) => set({ slideView }),
      selectHole: (selectedHole) => set({ selectedHole }),
    }),
    {
      name: "afinador-harmonica",
      version: 1,
      skipHydration: true,
      partialize: ({ model, key }) => ({ model, key }),
    },
  ),
);

export interface ReedSessionMeta {
  model: HarmonicaModel;
  key: HarmonicaKey;
  a4: number;
  temperament: TemperamentId;
}

interface ReedCheckStore {
  meta: ReedSessionMeta | null;
  session: ReedCheckState | null;
  /** Creates a fresh session for `meta` (all reeds pending). */
  begin: (meta: ReedSessionMeta) => void;
  dispatch: (event: ReedCheckEvent) => void;
  discard: () => void;
}

/** Reed Health Check session (RF-H30…H33), kept per tab in sessionStorage. */
export const useReedCheck = create<ReedCheckStore>()(
  persist(
    (set, get) => ({
      meta: null,
      session: null,
      begin: (meta) =>
        set({ meta, session: createReedCheck(buildLayout(meta.model, meta.key), meta.a4, meta.temperament) }),
      dispatch: (event) => {
        const { session } = get();
        if (!session) return;
        const next = reedCheckReducer(session, event);
        if (next !== session) set({ session: next });
      },
      discard: () => set({ meta: null, session: null }),
    }),
    {
      name: "afinador-reed-check",
      version: 1,
      skipHydration: true,
      storage: createJSONStorage(() => sessionStorage),
      // A restored session never resumes listening by itself.
      partialize: ({ meta, session }) => ({
        meta,
        session: session && {
          ...session,
          current: null,
          listenStart: null,
          runStart: null,
          samples: [],
          offTargetSince: null,
          armed: true,
        },
      }),
    },
  ),
);

export function sameSession(a: ReedSessionMeta | null, b: ReedSessionMeta): boolean {
  return !!a && a.model === b.model && a.key === b.key && a.a4 === b.a4 && a.temperament === b.temperament;
}
