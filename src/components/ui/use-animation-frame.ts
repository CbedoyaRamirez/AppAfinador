"use client";

import { useEffect, useRef } from "react";

/** Runs `callback(now, dtMs)` every animation frame while mounted. */
export function useAnimationFrame(callback: (now: number, dtMs: number) => void): void {
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  });
  useEffect(() => {
    let id = 0;
    let last = performance.now();
    const loop = (now: number) => {
      ref.current(now, Math.min(100, now - last));
      last = now;
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}
