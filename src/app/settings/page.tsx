"use client";

import { EMA_ALPHA_MAX, EMA_ALPHA_MIN } from "@/dsp/ema";
import { Segmented } from "@/components/ui/Segmented";
import { Slider, Toggle } from "@/components/ui/Slider";
import {
  A4_RANGE,
  CLARITY_RANGE,
  DEFAULT_SETTINGS,
  GATE_RANGE,
  INPUT_GAIN_RANGE,
  useSettings,
} from "@/state/settings";

const section = "flex flex-col gap-6 rounded-md border border-line bg-panel-raised p-5";
const heading = "font-display text-2xl font-black tracking-wide uppercase";

/** All user preferences, persisted locally (RF-U07). */
export default function SettingsPage() {
  const s = useSettings();
  const update = s.update;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="font-display text-5xl font-black uppercase">Ajustes</h1>

      <section aria-labelledby="cal" className={section}>
        <h2 id="cal" className={heading}>
          Calibración
        </h2>
        <Slider
          label="La 4 (A4)"
          value={s.a4}
          {...A4_RANGE}
          format={(v) => `${v.toFixed(1)} Hz`}
          hint="Referencia de todas las notas, afinaciones y del tono de referencia (RN-01)."
          onChange={(a4) => update({ a4 })}
        />
      </section>

      <section aria-labelledby="det" className={section}>
        <h2 id="det" className={heading}>
          Detección
        </h2>
        <Slider
          label="Noise gate"
          value={s.gateDb}
          {...GATE_RANGE}
          format={(v) => `${v} dBFS`}
          hint="Por debajo de este nivel no se muestra lectura. Súbelo en sitios ruidosos."
          onChange={(gateDb) => update({ gateDb })}
        />
        <Slider
          label="Claridad mínima"
          value={s.clarityThreshold}
          {...CLARITY_RANGE}
          format={(v) => v.toFixed(2)}
          hint="Confianza del detector necesaria para mostrar una nota."
          onChange={(clarityThreshold) => update({ clarityThreshold })}
        />
        <Slider
          label="Suavizado de aguja (α)"
          value={s.emaAlpha}
          min={EMA_ALPHA_MIN}
          max={EMA_ALPHA_MAX}
          step={0.05}
          format={(v) => v.toFixed(2)}
          hint="Valores bajos: aguja más estable; altos: más rápida."
          onChange={(emaAlpha) => update({ emaAlpha })}
        />
        <Slider
          label="Ganancia de entrada"
          value={s.inputGainDb}
          {...INPUT_GAIN_RANGE}
          format={(v) => `+${v} dB`}
          hint="Útil con micrófonos poco sensibles o instrumentos graves."
          onChange={(inputGainDb) => update({ inputGainDb })}
        />
      </section>

      <section aria-labelledby="vis" className={section}>
        <h2 id="vis" className={heading}>
          Pantalla
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold tracking-[0.2em] uppercase text-muted">Indicador</span>
          <Segmented
            label="Indicador"
            value={s.display}
            options={[
              { value: "needle", label: "Aguja" },
              { value: "strobe", label: "Estrobo" },
            ]}
            onChange={(display) => update({ display })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold tracking-[0.2em] uppercase text-muted">Tema</span>
          <Segmented
            label="Tema"
            value={s.theme}
            options={[
              { value: "dark", label: "Oscuro" },
              { value: "light", label: "Claro" },
            ]}
            onChange={(theme) => update({ theme })}
          />
        </div>
        <Toggle
          label="Espectro y forma de onda"
          checked={s.showSpectrum}
          hint="Visualización en tiempo real (consume más batería)."
          onChange={(showSpectrum) => update({ showSpectrum })}
        />
        <Toggle
          label="Modo escenario"
          checked={s.stageMode}
          hint="Lectura grande, controles mínimos y pantalla siempre encendida."
          onChange={(stageMode) => update({ stageMode })}
        />
      </section>

      <button
        type="button"
        onClick={() => update({ ...DEFAULT_SETTINGS })}
        className="min-h-12 self-start rounded-md border border-line px-6 text-sm font-semibold tracking-[0.2em] uppercase text-muted"
      >
        Restaurar valores por defecto
      </button>
    </main>
  );
}
