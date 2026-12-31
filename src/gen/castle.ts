// Abandoned castles, from the owner's design. It is saved whole; time breaks it here, every one differently: the top of one tower has fallen, there
// are holes in the walls, moss, cracks and cobwebs, most torches are gone, and ivy climbs the walls. What stands in it is all still there.
import { AIR, blockId, cellToText, defOf, DX, DZ, idOf, OPAQUE, prop, textToCell, withProp } from '../world/blocks.ts';
import { rotateDesign, type Design } from '../world/design.ts';
import { chanceAt, noise2, noise3, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import type { Pen } from './structures.ts';

const c = (name: string): number => textToCell(name);
const GRASS = c('grass'), DIRT = c('dirt'), STONE = c('stone'), CRACKED = c('cracked_stone_bricks'), WEB = c('cobweb'), TALL = c('tall_grass'), FERN = c('fern'), BRICKS = blockId('stone_bricks');
const IVY = [0, 1, 2, 3].map(q => withProp(c('ivy'), 'wall', q));

/** The saved designs, by name. `castle` was the owner's first try. */
export const CASTLE_DESIGNS = ['biggercastle'];
export const inCastle = (name: string, site: string): boolean => CASTLE_DESIGNS.includes(name) && site === 'castle';
/** How far a castle reaches from its middle, with the ivy on its walls. */
export const CASTLE = 21;
/** So wide is a tower in the corner of the design, and from this layer on one of them has fallen. */
const TOWER = 6, FALLEN = 7;

/** What time can break and moss can grow on. Doors, ladders and furniture are not. */
const masonry = (cell: number): boolean => cell !== AIR && defOf(cell).name.startsWith('stone_bricks');
const old = new WeakMap<Design, Map<number, Design>>();
/** The castle as it stands there now, turned one of four ways. */
export function ruined(whole: Design, seed: number): Design {
  let l = old.get(whole); if (!l) old.set(whole, l = new Map()); const known = l.get(seed); if (known) return known;
  const r = new Rng(seed), { w, h, l: long } = whole, layer = w * long, cells = whole.cells.slice(), corner = r.int(4), rnd = (i: number, n: number): number => chanceAt(seed + n, i % w, Math.floor(i / layer), Math.floor(i / w) % long);
  const round = (i: number): number[] => { const x = i % w, z = Math.floor(i / w) % long, y = Math.floor(i / layer); return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, z > 0 ? i - w : -1, z < long - 1 ? i + w : -1, y > 0 ? i - layer : -1, y < h - 1 ? i + layer : -1].filter(j => j >= 0); };
  for (let i = layer; i < cells.length; i++) {
    const x = i % w, z = Math.floor(i / w) % long, y = Math.floor(i / layer), a = corner & 1 ? w - 1 - x : x, b = corner & 2 ? long - 1 - z : z;
    if (a < TOWER && b < TOWER && y >= FALLEN + noise2(seed + 1, x / 2.6, z / 2.6) * 2.2) cells[i] = AIR;
    else if (defOf(cells[i]).kind === 'torch' && (rnd(i, 2) < 0.7 || (a < TOWER && b < TOWER && y >= FALLEN - 1))) cells[i] = AIR;
  }
  // Holes, more of them high up. What a door, a ladder, a torch or a bed stands on or hangs from stays.
  const keep = new Uint8Array(cells.length); for (let i = 0; i < cells.length; i++) if (cells[i] !== AIR && cells[i] !== GRASS && i >= layer && !masonry(cells[i])) for (const j of round(i)) keep[j] = 1;
  for (let i = layer * 2; i < cells.length; i++) {
    if (keep[i] || !masonry(cells[i])) continue; const x = i % w, z = Math.floor(i / w) % long, y = Math.floor(i / layer);
    if (noise3(seed, x / 3.3, y / 2.6, z / 3.3) + rnd(i, 3) * 0.35 > 0.7 - y * 0.022) cells[i] = AIR;
  }
  // Whatever has lost its hold goes too.
  const held = new Uint8Array(cells.length), todo: number[] = []; for (let i = 0; i < layer; i++) if (cells[i] !== AIR) { held[i] = 1; todo.push(i); }
  for (let n = 0; n < todo.length; n++) for (const j of round(todo[n])) if (cells[j] !== AIR && !held[j]) { held[j] = 1; todo.push(j); }
  for (let i = 0; i < cells.length; i++) {
    if (!held[i]) cells[i] = AIR; if (defOf(cells[i]).kind !== 'ladder') continue;
    const k = prop(cells[i], 'wall'), x = i % w + DX[k], z = Math.floor(i / w) % long + DZ[k], j = i + DX[k] + DZ[k] * w; if (x < 0 || x >= w || z < 0 || z >= long || !held[j] || !OPAQUE[cells[j]]) cells[i] = AIR;
  }
  for (let i = 0; i < cells.length; i++) {
    const x = i % w, z = Math.floor(i / w) % long, y = Math.floor(i / layer), cell = cells[i];
    if (masonry(cell)) { if (noise3(seed + 4, x / 5, y / 4, z / 5) + rnd(i, 4) * 0.5 > 0.42 + y * 0.03) cells[i] = textToCell(`mossy_${cellToText(cell)}`); else if (idOf(cell) === BRICKS && rnd(i, 5) < 0.16) cells[i] = CRACKED; }
    else if (cell === AIR && i >= layer && i < cells.length - layer && OPAQUE[cells[i + layer]] && rnd(i, 6) < 0.13 && round(i).filter(j => Math.abs(j - i) < layer && OPAQUE[cells[j]]).length > 1) cells[i] = WEB;       // corners below a ceiling
  }
  const d = rotateDesign({ ...whole, cells }, r.int(4)); if (l.size > 50) l.clear(); l.set(seed, d); return d;
}

