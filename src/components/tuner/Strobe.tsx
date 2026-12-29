"use client";

import { useRef } from "react";
import { clamp } from "@/lib/format";
import { getLiveReading, markPainted } from "@/state/live-reading";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { visualState } from "./visual-state";

/** Band drift speed in px/s per cent of deviation (RF-T02). */
const PX_PER_SECOND_PER_CENT = 6;
const BAND = 28;
const ROWS = 3;

const COLORS: Record<string, string> = { "in-tune": "--in-tune", flat: "--flat", sharp: "--sharp", idle: "--muted" };

/**
 * Strobe display: bands drift left when flat, right when sharp, proportionally
 * to the deviation, and freeze when in tune. Lower rows drift at 2× and 4× for
 * fine resolution, like a mechanical strobe disc.
 */
export function Strobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offset = useRef(0);
  const colorCache = useRef<Record<string, string>>({});

  useAnimationFrame((now, dt) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const live = getLiveReading();
    const state = visualState(live.reading);
    const cents = state === "idle" || state === "in-tune" ? 0 : clamp(live.reading?.centsSmoothed ?? 0, -50, 50);
    offset.current = (offset.current + (cents * PX_PER_SECOND_PER_CENT * dt) / 1000) % (BAND * 2 * 4);

    const style = getComputedStyle(canvas);
    const varName = COLORS[state]!;
    const key = `${document.documentElement.dataset.theme}:${varName}`;
    const color = (colorCache.current[key] ??= style.getPropertyValue(varName).trim() || "#fff");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.globalAlpha = state === "idle" ? 0.35 : 1;
    const rowH = h / ROWS;
    for (let row = 0; row < ROWS; row++) {
      const shift = (offset.current * 2 ** row) % (BAND * 2);
      for (let x = -BAND * 2 + shift; x < w; x += BAND * 2) {
        ctx.fillRect(x, row * rowH + 3, BAND, rowH - 6);
      }
    }
    ctx.globalAlpha = 1;
    markPainted(live.version, now);
  });

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-32 w-full max-w-xl rounded-md border border-line bg-panel-raised"
    />
  );
}
