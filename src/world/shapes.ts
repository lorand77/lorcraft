// The boxes a cell is made of, in 1/16 of a block: used for drawing, for aiming and for bumping into things.
import { blockId, climbOf, defOf, DX, DZ, idOf, isCrop, OPAQUE, prop, type Kind } from './blocks.ts';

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
const PANE = connected([7, 0, 7, 9, 16, 9], [[7, 0, 0, 9, 16, 7]]).map((b, m): readonly Box[] => m === 5 ? [[7, 0, 0, 9, 16, 16]] : m === 10 ? [[0, 0, 7, 16, 16, 9]] : b);
// A low wall: thick posts at ends and corners, a straight run is smooth.
const WALL = connected([4, 0, 4, 12, 16, 12], [[5, 0, 0, 11, 14, 4]]).map((b, m): readonly Box[] => m === 5 ? [[5, 0, 0, 11, 14, 16]] : m === 10 ? [[0, 0, 5, 16, 14, 11]] : b);
const WALL_SOLID = connected([4, 0, 4, 12, 24, 12], [[5, 0, 0, 11, 24, 4]]).map((b, m): readonly Box[] => m === 5 ? [[5, 0, 0, 11, 24, 16]] : m === 10 ? [[0, 0, 5, 16, 24, 11]] : b);
function mask(kind: Kind, near: Near): number {
  let m = 0;
  for (let q = 0; q < 4; q++) {
    const c = near([0, 1, 0, -1][q], 0, [-1, 0, 1, 0][q]), d = defOf(c);
    const joins = OPAQUE[c] || d.kind === kind || (kind !== 'pane' ? d.kind === 'gate' && ((prop(c, 'facing') ^ q) & 1) : d.name.endsWith('glass'));
    if (joins) m |= 1 << q;
  }
  return m || (kind === 'pane' ? 15 : 0);                                   // a pane on its own: a cross, or you'd hardly see it
}

