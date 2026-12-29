"use client";

import { useRef } from "react";
import { clamp } from "@/lib/format";
import { getLiveReading, markPainted } from "@/state/live-reading";
import { useAnimationFrame } from "../ui/use-animation-frame";
import { approach, visualState } from "./visual-state";

const CX = 200;
const CY = 214;
const R = 178;
/** ±50 ¢ maps to ±62° of arc. */
const DEG_PER_CENT = 62 / 50;

function polar(deg: number, r: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

const TICKS = Array.from({ length: 21 }, (_, i) => -50 + i * 5);

/**
 * Analog-style needle (RF-T02). Animated from requestAnimationFrame by writing
 * the SVG transform directly (ADR-05): no React re-render per reading.
 */
export function Needle() {
  const rootRef = useRef<SVGSVGElement>(null);
  const needleRef = useRef<SVGGElement>(null);
  const angle = useRef(0);
  const shownState = useRef("idle");

  useAnimationFrame((now, dt) => {
    const live = getLiveReading();
    const state = visualState(live.reading);
    const cents = state === "idle" ? 0 : clamp(live.reading?.centsSmoothed ?? 0, -50, 50);
    // 60 ms follow while playing; 150 ms return to rest on silence (RN-03).
    angle.current = approach(angle.current, cents * DEG_PER_CENT, dt, state === "idle" ? 150 : 60);
    needleRef.current?.setAttribute("transform", `rotate(${angle.current.toFixed(2)} ${CX} ${CY})`);
    if (rootRef.current && shownState.current !== state) {
      rootRef.current.dataset.state = state;
      shownState.current = state;
    }
    markPainted(live.version, now);
  });

  const [ax, ay] = polar(-62, R);
  const [bx, by] = polar(62, R);
  const [zx1, zy1] = polar(-2 * DEG_PER_CENT, R + 4);
  const [zx2, zy2] = polar(2 * DEG_PER_CENT, R + 4);

  return (
    <svg
      ref={rootRef}
      data-state="idle"
      viewBox="0 0 400 236"
      className="w-full max-w-xl [--state:var(--muted)]"
      aria-hidden="true"
    >
      <path d={`M ${ax} ${ay} A ${R} ${R} 0 0 1 ${bx} ${by}`} fill="none" stroke="var(--line)" strokeWidth="2" />
      {/* ±2 ¢ target window lights up when in tune */}
      <path
        d={`M ${zx1} ${zy1} A ${R + 4} ${R + 4} 0 0 1 ${zx2} ${zy2}`}
        fill="none"
        stroke="var(--state)"
        strokeWidth="10"
        strokeLinecap="round"
        style={{ transition: "stroke 120ms" }}
      />
      {TICKS.map((c) => {
        const major = c % 10 === 0;
        const [x1, y1] = polar(c * DEG_PER_CENT, R - (major ? 22 : 12));
        const [x2, y2] = polar(c * DEG_PER_CENT, R - 2);
        const [tx, ty] = polar(c * DEG_PER_CENT, R - 38);
        return (
          <g key={c}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={major ? "var(--ink)" : "var(--muted)"} strokeWidth={major ? 2.5 : 1.5} />
            {major && (
              <text
                x={tx}
                y={ty}
                fill="var(--muted)"
                fontSize="13"
                textAnchor="middle"
                dominantBaseline="middle"
                className="font-mono tabular"
              >
                {c > 0 ? `+${c}` : c}
              </text>
            )}
          </g>
        );
      })}
      <text x={CX - 150} y={CY - 6} fill="var(--flat)" fontSize="15" className="font-mono">
        ♭
      </text>
      <text x={CX + 142} y={CY - 6} fill="var(--sharp)" fontSize="15" className="font-mono">
        ♯
      </text>
      <g ref={needleRef}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - R + 6} stroke="var(--state)" strokeWidth="4" strokeLinecap="round" />
        <circle cx={CX} cy={CY - R + 6} r="5" fill="var(--state)" />
      </g>
      <circle cx={CX} cy={CY} r="10" fill="var(--panel-raised)" stroke="var(--state)" strokeWidth="3" />
    </svg>
  );
}
