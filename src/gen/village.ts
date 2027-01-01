// A village: a square with a well, market stalls and benches, two crossing roads with houses, and its people.
// Houses, wells and stalls come from saved designs; there is a simple well and stall for when nobody designed one.
import { tradeOf, type Trade } from '../sim/trade.ts';
import { AIR, DX, DZ, textToCell } from '../world/blocks.ts';
import { rotateDesign, type Design } from '../world/design.ts';
import { chanceAt, hash, Rng } from './noise.ts';
import type { Site } from './sites.ts';
import { frontOf, stamp, type Pen } from './structures.ts';

const c = (name: string): number => textToCell(name);
const FENCE = c('oak_fence'), PATH = c('path'), TORCH = c('torch'), COBBLE = c('cobblestone'), WATER = c('water'), BRICKS = c('stone_bricks');
const ROOF = c('spruce_planks'), EDGE = c('spruce_slab'), COUNTER = c('oak_slab[part=top]'), CRATE = c('crate');
/** The roof tells from afar what is sold there. */
const CLOTHS: Record<Trade, number> = { smith: c('red_cloth'), farmer: c('yellow_cloth'), hunter: c('green_cloth'), builder: c('blue_cloth') }, WHITE = c('white_cloth');

/** Half the width of the square. */
export const SQUARE = 7;
/** Houses along the roads: where, and which side their door is on. */
const PLOTS = [[-26, -8, 2], [-14, -8, 2], [14, -8, 2], [26, -8, 2], [-26, 8, 0], [-14, 8, 0], [14, 8, 0], [26, 8, 0], [-8, -21, 1], [8, -21, 3], [-8, 21, 1], [8, 21, 3]];
const STALLS = [[-5, -5, 2], [5, -5, 2], [-5, 5, 0], [5, 5, 0]];
export const BENCHES = [[0, -6, 0], [6, 0, 1], [-6, 0, 3]];

/** The church stands at the end of the north road and looks down it to the well. This is its front row; from here it goes north. */
export const CHURCH = -27;

/** The kinds of saved designs a village is built from. */
const VILLAGE_SITES = ['house', 'church', 'well', 'stall'];
/** The saved designs that villages are built from, by name (the owner, 2026-12-28). Everything else in designs/ stays out of the world. */
export const VILLAGE_DESIGNS = ['long-house', 'square-house', 'churchwithbell', 'well'];
/** The owner's market stalls, each named after its trade (2026-12-30). */
export const TRADE_STALLS: Trade[] = ['smith', 'farmer', 'hunter', 'builder'];
/** 'stall' would do for every trade without its own ('stall-smith' works too). Without any the code builds simple ones. */
export const STALL_DESIGNS = ['stall', ...TRADE_STALLS, ...TRADE_STALLS.map(t => `stall-${t}`)];
/** The owner's fields (2026-12-30), for the plots where no house stands. In the designer they are "something else". */
export const FARM_DESIGNS = ['wheatfarm', 'carrotfarm', 'potatofarm'];
export const inVillages = (name: string, site: string): boolean => FARM_DESIGNS.includes(name) ? site === 'other' : site === 'stall' ? STALL_DESIGNS.includes(name) : VILLAGE_DESIGNS.includes(name) && VILLAGE_SITES.includes(site);
export interface Buildings { house: Design[]; church: Design[]; well: Design[]; stall: Design[]; farm: Design[]; pyramid: Design[]; ship: Design[]; treasure: Design[]; tomb: Design[]; castle: Design[] }
export const noBuildings = (): Buildings => ({ house: [], church: [], well: [], stall: [], farm: [], pyramid: [], ship: [], treasure: [], tomb: [], castle: [] });
/** The design named after a trade is for that trade only; the one called 'stall' is for all the others. */
function ownStall(l: Design[], of: Trade, q: { d: Design | null; pick: number }): { d: Design | null; pick: number } {
  const own = l.findIndex(d => d.name === of || d.name === `stall-${of}`), any = l.filter(d => d.name === 'stall'); if (own >= 0) return { d: l[own], pick: own };
  const d = any[q.pick % Math.max(1, any.length)] ?? null; return { d, pick: d ? l.indexOf(d) : 0 };
}
export interface Lot { d: Design | null; pick: number; x: number; z: number; front: number }
interface Plan { houses: Lot[]; farms: Lot[]; stalls: Lot[]; well: Lot; church: Lot | null }
/** Where everything stands; a ghost town was built the same way (ghost.ts). */
export function plan(s: Site, b: Buildings): Plan {
  const r = new Rng(s.seed), houses: Lot[] = [], farms: Lot[] = [], stalls: Lot[] = [];
  const choose = (l: Design[]): { d: Design | null; pick: number } => { const pick = r.int(Math.max(1, l.length)); return { d: l[pick] ?? null, pick }; };
  for (const [x, z, front] of PLOTS) { const luck = r.next(), q = choose(b.house); if (luck <= 0.8) houses.push({ ...q, x, z, front }); else farms.push({ d: null, pick: 0, x, z, front }); }
  // Every village has a field (the owner, 1 January 2027): one in fourteen had a house on every plot, so one of them gives way. Its own dice: nothing else moves.
  if (!farms.length && b.farm.length) { const [l] = houses.splice(new Rng(hash(s.seed, 80)).int(houses.length), 1); farms.push({ ...l, d: null, pick: 0 }); }
  const first = new Rng(hash(s.seed, 79)).int(Math.max(1, b.farm.length)); farms.forEach((l, i) => { l.pick = (first + i) % Math.max(1, b.farm.length); l.d = b.farm[l.pick] ?? null; });      // its own dice: farms move nothing else; one crop after the other
  for (const [x, z, front] of STALLS) { const luck = r.next(), q = choose(b.stall); if (luck <= 0.75 || stalls.length < 1) stalls.push({ ...q, ...ownStall(b.stall, tradeOf(s.seed, stalls.length), q), x, z, front }); }
  const well = { ...choose(b.well), x: 0, z: 0, front: 2 };
  if (!b.church.length) return { houses, farms, stalls, well, church: null };
  const pick = new Rng(hash(s.seed, 78)).int(b.church.length), d = b.church[pick], deep = (2 - frontOf(d)) & 1 ? d.w : d.l;     // its own dice: a church moves nothing else
  return { houses, farms, stalls, well, church: { d, pick, x: 0, z: CHURCH + 1 - deep + (deep >> 1), front: 2 } };
}

