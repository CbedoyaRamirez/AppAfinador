/**
 * Parabolic peak interpolation through (−1, a), (0, b), (+1, c).
 * Returns the sub-sample offset of the vertex, in [−0.5, 0.5] for a true local maximum.
 */
export function parabolicOffset(a: number, b: number, c: number): number {
  const denom = a - 2 * b + c;
  if (denom === 0) return 0;
  const offset = (0.5 * (a - c)) / denom;
  return offset > 1 || offset < -1 ? 0 : offset;
}

/** Height of the parabola vertex for a given offset. */
export function parabolicPeakValue(a: number, b: number, c: number, offset: number): number {
  return b - 0.25 * (a - c) * offset;
}
