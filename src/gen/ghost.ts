// Ghost towns: a village that everybody left long ago. The same plan and the same saved designs as a village (village.ts), but time was at work:
// roofs have fallen in, windows and doors are gone, moss, ivy and cobwebs are everywhere, the fields are weeds and trees stand between the houses.
import { AIR, defOf, DX, DZ, idOf, OPAQUE, textToCell, withProp } from '../world/blocks.ts';
import { rotateDesign, type Design } from '../world/design.ts';
import { chanceAt, noise2, noise3, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import { frontOf, type Pen } from './structures.ts';
import { drawTree, LEAF, LOG, type Wood } from './trees.ts';
import { BENCHES, CHURCH, lift, openSide, plan, SQUARE, type Buildings, type Lot } from './village.ts';

const c = (name: string): number => textToCell(name);
const GRASS = c('grass'), DIRT = c('dirt'), PATH = c('path'), COBBLE = c('cobblestone'), MOSSY = c('mossy_cobblestone'), CRACKED = c('cracked_stone_bricks'), MOSSY_BRICKS = c('mossy_stone_bricks'), BRICKS = c('stone_bricks');
const WEB = c('cobweb'), TALL = c('tall_grass'), FERN = c('fern'), FENCE = c('oak_fence'), WHEAT = c('wheat_crop[age=7]'), CHEST = c('chest[facing=south]'), STONE = c('mossy_stone_bricks_wall'), SLAB = c('cobblestone_slab');
const RUBBLE = [c('cobblestone_slab'), c('oak_slab'), c('mossy_stone_bricks_slab')], IVY = [0, 1, 2, 3].map(q => withProp(c('ivy'), 'wall', q));
type What = 'house' | 'church' | 'well' | 'stall' | 'farm';
/** How far a ghost town reaches from its middle. */
export const GHOST = 45;

/** What time makes of a building. Its lowest layer is the ground; where that is grass now, whatever grows there comes through. Crates, beds and workbenches stay. */
export function decay(whole: Design, seed: number, what: What): Design {
  const { w, h, l } = whole, layer = w * l, cells = whole.cells.slice(), X = (i: number): number => i % w, Z = (i: number): number => Math.floor(i / w) % l, Y = (i: number): number => Math.floor(i / layer);
  const rnd = (i: number, n: number): number => chanceAt(seed + n, X(i), Y(i), Z(i)), column = (i: number, n: number): number => chanceAt(seed + n, X(i), 0, Z(i));
  const round = (i: number): number[] => [X(i) > 0 ? i - 1 : -1, X(i) < w - 1 ? i + 1 : -1, Z(i) > 0 ? i - w : -1, Z(i) < l - 1 ? i + w : -1, Y(i) > 0 ? i - layer : -1, Y(i) < h - 1 ? i + layer : -1].filter(j => j >= 0);
  const fallen = what === 'house' && chanceAt(seed, 1, 0, 1) < 0.45, firm = new Set<number>();                     // nearly half of the houses have lost their roof
  for (let i = 0; i < cells.length; i++) if (defOf(cells[i]).kind === 'bell') {                                        // the bell still hangs, and so does the shortest way from it down to the ground
    const from = new Map<number, number>([[i, -1]]), way = [i]; for (let n = 0; n < way.length; n++) { if (Y(way[n]) === 0) { for (let j = way[n]; j >= 0; j = from.get(j)!) firm.add(j); break; } for (const j of round(way[n])) if (!from.has(j) && ['cube', 'log', 'stairs', 'slab', 'bell', 'wall'].includes(defOf(cells[j]).kind)) { from.set(j, way[n]); way.push(j); } }
  }
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i], { kind, name } = defOf(cell), y = Y(i); if (cell === AIR) continue;
    if (name === 'farmland' || name === 'wet_farmland') cells[i] = GRASS;
    else if (name.endsWith('_crop')) cells[i] = rnd(i, 1) < 0.06 ? WHEAT : rnd(i, 1) < 0.5 ? TALL : rnd(i, 1) < 0.6 ? FERN : AIR;
    else if (y === 0 || firm.has(i)) continue;
    else if (kind === 'torch' || kind === 'lantern') cells[i] = AIR;
    else if (kind === 'pane') { if (rnd(i, 2) < 0.65) cells[i] = AIR; }
    else if (kind === 'door') cells[i] = column(i, 3) < 0.5 ? AIR : withProp(cell, 'open', column(i, 4) < 0.7 ? 1 : 0);
    else if (kind === 'chair' || name.endsWith('_table')) { if (rnd(i, 5) < 0.4) cells[i] = AIR; }
    else if (kind === 'fence' || kind === 'gate') { if (rnd(i, 6) < (what === 'farm' ? 0.4 : 0.12)) cells[i] = AIR; }
    else if (name.endsWith('_cloth')) { if (rnd(i, 7) < 0.6) cells[i] = AIR; }
    else if (['cube', 'log', 'stairs', 'slab', 'wall'].includes(kind) && name !== 'crate' && name !== 'workbench') {
      if (fallen && y > 2.3 + noise2(seed + 8, X(i) / 2.4, Z(i) / 2.4) * 1.7) { cells[i] = AIR; continue; }
      const hard = kind === 'log' ? 0.35 : what === 'well' ? 0.3 : 0; if (noise3(seed + 9, X(i) / 2.6, y / 2.2, Z(i) / 2.6) + rnd(i, 10) * 0.4 > 0.62 + hard - Math.min(y, 6) * 0.03) cells[i] = AIR;
    }
  }
  // Whatever has lost its hold goes too.
  const held = new Uint8Array(cells.length), todo: number[] = []; for (let i = 0; i < layer * (lift(whole) + 1); i++) if (cells[i] !== AIR) { held[i] = 1; todo.push(i); }
  for (let n = 0; n < todo.length; n++) for (const j of round(todo[n])) if (cells[j] !== AIR && !held[j]) { held[j] = 1; todo.push(j); }
  for (let i = 0; i < cells.length; i++) {
    if (!held[i]) { cells[i] = AIR; continue; } const cell = cells[i], y = Y(i), above = y < h - 1 ? cells[i + layer] : AIR;
    if (cell === COBBLE && rnd(i, 11) < 0.6) cells[i] = MOSSY; else if (cell === BRICKS) cells[i] = rnd(i, 11) < 0.3 ? MOSSY_BRICKS : rnd(i, 11) < 0.5 ? CRACKED : BRICKS;
    if (y === 0 && what === 'house' && above === AIR) {
      if (rnd(i, 12) < (fallen ? 0.35 : 0.1)) { cells[i] = GRASS; if (h > 1 && rnd(i, 13) < 0.6) cells[i + layer] = rnd(i, 13) < 0.2 ? FERN : TALL; }
      else if (fallen && rnd(i, 14) < 0.22) { cells[i + layer] = RUBBLE[Math.floor(rnd(i, 15) * RUBBLE.length)]; held[i + layer] = 1; }
    }
    if (y === 0 && what === 'farm' && cells[i] === GRASS && above !== AIR) held[i + layer] = 1;
  }
  for (let i = layer; i < cells.length - layer; i++) if (cells[i] === AIR && OPAQUE[cells[i + layer]] && rnd(i, 16) < 0.2 && round(i).filter(j => Math.abs(j - i) < layer && OPAQUE[cells[j]]).length > 1) cells[i] = WEB;       // corners below a ceiling
  if (what === 'church') {                                                    // what the last ones left behind stands at the far end
    const from = frontOf(whole), far = (i: number): number => [Z(i), w - 1 - X(i), l - 1 - Z(i), X(i)][from], side = (i: number): number => Math.abs((from & 1 ? Z(i) - (l - 1) / 2 : X(i) - (w - 1) / 2)); let best = -1;
    for (let i = layer; i < layer * 2; i++) if (whole.cells[i] === AIR && OPAQUE[cells[i - layer]] && round(i).filter(j => Math.abs(j - i) < layer).length === 4 && (best < 0 || far(i) - side(i) * 0.1 > far(best) - side(best) * 0.1)) best = i;
    if (best >= 0) cells[best] = withProp(CHEST, 'facing', from);
  }
  return { ...whole, cells };
}

