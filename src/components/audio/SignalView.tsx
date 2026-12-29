"use client";

import { useRef } from "react";
import { getEngine } from "@/audio/engine";
import { useAnimationFrame } from "../ui/use-animation-frame";

const F_LOW = 20;
const F_HIGH = 5000;

/**
 * Optional real-time waveform + log-frequency spectrum (RF-U04), drawn from an
 * AnalyserNode that only exists while this view is mounted and enabled.
 */
export function SignalView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buffers = useRef<{ time: Float32Array<ArrayBuffer>; freq: Float32Array<ArrayBuffer> } | null>(null);

  useAnimationFrame(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const analyser = getEngine().getAnalyser();
    if (!canvas || !ctx || !analyser) return;
    if (!buffers.current || buffers.current.time.length !== analyser.fftSize) {
      buffers.current = {
        time: new Float32Array(analyser.fftSize),
        freq: new Float32Array(analyser.frequencyBinCount),
      };
    }
    const { time, freq } = buffers.current;
    analyser.getFloatTimeDomainData(time);
    analyser.getFloatFrequencyData(freq);

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const style = getComputedStyle(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const half = h / 2;

    // Waveform (top half), last ~1024 samples.
    ctx.strokeStyle = style.getPropertyValue("--ink").trim();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const n = Math.min(1024, time.length);
    const start = time.length - n;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * w;
      const y = half / 2 - time[start + i]! * (half / 2 - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Spectrum (bottom half), log frequency, −100…−20 dB.
    ctx.fillStyle = style.getPropertyValue("--in-tune").trim();
    const nyquist = analyser.context.sampleRate / 2;
    const logLow = Math.log(F_LOW);
    const logSpan = Math.log(F_HIGH) - logLow;
    for (let x = 0; x < w; x += 2) {
      const f = Math.exp(logLow + (x / w) * logSpan);
      const bin = Math.min(freq.length - 1, Math.round((f / nyquist) * freq.length));
      const db = Math.max(-100, Math.min(-20, freq[bin]!));
      const bar = ((db + 100) / 80) * (half - 4);
      ctx.fillRect(x, h - bar, 2, bar);
    }
  });

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Forma de onda y espectro de la señal del micrófono"
      className="h-40 w-full max-w-xl rounded-md border border-line bg-panel-raised"
    />
  );
}
