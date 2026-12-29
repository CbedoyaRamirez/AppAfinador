"use client";

import { useEffect } from "react";
import { useSettings } from "@/state/settings";
import { useHarmonica, useReedCheck } from "@/state/harmonica";
import { useTuner } from "@/state/tuner";

/** Loads persisted stores after mount (static export) and applies the theme. */
export function HydrateStores() {
  useEffect(() => {
    void useSettings.persist.rehydrate();
    void useTuner.persist.rehydrate();
    void useHarmonica.persist.rehydrate();
    void useReedCheck.persist.rehydrate();
    const apply = (theme: string) => (document.documentElement.dataset.theme = theme);
    apply(useSettings.getState().theme);
    return useSettings.subscribe((s, prev) => {
      if (s.theme !== prev.theme) apply(s.theme);
    });
  }, []);
  return null;
}
