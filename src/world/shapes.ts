// The boxes a cell is made of, in 1/16 of a block: used for drawing, for aiming and for bumping into things.
import { defOf, OPAQUE, prop, type Kind } from './blocks.ts';

export type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
/** The cell at an offset from the one being looked at. */
export type Near = (dx: number, dy: number, dz: number) => number;

const FULL: readonly Box[] = [[0, 0, 0, 16, 16, 16]], NONE: readonly Box[] = [];
/** Turn a box clockwise (seen from above) by q quarter turns. */
function turn(b: Box, q: number): Box {
  let [x0, y0, z0, x1, y1, z1] = b;
  for (let i = 0; i < (q & 3); i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1];
  return [x0, y0, z0, x1, y1, z1];
}
const turns = (bs: readonly Box[]): (readonly Box[])[] => [0, 1, 2, 3].map(q => bs.map(b => turn(b, q)));
const flipY = (b: Box): Box => [b[0], 16 - b[4], b[2], b[3], 16 - b[1], b[5]];

const SLABS: readonly (readonly Box[])[] = [[[0, 0, 0, 16, 8, 16]], [[0, 8, 0, 16, 16, 16]], FULL, FULL];

// Stairs climbing north. Corner pieces form by themselves next to stairs that face sideways.
// Index: half * 20 + form * 4 + facing; forms: straight, outer left, outer right, inner left, inner right.
const STAIRS: (readonly Box[])[] = [];
{
  const base: Box = [0, 0, 0, 16, 8, 16], back: Box = [0, 8, 0, 16, 16, 8];
  const forms: Box[][] = [[base, back], [base, [0, 8, 0, 8, 16, 8]], [base, [8, 8, 0, 16, 16, 8]],
    [base, back, [0, 8, 8, 8, 16, 16]], [base, back, [8, 8, 8, 16, 16, 16]]];
  for (const half of [0, 1]) for (const f of forms) STAIRS.push(...turns(half ? f.map(flipY) : f));
}
function stairForm(cell: number, near: Near): number {
  const f = prop(cell, 'facing'), half = prop(cell, 'half');
  const at = (d: number): number => near([0, 1, 0, -1][d & 3], 0, [-1, 0, 1, 0][d & 3]);
  const isStair = (c: number): boolean => defOf(c).kind === 'stairs' && prop(c, 'half') === half;
  const same = (c: number): boolean => isStair(c) && prop(c, 'facing') === f;
  const front = at(f), behind = at(f + 2);
  if (isStair(front)) {
    const g = prop(front, 'facing');
    if ((g ^ f) & 1 && !same(at(g + 2))) return g === ((f + 3) & 3) ? 1 : 2;
  }
  if (isStair(behind)) {
    const g = prop(behind, 'facing');
    if ((g ^ f) & 1 && !same(at(g))) return g === ((f + 3) & 3) ? 3 : 4;
  }
  return 0;
}

