// The lost city: a big pyramid on a square, four smaller ones around it, and between them ruins that the forest took back.
// The pyramids are a saved design. The middle one stands on a base that goes on with its steps, so that it is the biggest;
// only there are the gold and silver blocks of the design real, in the others they are cobblestone. All five are solid but for the treasure rooms.
import { AIR, defOf, DX, DZ, idOf, OPAQUE, textToCell, withProp } from '../world/blocks.ts';
import { rotateDesign, type Design } from '../world/design.ts';
import { chanceAt, hash, noise2, noise3, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import { stamp, type Pen } from './structures.ts';
import { drawTree, LEAF, LOG } from './trees.ts';

const c = (name: string): number => textToCell(name);
const COBBLE = c('cobblestone'), MOSSY = c('mossy_cobblestone'), BRICKS = c('stone_bricks'), CRACKED = c('cracked_stone_bricks'), SLAB = c('cobblestone_slab'), STONE = c('stone');
const GRASS = c('grass'), DIRT = c('dirt'), PATH = c('path'), GRAVEL = c('gravel'), CRATE = c('crate'), TALL = c('tall_grass'), FERN = c('fern'), IVY = [0, 1, 2, 3].map(q => withProp(c('ivy'), 'wall', q));
const RICH = [c('gold_block'), c('silver_block')];
const STAIRS = ['south', 'west', 'north', 'east'].map(f => c(`cobblestone_stairs[facing=${f}]`));      // on the north, east, south and west side: they go up to the middle

/** The saved designs a lost city is built from, by name (the owner, 2026-12-28). The largest stands in the middle. */
export const CITY_DESIGNS = ['maya-pyramid'];
export const inCity = (name: string, site: string): boolean => CITY_DESIGNS.includes(name) && site === 'city';

/** Layers of base under the middle pyramid, how far the others stand from the middle, and how far the city goes. */
export const RAISE = 4, OUT = 34, CITY = 48;
/** The largest pyramids that fit: in the middle, and around it. */
export const BIG = 30, SMALL = 20;
/** Half the width of the square, and of the streets. */
const SQUARE = 20, STREET = 2;
const AROUND = [[0, -OUT], [OUT, 0], [0, OUT], [-OUT, 0]];
/** Ruined houses, three in every corner of the city: middle, and size. */
const PLOTS = [[30, 17, 9, 7], [17, 30, 7, 9], [32, 31, 9, 9]];

/** Is this place in the middle pyramid of a city, or in the rest of it? For what its crates hold. */
export const partOf = (s: Site, x: number, z: number): 'big' | 'rest' => Math.max(Math.abs(x + 0.5 - s.x), Math.abs(z + 0.5 - s.z)) < 16 ? 'big' : 'rest';

/** What makes a room in a pyramid worth keeping open. */
const TREASURE = new Set(['crate', 'lava', 'water', 'gold_block', 'silver_block']);
const full = new WeakMap<Design, Design>();
/** The design with every closed hollow filled up, torches in it too, except the rooms with something in them (the owner, 2026-12-29). */
export function filled(d: Design): Design {
  const known = full.get(d); if (known) return known;
  const cells = d.cells.slice(), layer = d.w * d.l, seen = new Uint8Array(cells.length), open = (i: number): boolean => cells[i] === AIR || defOf(cells[i]).kind === 'torch';
  for (let from = 0; from < cells.length; from++) {
    if (seen[from] || !open(from)) continue;
    const room = [from]; let keep = false; seen[from] = 1;
    for (let n = 0; n < room.length; n++) {
      const i = room[n], x = i % d.w, z = Math.floor(i / d.w) % d.l, y = Math.floor(i / layer);
      if (!x || !z || x === d.w - 1 || z === d.l - 1 || y === d.h - 1) keep = true;                          // the open air
      for (const [ok, j] of [[x > 0, i - 1], [x < d.w - 1, i + 1], [z > 0, i - d.w], [z < d.l - 1, i + d.w], [y > 0, i - layer], [y < d.h - 1, i + layer]] as const) {
        if (!ok || seen[j]) continue;
        if (open(j)) { seen[j] = 1; room.push(j); } else if (TREASURE.has(defOf(cells[j]).name)) keep = true;
      }
    }
    if (!keep) for (const i of room) cells[i] = COBBLE;
  }
  const f = { ...d, cells }; full.set(d, f); return f;
}

const small = new WeakMap<Design, Design[]>();
/** The design without its riches and its empty hollows, turned four ways. */
function poor(d: Design): Design[] {
  let l = small.get(d);
  if (!l) { const f = filled(d), plain = { ...f, cells: f.cells.map(q => RICH.includes(q) ? COBBLE : q) }; small.set(d, l = [0, 1, 2, 3].map(k => rotateDesign(plain, k))); }
  return l;
}

interface Ruin { x: number; z: number; w: number; l: number; door: number; crate: boolean; bricks: boolean }
interface Tree { x: number; z: number; seed: number; kind: 'oak' | 'birch' }
interface Plan { ruins: Ruin[]; trees: Tree[] }
const plans = new Map<number, Plan>();
function plan(s: Site): Plan {
  let p = plans.get(s.seed); if (p) return p;
  const r = new Rng(s.seed), ruins: Ruin[] = [], trees: Tree[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const [x, z, w, l] of PLOTS) {
    const there = r.chance(0.85), door = r.int(4), crate = r.chance(0.3), bricks = r.chance(0.35);
    if (there) ruins.push({ x: a * x, z: b * z, w, l, door, crate, bricks });
  }
  for (let k = 0; k < 90 && trees.length < 22; k++) {
    const x = r.range(-CITY, CITY), z = r.range(-CITY, CITY), seed = hash(s.seed, k, 9), a = Math.abs(x), b = Math.abs(z), kind = r.chance(0.2) ? 'birch' as const : 'oak' as const;
    if (x * x + z * z > CITY * CITY || Math.max(a, b) < SQUARE + 2 || Math.min(a, b) < 14 || trees.some(t => Math.abs(t.x - x) + Math.abs(t.z - z) < 6)) continue;
    if (ruins.some(q => Math.abs(q.x - x) <= (q.w >> 1) + 1 && Math.abs(q.z - z) <= (q.l >> 1) + 1)) continue;
    trees.push({ x, z, seed, kind });
  }
  if (plans.size > 50) plans.clear();
  plans.set(s.seed, p = { ruins, trees }); return p;
}

export function drawCity(p: Pen, s: Site, pyramids: readonly Design[]): void {
  const far = CITY + 6, y = s.y; if (s.x + far < p.x0 || s.x - far > p.x0 + 15 || s.z + far < p.z0 || s.z - far > p.z0 + 15) return;
  const rnd = (x: number, u: number, z: number, n = 0): number => chanceAt(s.seed + n, x, u, z), { ruins, trees } = plan(s);
  /** Damp corners are green: moss grows in patches. */
  const old = (x: number, u: number, z: number): number => noise3(s.seed, x / 7, u / 5, z / 7) + rnd(x, u, z, 1) * 0.5 > 0.42 ? MOSSY : COBBLE;
  const each = (x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number) => void): void => {
    for (let x = Math.max(p.x0, x0); x <= Math.min(p.x0 + 15, x1); x++) for (let z = Math.max(p.z0, z0); z <= Math.min(p.z0 + 15, z1); z++) f(x, z);
  };

  /** Puts a pyramid down. Its lowest layer is cleared too: no tall grass inside. */
  const stand = (d: Design, x: number, u: number, z: number): void => {
    const x0 = x - (d.w >> 1), z0 = z - (d.l >> 1); each(x0, z0, x0 + d.w - 1, z0 + d.l - 1, (a, b) => p.put(a, u, b, AIR)); stamp(p, d, x0, u, z0);
  };

  // Solid ground, also where a cave would come out; then the square and the streets, half grown over.
  each(s.x - CITY, s.z - CITY, s.x + CITY, s.z + CITY, (x, z) => {
    const a = Math.abs(x + 0.5 - s.x), b = Math.abs(z + 0.5 - s.z); if (a * a + b * b > CITY * CITY) return;
    for (let u = -7; u <= 0; u++) if (p.get(x, y + u, z) === AIR) p.put(x, y + u, z, u ? u < -3 ? STONE : DIRT : GRASS);
    const square = a < SQUARE && b < SQUARE, street = Math.min(a, b) < STREET, worn = noise2(s.seed + 3, x / 9, z / 9) + rnd(x, 0, z) * 0.7;
    if (!square && !street || worn > (square ? 0.75 : 0.9)) return;
    const q = rnd(x, 1, z); p.put(x, y, z, q < 0.55 ? old(x, y, z) : q < 0.8 ? GRAVEL : PATH); p.put(x, y + 1, z, AIR);
  });

  // Pillars around the square, most of them broken.
  for (const a of [-SQUARE, -12, -5, 4, 11, SQUARE - 1]) for (const b of [-SQUARE, -12, -5, 4, 11, SQUARE - 1]) {
    if (a !== -SQUARE && a !== SQUARE - 1 && b !== -SQUARE && b !== SQUARE - 1) continue;
    const x = s.x + a, z = s.z + b, tall = 1 + Math.floor(rnd(x, 2, z) * 5);
    for (let u = 0; u <= tall; u++) p.put(x, y + u, z, u === 0 ? COBBLE : rnd(x, u, z, 4) < 0.4 ? CRACKED : BRICKS);
    if (tall === 5) p.put(x, y + 6, z, SLAB);
  }

  for (const q of ruins) {
    const x0 = s.x + q.x - (q.w >> 1), z0 = s.z + q.z - (q.l >> 1), x1 = x0 + q.w - 1, z1 = z0 + q.l - 1;
    each(x0, z0, x1, z1, (x, z) => {
      const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
      p.put(x, y + 1, z, AIR);
      if (!ex && !ez) { if (rnd(x, 3, z) < 0.6) p.put(x, y, z, old(x, y, z)); else if (rnd(x, 4, z) < 0.12) p.put(x, y + 1, z, rnd(x, 5, z) < 0.5 ? SLAB : old(x, y + 1, z)); return; }
      const door = [z === z0, x === x1, z === z1, x === x0][q.door] && (q.door & 1 ? z === s.z + q.z : x === s.x + q.x);
      const tall = door ? 0 : Math.max(0, Math.min(4, Math.round(2.1 + noise2(s.seed + 5, x / 4, z / 4) * 3.4 + (ex && ez ? 1.2 : 0))));
      for (let u = 0; u <= tall; u++) if (u !== 2 || (ex && ez) || tall < 3 || (x + z & 3)) p.put(x, y + u, z, q.bricks && u ? rnd(x, u, z, 6) < 0.45 ? CRACKED : BRICKS : old(x, y + u, z));
    });
    each(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (x, z) => {                         // ivy on what is left of the walls
      for (let k = 0; k < 4; k++) { const a = x + DX[k], b = z + DZ[k]; if (a < x0 || a > x1 || b < z0 || b > z1 || rnd(a, 8, b, k) > 0.34) continue; for (let u = 1; u < 6 && p.get(x, y + u, z) === AIR && OPAQUE[p.get(a, y + u, b)]; u++) p.put(x, y + u, z, IVY[k]); }
    });
    if (q.crate) p.put(x0 + 1, y, z0 + 1, COBBLE), p.put(x0 + 1, y + 1, z0 + 1, CRATE);
  }

  // Unlike a house, a pyramid stands on the ground: the lowest layer of the design is the first one above the grass (found by the owner, 2026-12-28).
  const foot = y + 1, middle = [...pyramids].sort((a, b) => b.w * b.l * b.h - a.w * a.l * a.h)[0], others = pyramids.filter(d => d.w <= SMALL && d.l <= SMALL);
  if (middle) {
    const up = middle.w === middle.l && middle.w <= SMALL ? RAISE : 0, half = middle.w / 2, wide = half + up;
    // The base: two blocks up, two blocks in, grass on every step and a stair in the middle of each side, like the design.
    if (up) each(s.x - wide, s.z - wide, s.x + wide - 1, s.z + wide - 1, (x, z) => {
      const dx = x + 0.5 - s.x, dz = z + 0.5 - s.z, a = Math.abs(dx), b = Math.abs(dz), edge = half - 0.5 - Math.max(a, b);     // 0: the design's outermost row, -1: one further out
      for (let k = 1; k <= up; k++) {
        const wall = 1 - 2 * Math.ceil(k / 2);
        if (Math.min(a, b) < 1 && edge === -k) p.put(x, foot + up - k, z, STAIRS[a < 1 ? dz < 0 ? 0 : 2 : dx > 0 ? 1 : 3]);
        else if (edge >= wall) p.put(x, foot + up - k, z, k & 1 && edge === wall + 1 ? GRASS : COBBLE);
      }
    });
    stand(filled(middle), s.x, foot + up, s.z);
  }
  if (others.length) for (const [i, [a, b]] of AROUND.entries()) {
    const l = poor(others[hash(s.seed, i, 21) % others.length]), d = l[(hash(s.seed, i, 22)) & 3];
    stand(d, s.x + a, foot, s.z + b);
  }

  // Moss on the pyramids, and grass and ferns on their steps.
  each(s.x - CITY, s.z - CITY, s.x + CITY, s.z + CITY, (x, z) => {
    const a = Math.abs(x + 0.5 - s.x), b = Math.abs(z + 0.5 - s.z); if (Math.min(a, b) > BIG / 2 + 1) return;
    for (let u = 0; u < 40; u++) {
      const cell = p.get(x, y + u, z);
      if (cell === COBBLE) p.put(x, y + u, z, old(x, y + u, z));
      else if (cell === GRASS && u && p.get(x, y + u + 1, z) === AIR) { const q = rnd(x, u, z, 7); if (q < 0.42) p.put(x, y + u + 1, z, q < 0.1 ? FERN : TALL); }
    }
  });
  for (const t of trees) {
    const x = s.x + t.x, z = s.z + t.z; if (x + 7 < p.x0 || x - 7 > p.x0 + 15 || z + 7 < p.z0 || z - 7 > p.z0 + 15) continue;
    drawTree(t.kind, 0.45, new Rng(t.seed), t.seed, x, y, z, (e, u, f) => { const w = p.get(e, u, f); if (w === AIR || w === TALL || w === FERN) p.put(e, u, f, LEAF[t.kind]); }, (e, u, f) => p.put(e, u, f, LOG[t.kind]));
    if (idOf(p.get(x, y, z)) === idOf(GRASS)) p.put(x, y, z, DIRT);
  }
}
