// What is under somebody: for animals, villagers and things that lie around. The server and the browser ask the same.
import { MIN_Y } from '../gen/land.ts';
import { defOf, isLiquid } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import { solidBoxesOf } from '../world/shapes.ts';

/** The height of the ground under a place, looking from a little above y; null: nothing to stand on within 4 blocks (or `deep`). */
export function groundAt(w: Cells, x: number, y: number, z: number, up = 1, deep = 5): number | null {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let by = Math.floor(y + 0.01) + up; by > y - deep && by >= MIN_Y; by--) {
    const c = w.get(bx, by, bz); if (!c) continue;
    if (isLiquid(c)) return by + 0.55;                         // they swim
    const boxes = solidBoxesOf(c, (a, b, d) => w.get(bx + a, by + b, bz + d)); if (boxes.length) return by + Math.max(...boxes.map(b => b[4])) / 16;
  }
  return null;
}
/** Where a villager stands who has their place at (x, y, z): there, or lower if somebody dug the ground away. */
export function standsAt(w: Cells, x: number, y: number, z: number): number { return Math.min(y, groundAt(w, x, y + .1, z, 0, 80) ?? y); }
/** Does a villager sit just now? Only in their own place, and only while there is still something to sit on. */
export function sits(w: Cells, v: { x: number; z: number; sitting: boolean; at: readonly number[] }): boolean { return v.sitting && v.x === v.at[0] && v.z === v.at[2] && ['stairs', 'slab', 'chair'].includes(defOf(w.get(Math.floor(v.x), v.at[1], Math.floor(v.z))).kind); }
