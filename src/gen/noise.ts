// Our own noise: smooth random numbers that make hills, biomes and caves. (No package: a kept world must never change
// because somebody else's code did.)
//
// The same seed must give exactly the same world in every browser and on the server. So this folder uses only
// + - * / Math.sqrt, Math.floor and Math.imul, which are exact everywhere. Never Math.sin, pow, exp or hypot: browsers may
// round those differently, and one different block is a visible crack.

/** A well mixed 32-bit number from a seed and a place. */
export function hash(seed: number, x: number, y = 0, z = 0): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ seed;
  h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return (h ^ h >>> 16) >>> 0;
}
/** The same as a number from 0 up to 1. */
export const chanceAt = (seed: number, x: number, y = 0, z = 0): number => hash(seed, x, y, z) / 4294967296;
/** A world's name ("lorcraft", "Zoë 2") as a seed. */
export function seedOf(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return hash(h, 1);
}

/** A row of random numbers. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  /** 0 .. n-1 */
  int(n: number): number { return Math.floor(this.next() * n); }
  /** a .. b, both included */
  range(a: number, b: number): number { return a + this.int(b - a + 1); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[this.int(list.length)]; }
}

const A = 0.9238795325112867, B = 0.3826834323650898, C = 0.7071067811865476;
// 16 directions around a circle, and the 12 edges of a cube.
const G2 = new Float64Array([1, 0, A, B, C, C, B, A, 0, 1, -B, A, -C, C, -A, B, -1, 0, -A, -B, -C, -C, -B, -A, 0, -1, B, -A, C, -C, A, -B]);
const G3 = new Float64Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
const F2 = 0.3660254037844386, U2 = 0.21132486540518713;

/** Flat simplex noise, about -1 .. 1, features about 1 wide. */
export function noise2(seed: number, x: number, y: number): number {
  const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * U2;
  const x0 = x - i + t, y0 = y - j + t, a = x0 > y0 ? 1 : 0, b = 1 - a;
  let sum = 0;
  let k = 0.5 - x0 * x0 - y0 * y0;
  if (k > 0) { const g = (hash(seed, i, j) & 15) * 2; k *= k; sum += k * k * (G2[g] * x0 + G2[g + 1] * y0); }
  const x1 = x0 - a + U2, y1 = y0 - b + U2;
  k = 0.5 - x1 * x1 - y1 * y1;
  if (k > 0) { const g = (hash(seed, i + a, j + b) & 15) * 2; k *= k; sum += k * k * (G2[g] * x1 + G2[g + 1] * y1); }
  const x2 = x0 - 1 + 2 * U2, y2 = y0 - 1 + 2 * U2;
  k = 0.5 - x2 * x2 - y2 * y2;
  if (k > 0) { const g = (hash(seed, i + 1, j + 1) & 15) * 2; k *= k; sum += k * k * (G2[g] * x2 + G2[g + 1] * y2); }
  return sum * 99.2;
}

function corner3(seed: number, i: number, j: number, k: number, x: number, y: number, z: number): number {
  let t = 0.5 - x * x - y * y - z * z;
  if (t <= 0) return 0;
  const g = (hash(seed, i, j, k) % 12) * 3;
  t *= t;
  return t * t * (G3[g] * x + G3[g + 1] * y + G3[g + 2] * z);
}
/** Simplex noise in space, about -1 .. 1. */
export function noise3(seed: number, x: number, y: number, z: number): number {
  const s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6;
  const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
  let i1 = 0, j1 = 0, k1 = 0, i2 = 0, j2 = 0, k2 = 0;
  if (x0 >= y0) {
    if (y0 >= z0) { i1 = 1; i2 = 1; j2 = 1; } else if (x0 >= z0) { i1 = 1; i2 = 1; k2 = 1; } else { k1 = 1; i2 = 1; k2 = 1; }
  } else if (y0 < z0) { k1 = 1; j2 = 1; k2 = 1; } else if (x0 < z0) { j1 = 1; j2 = 1; k2 = 1; } else { j1 = 1; i2 = 1; j2 = 1; }
  return 76 * (corner3(seed, i, j, k, x0, y0, z0)
    + corner3(seed, i + i1, j + j1, k + k1, x0 - i1 + 1 / 6, y0 - j1 + 1 / 6, z0 - k1 + 1 / 6)
    + corner3(seed, i + i2, j + j2, k + k2, x0 - i2 + 1 / 3, y0 - j2 + 1 / 3, z0 - k2 + 1 / 3)
    + corner3(seed, i + 1, j + 1, k + 1, x0 - 0.5, y0 - 0.5, z0 - 0.5));
}
/** Several layers of flat noise: big shapes plus smaller and smaller details. About -1 .. 1. */
export function layers2(seed: number, x: number, y: number, n: number): number {
  let sum = 0, size = 1, all = 0;
  for (let i = 0; i < n; i++) { sum += noise2(seed + i * 1013, x, y) * size; all += size; size *= 0.5; x = x * 2 + 17.3; y = y * 2 - 9.1; }
  return sum / all;
}
export const clamp01 = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v;
/** 0 at a, 1 at b, smooth between (a may be the larger one). */
export const smooth = (a: number, b: number, v: number): number => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
