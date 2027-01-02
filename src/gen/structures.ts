// The structures the code builds itself: mines, geodes, craters' cores, fossils (villages: village.ts).
// Everything draws through a Pen, which keeps only what falls inside the column being made, so a structure may cross
// as many columns as it likes: every column draws its own part of it.
import { AIR, blockId, defOf, DX, DZ, makeCell, OPAQUE, textToCell } from '../world/blocks.ts';
import type { Design } from '../world/design.ts';
import { chanceAt, Rng } from './noise.ts';
import type { Site } from './sites.ts';

export interface Pen {
  x0: number; z0: number;
  /** AIR outside the column. */
  get(x: number, y: number, z: number): number;
  put(x: number, y: number, z: number, cell: number): void;
  /** Rock that ore, tunnels and geodes may replace, inside this column and at least `cover` blocks under the ground. */
  rock(x: number, y: number, z: number): boolean;
  covered(x: number, y: number, z: number, cover: number): boolean;
}
const c = (name: string): number => textToCell(name);
const PLANKS = c('oak_planks'), FENCE = c('oak_fence'), LOG = c('oak_log'), CRATE = c('crate'), GRAVEL = c('gravel'), COBBLE = c('cobblestone');
const RAIL_NS = c('rail[shape=ns]'), RAIL_EW = c('rail[shape=ew]');
const TORCH = c('torch'), LADDER = c('ladder[wall=north]'), SPRUCE = c('spruce_planks');
const BASALT = c('basalt'), QUARTZ = c('quartz'), AMETHYST = c('amethyst'), CRYSTAL = c('amethyst_crystal');
const METEORITE = c('meteorite'), NICKEL = c('nickel_ore'), IRON = c('iron_ore'), LIMESTONE = c('limestone');
const ORE = ['coal', 'iron', 'copper', 'silver', 'gold'].map(n => c(`${n}_ore`));

const reaches = (p: Pen, x0: number, z0: number, x1: number, z1: number): boolean => x1 >= p.x0 && x0 < p.x0 + 16 && z1 >= p.z0 && z0 < p.z0 + 16;

// ---------- geodes and crystal caves ----------
export function drawGeode(p: Pen, s: Site): void {
  const r = s.r;
  if (!reaches(p, s.x - r, s.z - r, s.x + r, s.z + r)) return;
  const wall = r > 8 ? 1.2 : 1;
  for (let x = Math.max(p.x0, s.x - r); x <= Math.min(p.x0 + 15, s.x + r); x++) for (let z = Math.max(p.z0, s.z - r); z <= Math.min(p.z0 + 15, s.z + r); z++)
    for (let y = s.y - r; y <= s.y + r; y++) {
      const a = x - s.x, b = (y - s.y) * 1.15, d = z - s.z, q = Math.sqrt(a * a + b * b + d * d) + chanceAt(s.seed, x, y, z) * 0.7 - 0.2;
      if (q > r || !p.covered(x, y, z, 4)) continue;
      const inner = r - 3 * wall;
      p.put(x, y, z, q > r - wall ? BASALT : q > r - 2 * wall ? QUARTZ : q > inner ? AMETHYST : AIR);
      if (q <= inner && p.get(x, y - 1, z) === AMETHYST && chanceAt(s.seed + 1, x, y, z) < 0.55) p.put(x, y, z, CRYSTAL);
    }
}

// ---------- fossils: a backbone with ribs and a skull, in a bed of limestone ----------
export function drawFossil(p: Pen, s: Site): void {
  const rng = new Rng(s.seed), r = s.r, n = 7 + r * 2 + rng.int(4), alongX = rng.chance(0.5), way = rng.chance(0.5) ? 1 : -1, tail = Math.floor(n / 2);
  const reach = n + 5;
  if (!reaches(p, s.x - reach, s.z - reach, s.x + reach, s.z + reach)) return;
  const at = (a: number, up: number, side: number, cell: number): void => {         // a: along the backbone, 0 = middle
    const x = s.x + (alongX ? a * way : side), z = s.z + (alongX ? side : a * way), y = s.y + up;
    if (p.rock(x, y, z) || p.get(x, y, z) === LIMESTONE) p.put(x, y, z, cell);
  };
  const bone = (axis: string): number => c(`fossil[axis=${axis}]`), along = bone(alongX ? 'x' : 'z'), across = bone(alongX ? 'z' : 'x'), up = bone('y');
  for (let a = -tail - 2; a <= tail + 5; a++) for (let u = -r - 1; u <= 2; u++) for (let q = -r - 1; q <= r + 1; q++) {
    const e = a / (tail + 5), f = (u + r / 2) / (r + 2), g = q / (r + 2);
    if (e * e + f * f + g * g < 0.8 + chanceAt(s.seed, a, u, q) * 0.4) at(a, u, q, LIMESTONE);
  }
  for (let a = -tail; a <= tail; a++) if (chanceAt(s.seed, a, 77) > 0.07) at(a, Math.abs(a) > tail - 2 && a < 0 ? -1 : 0, 0, along);
  for (let a = -tail + 3; a <= tail - 1; a += 2) for (const side of [-1, 1]) for (let u = 0; u <= r; u++) {
    const w = Math.round(Math.sqrt(r * r - (u - r / 2) * (u - r / 2) * 1.4)) || 1;
    if (chanceAt(s.seed, a, u, side) < 0.1) continue;                                // a few are broken
    for (let q = u === 0 ? 1 : w; q <= w; q++) at(a, -u, side * q, u === 0 ? across : up);
  }
  for (let a = 1; a <= 3; a++) for (let u = -1; u <= 1; u++) for (let q = -1; q <= 1; q++)
    if (!(u === 0 && q !== 0 && a === 2) && !(a === 3 && u === 1)) at(tail + a, u, q, along);        // the holes are its eyes
}

