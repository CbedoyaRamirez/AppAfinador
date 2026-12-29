import type { ReedReport } from "@/instruments/harmonica/report";
import { formatSignedCents } from "@/lib/format";
import { TEMPERAMENT_LABELS } from "@/instruments/harmonica/temperament";
import { STATUS_ORDER, STATUS_UI } from "./status";

const MODEL_LABEL = { diatonic: "Diatónica 10 celdas", chromatic12: "Cromática 12 celdas", chromatic16: "Cromática 16 celdas" };

/**
 * Renders the reed report onto a canvas for PNG export (RF-H34). Fixed dark
 * palette so the image reads the same regardless of the app theme.
 */
export function drawReport(report: ReedReport, scale = 2): HTMLCanvasElement {
  const holes = Math.max(...report.reeds.map((r) => r.hole));
  const rows = report.reeds.some((r) => r.slide)
    ? [
        { action: "blow", slide: false, label: "Sopla" },
        { action: "draw", slide: false, label: "Aspira" },
        { action: "blow", slide: true, label: "Sopla + slide" },
        { action: "draw", slide: true, label: "Aspira + slide" },
      ]
    : [
        { action: "blow", slide: false, label: "Sopla" },
        { action: "draw", slide: false, label: "Aspira" },
      ];
  const cell = 64;
  const labelW = 130;
  const pad = 32;
  const width = pad * 2 + labelW + holes * cell;
  const gridTop = 150;
  const height = gridTop + (rows.length + 1) * cell + 140;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#07080a";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f4f1ea";
  ctx.font = "900 34px 'Big Shoulders', sans-serif";
  ctx.fillText("DIAGNÓSTICO DE LENGÜETAS", pad, pad + 30);
  ctx.font = "16px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "#a7abb2";
  const meta = `${MODEL_LABEL[report.model]} · ${report.model === "diatonic" ? `Tono ${report.key} · ` : ""}A4 ${report.a4} Hz · Temperamento ${TEMPERAMENT_LABELS[report.temperament]}`;
  ctx.fillText(meta, pad, pad + 62);
  ctx.fillText(new Date(report.createdAt).toLocaleString("es"), pad, pad + 86);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 22px 'Big Shoulders', sans-serif";
  for (let h = 1; h <= holes; h++) {
    ctx.fillStyle = "#f4f1ea";
    ctx.fillText(String(h), pad + labelW + (h - 0.5) * cell, gridTop + cell / 2);
  }
  rows.forEach((row, i) => {
    const y = gridTop + (i + 1) * cell;
    ctx.textAlign = "left";
    ctx.fillStyle = "#a7abb2";
    ctx.font = "15px 'IBM Plex Sans Condensed', sans-serif";
    ctx.fillText(row.label.toUpperCase(), pad, y + cell / 2);
    ctx.textAlign = "center";
    for (let h = 1; h <= holes; h++) {
      const reed = report.reeds.find((r) => r.hole === h && r.action === row.action && r.slide === row.slide);
      if (!reed) continue;
      const ui = STATUS_UI[reed.status];
      const x = pad + labelW + (h - 1) * cell;
      ctx.fillStyle = "#101215";
      ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      ctx.strokeStyle = ui.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
      ctx.fillStyle = ui.color;
      ctx.font = "600 20px 'IBM Plex Mono', monospace";
      ctx.fillText(ui.icon, x + cell / 2, y + cell / 2 - 10);
      ctx.font = "13px 'IBM Plex Mono', monospace";
      ctx.fillText(reed.cents === null ? reed.note : formatSignedCents(reed.cents), x + cell / 2, y + cell / 2 + 14);
    }
  });

  ctx.textAlign = "left";
  ctx.font = "15px 'IBM Plex Mono', monospace";
  let x = pad;
  let y = gridTop + (rows.length + 1) * cell + 50;
  for (const status of STATUS_ORDER) {
    const ui = STATUS_UI[status];
    const text = `${ui.icon} ${ui.label}: ${report.summary[status]}`;
    const w = ctx.measureText(text).width;
    if (x > pad && x + w > width - pad) {
      x = pad;
      y += 28;
    }
    ctx.fillStyle = ui.color;
    ctx.fillText(text, x, y);
    x += w + 24;
  }
  return canvas;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