const ready = new Map<string, Design>();
export const forgetGhosts = (): void => ready.clear();
function raise(p: Pen, s: Site, what: What, lot: Lot, n: number): void {
  if (!lot.d) return; const d0 = lot.d, turn = (lot.front - (what === 'stall' ? openSide(d0) : frontOf(d0, what === 'farm' ? 'gate' : 'door'))) & 3, key = `${s.seed}|${what}|${n}`;
  let d = ready.get(key); if (!d) { if (ready.size > 400) ready.clear(); ready.set(key, d = decay(rotateDesign(d0, turn), s.seed + n * 131 + what.length * 17, what)); }
  const side = (f: number, q: number): number => what !== 'farm' || !f ? -(q >> 1) : f > 0 ? 5 - q : -4, x0 = s.x + lot.x + side(DX[lot.front], d.w), z0 = s.z + lot.z + side(DZ[lot.front], d.l), y = s.y + (what === 'stall' ? lift(d0) : 0);
  if (x0 + d.w < p.x0 || x0 - 1 > p.x0 + 15 || z0 + d.l < p.z0 || z0 - 1 > p.z0 + 15) return;
  const at = (a: number, u: number, e: number): number => a < 0 || a >= d.w || e < 0 || e >= d.l || u < 0 || u >= d.h ? AIR : d.cells[a + e * d.w + u * d.w * d.l];
  for (let e = -1; e <= d.l; e++) for (let a = -1; a <= d.w; a++) {
    const x = x0 + a, z = z0 + e; if (x < p.x0 || x > p.x0 + 15 || z < p.z0 || z > p.z0 + 15) continue;
    if (a >= 0 && a < d.w && e >= 0 && e < d.l) for (let u = 0; u < d.h; u++) {
      const cell = at(a, u, e); if (!u && (cell === AIR || cell === GRASS)) continue;                              // the ground itself: sand in the desert, snow in the north
      const weed = cell === TALL || cell === FERN || cell === WHEAT; p.put(x, y + u, z, weed && idOf(p.get(x, y + u - 1, z)) !== idOf(GRASS) ? AIR : cell);
    }
    else if (what === 'house' || what === 'church') for (let k = 0; k < 4; k++) {                                  // ivy, from the ground up
      if (noise2(s.seed + 8, x / 4 + k * 9, z / 4) + chanceAt(s.seed + 9, x, k, z) * 0.5 < 0.3) continue;
      const tall = 2 + Math.floor(chanceAt(s.seed + 10, x, k, z) * 4); for (let u = 1; u <= tall && OPAQUE[at(a + DX[k], u, e + DZ[k])]; u++) { const was = p.get(x, y + u, z); if (was !== AIR && was !== TALL && was !== FERN) break; p.put(x, y + u, z, IVY[k]); }
    }
  }
}
/** wood: what grows here, null in the desert. */
export function drawGhost(p: Pen, s: Site, b: Buildings, wood: Wood | null): void {
  if (s.x + GHOST < p.x0 || s.x - GHOST > p.x0 + 15 || s.z + GHOST < p.z0 || s.z - GHOST > p.z0 + 15) return;
  const v = plan(s, b), y = s.y, rnd = (x: number, z: number, n = 0): number => chanceAt(s.seed + n, x, 0, z), free = (cell: number): boolean => cell === AIR || defOf(cell).kind === 'plant';
  const put = (a: number, u: number, d: number, cell: number): void => { if (free(p.get(s.x + a, y + u, s.z + d))) p.put(s.x + a, y + u, s.z + d, cell); };
  for (let x = Math.max(p.x0, s.x - 32); x <= Math.min(p.x0 + 15, s.x + 32); x++) for (let z = Math.max(p.z0, s.z - 32); z <= Math.min(p.z0 + 15, s.z + 32); z++) {
    const a = Math.abs(x - s.x), q = Math.abs(z - s.z), square = a <= SQUARE && q <= SQUARE; if (v.church && z - s.z <= CHURCH) continue;
    const road = square || a <= 1 || q <= 1, old = noise2(s.seed + 3, x / 5, z / 5) * 0.5 + 0.5;
    if (road && rnd(x, z) < (square ? 0.95 : 0.85) - old * 0.75) { p.put(x, y, z, square && (a === SQUARE || q === SQUARE || rnd(x, z, 1) < 0.2) ? rnd(x, z, 2) < 0.6 ? MOSSY : COBBLE : PATH); if (p.get(x, y + 1, z) !== AIR) p.put(x, y + 1, z, AIR); }
    else if (idOf(p.get(x, y, z)) === idOf(GRASS) && p.get(x, y + 1, z) === AIR && rnd(x, z, 4) < 0.34) p.put(x, y + 1, z, rnd(x, z, 5) < 0.25 ? FERN : TALL);
  }
  for (const a of [-SQUARE, SQUARE]) for (const d of [-SQUARE, SQUARE]) for (let u = 1; u <= 1 + Math.floor(rnd(s.x + a, s.z + d, 6) * 3); u++) put(a, u, d, FENCE);          // what is left of the lamp posts
  if (v.church) raise(p, s, 'church', v.church, 0);
  raise(p, s, 'well', v.well, 1);
  v.stalls.forEach((l, i) => raise(p, s, 'stall', l, 2 + i)); v.houses.forEach((l, i) => raise(p, s, 'house', l, 10 + i)); v.farms.forEach((l, i) => raise(p, s, 'farm', l, 30 + i));
  for (const [a, d, back] of BENCHES) for (const q of [-1, 0, 1]) if (rnd(a * 3 + q, d, 7) < 0.6) put(a + (DX[back] ? 0 : q), 1, d + (DX[back] ? q : 0), c(`oak_stairs[facing=${['north', 'east', 'south', 'west'][back]}]`));
  if (v.church) for (let a = 6; a <= 12; a += 3) for (let d = -34; d <= -28; d += 3) if (rnd(a, d, 8) < 0.8) { put(a, 1, d, rnd(a, d, 9) < 0.7 ? STONE : MOSSY); put(a, 1, d + 1, SLAB); }          // old gravestones beside the church
  if (wood) for (const [i, [a, d]] of [[-20, -16], [20, -16], [-20, 16], [20, 16], [-32, -5], [32, 5]].entries()) {
    if (rnd(i, 1, 10) > 0.75) continue; const r = new Rng(s.seed + 40 + i), x = s.x + a + r.range(-1, 1), z = s.z + d + r.range(-1, 1);
    drawTree(wood, 0.35, r, s.seed + i, x, y, z, (e, u, f) => { const w = p.get(e, u, f); if (w === TALL || w === FERN || w === AIR) p.put(e, u, f, LEAF[wood]); }, (e, u, f) => { if (u <= y || free(p.get(e, u, f)) || p.get(e, u, f) === LEAF[wood]) p.put(e, u, f, u <= y ? DIRT : LOG[wood]); });
  }
}
