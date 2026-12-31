// Shipwrecks on the sea floor, and treasure buried in beaches. Both are saved designs. The ship is saved whole; the sea breaks it here, every
// one differently. The treasure gets a small pile of stones on the sand above it: the only sign that something lies there.
import { AIR, defOf, DX, DZ, OPAQUE, textToCell } from '../world/blocks.ts';
import { rotateDesign, type Design } from '../world/design.ts';
import { SEA } from './land.ts';
import { chanceAt, hash, noise2, noise3, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import type { Pen } from './structures.ts';

const c = (name: string): number => textToCell(name);
const WATER = c('water'), ICE = c('ice'), SAND = c('sand'), GRAVEL = c('gravel'), COBBLE = c('cobblestone'), MOSSY = c('mossy_cobblestone'), SLAB = c('cobblestone_slab'), CRATE = c('crate'), CHESTS = ['north', 'east', 'south', 'west'].map(f => c(`chest[facing=${f}]`));

/** The saved designs, by name. */
export const SHIP_DESIGNS = ['ship'], TREASURE_DESIGNS = ['treasure'];
export const inWreck = (name: string, site: string): boolean => (SHIP_DESIGNS.includes(name) && site === 'shipwreck') || (TREASURE_DESIGNS.includes(name) && site === 'treasure');
/** How far a ship reaches from its middle. */
export const SHIP = 15;

/** Wood that the sea can break: walls, floors, roofs; not what stands in the ship. */
const wood = (cell: number): boolean => { const d = defOf(cell); return cell !== AIR && ['cube', 'log', 'stairs', 'slab'].includes(d.kind) && d.name !== 'crate' && d.name !== 'barrel' && d.name !== 'chest'; };
const broken = new WeakMap<Design, Map<number, Design>>();
/** The ship as it lies there: turned, holes in it, one mast broken off. Nothing hangs in the water without a hold. */
export function wreck(whole: Design, seed: number): Design {
  let l = broken.get(whole); if (!l) broken.set(whole, l = new Map()); const known = l.get(seed); if (known) return known;
  const r = new Rng(seed), { w, h, l: long } = whole, cells = whole.cells.slice(), at = (x: number, y: number, z: number): number => x + z * w + y * w * long;
  const half = r.chance(0.5), cut = 5 + r.int(Math.max(1, h - 7));
  for (let z = 0; z < long; z++) for (let x = 0; x < w; x++) {
    let tall = 0; for (let y = 0; y < h; y++) if (wood(cells[at(x, y, z)])) tall++;
    for (let y = 1; y < h; y++) {
      const i = at(x, y, z); if (!wood(cells[i])) continue;
      if (y >= cut && (w > long ? x < w / 2 : z < long / 2) === half) { cells[i] = AIR; continue; }
      const above = y + 1 < h ? whole.cells[i + w * long] : AIR; if (tall > 5 || (above !== AIR && !wood(above))) continue;      // a mast, or something stands on it
      if (noise3(seed, x / 3.1, y / 2.3, z / 3.1) + chanceAt(seed + 1, x, y, z) * 0.45 > 0.44) cells[i] = AIR;
    }
  }
  // In the cabin, below its roof, stand chests instead of crates (the owner, 2026-12-31): each looks to a side where nothing stands.
  for (let y = 1; y + 2 < h; y++) for (let z = 0; z < long; z++) for (let x = 0; x < w; x++) {
    const i = at(x, y, z); if (whole.cells[i] !== CRATE || !OPAQUE[whole.cells[i + 2 * w * long]]) continue;
    const q = [1, 3, 0, 2].find(k => { const a = x + DX[k], b = z + DZ[k]; return a >= 0 && a < w && b >= 0 && b < long && whole.cells[at(a, y, b)] === AIR; }) ?? 0; cells[i] = CHESTS[q];
  }
  // Whatever has lost its hold goes too.
  const held = new Uint8Array(cells.length), todo: number[] = []; for (let i = 0; i < w * long; i++) if (cells[i] !== AIR) { held[i] = 1; todo.push(i); }
  for (let n = 0; n < todo.length; n++) {
    const i = todo[n], x = i % w, z = Math.floor(i / w) % long, y = Math.floor(i / w / long), go = (j: number): void => { if (cells[j] !== AIR && !held[j]) { held[j] = 1; todo.push(j); } };
    if (x > 0) go(i - 1); if (x < w - 1) go(i + 1); if (z > 0) go(i - w); if (z < long - 1) go(i + w); if (y > 0) go(i - w * long); if (y < h - 1) go(i + w * long);
  }
  for (let i = 0; i < cells.length; i++) if (!held[i]) cells[i] = AIR;
  const d = rotateDesign({ ...whole, cells }, r.int(4)); if (l.size > 200) l.clear(); l.set(seed, d); return d;
}

export function drawShip(p: Pen, s: Site, ships: readonly Design[]): void {
  if (!ships.length || s.x + SHIP < p.x0 || s.x - SHIP > p.x0 + 15 || s.z + SHIP < p.z0 || s.z - SHIP > p.z0 + 15) return;
  const d = wreck(ships[hash(s.seed, 1) % ships.length], s.seed), x0 = s.x - (d.w >> 1), z0 = s.z - (d.l >> 1), floor = s.y < 46 ? GRAVEL : SAND;
  for (let e = 0; e < d.l; e++) for (let a = 0; a < d.w; a++) {
    const x = x0 + a, z = z0 + e; if (x < p.x0 || x > p.x0 + 15 || z < p.z0 || z > p.z0 + 15) continue;
    const hull = d.cells[a + e * d.w] !== AIR;                                 // over its floor the ship is empty; outside it the sand stays as it is
    if (hull) for (let y = s.y - 1; y > s.y - 9 && !OPAQUE[p.get(x, y, z)]; y--) p.put(x, y, z, floor);
    for (let b = 0; b < d.h; b++) {
      const cell = d.cells[a + e * d.w + b * d.w * d.l], y = s.y + b; if (cell !== AIR) { p.put(x, y, z, cell); continue; }
      if (hull && b === 1 && noise2(s.seed + 2, x / 3.3, z / 3.3) > 0.34) { p.put(x, y, z, floor); continue; }        // sand has drifted in
      const now = p.get(x, y, z); if (hull && now !== AIR && now !== WATER && now !== ICE) p.put(x, y, z, y > SEA ? AIR : WATER);
    }
  }
}

/** Two blocks of sand lie above the crate. ground: the highest block of the beach there. */
export function drawTreasure(p: Pen, s: Site, all: readonly Design[], ground: number): void {
  if (!all.length || s.x + 3 < p.x0 || s.x - 3 > p.x0 + 15 || s.z + 3 < p.z0 || s.z - 3 > p.z0 + 15) return;
  const d = all[hash(s.seed, 1) % all.length], x0 = s.x - (d.w >> 1), z0 = s.z - (d.l >> 1); let i = 0;
  for (let b = 0; b < d.h; b++) for (let e = 0; e < d.l; e++) for (let a = 0; a < d.w; a++) { const cell = d.cells[i++]; if (cell !== AIR) p.put(x0 + a, ground - d.h + b, z0 + e, cell); }
  for (const [k, [a, b]] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].entries()) {
    const x = s.x + a, z = s.z + b, luck = chanceAt(s.seed + 3, x, 0, z); if (k && luck < 0.35) continue;
    let y = ground + 4; while (y > ground - 4 && !OPAQUE[p.get(x, y, z)]) y--; if (y === ground - 4 || p.get(x, y + 1, z) !== AIR) continue;
    p.put(x, y + 1, z, luck > 0.7 ? MOSSY : COBBLE); if (!k) { p.put(x, y + 2, z, COBBLE); p.put(x, y + 3, z, SLAB); }
  }
}
