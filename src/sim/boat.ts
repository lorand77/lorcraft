// Boats. Whoever sits in front moves one with their own body (`Mount.boat` in player.ts), so it is smooth and both sides agree; an empty one is moved by the server.
import { defOf, isWater, prop } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import { LIQUID_HIGH, solidBoxesOf } from '../world/shapes.ts';
import { current, DRIFT } from './current.ts';

/** Half as wide, and as high, as what it bumps with; how deep it lies in the water; seats: how far in front of its middle the two sit. */
export const BOAT = { half: .6, tall: .56, deep: .22, /** Together with somebody in it. */ manned: 1.35, eye: 1.18, seats: [.12, -.62] as readonly number[] };
/** Blocks a second on water and on dry land, and how fast it turns (a quarter circle is 1.57). */
export const ROW = 8, DRAG = .8, TURN = 1.9;

/** The height of the water at this place, if y is in it or just above. Falling water carries nothing. null: no water. */
export function waterline(w: Pick<Cells, 'get'>, x: number, y: number, z: number): number | null {
  const bx = Math.floor(x), bz = Math.floor(z); let u = Math.floor(y); if (!isWater(w.get(bx, u, bz))) return null;
  if (isWater(w.get(bx, u + 1, bz))) u++; const c = w.get(bx, u, bz), l = defOf(c).kind === 'weed' ? 0 : prop(c, 'level'); return l === 8 ? null : u + LIQUID_HIGH[l] / 16;
}
/** Is there room for a boat here? Water, and lilies that it pushes aside, don't count. */
export function roomFor(w: Pick<Cells, 'get'>, x: number, y: number, z: number, tall = BOAT.tall): boolean {
  const h = BOAT.half - .02; for (let a = Math.floor(x - h); a <= Math.floor(x + h); a++) for (let c = Math.floor(z - h); c <= Math.floor(z + h); c++) for (let u = Math.floor(y) - 1; u <= Math.floor(y + tall); u++) {
    const cell = w.get(a, u, c); if (!cell || defOf(cell).kind === 'lily') continue;
    for (const b of solidBoxesOf(cell, (i, j, k) => w.get(a + i, u + j, c + k))) if (x + h > a + b[0] / 16 && x - h < a + b[3] / 16 && y + tall > u + b[1] / 16 && y + .03 < u + b[4] / 16 && z + h > c + b[2] / 16 && z - h < c + b[5] / 16) return false;
  }
  return true;
}
/** An empty boat for some time: it floats, runs along with a current, or falls. Returns whether it moved. */
export function driftBoat(w: Pick<Cells, 'get'>, b: { x: number; y: number; z: number; vy: number }, dt: number): boolean {
  const was = [b.x, b.y, b.z], s = waterline(w, b.x, b.y, b.z);
  if (s !== null) {
    b.vy = 0; const up = s - BOAT.deep - b.y, to = b.y + Math.max(-3 * dt, Math.min(3 * dt, up)); if (up < 0 || roomFor(w, b.x, to, b.z)) b.y = to;
    const [cx, cz] = current(w, Math.floor(b.x), Math.floor(b.y + .05), Math.floor(b.z)), x = b.x + cx * DRIFT * dt, z = b.z + cz * DRIFT * dt; if (cx && roomFor(w, x, b.y, b.z)) b.x = x; if (cz && roomFor(w, b.x, b.y, z)) b.z = z;
  } else {
    b.vy = Math.max(-20, b.vy - 20 * dt); for (let left = -b.vy * dt; left > 1e-6; left -= .1) { const d = Math.min(.1, left); if (waterline(w, b.x, b.y, b.z) !== null) break; if (!roomFor(w, b.x, b.y - d - .03, b.z)) { b.vy = 0; break; } b.y -= d; }
  }
  return Math.abs(b.x - was[0]) + Math.abs(b.y - was[1]) + Math.abs(b.z - was[2]) > .002;
}
/** Where the one in this seat sits. */
export const seatOf = (x: number, y: number, z: number, yaw: number, seat: number, two: boolean): [number, number, number] => { const d = seat ? BOAT.seats[1] : two ? BOAT.seats[0] : -.1; return [x + Math.sin(yaw) * d, y, z - Math.cos(yaw) * d]; };