/** Where a new player begins: on the road south of the square. */
export const startX = (s: Site, n: number): number => s.x + [0, 1, -1, 2, -2][Math.abs(n) % 5];
export const START_Z = 10;

const turned = new Map<string, Design>();
export const forgetTurned = (): void => turned.clear();
/** A stall is open towards the square: there you see its trader, and nothing is in the way of a click. */
export function openSide(d: Design): number {
  const a = d.w >> 1, b = d.l >> 1, free = (x: number, z: number): boolean => [0, 1].every(y => d.h > y && d.cells[x + z * d.w + y * d.w * d.l] === AIR);
  const l = [[a, 0], [d.w - 1, b], [a, d.l - 1], [0, b]].map(([x, z]) => free(x, z)); return l[2] || !l.includes(true) ? 2 : l.indexOf(true);
}
/** With nothing in the middle of its lowest layer a stall has no floor of its own: then it stands on the ground, not in it. */
export const lift = (d: Design): number => d.cells[(d.w >> 1) + (d.l >> 1) * d.w] === AIR ? 1 : 0;
function build(p: Pen, s: Site, kind: string, l: Lot, away: number): void {
  const turn = (l.front - (kind === 'stall' ? openSide(l.d!) : frontOf(l.d!, kind === 'farm' ? 'gate' : 'door'))) & 3, key = `${kind}|${l.pick}|${turn}`;
  let d = turned.get(key); if (!d) turned.set(key, d = rotateDesign(l.d!, turn));
  const side = (f: number, n: number): number => kind !== 'farm' || !f ? -(n >> 1) : f > 0 ? 5 - n : -4;      // a farm is smaller than a house: it stands at the front of the plot
  stamp(p, d, s.x + l.x + side(DX[l.front], d.w), s.y + away, s.z + l.z + side(DZ[l.front], d.l));
}
export function drawVillage(p: Pen, s: Site, b: Buildings): void {
  if (s.x + 33 < p.x0 || s.x - 33 > p.x0 + 15 || s.z + 33 < p.z0 || s.z - 40 > p.z0 + 15) return;
  const v = plan(s, b), y = s.y, rnd = (x: number, z: number): number => chanceAt(s.seed, x, 0, z), put = (a: number, u: number, d: number, cell: number): void => p.put(s.x + a, y + u, s.z + d, cell);
  for (let x = Math.max(p.x0, s.x - 32); x <= Math.min(p.x0 + 15, s.x + 32); x++) for (let z = Math.max(p.z0, s.z - 32); z <= Math.min(p.z0 + 15, s.z + 32); z++) {
    const a = Math.abs(x - s.x), q = Math.abs(z - s.z), square = a <= SQUARE && q <= SQUARE;
    if (v.church && z - s.z <= CHURCH) continue;
    if (!square && !((a <= 1 || q <= 1) && rnd(x, z) < 1.4 - Math.max(a, q) / 40)) continue;
    p.put(x, y, z, square && (a === SQUARE || q === SQUARE || rnd(x, z) < 0.14) ? COBBLE : PATH); if (p.get(x, y + 1, z) !== AIR) p.put(x, y + 1, z, AIR);
  }
  for (const a of [-SQUARE, SQUARE]) for (const d of [-SQUARE, SQUARE]) { put(a, 1, d, FENCE); put(a, 2, d, FENCE); put(a, 3, d, TORCH); }
  if (v.church) build(p, s, 'church', v.church, 0);
  if (v.well.d) build(p, s, 'well', v.well, 0);
  else {
    for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) {
      const mid = !a && !d; for (let u = -4; u <= 0; u++) put(a, u, d, mid && u > -4 ? WATER : BRICKS);
      if (!mid) put(a, 1, d, a && d ? COBBLE : c('cobblestone_slab')); if (a && d) { put(a, 2, d, FENCE); put(a, 3, d, FENCE); }
      put(a, 4, d, a && d ? EDGE : ROOF);
    }
  }
  for (const [i, l] of v.stalls.entries()) {
    if (l.d) { build(p, s, 'stall', l, lift(l.d)); continue; }
    const f = DZ[l.front], colour = CLOTHS[tradeOf(s.seed, i)];
    for (const a of [-1, 1]) for (const d of [-1, 1]) { put(l.x + a, 1, l.z + d, FENCE); put(l.x + a, 2, l.z + d, FENCE); }
    for (let a = -1; a <= 1; a++) { for (let d = -1; d <= 1; d++) put(l.x + a, 3, l.z + d, a ? colour : WHITE); if (!a) put(l.x, 1, l.z + f, COUNTER); }
    put(l.x - 1, 1, l.z, CRATE);
  }
  for (const [a, d, back] of BENCHES) for (const q of [-1, 0, 1]) put(a + (DX[back] ? 0 : q), 1, d + (DX[back] ? q : 0), c(`oak_stairs[facing=${['north', 'east', 'south', 'west'][back]}]`));
  for (const l of [...v.houses, ...v.farms]) {
    if (!l.d) continue;
    for (let k = 5; k <= 7; k++) for (const w of [0, 1]) for (const [u, cell] of [[0, PATH], [1, AIR]]) put(l.x + DX[l.front] * k + (DX[l.front] ? 0 : w), u, l.z + DZ[l.front] * k + (DZ[l.front] ? 0 : w), cell);      // no grass or flower on it
    build(p, s, v.farms.includes(l) ? 'farm' : 'house', l, 0);
  }
}

