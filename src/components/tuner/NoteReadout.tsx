"use client";

import { useRef } from "react";
import { pitchClassName, octaveOf } from "@/dsp/note-math";
import { formatCents, formatHz, splitNoteName } from "@/lib/format";
import { getLiveReading } from "@/state/live-reading";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { visualState, type VisualState } from "./visual-state";

/** Numeric text refreshes at ~12 Hz so digits stay readable; the note updates at once. */
const TEXT_INTERVAL_MS = 80;

const HINTS: Record<VisualState, string> = {
  idle: "Toca una nota",
  "in-tune": "✓ Afinado",
  flat: "▼ Grave · sube",
  sharp: "▲ Agudo · baja",
};

/**
 * Big note + Hz + cents (RF-T01). Text nodes are written from rAF; the live
 * region announces only state changes to screen readers.
 */
export function NoteReadout() {
  const rootRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLSpanElement>(null);
  const accidentalRef = useRef<HTMLSpanElement>(null);
  const octaveRef = useRef<HTMLSpanElement>(null);
  const hzRef = useRef<HTMLSpanElement>(null);
  const centsRef = useRef<HTMLSpanElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const lastText = useRef(0);
  const lastMidi = useRef<number | null>(null);
  const lastState = useRef<VisualState>("idle");

  useAnimationFrame((now) => {
    const reading = getLiveReading().reading;
    const state = visualState(reading);
    const target = reading?.status === "pitch" ? reading.target : null;

    if (target && target.midi !== lastMidi.current) {
      const { letter, accidental } = splitNoteName(pitchClassName(target.midi));
      if (letterRef.current) letterRef.current.textContent = letter;
      if (accidentalRef.current) accidentalRef.current.textContent = accidental;
      if (octaveRef.current) octaveRef.current.textContent = String(octaveOf(target.midi));
      lastMidi.current = target.midi;
    }
    if (state !== lastState.current) {
      if (rootRef.current) rootRef.current.dataset.state = state;
      if (hintRef.current) hintRef.current.textContent = HINTS[state];
      lastState.current = state;
    }
    if (reading?.status === "pitch" && now - lastText.current >= TEXT_INTERVAL_MS) {
      if (hzRef.current && reading.frequency !== null) hzRef.current.textContent = formatHz(reading.frequency);
      if (centsRef.current && reading.centsSmoothed !== null) {
        centsRef.current.textContent = formatCents(reading.centsSmoothed);
      }
      lastText.current = now;
    }
  });

  return (
    <div ref={rootRef} data-testid="note-readout" data-state="idle" className="group flex flex-col items-center text-center">
      <div className="flex items-start leading-none transition-opacity group-data-[state=idle]:opacity-45">
        <span ref={letterRef} data-testid="note-letter" className="font-display text-[clamp(7rem,30vw,12rem)] font-black text-ink">
          –
        </span>
        <span className="mt-[0.1em] flex flex-col items-start font-display text-[clamp(2.5rem,10vw,4rem)] font-bold">
          <span ref={accidentalRef} data-testid="note-accidental" className="text-ink" />
          <span ref={octaveRef} data-testid="note-octave" className="text-muted" />
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-6 font-mono tabular text-muted">
        <span>
          <span ref={hzRef} data-testid="note-hz" className="text-2xl text-ink sm:text-3xl">
            0.00
          </span>{" "}
          Hz
        </span>
        <span>
          <span ref={centsRef} data-testid="note-cents" className="text-2xl text-(--state) sm:text-3xl">
            0
          </span>{" "}
          ¢
        </span>
      </div>
      <p
        ref={hintRef}
        aria-live="polite"
        className="mt-3 text-lg font-semibold tracking-[0.2em] uppercase text-(--state)"
      >
        {HINTS.idle}
      </p>
    </div>
  );
}
