// Day and night: where the sun is, and the colours of the sky and the light.
import { DAY_PART, DAY_SECONDS } from '../net/protocol.ts';
export interface Sky { sun: number[]; /** Where the shadows think it is: it moves in small steps, because they are drawn again at each. */ cast: number[]; horizon: number[]; zenith: number[]; /** Colour of the light from the whole sky, and of the sun itself. */ day: number[]; sunColor: number[]; direct: number; glow: number[]; /** 0 by day, 1 in the night. */ night: number; dim: number }
const unit = (v: number[]): number[] => { const n = Math.hypot(...v); return v.map(c => c / n); };
const mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HORIZON = [0.80, 0.87, 0.95], ZENITH = [0.38, 0.58, 0.88];
const STILL: Sky = { sun: unit([0.45, 0.8, 0.35]), cast: unit([0.45, 0.8, 0.35]), horizon: HORIZON, zenith: ZENITH, day: [1, 1, 1], sunColor: [1.06, 1, 0.9], direct: 1, glow: [0, 0, 0], night: 0, dim: 1 };

/** clock: seconds since a sunrise. null: always the same bright morning. */
export function skyAt(clock: number | null): Sky {
  if (clock === null) return STILL;
  const f = clock / DAY_SECONDS % 1, exact = f < DAY_PART ? Math.PI * f / DAY_PART : Math.PI * (1 + (f - DAY_PART) / (1 - DAY_PART));
  const step = Math.round(exact / 0.008) * 0.008, high = Math.sin(exact), at = (a: number): number[] => unit([Math.cos(a), Math.sin(a), 0.38]);
  const day = smooth(-0.14, 0.24, high), direct = smooth(0.06, 0.3, high), low = smooth(-0.22, 0.02, high) * (1 - smooth(0.05, 0.42, high));
  return {
    sun: at(exact), cast: at(step), direct, night: 1 - smooth(-0.2, 0.05, high), dim: 0.3 + 0.7 * day,
    horizon: mix(mix([0.035, 0.05, 0.1], HORIZON, day), [0.86, 0.56, 0.4], low * 0.45), zenith: mix([0.012, 0.018, 0.05], ZENITH, day),
    day: mix(mix([0.2, 0.25, 0.4], [1, 1, 1], day), [1, 0.82, 0.72], low * 0.4), sunColor: mix([1.25, 0.72, 0.42], [1.06, 1, 0.9], smooth(0.08, 0.55, high)).map(v => v * direct), glow: [1 * low, 0.55 * low, 0.26 * low],
  };
}
