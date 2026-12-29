"use client";

import { useEffect, useRef } from "react";
import { getEngine } from "@/audio/engine";
import { centsBetween, noteName } from "@/dsp/note-math";
import { REED_CHECK } from "@/instruments/harmonica/reed-check";
import { effectiveTemperament } from "@/instruments/harmonica/temperament";
import type { HarmonicaLayout } from "@/instruments/harmonica/types";
import { formatCents, formatHz } from "@/lib/format";
import { getLiveReading } from "@/state/live-reading";
import { sameSession, useReedCheck, type ReedSessionMeta } from "@/state/harmonica";
import { useSettings } from "@/state/settings";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { ReedReport } from "./ReedReport";
import { prefersFlats } from "./use-harmonica-session";

const audioNow = () => (getEngine().audioTime ?? 0) * 1000;
const button = "min-h-12 rounded-md border border-line px-5 text-sm font-semibold tracking-[0.2em] uppercase";

/**
 * Reed Health Check flow (RF-H30…H33): hole by hole, blow then draw, with a
 * 3 s window per reed, retry/skip, and a live report of every reed.
 */
export function ReedCheckWizard({ layout }: { layout: HarmonicaLayout }) {
  const a4 = useSettings((s) => s.a4);
  const temperament = useSettings((s) => s.temperament);
  const session = useReedCheck((s) => s.session);
  const storedMeta = useReedCheck((s) => s.meta);
  const begin = useReedCheck((s) => s.begin);
  const dispatch = useReedCheck((s) => s.dispatch);
  const discard = useReedCheck((s) => s.discard);
  const meta: ReedSessionMeta = {
    model: layout.model,
    key: layout.key,
    a4,
    temperament: effectiveTemperament(layout.model, temperament),
  };
  const active = session !== null && sameSession(storedMeta, meta);
  const listening = active && session.current !== null;
  const flats = prefersFlats(layout);

  // Timeout ticks on the audio clock (same clock as the readings).
  useEffect(() => {
    if (!listening) return;
    const id = window.setInterval(() => dispatch({ type: "tick", now: audioNow() }), 100);
    return () => window.clearInterval(id);
  }, [listening, dispatch]);

  const centsRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useAnimationFrame(() => {
    const s = useReedCheck.getState().session;
    if (!s || s.current === null) return;
    const reading = getLiveReading().reading;
    if (centsRef.current) {
      const f = reading?.status === "pitch" ? reading.frequency : null;
      centsRef.current.textContent = f === null ? "—" : formatCents(centsBetween(f, s.results[s.current]!.targetHz));
    }
    if (barRef.current && s.listenStart !== null) {
      const left = 1 - Math.min(1, (audioNow() - s.listenStart) / REED_CHECK.timeoutMs);
      barRef.current.style.transform = `scaleX(${left})`;
    }
  });

  if (!active) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-md border border-line bg-panel-raised p-5">
        <p className="text-lg">
          Prueba las <strong>{layout.reeds.length} lengüetas</strong> una por una: sopla o aspira la celda indicada hasta que
          la lectura se estabilice. Si una lengüeta no suena en {REED_CHECK.timeoutMs / 1000} s se marca como obstruida.
        </p>
        <button
          type="button"
          onClick={() => {
            begin(meta);
            dispatch({ type: "start", now: audioNow() });
          }}
          className="min-h-14 rounded-md bg-ink px-8 text-lg font-semibold tracking-[0.2em] uppercase text-panel"
        >
          Empezar diagnóstico
        </button>
      </div>
    );
  }

  const done = session.results.every((r) => r.status !== "pending");
  const current = session.current !== null ? session.results[session.current]! : null;
  const tested = session.results.filter((r) => r.status !== "pending").length;

  return (
    <div className="flex w-full flex-col gap-5">
      {current ? (
        <div aria-live="polite" className="rounded-md border border-ink bg-panel-raised p-5">
          <p className="text-xs tracking-[0.2em] uppercase text-muted">
            Lengüeta {tested + 1} de {session.results.length}
          </p>
          <p className="mt-1 font-display text-5xl leading-none font-black uppercase">
            Celda {current.reed.hole} · {current.reed.action === "blow" ? "Sopla ↑" : "Aspira ↓"}
            {current.reed.slide && <span className="text-flat"> + slide</span>}
          </p>
          <p className="mt-2 font-mono text-lg tabular text-muted">
            Objetivo {noteName(current.reed.midi, flats)} · {formatHz(current.targetHz)} Hz ·{" "}
            <span ref={centsRef} className="text-ink">
              —
            </span>{" "}
            ¢
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded bg-line" aria-hidden="true">
            <div ref={barRef} className="h-full origin-left bg-ink" />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={button} onClick={() => dispatch({ type: "retry", index: session.current!, now: audioNow() })}>
              Repetir
            </button>
            <button type="button" className={button} onClick={() => dispatch({ type: "skip", now: audioNow() })}>
              Saltar
            </button>
            <button type="button" className={button} onClick={() => dispatch({ type: "stop" })}>
              Pausar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-lg">
            {done ? "Diagnóstico completo." : `En pausa · ${tested} de ${session.results.length} probadas.`}
          </p>
          {!done && (
            <button type="button" className={button} onClick={() => dispatch({ type: "start", now: audioNow() })}>
              Continuar
            </button>
          )}
          <button type="button" className={button} onClick={discard}>
            Nuevo diagnóstico
          </button>
        </div>
      )}
      <ReedReport
        layout={layout}
        session={session}
        meta={meta}
        onSelect={(index) => dispatch({ type: "retry", index, now: audioNow() })}
      />
    </div>
  );
}
