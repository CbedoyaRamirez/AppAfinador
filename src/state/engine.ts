"use client";

import { create } from "zustand";
import type { EngineState } from "@/audio/engine";
import type { LatencySnapshot } from "@/audio/latency";

interface EngineStore extends EngineState {
  latency: LatencySnapshot;
  setEngineState: (state: EngineState) => void;
  setLatency: (latency: LatencySnapshot) => void;
}

/** Mirror of the AudioEngine lifecycle for the UI (discrete channel, ARCH §4.1). */
export const useEngineStore = create<EngineStore>()((set) => ({
  status: "idle",
  error: null,
  sampleRate: null,
  latency: { count: 0, p50: null, p95: null },
  setEngineState: (state) => set(state),
  setLatency: (latency) => set({ latency }),
}));
