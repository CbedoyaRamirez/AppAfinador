"use client";

import { useRef, useState } from "react";
import { frequencyToMidi, noteName } from "@/dsp/note-math";
import { classifyBend, findMatches } from "@/instruments/harmonica/bend-classifier";
import type { HarmonicaLayout } from "@/instruments/harmonica/types";
import { clamp, formatCents } from "@/lib/format";
import { getLiveReading } from "@/state/live-reading";
import { useHarmonica } from "@/state/harmonica";
import { useSettings } from "@/state/settings";
import { approach } from "../tuner/visual-state";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { prefersFlats } from "./use-harmonica-session";

const STEP_LABEL = ["Natural", "Bend ½", "Bend 1", "Bend 1½"] as const;

/**
 * Bend tracker (RF-H20…H22): classifies the pitch on one hole and shows how deep
 * the bend is on a vertical meter, from the natural note down to the deepest bend.
 */
export function BendMeter({ layout }: { layout: HarmonicaLayout }) {
  const selectedHole = useHarmonica((s) => s.selectedHole);
  const a4 = useSettings((s) => s.a4);
  const [followedHole, setFollowedHole] = useState<number | null>(null);
  const hole = selectedHole ?? followedHole;
  const markerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLParagraphElement>(null);
  const position = useRef(0);
  const flats = prefersFlats(layout);

  const bends = hole === null ? [] : layout.bends.filter((b) => b.hole === hole);
  const bendAction = bends[0]?.action;
  const naturalMidi = layout.reeds.find((r) => r.hole === hole && r.action === bendAction && !r.slide)?.midi;
  const maxSteps = bends.length;

  useAnimationFrame((_now, dt) => {
    const reading = getLiveReading().reading;
    const f = reading?.status === "pitch" ? reading.frequency : null;
    if (f !== null && selectedHole === null) {
      const first = findMatches(f, layout, a4)[0];
      if (first && first.hole !== followedHole) setFollowedHole(first.hole);
    }
    if (hole === null || !labelRef.current) return;

    let text = "Toca la celda";
    let visible = false;
    if (f !== null) {
      const match = classifyBend(f, hole, layout, a4);
      if (match.kind === "out-of-hole") {
        text = "Fuera de celda";
      } else if (bendAction && naturalMidi !== undefined && match.action === bendAction && !match.slide) {
        const target = clamp(naturalMidi - frequencyToMidi(f, a4), -0.45, maxSteps + 0.45);
        position.current = approach(position.current, target, dt, 50);
        visible = true;
        text = `${STEP_LABEL[match.steps]} · ${noteName(match.midi, flats)} · ${formatCents(match.cents)} ¢`;
      } else {
        text = `${match.action === "blow" ? "Soplada" : "Aspirada"}${match.slide ? " + slide" : ""} · ${noteName(match.midi, flats)} · ${formatCents(match.cents)} ¢`;
      }
    }
    if (labelRef.current.textContent !== text) labelRef.current.textContent = text;
    if (markerRef.current) {
      const pct = maxSteps === 0 ? 50 : ((position.current + 0.5) / (maxSteps + 1)) * 100;
      markerRef.current.style.top = `${pct}%`;
      markerRef.current.style.opacity = visible ? "1" : "0";
    }
  });

  if (hole === null) {
    return (
      <p className="rounded-md border border-dashed border-line p-4 text-muted">
        Toca una nota (o una celda del mapa) para seguir sus bends.
      </p>
    );
  }

  return (
    <section aria-label={`Bend tracker, celda ${hole}`} className="flex w-full items-stretch gap-4 rounded-md border border-line bg-panel-raised p-4">
      <div className="flex flex-col justify-between">
        <span className="text-[0.65rem] tracking-[0.2em] uppercase text-muted">Celda</span>
        <span className="font-display text-6xl leading-none font-black">{hole}</span>
        <span className="text-[0.65rem] tracking-[0.2em] uppercase text-muted">
          {selectedHole === null ? "Auto" : "Fijada"}
        </span>
      </div>
      {maxSteps === 0 || naturalMidi === undefined ? (
        <div className="flex flex-1 flex-col justify-center gap-2">
          <p className="text-muted">Esta celda no tiene bends.</p>
          <p ref={labelRef} aria-live="polite" className="font-mono text-lg tabular text-ink" />
        </div>
      ) : (
        <div className="flex flex-1 gap-3">
          <div className="relative w-3 rounded-full bg-line">
            <div
              ref={markerRef}
              className="absolute left-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-in-tune opacity-0 shadow-[0_0_12px_var(--in-tune)]"
            />
          </div>
          <div className="flex flex-1 flex-col">
            <ol className="flex flex-1 flex-col">
              {Array.from({ length: maxSteps + 1 }, (_, steps) => (
                <li key={steps} className="flex flex-1 items-center justify-between border-b border-line/60 last:border-0">
                  <span className="text-xs tracking-[0.15em] uppercase text-muted">{STEP_LABEL[steps]}</span>
                  <span className="font-mono tabular">{noteName(naturalMidi - steps, flats)}</span>
                </li>
              ))}
            </ol>
            <p ref={labelRef} aria-live="polite" className="mt-2 font-mono text-base tabular text-ink" />
          </div>
        </div>
      )}
    </section>
  );
}
