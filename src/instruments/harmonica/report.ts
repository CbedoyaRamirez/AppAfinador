import { noteName } from "@/dsp/note-math";
import type { ReedCheckState, ReedStatus } from "./reed-check";
import type { HarmonicaKey, HarmonicaModel, ReedAction, TemperamentId } from "./types";

/** Reed health report (SPEC RF-H33, RF-H34). Bump `schemaVersion` on breaking changes. */
export interface ReedReport {
  schemaVersion: 1;
  createdAt: string;
  model: HarmonicaModel;
  key: HarmonicaKey;
  a4: number;
  temperament: TemperamentId;
  reeds: {
    hole: number;
    action: ReedAction;
    slide: boolean;
    note: string;
    midi: number;
    targetHz: number;
    measuredHz: number | null;
    cents: number | null;
    status: ReedStatus;
  }[];
  summary: Record<ReedStatus, number>;
}

export interface ReportMeta {
  model: HarmonicaModel;
  key: HarmonicaKey;
  a4: number;
  temperament: TemperamentId;
  createdAt: Date;
}

export function buildReport(state: ReedCheckState, meta: ReportMeta): ReedReport {
  const summary: Record<ReedStatus, number> = { pending: 0, optimal: 0, acceptable: 0, "out-of-tune": 0, blocked: 0 };
  const reeds = state.results.map((r) => {
    summary[r.status]++;
    return {
      hole: r.reed.hole,
      action: r.reed.action,
      slide: r.reed.slide,
      // Flat keys (Ab, Bb, Db, Eb) name their notes with flats.
      note: noteName(r.reed.midi, meta.key.endsWith("b")),
      midi: r.reed.midi,
      targetHz: r.targetHz,
      measuredHz: r.measuredHz,
      cents: r.cents,
      status: r.status,
    };
  });
  return {
    schemaVersion: 1,
    createdAt: meta.createdAt.toISOString(),
    model: meta.model,
    key: meta.key,
    a4: meta.a4,
    temperament: meta.temperament,
    reeds,
    summary,
  };
}

export function reportToJson(report: ReedReport): string {
  return JSON.stringify(report, null, 2);
}