/** To aim at: two steps up to the north, east, south and west. */
const SLOPES: readonly (readonly Box[])[] = [[[0, 0, 8, 16, 7, 16], [0, 0, 0, 16, 14, 8]], [[0, 0, 0, 8, 7, 16], [8, 0, 0, 16, 14, 16]], [[0, 0, 0, 16, 7, 8], [0, 0, 8, 16, 14, 16]], [[8, 0, 0, 16, 7, 16], [0, 0, 0, 8, 14, 16]]];
const RAIL: readonly Box[] = [[0, 0, 0, 16, 1, 16]], LILY: readonly Box[] = [[1, 0, 1, 15, 1, 15]], GRAVE: readonly Box[] = [[2, 0, 2, 14, 2, 14], [3, 2, 6, 13, 13, 9], [5, 13, 6, 11, 15, 9]];
/** Crops, by age: over young ones you reach the row behind. */
const CROP = [2, 4, 6, 8, 10, 11, 12, 13].map((h): readonly Box[] => [[1, 0, 1, 15, h, 15]]);
const CARPET: readonly Box[] = [[0, 0, 0, 16, 1, 16]], POT: readonly Box[] = [[4, 0, 4, 12, 6, 12]], POT_DRAWN: readonly Box[] = [[4, 4, 4, 12, 6, 12], [5, 0, 5, 11, 4, 11]];
/** A chain along y, x or z: something to aim at, and its links, one each way round. */
const along = (bs: readonly Box[]): (readonly Box[])[] => [bs, bs.map((b): Box => [b[1], b[0], b[2], b[4], b[3], b[5]]), bs.map((b): Box => [b[0], b[2], b[1], b[3], b[5], b[4]])];
const CHAIN = along([[6, 0, 6, 10, 16, 10]]), LINKS = along([[6, 0, 7, 7, 8, 9], [9, 0, 7, 10, 8, 9], [7, 0, 7, 9, 1, 9], [7, 7, 7, 9, 8, 9], [7, 8, 6, 9, 16, 7], [7, 8, 9, 9, 16, 10], [7, 8, 7, 9, 9, 9], [7, 15, 7, 9, 16, 9]]);
/** A round stone in slices, from y0 to y1: twelve sixteenths wide (the shaft) or fourteen (the rings of foot and head). */
const slices = (halves: readonly (readonly [number, number, number])[], y0: number, y1: number): Box[] => halves.map(([z0, z1, h]) => [8 - h, y0, 8 + z0, 8 + h, y1, 8 + z1]);
const both = (l: readonly (readonly [number, number, number])[]): [number, number, number][] => l.flatMap(([z0, z1, h]): [number, number, number][] => z0 < 0 ? [[z0, z1, h]] : [[z0, z1, h], [-z1, -z0, h]]);
const SHAFT = both([[-2, 2, 6], [2, 4, 5], [4, 5, 4], [5, 6, 2]]), RING = both([[-2, 2, 7], [2, 4, 6], [4, 5, 5], [5, 6, 4], [6, 7, 2]]);
/** A column by what goes on along it: 1 below, 2 above. Where it ends it has a foot or a head: a square slab and a ring. What is drawn, and what you aim at. */
const COLUMN = [0, 1, 2, 3].map(m => along([...slices(SHAFT, m & 1 ? 0 : 5, m & 2 ? 16 : 11), ...(m & 1 ? [] : [[0, 0, 0, 16, 3, 16] as Box, ...slices(RING, 3, 5)]), ...(m & 2 ? [] : [[0, 13, 0, 16, 16, 16] as Box, ...slices(RING, 11, 13)])]));
const COLUMN_AIM = [0, 1, 2, 3].map(m => along([[2, 0, 2, 14, 16, 14], ...(m & 1 ? [] : [[0, 0, 0, 16, 3, 16], [1, 3, 1, 15, 5, 15]] as Box[]), ...(m & 2 ? [] : [[0, 13, 0, 16, 16, 16], [1, 11, 1, 15, 13, 15]] as Box[])]));
const COLUMN_SOLID = along([[1, 0, 1, 15, 16, 15]]);
function columns(cell: number, near: Near): number { const a = prop(cell, 'axis'), x = a === 1 ? 1 : 0, y = a === 0 ? 1 : 0, z = a === 2 ? 1 : 0; return (near(-x, -y, -z) === cell ? 1 : 0) | (near(x, y, z) === cell ? 2 : 0); }
const BED: readonly Box[] = [[0, 0, 0, 16, 9, 16]];
/** A chest with its lock to the north: the box, a lid in three steps, the lock. */
const CHEST = turns([[1, 0, 1, 15, 9, 15], [1, 9, 1, 15, 12, 15], [1, 12, 2, 15, 13, 14], [1, 13, 4, 15, 14, 12], [7, 7, 0, 9, 11, 1]]);
/** The halves of a double chest: the one with the other on its left (seen from the front), then the one with it on its right. The lock is where they meet. */
const HALVES = [turns([[1, 0, 1, 16, 9, 15], [1, 9, 1, 16, 12, 15], [1, 12, 2, 16, 13, 14], [1, 13, 4, 16, 14, 12], [14, 7, 0, 16, 11, 1]]), turns([[0, 0, 1, 15, 9, 15], [0, 9, 1, 15, 12, 15], [0, 12, 2, 15, 13, 14], [0, 13, 4, 15, 14, 12], [0, 7, 0, 2, 11, 1]])];
const JOINS = blockId('chest');
/** On which compass side of this chest its other half really stands. null: it is a single one (also when the other half was blown up). */
export function halfOf(cell: number, near: Near): number | null {
  const j = idOf(cell) === JOINS ? prop(cell, 'joins') : 0; if (!j) return null;
  const f = prop(cell, 'facing'), q = f + (j === 1 ? 1 : 3) & 3, o = near(DX[q], 0, DZ[q]); return idOf(o) === JOINS && prop(o, 'facing') === f && prop(o, 'joins') === 3 - j ? q : null;
}
/** Foot and head of a sarcophagus: the box, the slab on it, and the figure that lies on that. */
const SARCOPHAGUS = [turns([[1, 0, 0, 15, 11, 15], [0, 11, 0, 16, 14, 16], [4, 14, 0, 12, 16, 13]]), turns([[1, 0, 1, 15, 11, 16], [0, 11, 0, 16, 14, 16], [4, 14, 2, 12, 16, 16]])];
const PLANT: readonly Box[] = [[2, 0, 2, 14, 13, 14]], CACTUS: readonly Box[] = [[1, 0, 1, 15, 16, 15]];
// Rim, body and crown of the bell, clapper, hanger, then the frame it stands in. The clapper leans to the side it rang last.
const BELL = [0, 1].flatMap(swung => [0, 1].map(hang => { const c = swung ? 9 : 5; return turns([[4, 3, 4, 12, 5, 12], [5, 5, 5, 11, 10, 11], [6, 10, 6, 10, 12, 10], [7, 2, c, 9, 4, c + 2], [7, 12, 7, 9, hang ? 16 : 13, 9],
  ...(hang ? [] : [[1, 0, 6, 3, 15, 10], [13, 0, 6, 15, 15, 10], [3, 13, 7, 13, 15, 9]] as Box[])]); }));
