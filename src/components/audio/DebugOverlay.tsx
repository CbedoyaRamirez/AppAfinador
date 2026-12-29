"use client";

import { useEffect, useRef, useState } from "react";
import { getLiveReading } from "@/state/live-reading";
import { useEngineStore } from "@/state/engine";
import { useAnimationFrame } from "../ui/use-animation-frame";

/** `?debug=1` overlay: latency p50/p95, FPS, sample rate, clarity, level (RNF-01, RNF-04). */
export function DebugOverlay() {
  const [enabled, setEnabled] = useState(false);
  const latency = useEngineStore((s) => s.latency);
  const sampleRate = useEngineStore((s) => s.sampleRate);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const signalRef = useRef<HTMLDivElement>(null);
  const frames = useRef({ count: 0, since: 0 });

  useEffect(() => {
    // Read once on mount; a static export has no request-time search params.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(new URLSearchParams(window.location.search).get("debug") === "1");
  }, []);

  useAnimationFrame((now) => {
    if (!enabled) return;
    const f = frames.current;
    f.count++;
    if (now - f.since >= 1000) {
      if (fpsRef.current) fpsRef.current.textContent = String(Math.round((f.count * 1000) / (now - f.since)));
      f.count = 0;
      f.since = now;
      const r = getLiveReading().reading;
      if (signalRef.current && r) {
        signalRef.current.textContent = `${r.status} · clar ${r.clarity?.toFixed(2) ?? "–"} · ${r.rmsDb.toFixed(0)} dBFS`;
      }
    }
  });

  if (!enabled) return null;
  const fmt = (v: number | null) => (v === null ? "–" : v.toFixed(1));
  return (
    <aside
      aria-label="Depuración"
      className="fixed right-2 bottom-2 z-50 rounded border border-line bg-panel-raised/95 p-3 font-mono text-xs tabular text-ink"
    >
      <div>
        latencia p50 {fmt(latency.p50)} ms · p95{" "}
        <span className={latency.p95 !== null && latency.p95 >= 50 ? "text-sharp" : "text-in-tune"}>
          {fmt(latency.p95)} ms
        </span>{" "}
        (n={latency.count})
      </div>
      <div>
        FPS <span ref={fpsRef}>–</span> · {sampleRate ?? "–"} Hz
      </div>
      <div ref={signalRef} />
    </aside>
  );
}
