"use client";

import { useRef, useState } from "react";
import { getTone } from "@/audio/tone";
import { midiToFrequency, noteName } from "@/dsp/note-math";
import { findMatches } from "@/instruments/harmonica/bend-classifier";
import type { HarmonicaLayout, ReedAction } from "@/instruments/harmonica/types";
import { getLiveReading } from "@/state/live-reading";
import { useHarmonica } from "@/state/harmonica";
import { useSettings } from "@/state/settings";
import { Segmented } from "../ui/Segmented";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { prefersFlats } from "./use-harmonica-session";

type Row = { action: ReedAction; steps: 0 | 1 | 2 | 3; label: string; short: string } | "holes";

const DIATONIC_ROWS: Row[] = [
  { action: "blow", steps: 2, label: "Bend sopl. 1", short: "↑1" },
  { action: "blow", steps: 1, label: "Bend sopl. ½", short: "↑½" },
  { action: "blow", steps: 0, label: "Sopla ↑", short: "↑" },
  "holes",
  { action: "draw", steps: 0, label: "Aspira ↓", short: "↓" },
  { action: "draw", steps: 1, label: "Bend ½", short: "↓½" },
  { action: "draw", steps: 2, label: "Bend 1", short: "↓1" },
  { action: "draw", steps: 3, label: "Bend 1½", short: "↓1½" },
];
const CHROMATIC_ROWS: Row[] = [
  { action: "blow", steps: 0, label: "Sopla ↑", short: "↑" },
  "holes",
  { action: "draw", steps: 0, label: "Aspira ↓", short: "↓" },
];

const SLIDE_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "out", label: "Slide fuera" },
  { value: "in", label: "Slide dentro" },
] as const;

const cellKey = (hole: number, action: ReedAction, steps: number, slide: boolean) =>
  `${hole}-${action}-${steps}-${slide ? 1 : 0}`;

function noteAt(layout: HarmonicaLayout, hole: number, action: ReedAction, steps: number, slide: boolean) {
  if (steps === 0) return layout.reeds.find((r) => r.hole === hole && r.action === action && r.slide === slide)?.midi;
  return slide ? undefined : layout.bends.find((b) => b.hole === hole && b.action === action && b.steps === steps)?.midi;
}

/**
 * Interactive hole map (RF-H10…H12): blow, draw and available bends per hole,
 * with live highlighting of every cell that matches the note being played.
 */
export function HoleMap({ layout }: { layout: HarmonicaLayout }) {
  const slideView = useHarmonica((s) => s.slideView);
  const setSlideView = useHarmonica((s) => s.setSlideView);
  const selectedHole = useHarmonica((s) => s.selectedHole);
  const selectHole = useHarmonica((s) => s.selectHole);
  const a4 = useSettings((s) => s.a4);
  const toneWave = useSettings((s) => s.toneWave);
  const toneVolume = useSettings((s) => s.toneVolume);
  const toneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // RF-H13: tapping a cell plays its note for 1.2 s.
  const playNote = (midi: number) => {
    if (toneTimer.current) clearTimeout(toneTimer.current);
    getTone().play(midiToFrequency(midi, a4), { type: toneWave, volume: toneVolume });
    toneTimer.current = setTimeout(() => getTone().stop(), 1200);
  };
  const [autoSlide, setAutoSlide] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const lastActive = useRef("");
  const chromatic = layout.model !== "diatonic";
  const slide = chromatic && (slideView === "auto" ? autoSlide : slideView === "in");
  const flats = prefersFlats(layout);

  useAnimationFrame(() => {
    const reading = getLiveReading().reading;
    const matches =
      reading?.status === "pitch" && reading.frequency !== null ? findMatches(reading.frequency, layout, a4) : [];
    if (chromatic && slideView === "auto" && matches.length > 0) {
      const wantsSlide = !matches.some((m) => !m.slide);
      if (wantsSlide !== autoSlide) setAutoSlide(wantsSlide);
    }
    const keys = matches.map((m) => cellKey(m.hole, m.action, m.steps, m.slide)).join("|");
    if (keys === lastActive.current || !gridRef.current) return;
    const active = new Set(keys ? keys.split("|") : []);
    for (const el of gridRef.current.querySelectorAll<HTMLElement>("[data-cell]")) {
      el.dataset.active = String(active.has(el.dataset.cell!));
    }
    lastActive.current = keys;
  });

  const holes = Array.from({ length: layout.holes }, (_, i) => i + 1);
  const rows = (chromatic ? CHROMATIC_ROWS : DIATONIC_ROWS).filter(
    (row) => row === "holes" || holes.some((h) => noteAt(layout, h, row.action, row.steps, slide) !== undefined),
  );

  return (
    <div className="w-full">
      {chromatic && (
        <div className="mb-3">
          <Segmented label="Slide" value={slideView} options={SLIDE_OPTIONS} onChange={setSlideView} />
        </div>
      )}
      <div className="overflow-x-auto pb-2">
        <div
          ref={gridRef}
          role="grid"
          aria-label="Mapa de celdas"
          className="grid min-w-max gap-0.5 [--hole-col:1.95rem] [--label-col:1.9rem] sm:gap-1 sm:[--hole-col:2.6rem] sm:[--label-col:5.5rem]"
          style={{ gridTemplateColumns: `var(--label-col) repeat(${layout.holes}, minmax(var(--hole-col), 1fr))` }}
        >
          {rows.map((row) =>
            row === "holes" ? (
              <div key="holes" role="row" className="contents">
                <span role="rowheader" className="self-center text-[0.65rem] tracking-[0.18em] uppercase text-muted">
                  <span className="sm:hidden">#</span>
                  <span className="hidden sm:inline">Celda</span>
                </span>
                {holes.map((h) => (
                  <span key={h} role="gridcell" className="flex">
                    <button
                      type="button"
                      aria-pressed={selectedHole === h}
                      aria-label={`Celda ${h}${selectedHole === h ? ", seguida por el bend tracker" : ""}`}
                      onClick={() => selectHole(selectedHole === h ? null : h)}
                      className="min-h-12 flex-1 rounded border border-line font-display text-xl font-black aria-pressed:bg-ink aria-pressed:text-panel sm:text-2xl"
                    >
                      {h}
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div key={`${row.action}${row.steps}`} role="row" className="contents">
                <span role="rowheader" aria-label={row.label} className="self-center text-xs leading-tight tracking-[0.12em] uppercase text-muted sm:text-[0.65rem]">
                  <span aria-hidden="true" className="sm:hidden">{row.short}</span>
                  <span aria-hidden="true" className="hidden sm:inline">{row.label}</span>
                </span>
                {holes.map((h) => {
                  const midi = noteAt(layout, h, row.action, row.steps, slide);
                  if (midi === undefined) return <span key={h} role="gridcell" aria-hidden="true" />;
                  const natural = row.steps === 0;
                  return (
                    <span key={h} role="gridcell" className="flex">
                      <button
                        type="button"
                        data-cell={cellKey(h, row.action, row.steps, slide)}
                        data-active="false"
                        onClick={() => playNote(midi)}
                        aria-label={`Celda ${h}, ${row.label}: ${noteName(midi, flats)}. Tocar tono`}
                        className={`flex min-h-10 flex-1 items-center justify-center rounded font-mono text-[0.7rem] tabular sm:text-sm transition-colors data-[active=true]:bg-in-tune data-[active=true]:font-semibold data-[active=true]:text-panel ${
                          natural ? "bg-panel-raised text-ink" : "border border-dashed border-line text-muted"
                        }`}
                      >
                        {noteName(midi, flats)}
                      </button>
                    </span>
                  );
                })}
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
