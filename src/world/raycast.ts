// Which block is the player looking at?
import { defOf, OPAQUE } from './blocks.ts';
import { boxesOf } from './shapes.ts';
import type { World } from './world.ts';

export interface Hit {
  x: number; y: number; z: number; cell: number;
  /** The side that was hit (points towards the player), and where inside the block (0..1). */
  nx: number; ny: number; nz: number;
  fx: number; fy: number; fz: number;
  dist: number;
}

export function raycast(world: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach: number, liquids: boolean | ((cell: number) => boolean) = false): Hit | null {
  const o = [ox, oy, oz], d = [dx, dy, dz], p = [Math.floor(ox), Math.floor(oy), Math.floor(oz)];
  const step = d.map(v => v > 0 ? 1 : -1), inv = d.map(v => v === 0 ? Infinity : Math.abs(1 / v));
  const next = d.map((v, i) => v === 0 ? Infinity : (v > 0 ? p[i] + 1 - o[i] : o[i] - p[i]) * inv[i]);
  const eyes = world.get(p[0], p[1], p[2]);
  if (OPAQUE[eyes]) {                                                          // buried: it is the block around your head
    const a = Math.abs(dx) > Math.abs(dy) ? Math.abs(dx) > Math.abs(dz) ? 0 : 2 : Math.abs(dy) > Math.abs(dz) ? 1 : 2, n = [0, 0, 0]; n[a] = -step[a];
    return { x: p[0], y: p[1], z: p[2], cell: eyes, nx: n[0], ny: n[1], nz: n[2], fx: ox - p[0], fy: oy - p[1], fz: oz - p[2], dist: 0 };
  }
  for (let t = 0; t <= reach;) {
    const cell = world.get(p[0], p[1], p[2]);
    if (cell !== 0 && (defOf(cell).kind !== 'liquid' || (typeof liquids === 'function' ? liquids(cell) : liquids))) {
      let best = reach, axis = -1;
      for (const b of boxesOf(cell, (ax, ay, az) => world.get(p[0] + ax, p[1] + ay, p[2] + az))) {
        let t0 = -Infinity, t1 = Infinity, a0 = -1;
        for (let a = 0; a < 3; a++) {
          const lo = p[a] + b[a] / 16 - o[a], hi = p[a] + b[a + 3] / 16 - o[a];
          if (d[a] === 0) { if (lo > 0 || hi < 0) t1 = -Infinity; continue; }
          const n = Math.min(lo / d[a], hi / d[a]), f = Math.max(lo / d[a], hi / d[a]);
          if (n > t0) { t0 = n; a0 = a; }
          if (f < t1) t1 = f;
        }
        if (t0 <= t1 && t0 >= 0 && t0 < best) { best = t0; axis = a0; }     // t0 < 0: standing inside the box, look through it
      }
      if (axis >= 0) {
        const n = [0, 0, 0]; n[axis] = d[axis] > 0 ? -1 : 1;
        return { x: p[0], y: p[1], z: p[2], cell, nx: n[0], ny: n[1], nz: n[2], dist: best,
          fx: ox + dx * best - p[0], fy: oy + dy * best - p[1], fz: oz + dz * best - p[2] };
      }
    }
    const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
    t = next[a]; next[a] += inv[a]; p[a] += step[a];
  }
  return null;
}
