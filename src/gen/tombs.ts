// Egyptian tombs, cut into the cliffs of a desert valley, three to six beside each other. The saved design begins at its front, with the door in the first
// row, and goes back from there. Its plain sand stands for "the hill": there the land stays as it is.
import { AIR, defOf, OPAQUE, rotateCell, textToCell } from '../world/blocks.ts';
import type { Design } from '../world/design.ts';
import { SEA } from './land.ts';
import { hash, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import type { Pen } from './structures.ts';

const SAND = textToCell('sand'), SANDSTONE = textToCell('sandstone'), BRICKS = textToCell('sandstone_bricks');
/** The saved designs, by name. */
export const TOMB_DESIGNS = ['egyptian-tomb-2'];
export const inTomb = (name: string, site: string): boolean => TOMB_DESIGNS.includes(name) && site === 'tomb';
/** How far a tomb can reach from the middle of its valley. */
export const TOMBS = 125;
/** Which way you walk in: 0 north, 1 east, 2 south, 3 west. */
const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** How much rock is cleared away above the court, at most. */
const CUT = 60;
/** How many places in a valley are tried. */
const TRIES = 4000;

export interface Tomb {
  d: Design; way: number; cells: Uint16Array;
  /** The block in front of the door, as high as the floor. */
  x: number; y: number; z: number;
  /** In the design: the column of the door, and the layer you walk on. */
  door: number; floor: number;
  /** The front wall: its first and last column. */
  left: number; right: number;
  /** How many blocks the front stands behind the edge of the valley: that far a court is cut into the hill. */
  court: number;
}
/** Where the way in is: the lowest open place in the first row. */
function front(d: Design): { door: number; floor: number; left: number; right: number } | null {
  for (let y = 1; y < d.h; y++) for (let x = 0; x < d.w; x++) if (d.cells[x + y * d.w * d.l] === AIR) {
    let left = x, right = x; const wall = (q: number): boolean => q >= 0 && q < d.w && d.cells[q + y * d.w * d.l] !== SAND;
    while (wall(left - 1)) left--; while (wall(right + 1)) right++; return { door: x, floor: y - 1, left, right };
  }
  return null;
}
/** Where a cell of the design comes to lie. a: column, k: rows behind the front (less than 0: before it). */
export function tombPlace(t: Tomb, a: number, k: number): [x: number, z: number] {
  const [dx, dz] = WAYS[t.way], s = a - t.door, n = t.court + k; return [t.x + dz * s + dx * n, t.z - dx * s + dz * n];
}
/** The other way round: which column and row of the design is this? */
function within(t: Tomb, x: number, z: number): [a: number, k: number] {
  const [dx, dz] = WAYS[t.way], p = x - t.x, q = z - t.z; return [p * dz - q * dx + t.door, p * dx + q * dz - t.court];
}
/** The tomb's own block at a place, or null outside it. */
export function tombCell(t: Tomb, x: number, y: number, z: number): { cell: number; deep: number } | null {
  const [a, k] = within(t, x, z), b = y - t.y + t.floor, { d } = t; if (a < 0 || k < 0 || b < 0 || a >= d.w || k >= d.l || b >= d.h) return null;
  return { cell: t.cells[a + k * d.w + b * d.w * d.l], deep: t.floor - b };
}

const turned = new WeakMap<Design, Uint16Array[]>();
/** The tombs of a valley, at most six. First the doors that were found with the site, then more tries around it: a door only counts where the hill hides the
 *  whole tomb and where neither another tomb nor something else is in the way. */
export function planTombs(s: Site, designs: readonly Design[], ground: (x: number, z: number) => number, taken: (x: number, z: number, far: number) => boolean, cave: (x: number, z: number) => boolean): Tomb[] {
  const out: Tomb[] = [], used: number[][] = [], r = new Rng(hash(s.seed, 31)), first = s.doors!; if (!designs.length) return out;
  for (let n = 0; n < TRIES && out.length < 6; n++) {
    const g = first[n] ?? { x: s.x + r.range(-80, 80), z: s.z + r.range(-80, 80), facing: r.int(4) }, [dx, dz] = WAYS[g.facing], y = ground(g.x, g.z);
    if (y < SEA + 3 || ground(g.x + dx * 12, g.z + dz * 12) < y + 6 || [1, 2, 3, 4, 5, 6].some(q => Math.abs(ground(g.x - dx * q, g.z - dz * q) - ground(g.x - dx * (q - 1), g.z - dz * (q - 1))) > 1)) continue;      // most tries end here: too low, or no way up to it
    if (cave(g.x, g.z) || cave(g.x - dx * 6, g.z - dz * 6)) continue;
    const d = designs[out.length % designs.length], f = front(d); if (!f) continue;
    let l = turned.get(d); if (!l) turned.set(d, l = [0, 1, 2, 3].map(q => d.cells.map(c => rotateCell(c, q))));
    const t: Tomb = { d, way: g.facing, cells: l[(g.facing + 2) & 3], x: g.x, y, z: g.z, ...f, court: 0 }, roof = y + d.h - f.floor, up = (a: number, k: number): number => ground(...tombPlace(t, a, k));
    // The front stands where the hill is as high as the wall, all along it.
    let court = 1; for (; court < 10; court++) { t.court = court; let low = 999; for (let a = f.left; a <= f.right; a++) low = Math.min(low, up(a, 0)); if (low >= roof - 1) break; } if (court === 10) continue;
    let hidden = true; for (let k = 1; k <= d.l && hidden; k++) for (let a = -1; a <= d.w; a++) if (up(a, k) < roof) { hidden = false; break; } if (!hidden) continue;
    const [x0, z0] = tombPlace(t, -2, -court - 3), [x1, z1] = tombPlace(t, d.w + 1, d.l + 1), box = [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)];
    if (used.some(q => box[0] <= q[2] && box[2] >= q[0] && box[1] <= q[3] && box[3] >= q[1]) || taken((box[0] + box[2]) >> 1, (box[1] + box[3]) >> 1, 22)) continue;
    used.push(box); out.push(t);
  }
  return out;
}

export function drawTomb(p: Pen, t: Tomb, ground: (x: number, z: number) => number): void {
  const { d, y, floor } = t; for (let z = p.z0; z < p.z0 + 16; z++) for (let x = p.x0; x < p.x0 + 16; x++) {
    const [a, k] = within(t, x, z); if (a < 0 || a >= d.w || k < -t.court - 2 || k >= d.l) continue;
    if (k < 0) {                                                             // the court before the door: level, and open to the sky
      if (a < t.left || a > t.right) continue; const g = ground(x, z); if (g > y) for (let u = Math.min(g + 4, y + CUT); u > y; u--) p.put(x, u, z, AIR);
      if (k >= -t.court && a >= t.door - 1 && a <= t.door + 2) { p.put(x, y, z, BRICKS); for (let u = y - 1; u > y - 6 && !OPAQUE[p.get(x, u, z)]; u--) p.put(x, u, z, SANDSTONE); for (let u = y + 1; u < y + 4; u++) if (p.get(x, u, z) !== AIR) p.put(x, u, z, AIR); } continue;
    }
    const g = ground(x, z); for (let b = 0; b < d.h; b++) {
      const cell = t.cells[a + k * d.w + b * d.w * d.l], u = y - floor + b; if (cell !== SAND) p.put(x, u, z, cell); else if (u < g && defOf(p.get(x, u, z)).kind !== 'cube') p.put(x, u, z, SANDSTONE);       // no cave beside it
    }
  }
}
