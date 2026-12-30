// Which way running water (or lava) takes along what is in it: players, animals and things that lie around.
import { defOf, DX, DZ, idOf, prop } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';

/** So fast, in blocks a second. */
export const DRIFT = 1.3;
/** One block long, or [0, 0] in water that stands still and where nothing runs. */
export function current(w: Pick<Cells, 'get'>, x: number, y: number, z: number): [x: number, z: number] {
  const c = w.get(x, y, z), low = defOf(c).kind === 'liquid' ? prop(c, 'level') : 0; let a = 0, b = 0; if (!low) return [0, 0];
  for (let q = 0; q < 4; q++) {
    const o = w.get(x + DX[q], y, z + DZ[q]), l = idOf(o) === idOf(c) ? prop(o, 'level') & 7 : o === 0 ? 8 : -1;
    if (l >= 0) { a += DX[q] * (l - (low & 7)); b += DZ[q] * (l - (low & 7)); }
  }
  const n = Math.hypot(a, b); return n ? [a / n, b / n] : [0, 0];
}