// ---------- the stone at the bottom of a crater ----------
export function drawMeteorite(p: Pen, s: Site, floor: number): void {
  const r = s.r > 17 ? 4 : 3;
  if (!reaches(p, s.x - r, s.z - r, s.x + r, s.z + r)) return;
  for (let x = s.x - r; x <= s.x + r; x++) for (let z = s.z - r; z <= s.z + r; z++) for (let y = floor - r - 1; y <= floor + r - 2; y++) {
    const a = x - s.x, b = y - (floor - 1), d = z - s.z;
    if (Math.sqrt(a * a + b * b + d * d) > r + 0.4 - chanceAt(s.seed, x, y, z) * 0.9) continue;
    const q = chanceAt(s.seed + 2, x, y, z);
    p.put(x, y, z, q < 0.34 ? NICKEL : q < 0.44 ? IRON : METEORITE);
  }
}

// ---------- abandoned mines ----------
interface Tunnel { x: number; z: number; way: number; n: number }
const mines = new Map<number, Tunnel[]>();
/** Tunnels of a mine, relative to its middle: every one starts at an earlier one. */
function tunnels(s: Site): Tunnel[] {
  let list = mines.get(s.seed);
  if (list) return list;
  list = [];
  const r = new Rng(s.seed), open: { x: number; z: number; way: number }[] = [0, 1, 2, 3].map(way => ({ x: DX[way] * 4, z: DZ[way] * 4, way }));
  while (open.length && list.length < 15) {
    const { x, z, way } = open.shift()!, n = r.range(10, 24), ex = x + DX[way] * n, ez = z + DZ[way] * n;
    if (Math.abs(ex) > 54 || Math.abs(ez) > 54 || (list.length > 3 && r.chance(0.15))) continue;
    list.push({ x, z, way, n });
    for (const turn of [0, 1, 3]) if (r.chance(turn ? 0.5 : 0.35)) open.push({ x: ex, z: ez, way: (way + turn) & 3 });
    if (r.chance(0.5)) { const k = 5 * r.range(1, Math.floor(n / 5) - 1); open.push({ x: x + DX[way] * k, z: z + DZ[way] * k, way: (way + (r.chance(0.5) ? 1 : 3)) & 3 }); }
  }
  if (mines.size > 200) mines.clear();
  mines.set(s.seed, list);
  return list;
}
/** Does somebody stand in this mine, in its hall or in one of its tunnels? */
export function inMine(s: Site, x: number, y: number, z: number): boolean {
  const a = Math.floor(x) - s.x, c = Math.floor(z) - s.z; if (y < s.y - 1 || y > s.y + 4) return false; if (Math.abs(a) <= 4 && Math.abs(c) <= 4) return true;
  return tunnels(s).some(t => { const along = (a - t.x) * DX[t.way] + (c - t.z) * DZ[t.way], side = (a - t.x) * DZ[t.way] - (c - t.z) * DX[t.way]; return along >= 0 && along <= t.n && Math.abs(side) <= 1; });
}
export function drawMine(p: Pen, s: Site, ground: number): void {
  if (!reaches(p, s.x - 58, s.z - 58, s.x + 58, s.z + 58)) return;
  const rnd = (x: number, y: number, z: number, n: number): number => chanceAt(s.seed + n, x, y, z);
  const dig = (x: number, y: number, z: number): boolean => { if (!p.covered(x, y, z, 6)) return false; p.put(x, y, z, AIR); return true; };
  const floor = (x: number, z: number): void => { const b = p.get(x, s.y - 1, z); if (p.covered(x, s.y, z, 6) && (b === AIR || defOf(b).kind !== 'cube') && rnd(x, 0, z, 1) < 0.85) p.put(x, s.y - 1, z, PLANKS); };
  const ore = (x: number, y: number, z: number): void => { if (p.rock(x, y, z) && rnd(x, y, z, 2) < 0.045) p.put(x, y, z, ORE[Math.floor(rnd(x, y, z, 3) * 1.8 * rnd(x, y, z, 4) * ORE.length) % ORE.length]); };
  const list = tunnels(s);
  for (const t of list) {
    const dx = DX[t.way], dz = DZ[t.way], sx = -dz, sz = dx, ax = s.x + t.x, az = s.z + t.z;
    if (!reaches(p, Math.min(ax, ax + dx * t.n) - 2, Math.min(az, az + dz * t.n) - 2, Math.max(ax, ax + dx * t.n) + 2, Math.max(az, az + dz * t.n) + 2)) continue;
    for (let a = -1; a <= t.n + 1; a++) for (let q = -2; q <= 2; q++) {
      const x = ax + dx * a + sx * q, z = az + dz * a + sz * q;
      if (x < p.x0 || x > p.x0 + 15 || z < p.z0 || z > p.z0 + 15) continue;
      if (Math.abs(q) === 2) { for (let u = 0; u < 3; u++) ore(x, s.y + u, z); continue; }
      for (let u = 0; u < 3; u++) dig(x, s.y + u, z);
      ore(x, s.y + 3, z); floor(x, z);
    }
  }
  // the middle: a 9 x 9 hall
  for (let x = s.x - 4; x <= s.x + 4; x++) for (let z = s.z - 4; z <= s.z + 4; z++) {
    for (let u = 0; u < 4; u++) dig(x, s.y + u, z);
    floor(x, z);
    if (Math.abs(x - s.x) === 3 && Math.abs(z - s.z) === 3 && p.covered(x, s.y, z, 6)) { for (let u = 0; u < 3; u++) p.put(x, s.y + u, z, LOG); p.put(x, s.y + 3, z, PLANKS); }
  }
  // somebody left two lamps in the hall: the first thing you see down here
  for (const q of [-1, 1]) if (p.covered(s.x + 3 * q, s.y, s.z + 3 * q, 6) && p.get(s.x + 2 * q, s.y + 2, s.z + 3 * q) === AIR) p.put(s.x + 2 * q, s.y + 2, s.z + 3 * q, c(`torch[wall=${q > 0 ? 'east' : 'west'}]`));
  // wood, stones that came down, forgotten crates, the last torches: after all the digging, so crossings stay open
  for (const t of list) {
    const dx = DX[t.way], dz = DZ[t.way], sx = -dz, sz = dx, ax = s.x + t.x, az = s.z + t.z;
    for (let a = 3; a < t.n - 1; a += 5) {
      const x = ax + dx * a, z = az + dz * a, luck = rnd(x, 1, z, 5);
      if (luck < 0.12 || !p.covered(x, s.y, z, 6) && x >= p.x0 && x < p.x0 + 16 && z >= p.z0 && z < p.z0 + 16) continue;
      for (const q of [-1, 0, 1]) {
        const px = x + sx * q, pz = z + sz * q;
        if (!p.covered(px, s.y, pz, 6)) continue;
        if (luck > 0.24 || q >= 0) p.put(px, s.y + 2, pz, PLANKS);
        if (q && (luck > 0.24 || q > 0)) { p.put(px, s.y, pz, FENCE); p.put(px, s.y + 1, pz, FENCE); }
      }
      if (luck > 0.6) { const w = (t.way + 1) & 3; p.put(x + dx + sx, s.y + 1, z + dz + sz, c(`torch[wall=${['north', 'east', 'south', 'west'][w]}]`)); }
      if (luck > 0.3 && luck < 0.4) for (let e = -2; e <= 2; e++) for (let q = -1; q <= 1; q++) {
        const px = x + dx * (e + 2) + sx * q, pz = z + dz * (e + 2) + sz * q, high = Math.round(2.9 - Math.abs(e) * 0.9 + rnd(px, 2, pz, 6) - 0.5);
        for (let u = 0; u < Math.min(3, high); u++) if (p.covered(px, s.y, pz, 6)) p.put(px, s.y + u, pz, rnd(px, u, pz, 7) < 0.7 ? GRAVEL : COBBLE);
      }
    }
    const ex = ax + dx * t.n + sx, ez = az + dz * t.n + sz;
    if (rnd(ex, 3, ez, 8) < 0.45 && p.covered(ex, s.y, ez, 6)) { p.put(ex, s.y, ez, CRATE); if (rnd(ex, 4, ez, 8) < 0.4) p.put(ex, s.y + 1, ez, CRATE); }
  }
  // old tracks, with gaps where somebody took the iron
  for (const t of list) for (let a = 0; a <= t.n; a++) {
    const x = s.x + t.x + DX[t.way] * a, z = s.z + t.z + DZ[t.way] * a;
    if (p.covered(x, s.y, z, 6) && p.get(x, s.y, z) === AIR && OPAQUE[p.get(x, s.y - 1, z)] && rnd(x >> 2, 6, z >> 2, 10) < 0.72 && rnd(x, 7, z, 10) < 0.9) p.put(x, s.y, z, t.way & 1 ? RAIL_EW : RAIL_NS);
  }
  p.put(s.x - 4, s.y, s.z - 2, CRATE); p.put(s.x - 4, s.y, s.z - 1, CRATE); p.put(s.x - 4, s.y + 1, s.z - 2, CRATE);
  if (!s.r) return;
  // the shaft: a ladder up to a hole in the grass. Of the hut over it only a few posts are left (mines were too easy to spot).
  // The one open cell is the ladder's: whoever steps in without looking slides down instead of falling.
  for (let y = s.y; y < ground; y++) for (const x of [s.x, s.x + 1]) {
    if (y >= s.y + 4) p.put(x, y, s.z - 1, y > ground - 2 ? SPRUCE : COBBLE);
    p.put(x, y, s.z, AIR); p.put(x, y, s.z + 1, AIR);
  }
  for (let y = s.y; y < s.y + 4; y++) p.put(s.x, y, s.z - 1, LOG);
  for (let x = Math.max(p.x0, s.x - 2); x <= Math.min(p.x0 + 15, s.x + 3); x++) for (let z = Math.max(p.z0, s.z - 2); z <= Math.min(p.z0 + 15, s.z + 3); z++) {
    let top = ground + 6; while (top > ground - 6 && !OPAQUE[p.get(x, top, z)]) top--;
    const under = p.get(x, top, z), grown = OPAQUE[under] ? under : COBBLE, corner = (x === s.x - 2 || x === s.x + 3) && (z === s.z - 2 || z === s.z + 3), hut = x >= s.x && x <= s.x + 1 && z >= s.z && z <= s.z + 1;
    for (let y = ground + 1; y <= ground + 6; y++) p.put(x, y, z, AIR);
    if (hut) { p.put(x, ground, z, SPRUCE); continue; }
    p.put(x, ground, z, rnd(x, 9, z, 9) < 0.14 ? COBBLE : grown); for (let y = ground - 1; y > ground - 6; y--) if (!p.rock(x, y, z) && p.get(x, y, z) === AIR) p.put(x, y, z, COBBLE);
    if (corner) { const first = x < s.x && z < s.z, high = first ? 2 : Math.floor(rnd(x, 8, z, 9) * 3); for (let y = 1; y <= high; y++) p.put(x, ground + y, z, LOG); }
    else if (rnd(x, 7, z, 9) < 0.08) p.put(x, ground + 1, z, c('spruce_slab'));                         // a board of the roof that came down
  }
  for (let y = s.y; y <= ground; y++) p.put(s.x, y, s.z, LADDER);
}

// ---------- putting a design into the world ----------
/** The side the door is on: 0 north, 1 east, 2 south, 3 west. South when there is no door. */
export function frontOf(d: Design, kind = 'door'): number {
  let best = 2, near = Infinity;
  for (let i = 0; i < d.cells.length; i++) {
    if (defOf(d.cells[i]).kind !== kind) continue;
    const x = i % d.w, z = Math.floor(i / d.w) % d.l;
    [z, d.w - 1 - x, d.l - 1 - z, x].forEach((far, side) => { if (far < near) { near = far; best = side; } });
  }
  return best;
}
/** Puts a design down with its lowest layer at y. Empty cells above the lowest layer clear the land. */
export function stamp(p: Pen, d: Design, x: number, y: number, z: number): void {
  if (!reaches(p, x, z, x + d.w - 1, z + d.l - 1)) return;
  let i = 0;
  for (let b = 0; b < d.h; b++) for (let e = 0; e < d.l; e++) for (let a = 0; a < d.w; a++) { const cell = d.cells[i++]; if (cell !== AIR || b > 0) p.put(x + a, y + b, z + e, cell); }
}
export const cellNamed = (n: string): number => makeCell(blockId(n));
