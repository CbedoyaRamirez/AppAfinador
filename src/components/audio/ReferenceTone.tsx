"use client";

import { useEffect, useId, useState } from "react";
import { getTone } from "@/audio/tone";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import { formatHz } from "@/lib/format";
import { useSettings } from "@/state/settings";
import { Segmented } from "../ui/Segmented";
import { Slider } from "../ui/Slider";

/** RF-U05 range: C2 … C7. */
export const TONE_MIN_MIDI = 36;
export const TONE_MAX_MIDI = 96;
/** Lifts notes below C2 by whole octaves into the tone range (e.g. bass B0 → B2). */
export function intoToneRange(midi: number): number {
  return midi < TONE_MIN_MIDI ? midi + 12 * Math.ceil((TONE_MIN_MIDI - midi) / 12) : midi;
}

const ALL_NOTES = Array.from({ length: TONE_MAX_MIDI - TONE_MIN_MIDI + 1 }, (_, i) => TONE_MIN_MIDI + i);

/**
 * Reference tone for tuning by ear (RF-U05): sine or triangle, any note from
 * C2 to C7 (or the strings of the current tuning), adjustable volume.
 */
export function ReferenceTone({
  notes,
  defaultMidi,
}: {
  notes?: readonly number[] | undefined;
  defaultMidi?: number | undefined;
}) {
  const options = notes ? [...new Set(notes.map(intoToneRange))] : ALL_NOTES;
  const transposed = notes?.some((m) => m < TONE_MIN_MIDI) ?? false;
  const [midi, setMidi] = useState(intoToneRange(defaultMidi ?? options[0] ?? 69));
  const [playing, setPlaying] = useState(false);
  const a4 = useSettings((s) => s.a4);
  const wave = useSettings((s) => s.toneWave);
  const volume = useSettings((s) => s.toneVolume);
  const update = useSettings((s) => s.update);
  const selectId = useId();
  const current = options.includes(midi) ? midi : (options[0] ?? 69);
  const frequency = midiToFrequency(current, a4);

  // Follow note/wave/volume/A4 changes while sounding.
  useEffect(() => {
    if (playing) getTone().play(frequency, { type: wave, volume });
  }, [playing, frequency, wave, volume]);
  useEffect(() => () => getTone().stop(), []);

  const toggle = () => {
    if (playing) {
      getTone().stop();
      setPlaying(false);
    } else {
      getTone().play(frequency, { type: wave, volume });
      setPlaying(true);
    }
  };

  return (
    <section aria-label="Tono de referencia" className="flex w-full max-w-xl flex-col gap-4 rounded-md border border-line bg-panel-raised p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={selectId} className="flex flex-1 flex-col gap-1 text-xs font-semibold tracking-[0.2em] uppercase text-muted">
          Tono de referencia
          <select
            id={selectId}
            value={current}
            onChange={(e) => setMidi(Number(e.target.value))}
            className="min-h-12 rounded-md border border-line bg-panel px-3 font-mono text-base text-ink"
          >
            {options.map((m) => (
              <option key={m} value={m}>
                {noteName(m)} · {formatHz(midiToFrequency(m, a4))} Hz
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={playing}
          className="min-h-12 min-w-28 rounded-md border border-ink px-5 text-sm font-semibold tracking-[0.2em] uppercase aria-pressed:bg-ink aria-pressed:text-panel"
        >
          {playing ? "■ Parar" : "▶ Tocar"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Segmented
          label="Forma de onda"
          value={wave}
          options={[
            { value: "sine", label: "Senoidal" },
            { value: "triangle", label: "Triangular" },
          ]}
          onChange={(toneWave) => update({ toneWave })}
        />
        <div className="min-w-40 flex-1">
          <Slider
            label="Volumen"
            value={volume}
            min={0.05}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)} %`}
            onChange={(toneVolume) => update({ toneVolume })}
          />
        </div>
      </div>
      {transposed && <p className="text-sm text-muted">Las cuerdas por debajo de C2 suenan una o dos octavas más arriba.</p>}
      {playing && <p className="text-sm text-muted">Detección en pausa mientras suena el tono.</p>}
    </section>
  );
}
