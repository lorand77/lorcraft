// The shapes of trees: the ones that stand in the world from the start, and the ones that grow from saplings.
import { AIR, blockId, defOf, WOOD_IDS } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import type { Edit } from '../world/world.ts';
import { chanceAt, Rng } from './noise.ts';

export type Wood = typeof WOOD_IDS[number];
export const WOODS: readonly Wood[] = WOOD_IDS;
export const LOG = { oak: blockId('oak_log'), birch: blockId('birch_log'), spruce: blockId('spruce_log'), maple: blockId('maple_log') }, LEAF = { oak: blockId('oak_leaves'), birch: blockId('birch_leaves'), spruce: blockId('spruce_leaves'), maple: blockId('maple_leaves') };
type Put = (x: number, y: number, z: number) => void;

/** A tree on the ground block x, t, z. big: how likely an oak is a big old one. Returns how tall its trunk is. */
export function drawTree(kind: Wood, big: number, r: Rng, s: number, x: number, t: number, z: number, leafAt: Put, logAt: Put): number {
  const crown = (mx: number, my: number, mz: number, wide: number, tall: number): void => {
    const n = Math.ceil(wide);
    for (let y = Math.ceil(my - tall); y <= my + tall; y++) for (let a = -n; a <= n; a++) for (let d = -n; d <= n; d++) {
      const q = (a * a + d * d) / (wide * wide) + (y - my) * (y - my) / (tall * tall);
      if (q < 0.78 + chanceAt(s, mx + a, y, mz + d) * 0.34) leafAt(mx + a, y, mz + d);
    }
  };
  let tall: number;
  if (kind === 'spruce') {
    tall = r.range(8, 13);
    const wide = tall > 10 ? 3.4 : 2.7, from = r.range(2, 3);
    for (let y = from; y <= tall + 1; y++) {
      const w = y >= tall ? (y === tall ? 1 : 0) : wide * (1 - (y - from) / (tall + 1 - from)) + ((y - from) % 2 ? -0.35 : 0.75), n = Math.floor(w);
      for (let a = -n; a <= n; a++) for (let d = -n; d <= n; d++) if (a * a + d * d <= w * w + 0.3) leafAt(x + a, t + y, z + d);
    }
  } else if (kind === 'birch') { tall = r.range(6, 9); crown(x, t + tall - 0.5, z, 2.3, 3); }
  else if (kind === 'maple') { tall = r.range(5, 8); crown(x, t + tall - 0.4, z, 2.9 + r.next() * 0.5, 2.9); crown(x, t + tall + 1.6, z, 1.7, 1.6); }       // broad below, a round top
  else if (r.chance(big)) {                                                 // a big old oak: several crowns on branches
    tall = r.range(7, 9);
    for (let k = 0; k < 4; k++) {
      const a = [1, 0, -1, 0][k] * r.range(2, 3) + r.int(2), d = [0, 1, 0, -1][k] * r.range(2, 3) - r.int(2), y = t + tall - r.range(1, 3);
      crown(x + a, y + 1, z + d, 2.6, 1.9);
      for (let q = 1; q <= 3; q++) logAt(x + Math.round(a * q / 3), y - (q < 2 ? 1 : 0), z + Math.round(d * q / 3));
    }
    crown(x, t + tall + 1, z, 3.1, 2.3);
  } else { tall = r.range(4, 6); crown(x, t + tall, z, 2.7 + r.next() * 0.5, 2.2); }
  for (let y = 1; y <= tall; y++) logAt(x, t + y, z);
  return tall;
}

const GRASS = blockId('grass'), DIRT = blockId('dirt');
/** A sapling at x, y, z becomes a tree: what changes, or null if there is no room for the trunk. It never breaks what somebody built. */
export function growEdits(w: Cells, x: number, y: number, z: number, kind: Wood, s: number): Edit[] | null {
  const to = new Map<string, [x: number, y: number, z: number, cell: number]>(), set = (a: number, b: number, d: number, cell: number): void => { to.set(`${a},${b},${d}`, [a, b, d, cell]); };
  const soft = (a: number, b: number, d: number): boolean => { if (!w.inside(a, b, d)) return false; const c = w.get(a, b, d), q = defOf(c); return c === AIR || q.kind === 'plant' || q.name.endsWith('_leaves'); };
  const airy = (a: number, b: number, d: number): boolean => { if (!w.inside(a, b, d)) return false; const c = w.get(a, b, d); return c === AIR || defOf(c).kind === 'plant'; };
  const tall = drawTree(kind, 0.12, new Rng(s), s, x, y - 1, z, (a, b, d) => { if (airy(a, b, d) && !to.has(`${a},${b},${d}`)) set(a, b, d, LEAF[kind]); }, (a, b, d) => { if (soft(a, b, d)) set(a, b, d, LOG[kind]); });
  for (let u = 0; u < tall; u++) if (!soft(x, y + u, z)) return null;
  if (w.get(x, y - 1, z) === GRASS) set(x, y - 1, z, DIRT);
  return [...to.values()].map(([a, b, d, cell]) => ({ x: a, y: b, z: d, from: w.get(a, b, d), to: cell })).filter(e => e.from !== e.to);
}
