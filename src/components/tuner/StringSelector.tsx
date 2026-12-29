"use client";

import { useRef } from "react";
import { octaveOf, pitchClassName } from "@/dsp/note-math";
import { getTuning } from "@/instruments/tunings/catalog";
import { splitNoteName } from "@/lib/format";
import { getLiveReading } from "@/state/live-reading";
import { useTuner, type StringState } from "@/state/tuner";
import { useAnimationFrame } from "../ui/use-animation-frame";

const STATE_LABEL: Record<StringState, { icon: string; text: string; cls: string }> = {
  untested: { icon: "·", text: "Sin probar", cls: "text-muted" },
  flat: { icon: "▼", text: "Grave", cls: "text-flat" },
  sharp: { icon: "▲", text: "Aguda", cls: "text-sharp" },
  "in-tune": { icon: "✓", text: "Afinada", cls: "text-in-tune" },
};

/**
 * Strings low → high with their state (RF-T13). Tap to lock a string (RF-T12),
 * tap again for auto-detect. The string being heard is highlighted from rAF.
 */
export function StringSelector() {
  const tuningId = useTuner((s) => s.tuningId);
  const locked = useTuner((s) => s.lockedString);
  const states = useTuner((s) => s.stringStates);
  const lockString = useTuner((s) => s.lockString);
  const tuning = getTuning(tuningId);
  const listRef = useRef<HTMLOListElement>(null);
  const active = useRef<string | null>(null);

  useAnimationFrame(() => {
    const reading = getLiveReading().reading;
    const id = reading?.status === "pitch" ? (reading.target?.id ?? null) : null;
    if (id === active.current || !listRef.current) return;
    for (const el of listRef.current.querySelectorAll<HTMLElement>("[data-string]")) {
      el.dataset.active = String(el.dataset.string === id);
    }
    active.current = id;
  });

  const count = tuning.strings.length;
  return (
    <div className="w-full max-w-xl">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold tracking-[0.2em] uppercase text-muted">
        <span>Cuerdas</span>
        <button
          type="button"
          onClick={() => lockString(null)}
          aria-pressed={locked === null}
          className="min-h-12 rounded px-3 aria-pressed:text-ink aria-pressed:underline aria-pressed:underline-offset-4"
        >
          Auto
        </button>
      </div>
      <ol ref={listRef} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {tuning.strings.map((midi, index) => {
          const { letter, accidental } = splitNoteName(pitchClassName(midi));
          const st = STATE_LABEL[states[index] ?? "untested"];
          const isLocked = locked === index;
          return (
            <li key={`${tuningId}-${index}`}>
              <button
                type="button"
                data-string={`string-${index}`}
                data-active="false"
                aria-pressed={isLocked}
                onClick={() => lockString(isLocked ? null : index)}
                className="flex min-h-20 w-full flex-col items-center justify-center rounded-md border border-line bg-panel-raised py-2 transition-colors data-[active=true]:border-ink aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-ink"
              >
                {/* Accessible name = visible text + sr-only words (WCAG 2.5.3 label in name). */}
                <span className="font-mono text-[0.65rem] text-muted">
                  <span className="sr-only">Cuerda </span>
                  {count - index}
                  <span className="sr-only">, </span>
                </span>
                <span className="font-display text-2xl leading-none font-black sm:text-3xl">
                  {letter}
                  <span className="text-lg">{accidental}</span>
                  <span className="text-sm text-muted">{octaveOf(midi)}</span>
                </span>
                <span className={`mt-1 text-sm ${st.cls}`}>
                  <span aria-hidden="true">{st.icon}</span>
                  <span className="sr-only">
                    , {st.text}
                    {isLocked ? ", fijada" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
