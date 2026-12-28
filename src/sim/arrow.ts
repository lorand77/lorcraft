// Arrows, and what a hit does to people. The server decides what an arrow hits; the browser only draws the same path.
import { itemOf, type Slot } from './items.ts';
import type { Cells } from '../world/placement.ts';
import { solidBoxesOf } from '../world/shapes.ts';

/** Seconds until a bow is fully drawn; less than LEAST of that does not shoot. */
export const DRAW = 0.9, LEAST = 0.2;
const FALL = 14;
/** Where it started and how fast, in blocks a second. */
export type Flight = [x: number, y: number, z: number, vx: number, vy: number, vz: number];
/** pull: 0 to 1. d: the way you look, one block long. */
export function shootFrom(x: number, y: number, z: number, d: readonly number[], pull: number): Flight { const v = 12 + 26 * pull; return [x, y, z, d[0] * v, d[1] * v, d[2] * v]; }
/** Where it is after t seconds. */
export const arrowAt = (f: Flight, t: number): [number, number, number] => [f[0] + f[3] * t, f[1] + f[4] * t - FALL / 2 * t * t, f[2] + f[5] * t];
/** Which way it points: yaw and pitch like a player's. */
export function arrowWay(f: Flight, t: number): [yaw: number, pitch: number] { return [Math.atan2(f[3], -f[5]), Math.atan2(f[4] - FALL * t, Math.hypot(f[3], f[5]))]; }
/** Is there something solid here? Arrows go through plants, torches and water. */
export function solidAt(w: Pick<Cells, 'get'>, x: number, y: number, z: number): boolean {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (const u of [by, by - 1]) {                                            // one lower: fences are higher than a block
    const c = w.get(bx, u, bz); if (!c) continue;
    for (const b of solidBoxesOf(c, (a, q, d) => w.get(bx + a, u + q, bz + d))) if (x >= bx + b[0] / 16 && x <= bx + b[3] / 16 && y >= u + b[1] / 16 && y <= u + b[4] / 16 && z >= bz + b[2] / 16 && z <= bz + b[5] / 16) return true;
  }
  return false;
}
export const arrowHurt = (pull: number): number => Math.round(1 + 7 * pull);

/** Only these hurt people: so that nobody hits a friend by accident with a block or a bare hand. */
export const isWeapon = (s: Slot): boolean => { const k = s && itemOf(s[0])?.tool?.kind; return k === 'sword' || k === 'axe'; };
/** People hurt each other less than they hurt animals, also without armour (sim/armour.ts takes away more). */
export const toPeople = (hurt: number): number => Math.max(1, Math.round(hurt * 0.6));
