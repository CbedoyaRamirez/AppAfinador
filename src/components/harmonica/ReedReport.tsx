"use client";

import { noteName } from "@/dsp/note-math";
import { adjustmentHint, type ReedResult } from "@/instruments/harmonica/reed-check";
import { buildReport, reportToJson } from "@/instruments/harmonica/report";
import type { HarmonicaLayout } from "@/instruments/harmonica/types";
import { formatSignedCents } from "@/lib/format";
import type { ReedSessionMeta } from "@/state/harmonica";
import { downloadBlob, drawReport } from "./report-canvas";
import { STATUS_ORDER, STATUS_UI } from "./status";
import { prefersFlats } from "./use-harmonica-session";
import type { ReedCheckState } from "@/instruments/harmonica/reed-check";

const ROWS = [
  { action: "blow", slide: false, label: "Sopla" },
  { action: "draw", slide: false, label: "Aspira" },
  { action: "blow", slide: true, label: "Sopla + slide" },
  { action: "draw", slide: true, label: "Aspira + slide" },
] as const;

/** Visual report of every reed (RF-H33) with JSON/PNG export (RF-H34). */
export function ReedReport({
  layout,
  session,
  meta,
  onSelect,
}: {
  layout: HarmonicaLayout;
  session: ReedCheckState;
  meta: ReedSessionMeta;
  onSelect?: (index: number) => void;
}) {
  const flats = prefersFlats(layout);
  const rows = ROWS.filter((row) => layout.reeds.some((r) => r.slide === row.slide && r.action === row.action));
  const holes = Array.from({ length: layout.holes }, (_, i) => i + 1);
  const indexOf = (hole: number, action: string, slide: boolean) =>
    session.results.findIndex((r) => r.reed.hole === hole && r.reed.action === action && r.reed.slide === slide);
  const summary = STATUS_ORDER.map((s) => [s, session.results.filter((r) => r.status === s).length] as const);
  const hints = session.results
    .map((r) => [r, adjustmentHint(r)] as const)
    .filter((x): x is readonly [ReedResult, string] => x[1] !== null);

  const report = () => buildReport(session, { ...meta, createdAt: new Date() });
  const stamp = new Date().toISOString().slice(0, 10);
  const exportJson = () =>
    downloadBlob(new Blob([reportToJson(report())], { type: "application/json" }), `lenguetas-${stamp}.json`);
  const exportPng = () => drawReport(report()).toBlob((blob) => blob && downloadBlob(blob, `lenguetas-${stamp}.png`), "image/png");

  return (
    <section aria-label="Reporte de lengüetas" className="w-full">
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {summary.map(([status, count]) => (
          <li key={status} className={STATUS_UI[status].cls}>
            <span aria-hidden="true">{STATUS_UI[status].icon}</span> {STATUS_UI[status].label}:{" "}
            <span className="font-mono tabular">{count}</span>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto pb-2">
        <table className="min-w-max border-separate border-spacing-1">
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Lengüeta
              </th>
              {holes.map((h) => (
                <th key={h} scope="col" className="font-display text-xl font-black">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.action}${row.slide}`}>
                <th scope="row" className="pr-2 text-left text-[0.65rem] font-semibold tracking-[0.15em] whitespace-nowrap uppercase text-muted">
                  {row.label}
                </th>
                {holes.map((h) => {
                  const index = indexOf(h, row.action, row.slide);
                  const r = session.results[index];
                  if (!r) return <td key={h} />;
                  const ui = STATUS_UI[r.status];
                  const current = session.current === index;
                  return (
                    <td key={h}>
                      <button
                        type="button"
                        disabled={!onSelect}
                        onClick={() => onSelect?.(index)}
                        aria-label={`Celda ${h} ${row.label}, ${noteName(r.reed.midi, flats)}: ${ui.label}${r.cents !== null ? `, ${r.cents.toFixed(1)} cents` : ""}`}
                        className={`flex h-14 w-12 flex-col items-center justify-center rounded border bg-panel-raised font-mono text-xs tabular ${ui.cls} ${current ? "border-ink outline outline-2 outline-ink" : "border-line"}`}
                      >
                        <span aria-hidden="true" className="text-base leading-none">
                          {ui.icon}
                        </span>
                        <span aria-hidden="true">
                          {r.cents === null ? noteName(r.reed.midi, flats) : formatSignedCents(r.cents, 0)}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hints.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {hints.map(([r, hint]) => (
            <li key={`${r.reed.hole}${r.reed.action}${r.reed.slide}`} className="text-sharp">
              Celda {r.reed.hole} {r.reed.action === "blow" ? "soplada" : "aspirada"}
              {r.reed.slide ? " + slide" : ""} ({formatSignedCents(r.cents!)} ¢): <span className="text-ink">{hint}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={exportPng} className="min-h-12 rounded-md border border-line px-5 text-sm font-semibold tracking-[0.2em] uppercase">
          Exportar PNG
        </button>
        <button type="button" onClick={exportJson} className="min-h-12 rounded-md border border-line px-5 text-sm font-semibold tracking-[0.2em] uppercase">
          Exportar JSON
        </button>
      </div>
    </section>
  );
}