const DOOR_CLOSED = turns([[0, 0, 13, 16, 16, 16]]);
const DOOR_OPEN = [turns([[0, 0, 0, 3, 16, 16]]), turns([[13, 0, 0, 16, 16, 16]])];        // hinge left, right
const GATE_CLOSED = turns([[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]]);
const GATE_OPEN = turns([[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [0, 6, 1, 2, 9, 7], [0, 12, 1, 2, 15, 7], [14, 6, 1, 16, 9, 7], [14, 12, 1, 16, 15, 7]]);
const TORCH: (readonly Box[])[] = [[[7, 0, 7, 9, 10, 9]], ...turns([[7, 3, 0, 9, 13, 2]])];
const LADDER = turns([[0, 0, 0, 16, 16, 1]]);

/** Middle post plus arms to the sides in the mask (bit 0 = north, 1 = east, 2 = south, 3 = west). */
function connected(post: Box, arms: readonly Box[]): (readonly Box[])[] {
  return Array.from({ length: 16 }, (_, m) => [post, ...[0, 1, 2, 3].filter(q => m >> q & 1).flatMap(q => arms.map(a => turn(a, q)))]);
}
const FENCE = connected([6, 0, 6, 10, 16, 10], [[7, 6, 0, 9, 9, 6], [7, 12, 0, 9, 15, 6]]);
const FENCE_WALL = connected([6, 0, 6, 10, 24, 10], [[6, 0, 0, 10, 24, 6]]);               // too high to jump over
const PANE = connected([7, 0, 7, 9, 16, 9], [[7, 0, 0, 9, 16, 7]]);
function mask(kind: Kind, near: Near): number {
  let m = 0;
  for (let q = 0; q < 4; q++) {
    const c = near([0, 1, 0, -1][q], 0, [-1, 0, 1, 0][q]), d = defOf(c);
    const joins = OPAQUE[c] || d.kind === kind || (kind === 'fence' ? d.kind === 'gate' && ((prop(c, 'facing') ^ q) & 1) : d.name === 'glass');
    if (joins) m |= 1 << q;
  }
  return m || (kind === 'pane' ? 15 : 0);                                   // a pane on its own: a cross, or you'd hardly see it
}

const RAIL: readonly Box[] = [[0, 0, 0, 16, 1, 16]], GRAVE: readonly Box[] = [[2, 0, 2, 14, 2, 14], [3, 2, 6, 13, 13, 9], [5, 13, 6, 11, 15, 9]];
const BED: readonly Box[] = [[0, 0, 0, 16, 9, 16]];
const PLANT: readonly Box[] = [[2, 0, 2, 14, 13, 14]], CACTUS: readonly Box[] = [[1, 0, 1, 15, 16, 15]];
/** How high a liquid stands, by level: a spring, then lower and lower. */
export const LIQUID_HIGH = [14, 12, 11, 9, 8, 6, 4, 3, 14];
const LIQUIDS: readonly (readonly Box[])[] = LIQUID_HIGH.map(h => [[0, 0, 0, 16, h, 16]]);
const MOSS: readonly (readonly Box[])[] = [[[0, 0, 0, 16, 1, 16]], [[0, 15, 0, 16, 16, 16]], ...LADDER];

/** What is drawn, and what you can aim at. */
export function boxesOf(cell: number, near: Near): readonly Box[] {
  if (cell === 0) return NONE;
  const d = defOf(cell);
  switch (d.kind) {
    case 'cube': case 'log': case 'furnace': return FULL;
    case 'slab': return SLABS[prop(cell, 'part')];
    case 'stairs': return STAIRS[prop(cell, 'half') * 20 + stairForm(cell, near) * 4 + prop(cell, 'facing')];
    case 'fence': return FENCE[mask('fence', near)];
    case 'pane': return PANE[mask('pane', near)];
    case 'gate': return (prop(cell, 'open') ? GATE_OPEN : GATE_CLOSED)[prop(cell, 'facing')];
    case 'door': return (prop(cell, 'open') ? DOOR_OPEN[prop(cell, 'hinge')] : DOOR_CLOSED)[prop(cell, 'facing')];
    case 'torch': return TORCH[Math.min(4, prop(cell, 'wall'))];
    case 'ladder': return LADDER[prop(cell, 'wall')];
    case 'plant': return PLANT;                                              // to aim at; drawn as a cross (mesher)
    case 'cactus': return CACTUS;
    case 'bed': return BED;
    case 'rail': return RAIL;
    case 'grave': return GRAVE;
    case 'moss': return MOSS[prop(cell, 'on')];
    case 'liquid': { const a = defOf(near(0, 1, 0)); return a.id === d.id || a.name === 'ice' ? FULL : LIQUIDS[prop(cell, 'level')]; }      // water reaches up to the ice on it
  }
}
/** What stops the player. */
export function solidBoxesOf(cell: number, near: Near): readonly Box[] {
  if (cell === 0) return NONE;
  switch (defOf(cell).kind) {
    case 'liquid': case 'torch': case 'ladder': case 'plant': case 'rail': case 'moss': return NONE;
    case 'fence': return FENCE_WALL[mask('fence', near)];
    case 'gate': return prop(cell, 'open') ? NONE : [turn([0, 0, 6, 16, 24, 10], prop(cell, 'facing'))];
    default: return boxesOf(cell, near);
  }
}
