/** Exponential moving average y = α·x + (1 − α)·y (SPEC RN-04). */

export const EMA_ALPHA_MIN = 0.1;
export const EMA_ALPHA_MAX = 0.9;
export const DEFAULT_EMA_ALPHA = 0.3;

export class Ema {
  private _alpha = DEFAULT_EMA_ALPHA;
  private _value: number | null = null;

  constructor(alpha: number = DEFAULT_EMA_ALPHA) {
    this.alpha = alpha;
  }

  get alpha(): number {
    return this._alpha;
  }

  set alpha(alpha: number) {
    if (!(alpha >= EMA_ALPHA_MIN && alpha <= EMA_ALPHA_MAX)) {
      throw new RangeError(`EMA alpha must be in [${EMA_ALPHA_MIN}, ${EMA_ALPHA_MAX}], got ${alpha}`);
    }
    this._alpha = alpha;
  }

  get value(): number | null {
    return this._value;
  }

  next(x: number): number {
    this._value = this._value === null ? x : this._alpha * x + (1 - this._alpha) * this._value;
    return this._value;
  }

  reset(): void {
    this._value = null;
  }
}
