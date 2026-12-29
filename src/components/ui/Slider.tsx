"use client";

import { useId } from "react";

/** Labelled range input with a live value and ≥ 48 px touch target. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  format = (v) => String(v),
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  hint?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-xs font-semibold tracking-[0.2em] uppercase text-muted">
          {label}
        </label>
        <output htmlFor={id} className="font-mono text-lg tabular text-ink">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="h-12 w-full cursor-pointer accent-[var(--ink)]"
      />
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Accessible on/off switch. */
export function Toggle({
  label,
  checked,
  hint,
  onChange,
}: {
  label: string;
  checked: boolean;
  hint?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <span className="text-xs font-semibold tracking-[0.2em] uppercase text-muted">{label}</span>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative h-12 w-20 shrink-0 rounded-full border border-line bg-panel-raised transition-colors aria-checked:bg-ink"
      >
        <span
          aria-hidden="true"
          className={`absolute top-1/2 h-9 w-9 -translate-y-1/2 rounded-full transition-all ${
            checked ? "left-[calc(100%-2.5rem)] bg-panel" : "left-1 bg-muted"
          }`}
        />
      </button>
    </div>
  );
}
