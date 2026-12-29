"use client";

import { useMemo } from "react";
import { FILTER_PRESETS } from "@/dsp/presets";
import { chromaticResolver, type Reading } from "@/dsp/reading-pipeline";
import { buildLayout } from "@/instruments/harmonica/layouts";
import type { HarmonicaLayout } from "@/instruments/harmonica/types";
import { useHarmonica, useReedCheck } from "@/state/harmonica";
import { useAudioSession, type SessionConfig } from "../audio/use-audio-session";

const CONFIG: SessionConfig = { preset: FILTER_PRESETS.harmonica, resolver: chromaticResolver };

/** Feeds the reed check with readings on the audio clock (ms). */
function onHarmonicaReading(reading: Reading): void {
  const { session, dispatch } = useReedCheck.getState();
  if (!session || session.current === null) return;
  dispatch({
    type: "reading",
    now: reading.timeMs,
    frequency: reading.status === "pitch" ? reading.frequency : null,
  });
}

/** Audio session for /harmonica: fixed harmonica preset, nearest-note resolver. */
export function useHarmonicaSession() {
  return useAudioSession({
    getConfig: () => CONFIG,
    subscribe: () => () => {},
    onReading: onHarmonicaReading,
  });
}

export function useHarmonicaLayout(): HarmonicaLayout {
  const model = useHarmonica((s) => s.model);
  const key = useHarmonica((s) => s.key);
  return useMemo(() => buildLayout(model, key), [model, key]);
}

/** Sharp keys (G, D, A, E, B, F#) spell with sharps; the rest with flats. */
export function prefersFlats(layout: HarmonicaLayout): boolean {
  return !["G", "D", "A", "E", "B", "F#"].includes(layout.key);
}
