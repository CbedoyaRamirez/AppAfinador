"use client";

import { FILTER_PRESETS } from "@/dsp/presets";
import { chromaticResolver, type Reading } from "@/dsp/reading-pipeline";
import { getTuning } from "@/instruments/tunings/catalog";
import { guidedResolver } from "@/instruments/tunings/resolve";
import { useTuner, type StringState } from "@/state/tuner";
import { useAudioSession, type SessionConfig } from "../audio/use-audio-session";

function tunerConfig(): SessionConfig {
  const { mode, tuningId, lockedString } = useTuner.getState();
  if (mode === "chromatic") return { preset: FILTER_PRESETS.chromatic, resolver: chromaticResolver };
  const tuning = getTuning(tuningId);
  return { preset: FILTER_PRESETS[tuning.filterPreset], resolver: guidedResolver(tuning, lockedString) };
}

function subscribeTuner(onChange: () => void): () => void {
  return useTuner.subscribe((s, prev) => {
    if (s.mode !== prev.mode || s.tuningId !== prev.tuningId || s.lockedString !== prev.lockedString) onChange();
  });
}

/** RF-T13: per-string state from a guided reading. */
function stringStateOf(reading: Reading): StringState | null {
  if (reading.status !== "pitch" || reading.centsSmoothed === null) return null;
  if (reading.inTune) return "in-tune";
  return reading.centsSmoothed < 0 ? "flat" : "sharp";
}

function onTunerReading(reading: Reading): void {
  const { mode, setStringState } = useTuner.getState();
  if (mode !== "guided" || !reading.target) return;
  const state = stringStateOf(reading);
  const index = Number(reading.target.id.replace("string-", ""));
  if (state && Number.isInteger(index)) setStringState(index, state);
}

/** Audio session for /tuner: preset and resolver follow the tuner store. */
export function useTunerSession() {
  return useAudioSession({ getConfig: tunerConfig, subscribe: subscribeTuner, onReading: onTunerReading });
}
