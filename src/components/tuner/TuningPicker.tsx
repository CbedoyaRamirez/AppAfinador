"use client";

import { INSTRUMENTS, tuningsFor } from "@/instruments/tunings/catalog";
import type { InstrumentId } from "@/instruments/tunings/types";
import { useTuner } from "@/state/tuner";

const selectClass =
  "min-h-12 w-full rounded-md border border-line bg-panel-raised px-3 text-base text-ink";

/** Instrument + tuning selection (RF-T10). */
export function TuningPicker() {
  const instrumentId = useTuner((s) => s.instrumentId);
  const tuningId = useTuner((s) => s.tuningId);
  const setInstrument = useTuner((s) => s.setInstrument);
  const setTuning = useTuner((s) => s.setTuning);

  return (
    <div className="grid w-full max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-xs font-semibold tracking-[0.2em] uppercase text-muted">
        Instrumento
        <select
          className={selectClass}
          value={instrumentId}
          onChange={(e) => setInstrument(e.target.value as InstrumentId)}
        >
          {INSTRUMENTS.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold tracking-[0.2em] uppercase text-muted">
        Afinación
        <select className={selectClass} value={tuningId} onChange={(e) => setTuning(e.target.value)}>
          {tuningsFor(instrumentId).map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
