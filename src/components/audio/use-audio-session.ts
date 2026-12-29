"use client";

import { useCallback, useEffect, useRef } from "react";
import { getEngine } from "@/audio/engine";
import type { FromWorkletMessage } from "@/audio/messages";
import type { FilterPreset } from "@/dsp/presets";
import { ReadingPipeline, type RawReading, type Reading, type TargetResolver } from "@/dsp/reading-pipeline";
import { useEngineStore } from "@/state/engine";
import { clearLiveReading, latencyMeter, publishReading } from "@/state/live-reading";
import { useSettings } from "@/state/settings";

export interface SessionConfig {
  preset: FilterPreset;
  resolver: TargetResolver;
}

export interface AudioSessionOptions {
  /** Current preset + resolver, read on start and whenever `subscribe` fires. */
  getConfig: () => SessionConfig;
  /** Subscribes to config changes; returns an unsubscribe function. */
  subscribe: (onChange: () => void) => () => void;
  /** Called for every reading, on the main thread, after the live slot is updated. */
  onReading?: (reading: Reading) => void;
}

function toRaw(message: FromWorkletMessage): RawReading {
  switch (message.type) {
    case "pitch":
      return { type: "pitch", frequency: message.frequency, clarity: message.clarity, rmsDb: message.rmsDb };
    case "unclear":
      return { type: "unclear", clarity: message.clarity, rmsDb: message.rmsDb };
    case "silence":
      return { type: "silence", rmsDb: message.rmsDb };
  }
}

/**
 * Wires the AudioEngine to a ReadingPipeline and the live channel, keeping the
 * detector preset, target resolver and user settings in sync (ARCH §3.5, §4).
 */
export function useAudioSession(options: AudioSessionOptions) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  const pipelineRef = useRef<ReadingPipeline | null>(null);

  useEffect(() => {
    const engine = getEngine();
    const settings = useSettings.getState();
    const initial = optionsRef.current.getConfig();
    const pipeline = new ReadingPipeline(initial.resolver, { a4: settings.a4, emaAlpha: settings.emaAlpha });
    pipelineRef.current = pipeline;
    let preset = initial.preset;

    const offState = engine.onState((state) => useEngineStore.getState().setEngineState(state));
    const offMessage = engine.onMessage((message, audioTime) => {
      // Audio-clock timestamps keep the pipeline independent of message jitter.
      const reading = pipeline.push(toRaw(message), message.t * 1000);
      publishReading(reading, Math.max(0, (audioTime - message.t) * 1000));
      optionsRef.current.onReading?.(reading);
    });

    const offConfig = optionsRef.current.subscribe(() => {
      const next = optionsRef.current.getConfig();
      pipeline.setResolver(next.resolver);
      if (next.preset !== preset) {
        preset = next.preset;
        engine.setPreset(next.preset);
      }
    });

    const offSettings = useSettings.subscribe((s, prev) => {
      if (s.a4 !== prev.a4 || s.emaAlpha !== prev.emaAlpha) pipeline.setOptions({ a4: s.a4, emaAlpha: s.emaAlpha });
      if (s.gateDb !== prev.gateDb || s.clarityThreshold !== prev.clarityThreshold) {
        engine.setUserSettings({ gateDb: s.gateDb, clarityThreshold: s.clarityThreshold });
      }
      if (s.inputGainDb !== prev.inputGainDb) engine.setInputGain(s.inputGainDb);
    });

    const latencyTimer = window.setInterval(
      () => useEngineStore.getState().setLatency(latencyMeter.snapshot()),
      500,
    );

    return () => {
      offState();
      offMessage();
      offConfig();
      offSettings();
      window.clearInterval(latencyTimer);
      void engine.stop();
      clearLiveReading();
    };
  }, []);

  /** Must run inside a click/tap handler (iOS AudioContext policy). */
  const start = useCallback(() => {
    const { gateDb, clarityThreshold, inputGainDb } = useSettings.getState();
    pipelineRef.current?.reset();
    latencyMeter.reset();
    void getEngine().start(optionsRef.current.getConfig().preset, { gateDb, clarityThreshold }, inputGainDb);
  }, []);

  const stop = useCallback(() => {
    void getEngine().stop();
    clearLiveReading();
  }, []);

  return { start, stop };
}
