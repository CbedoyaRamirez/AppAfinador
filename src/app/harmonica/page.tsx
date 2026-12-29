"use client";

import { useState } from "react";
import { DebugOverlay } from "@/components/audio/DebugOverlay";
import { MicPermissionGate } from "@/components/audio/MicPermissionGate";
import { BendMeter } from "@/components/harmonica/BendMeter";
import { HarmonicaPicker } from "@/components/harmonica/HarmonicaPicker";
import { HoleMap } from "@/components/harmonica/HoleMap";
import { ReedCheckWizard } from "@/components/harmonica/ReedCheckWizard";
import { useHarmonicaLayout, useHarmonicaSession } from "@/components/harmonica/use-harmonica-session";
import { NoteReadout } from "@/components/tuner/NoteReadout";
import { SignalView } from "@/components/audio/SignalView";
import { useSettings } from "@/state/settings";
import { Segmented } from "@/components/ui/Segmented";

const TABS = [
  { value: "map", label: "Mapa y bends" },
  { value: "check", label: "Diagnóstico" },
] as const;

export default function HarmonicaPage() {
  const { start, stop } = useHarmonicaSession();
  const layout = useHarmonicaLayout();
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("map");
  const showSpectrum = useSettings((s) => s.showSpectrum);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-6 px-4 py-6">
      <h1 className="sr-only">Probador de armónica</h1>
      <HarmonicaPicker />
      <div className="w-full max-w-3xl">
        <Segmented label="Sección" value={tab} options={TABS} onChange={setTab} />
      </div>
      <MicPermissionGate onStart={start}>
        <div className="rise flex w-full max-w-3xl flex-col gap-6">
          {tab === "map" ? (
            <>
              <div className="grid items-center gap-6 sm:grid-cols-[1fr_1.2fr]">
                <NoteReadout />
                <BendMeter layout={layout} />
              </div>
              <HoleMap layout={layout} />
              {showSpectrum && <SignalView />}
            </>
          ) : (
            <ReedCheckWizard layout={layout} />
          )}
          <button
            type="button"
            onClick={stop}
            className="min-h-12 self-center rounded-md border border-line px-6 text-sm font-semibold tracking-[0.2em] uppercase text-muted"
          >
            Detener micrófono
          </button>
        </div>
      </MicPermissionGate>
      <DebugOverlay />
    </main>
  );
}