/** The people of a village. They stand or sit where they are, and turn their heads towards you. */
export interface Villager { /** The seed of their village, and their number in it. */ home: number; n: number; name: string; x: number; y: number; z: number; yaw: number; sitting: boolean; /** Has a stall, and what is sold there. */ trader: boolean; trade: Trade | null; seed: number; /** The height of the place they stand at; y is lower when somebody dug the ground away. */ base: number; /** Where they belong: x, z and base differ from it only while they run from a fire. */ at: readonly [x: number, base: number, z: number, yaw: number] }
const NAMES = ['Alice', 'Arthur', 'Clara', 'Edith', 'Emma', 'Frank', 'George', 'Grace', 'Harry', 'Henry', 'Jack', 'Jane', 'Lucy', 'Martha', 'Molly', 'Oliver', 'Peter', 'Rose', 'Ruth', 'Sam', 'Simon', 'Thomas', 'Violet', 'William'];
export function villagersOf(s: Site, b: Buildings): Villager[] {
  const v = plan(s, b), r = new Rng(hash(s.seed, 77)), out: Villager[] = [], first = r.int(NAMES.length);
  const add = (a: number, up: number, d: number, way: number, sitting = false, trade: Trade | null = null): void => { out.push({ home: s.seed, n: out.length, name: NAMES[(first + out.length * 5) % NAMES.length], x: s.x + a + 0.5, y: s.y + 1 + up, z: s.z + d + 0.5, yaw: way * Math.PI / 2, sitting, trader: trade !== null, trade, seed: hash(s.seed, out.length, 3), base: s.y + 1 + up, at: [s.x + a + 0.5, s.y + 1 + up, s.z + d + 0.5, way * Math.PI / 2] }); };
  v.stalls.forEach((l, k) => add(l.x, 0, l.z, l.front, false, tradeOf(s.seed, k)));
  for (const [a, d, back] of BENCHES) if (r.chance(0.75)) { const q = r.int(3) - 1; add(a + (DX[back] ? 0 : q), 0, d + (DX[back] ? q : 0), (back + 2) & 3, true); }
  for (const l of v.houses) if (l.d && r.chance(0.55)) add(l.x + DX[l.front] * 6 + (DX[l.front] ? 0 : 1), 0, l.z + DZ[l.front] * 6 + (DZ[l.front] ? 0 : 1), l.front);
  add(-2, 0, 2, 1);
  return out;
}