const LANTERN = [14, 16].map((top): readonly Box[] => [[5, 2, 5, 11, 9, 11], [4, 0, 4, 12, 2, 12], [4, 9, 4, 12, 11, 12], [6, 11, 6, 10, 13, 10], [7, 13, 7, 9, top, 9]]);
const SIGN = [turns([[1, 6, 14, 15, 15, 16]]), turns([[1, 6, 7, 15, 15, 9], [7, 0, 7, 9, 6, 9]])];
const TRAP_CLOSED: readonly (readonly Box[])[] = [[[0, 0, 0, 16, 3, 16]], [[0, 13, 0, 16, 16, 16]]], TRAP_OPEN = turns([[0, 0, 0, 16, 16, 3]]);
const CHAIR = turns([[3, 7, 3, 13, 9, 13], [3, 0, 3, 5, 7, 5], [11, 0, 3, 13, 7, 5], [3, 0, 11, 5, 7, 13], [11, 0, 11, 13, 7, 13], [3, 9, 11, 5, 16, 13], [11, 9, 11, 13, 16, 13], [5, 13, 11, 11, 15, 13], [5, 10, 11, 11, 12, 13]]);
/** Tables beside each other grow together: a leg only at corners where neither side goes on. */
const TABLE = Array.from({ length: 16 }, (_, m): readonly Box[] => [[0, 13, 0, 16, 16, 16], ...[0, 1, 2, 3].filter(q => !(m >> q & 1) && !(m >> ((q + 1) & 3) & 1)).map(q => turn([12, 0, 1, 15, 13, 4], q))]);
function tables(near: Near): number { let m = 0; for (let q = 0; q < 4; q++) if (defOf(near([0, 1, 0, -1][q], 0, [-1, 0, 1, 0][q])).kind === 'table') m |= 1 << q; return m; }
/** How high a liquid stands, by level: a spring, then lower and lower. */
export const LIQUID_HIGH = [14, 12, 11, 9, 8, 6, 4, 3, 14];
const LIQUIDS: readonly (readonly Box[])[] = LIQUID_HIGH.map(h => [[0, 0, 0, 16, h, 16]]);
const MOSS: readonly (readonly Box[])[] = [[[0, 0, 0, 16, 1, 16]], [[0, 15, 0, 16, 16, 16]], ...LADDER];