export function drawCastle(p: Pen, s: Site, all: readonly Design[]): void {
  if (!all.length || s.x + CASTLE < p.x0 || s.x - CASTLE > p.x0 + 15 || s.z + CASTLE < p.z0 || s.z - CASTLE > p.z0 + 15) return;
  const r = new Rng(s.seed + 7), d = ruined(all[r.int(all.length)], s.seed), x0 = s.x - (d.w >> 1), z0 = s.z - (d.l >> 1), y = s.y;
  const at = (x: number, u: number, z: number): number => x < 0 || x >= d.w || z < 0 || z >= d.l || u < 0 || u >= d.h ? AIR : d.cells[x + z * d.w + u * d.w * d.l];
  for (let e = -1; e <= d.l; e++) for (let a = -1; a <= d.w; a++) {
    const x = x0 + a, z = z0 + e; if (x < p.x0 || x > p.x0 + 15 || z < p.z0 || z > p.z0 + 15) continue;
    const floor = at(a, 0, e), inside = a >= 0 && a < d.w && e >= 0 && e < d.l;
    if (inside) {
      for (let u = -7; u <= 0; u++) if (p.get(x, y + u, z) === AIR) p.put(x, y + u, z, u ? u < -3 ? STONE : DIRT : GRASS);
      if (floor !== AIR && floor !== GRASS) p.put(x, y, z, floor);           // the design's grass is whatever grows there: snow in the north
      for (let u = 1; u < d.h; u++) p.put(x, y + u, z, at(a, u, e));
    }
    for (let k = 0; k < 4; k++) {                                            // ivy, from the ground up
      const b = a + DX[k], f = e + DZ[k]; if (noise2(s.seed + 8, x / 4 + k * 9, z / 4) + chanceAt(s.seed + 9, x, k, z) * 0.5 < 0.44) continue;
      const tall = 2 + Math.floor(chanceAt(s.seed + 10, x, k, z) * 5); for (let u = 1; u <= tall && OPAQUE[at(b, u, f)] && p.get(x, y + u, z) === AIR && at(a, u, e) === AIR; u++) p.put(x, y + u, z, IVY[k]);
    }
    if (inside && idOf(p.get(x, y, z)) === idOf(GRASS) && p.get(x, y + 1, z) === AIR) { const q = chanceAt(s.seed + 11, x, 0, z); if (q < 0.34) p.put(x, y + 1, z, q < 0.06 ? FERN : TALL); }
  }
}
