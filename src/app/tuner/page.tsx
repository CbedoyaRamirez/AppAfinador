"use client";

import { DebugOverlay } from "@/components/audio/DebugOverlay";
import { MicPermissionGate } from "@/components/audio/MicPermissionGate";
import { ReferenceTone } from "@/components/audio/ReferenceTone";
import { SignalView } from "@/components/audio/SignalView";
import { Needle } from "@/components/tuner/Needle";
import { NoteReadout } from "@/components/tuner/NoteReadout";
import { StringSelector } from "@/components/tuner/StringSelector";
import { Strobe } from "@/components/tuner/Strobe";
import { TuningPicker } from "@/components/tuner/TuningPicker";
import { useTunerSession } from "@/components/tuner/use-tuner-session";
import { Segmented } from "@/components/ui/Segmented";
import { useWakeLock } from "@/components/ui/use-wake-lock";
import { getTuning } from "@/instruments/tunings/catalog";
import { useEngineStore } from "@/state/engine";
import { useSettings } from "@/state/settings";
import { useTuner, type TunerMode } from "@/state/tuner";

const MODES = [
  { value: "guided", label: "Guiado" },
  { value: "chromatic", label: "Cromático" },
] as const satisfies readonly { value: TunerMode; label: string }[];

const DISPLAYS = [
  { value: "needle", label: "Aguja" },
  { value: "strobe", label: "Estrobo" },
] as const;

export default function TunerPage() {
  const { start, stop } = useTunerSession();
  const mode = useTuner((s) => s.mode);
  const setMode = useTuner((s) => s.setMode);
  const tuningId = useTuner((s) => s.tuningId);
  const display = useSettings((s) => s.display);
  const stageMode = useSettings((s) => s.stageMode);
  const showSpectrum = useSettings((s) => s.showSpectrum);
  const update = useSettings((s) => s.update);
  const running = useEngineStore((s) => s.status === "running");
  useWakeLock(stageMode && running);
  const strings = getTuning(tuningId).strings;

  return (
    <main data-stage={stageMode} className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-6 px-4 py-6">
      <h1 className="sr-only">Afinador</h1>
      {stageMode ? (
        <button
          type="button"
          onClick={() => update({ stageMode: false })}
          className="min-h-12 self-end rounded-md border border-line px-4 text-sm font-semibold tracking-[0.2em] uppercase text-muted"
        >
          Salir de modo escenario
        </button>
      ) : (
        <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-2">
          <Segmented label="Modo" value={mode} options={MODES} onChange={setMode} />
          <Segmented label="Visualización" value={display} options={DISPLAYS} onChange={(value) => update({ display: value })} />
        </div>
      )}
      <MicPermissionGate onStart={start}>
        <section aria-label="Lectura" className="rise flex w-full flex-col items-center gap-4">
          {display === "needle" ? <Needle /> : <Strobe />}
          <NoteReadout />
        </section>
        {mode === "guided" && <StringSelector />}
        {showSpectrum && !stageMode && <SignalView />}
      </MicPermissionGate>
      {!stageMode && (
        <>
          {mode === "guided" && <TuningPicker />}
          <ReferenceTone
            key={`${mode}-${tuningId}`}
            notes={mode === "guided" ? strings : undefined}
            defaultMidi={mode === "guided" ? strings[0] : 69}
          />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => update({ stageMode: true })}
              className="min-h-12 rounded-md border border-line px-6 text-sm font-semibold tracking-[0.2em] uppercase text-muted"
            >
              Modo escenario
            </button>
            <MicPermissionGate onStart={start} hideGate>
              <button
                type="button"
                onClick={stop}
                className="min-h-12 rounded-md border border-line px-6 text-sm font-semibold tracking-[0.2em] uppercase text-muted"
              >
                Detener micrófono
              </button>
            </MicPermissionGate>
          </div>
        </>
      )}
      <DebugOverlay />
    </main>
  );
}
