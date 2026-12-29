/** Signal level helpers (SPEC RN-03). */

/** Floor for silence, so dB values stay finite. */
export const MIN_DBFS = -120;

export function rms(x: Float32Array | Float64Array): number {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i]! * x[i]!;
  return x.length > 0 ? Math.sqrt(sum / x.length) : 0;
}

export function toDbfs(linear: number): number {
  if (linear <= 0) return MIN_DBFS;
  return Math.max(MIN_DBFS, 20 * Math.log10(linear));
}
