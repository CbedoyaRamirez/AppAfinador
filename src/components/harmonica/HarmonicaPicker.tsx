"use client";

import { HARMONICA_KEYS, HARMONICA_MODELS } from "@/instruments/harmonica/layouts";
import { TEMPERAMENT_LABELS } from "@/instruments/harmonica/temperament";
import type { HarmonicaKey, HarmonicaModel, TemperamentId } from "@/instruments/harmonica/types";
import { useHarmonica } from "@/state/harmonica";
import { useSettings } from "@/state/settings";

const selectClass = "min-h-12 w-full rounded-md border border-line bg-panel-raised px-3 text-base text-ink";
const labelClass = "flex flex-col gap-1 text-xs font-semibold tracking-[0.2em] uppercase text-muted";

/** Model, key and temperament selection (RF-H01…H03). */
export function HarmonicaPicker() {
  const model = useHarmonica((s) => s.model);
  const key = useHarmonica((s) => s.key);
  const setModel = useHarmonica((s) => s.setModel);
  const setKey = useHarmonica((s) => s.setKey);
  const temperament = useSettings((s) => s.temperament);
  const update = useSettings((s) => s.update);
  const diatonic = model === "diatonic";

  return (
    <div className="w-full max-w-3xl">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className={`${labelClass} col-span-2 sm:col-span-1`}>
          Armónica
          <select className={selectClass} value={model} onChange={(e) => setModel(e.target.value as HarmonicaModel)}>
            {HARMONICA_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Tonalidad
          <select
            className={selectClass}
            value={diatonic ? key : "C"}
            disabled={!diatonic}
            onChange={(e) => setKey(e.target.value as HarmonicaKey)}
          >
            {HARMONICA_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Temperamento
          <select
            className={selectClass}
            value={diatonic ? temperament : "equal"}
            disabled={!diatonic}
            onChange={(e) => update({ temperament: e.target.value as TemperamentId })}
          >
            {(Object.keys(TEMPERAMENT_LABELS) as TemperamentId[]).map((t) => (
              <option key={t} value={t}>
                {TEMPERAMENT_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {diatonic && temperament !== "equal" && (
        <p className="mt-2 text-sm text-muted">
          Referencia aproximada: cada fabricante usa su propia afinación &ldquo;compromiso&rdquo;.
        </p>
      )}
      {!diatonic && <p className="mt-2 text-sm text-muted">Cromática en C, comparada en temperamento igual.</p>}
    </div>
  );
}
