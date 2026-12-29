"use client";

interface Option<T extends string> {
  value: T;
  label: string;
}

/** Radio-group style switch with ≥ 48 px targets. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className="min-h-12 min-w-12 rounded px-2.5 text-xs font-semibold tracking-[0.14em] uppercase text-muted transition-colors aria-checked:bg-ink aria-checked:text-panel sm:px-4 sm:text-sm"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