const PLATES: readonly (readonly Box[])[] = [[[1, 0, 1, 15, 2, 15]], [[1, 0, 1, 15, 1, 15]]];
/** Levers: the foot, and the stick in two steps. On the floor or on a wall; on: the stick points the other way (on a wall: down). */
const LEVERS = [false, true].map((on): (readonly Box[])[] => {
  const floor: Box[] = [[5, 0, 4, 11, 3, 12], [7, 3, 8, 9, 7, 10], [7, 6, 10, 9, 11, 12]], wall: Box[] = [[5, 4, 0, 11, 12, 3], [7, 8, 3, 9, 10, 7], [7, 10, 5, 9, 14, 7]];
  return [on ? floor.map(b => turn(b, 2)) : floor, ...turns(on ? wall.map(flipY) : wall)];
});
/** Buttons, out and pressed in: on the floor or on a wall. */
const BUTTONS = [2, 1].map((out): (readonly Box[])[] => [[[5, 0, 6, 11, out, 10]], ...turns([[5, 6, 0, 11, 10, out]])]);
const SPIKES: readonly Box[] = [[0, 0, 0, 16, 11, 16]], SPIKES_DRAWN: readonly Box[] = [[0, 0, 0, 16, 1, 16], ...[[2, 2], [12, 2], [7, 7], [2, 12], [12, 12]].flatMap(([x, z]): Box[] => [[x, 1, z, x + 2, 7, z + 2], [x, 7, z, x + 1, 11, z + 1]])];
/** Two logs, two across them, and the embers between; a keg and its fuse; flames to aim at. */
const CAMP: readonly Box[] = [[1, 0, 0, 5, 4, 16], [11, 0, 0, 15, 4, 16], [0, 3, 1, 16, 7, 5], [0, 3, 11, 16, 7, 15], [5, 0, 1, 11, 2, 15]], KEG: readonly Box[] = [[2, 0, 2, 14, 14, 14], [7, 14, 7, 9, 16, 9]], FLAMES: readonly Box[] = [[1, 0, 1, 15, 10, 15]];
/** Flames, embers, bowl, stem and foot. */
const BOWL: readonly Box[] = [[5, 11, 5, 11, 15, 11], [3, 10, 3, 13, 11, 13], [2, 6, 2, 14, 10, 14], [6, 2, 6, 10, 6, 10], [4, 0, 4, 12, 2, 12]];
/** Crown, body, foot, and the hole. */
const HIVE = turns([[4, 13, 4, 12, 16, 12], [2, 4, 2, 14, 13, 14], [4, 1, 4, 12, 4, 12], [6, 5, 1, 10, 8, 2]]);
const PEDESTAL: readonly Box[] = [[1, 0, 1, 15, 3, 15], [4, 3, 4, 12, 11, 12], [2, 11, 2, 14, 14, 14]], JAR: readonly Box[] = [[5, 0, 5, 11, 1, 11], [3, 1, 3, 13, 9, 13], [4, 9, 4, 12, 11, 12], [6, 11, 6, 10, 13, 10], [5, 13, 5, 11, 15, 11]];

