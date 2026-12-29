/** Display formatting for readouts (SPEC RF-T01). */

export function formatHz(hz: number): string {
  return hz.toFixed(2);
}

/** Signed integer cents, e.g. "+3", "−12", "0" (uses a true minus sign). */
export function formatCents(cents: number): string {
  const rounded = Math.round(cents);
  if (rounded === 0) return "0";
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
}

/** Signed fixed-point cents, e.g. "+20.0", "−3.5", "0.0" (never "−0.0"). */
export function formatSignedCents(cents: number, digits = 1): string {
  const text = Math.abs(cents).toFixed(digits);
  if (Number(text) === 0) return (0).toFixed(digits);
  return cents > 0 ? `+${text}` : `−${text}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Splits "C#" into letter and accidental for typographic display. */
export function splitNoteName(name: string): { letter: string; accidental: string } {
  return { letter: name.charAt(0), accidental: name.slice(1).replace("#", "♯").replace("b", "♭") };
}