/** What is drawn, where that is finer than what you aim at. */
export function drawnBoxes(cell: number, near: Near): readonly Box[] { const k = defOf(cell).kind; return k === 'chain' ? LINKS[prop(cell, 'axis')] : k === 'column' ? COLUMN[columns(cell, near)][prop(cell, 'axis')] : k === 'pot' ? POT_DRAWN : k === 'spikes' ? SPIKES_DRAWN : k === 'rail' ? RAIL : boxesOf(cell, near); }
/** What you can aim at, and for nearly everything also what is drawn. */
export function boxesOf(cell: number, near: Near): readonly Box[] {
  if (cell === 0) return NONE;
  const d = defOf(cell);
  switch (d.kind) {
    case 'cube': case 'log': case 'furnace': case 'web': case 'slit': case 'lamp': return FULL;
    case 'hive': return HIVE[prop(cell, 'facing')];
    case 'plate': return PLATES[prop(cell, 'pressed')];
    case 'lever': return LEVERS[prop(cell, 'on')][Math.min(4, prop(cell, 'wall'))];
    case 'button': return BUTTONS[prop(cell, 'on')][Math.min(4, prop(cell, 'wall'))];
    case 'spikes': return SPIKES;
    case 'bowl': return BOWL;
    case 'camp': return CAMP;
    case 'keg': return KEG;
    case 'fire': return FLAMES;
    case 'pedestal': return PEDESTAL;
    case 'jar': return JAR;
    case 'chest': return (halfOf(cell, near) === null ? CHEST : HALVES[prop(cell, 'joins') - 1])[prop(cell, 'facing')];
    case 'sarcophagus': return SARCOPHAGUS[prop(cell, 'part')][prop(cell, 'facing')];
    case 'slab': return SLABS[prop(cell, 'part')];
    case 'stairs': return STAIRS[prop(cell, 'half') * 20 + stairForm(cell, near) * 4 + prop(cell, 'facing')];
    case 'fence': return FENCE[mask('fence', near)];
    case 'pane': return PANE[mask('pane', near)];
    case 'gate': return (prop(cell, 'open') ? GATE_OPEN : GATE_CLOSED)[prop(cell, 'facing')];
    case 'door': return (prop(cell, 'open') ? DOOR_OPEN[prop(cell, 'hinge')] : DOOR_CLOSED)[prop(cell, 'facing')];
    case 'torch': return TORCH[Math.min(4, prop(cell, 'wall'))];
    case 'ladder': return LADDER[prop(cell, 'wall')];
    case 'weed': return PLANT;
    case 'plant': return isCrop(cell) ? CROP[prop(cell, 'age')] : PLANT;                                              // to aim at; drawn as a cross (mesher)
    case 'cactus': return CACTUS;
    case 'lily': return LILY;
    case 'bed': return BED;
    case 'rail': return climbOf(cell) ? SLOPES[climbOf(cell) - 1] : RAIL;
    case 'carpet': return CARPET;
    case 'chain': return CHAIN[prop(cell, 'axis')];
    case 'column': return COLUMN_AIM[columns(cell, near)][prop(cell, 'axis')];
    case 'pot': return POT;
    case 'grave': return GRAVE;
    case 'bell': return BELL[prop(cell, 'swung') * 2 + prop(cell, 'hang')][prop(cell, 'facing')];
    case 'lantern': return LANTERN[prop(cell, 'hang')];
    case 'sign': return SIGN[prop(cell, 'stand')][prop(cell, 'facing')];
    case 'trapdoor': return prop(cell, 'open') ? TRAP_OPEN[prop(cell, 'facing')] : TRAP_CLOSED[prop(cell, 'half')];
    case 'table': return TABLE[tables(near)];
    case 'chair': return CHAIR[prop(cell, 'facing')];
    case 'wall': return WALL[mask('wall', near)];
    case 'moss': return MOSS[prop(cell, 'on')];
    case 'liquid': { const a = defOf(near(0, 1, 0)); return a.id === d.id || a.name === 'ice' ? FULL : LIQUIDS[prop(cell, 'level')]; }      // water reaches up to the ice on it
  }
}
/** What stops the player. */
export function solidBoxesOf(cell: number, near: Near): readonly Box[] {
  if (cell === 0) return NONE;
  switch (defOf(cell).kind) {
    case 'liquid': case 'torch': case 'ladder': case 'plant': case 'rail': case 'moss': case 'sign': case 'carpet': case 'web': case 'plate': case 'lever': case 'button': case 'spikes': case 'fire': case 'weed': return NONE;
    case 'fence': return FENCE_WALL[mask('fence', near)];
    case 'wall': return WALL_SOLID[mask('wall', near)];
    case 'column': return COLUMN_SOLID[prop(cell, 'axis')];                 // smooth to walk along: nobody climbs onto its foot
    case 'gate': return prop(cell, 'open') ? NONE : [turn([0, 0, 6, 16, 24, 10], prop(cell, 'facing'))];
    default: return boxesOf(cell, near);
  }
}
