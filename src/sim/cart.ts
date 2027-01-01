// How minecarts roll. The server decides where they are; the browser runs the same rules in between, so that a ride is smooth.
import { climbOf, defOf, DX, DZ, prop } from '../world/blocks.ts';
import { ENDS, type Cells } from '../world/placement.ts';

/** x, y, z: the rail it is on; s: how far along it, from its first end (0) to its second (1); v: blocks a second towards the second end.
 *  rider: a player, 0: nobody. go: does the rider push (1), brake (-1) or neither, and yaw: where they looked then. */
export interface Cart { id: number; x: number; y: number; z: number; s: number; v: number; rider: number; go: number; yaw: number }
/** Blocks a second: the fastest a cart gets, and how fast a rider can push it on the level and uphill. */
export const FASTEST = 8, PUSH = 6.5, UPHILL = 2.5;
const PULL = 7, HARD = 5, BRAKE = 11, HIGH = 1 / 16;
/** Half as wide, and as high. */
export const CART = { half: .45, tall: .75 };
export const isRail = (cell: number): boolean => defOf(cell).kind === 'rail';

/** Where a cart is, how long this rail is, and which way it leads there (towards its second end). */
export function poseOf(cell: number, x: number, y: number, z: number, s: number): { at: [number, number, number]; way: [number, number, number]; long: number } {
  const [a, b] = ENDS[prop(cell, 'shape')], up = climbOf(cell) - 1;
  if (((a + b) & 1) === 0) {
    const dx = DX[b], dz = DZ[b], rise = up < 0 ? 0 : up === b ? 1 : -1, l = rise ? Math.SQRT2 : 1;
    return { at: [x + .5 + dx * (s - .5), y + HIGH + (rise ? rise > 0 ? s : 1 - s : 0), z + .5 + dz * (s - .5)], way: [dx / l, rise / l, dz / l], long: l };
  }
  const q = s * Math.PI / 2, c = Math.cos(q), i = Math.sin(q);                      // a quarter of a circle around the corner between the two ends
  return { at: [x + .5 + (DX[a] + DX[b] - DX[b] * c - DX[a] * i) / 2, y + HIGH, z + .5 + (DZ[a] + DZ[b] - DZ[b] * c - DZ[a] * i) / 2], way: [DX[b] * i - DX[a] * c, 0, DZ[b] * i - DZ[a] * c], long: Math.PI / 4 };
}
export const cartPose = (w: Cells, c: Cart): ReturnType<typeof poseOf> => poseOf(w.get(c.x, c.y, c.z), c.x, c.y, c.z, c.s);

/** The rail after this one on side q, and which of its ends (0 or 1) it is entered by. */
function after(w: Cells, x: number, y: number, z: number, cell: number, q: number): { x: number; y: number; z: number; i: number } | null {
  const a = x + DX[q], c = z + DZ[q], top = y + (climbOf(cell) - 1 === q ? 1 : 0), back = (q + 2) & 3;
  for (const u of [top, top - 1]) { const n = w.get(a, u, c); if (!isRail(n)) continue; const i = ENDS[prop(n, 'shape')].indexOf(back); if (i >= 0 && (climbOf(n) - 1 === back) === (u < top)) return { x: a, y: u, z: c, i }; }
  return null;
}
/** How far a cart can go on this rail: where the line ends it stops in the middle, or half of it would stand in the wall behind. */
function room(w: Cells, c: Cart, cell: number): [number, number] { const e = ENDS[prop(cell, 'shape')], ends = (i: number): boolean => !after(w, c.x, c.y, c.z, cell, e[i]); return [c.s < .5 && ends(0) ? .5 : -Infinity, c.s > .5 && ends(1) ? .5 : Infinity]; }
/** Which way the rider pushes: 1 to the second end, -1 to the first, 0 not at all. Forward is on, wherever they look, unless they look back. */
function pushes(c: Cart, way: readonly number[]): number {
  if (!c.rider || !c.go) return 0; const look = Math.sin(c.yaw) * way[0] - Math.cos(c.yaw) * way[2];
  if (Math.abs(c.v) < .5) return (look < 0 ? -1 : 1) * c.go; const on = Math.sign(c.v); return c.go * on * (c.go > 0 && look * on < -.3 ? -1 : 1);
}
/** In a curve the rider's look turns with the cart. ds: how far it went along this rail. */
function turn(c: Cart, cell: number, ds: number): void { const [a, b] = ENDS[prop(cell, 'shape')], q = (b - a + 2) & 3; if (q & 1) c.yaw += (q === 1 ? 1 : -1) * ds * Math.PI / 2; }
/** Some time goes by. false: there is no rail under it any more. */
export function stepCart(w: Cells, c: Cart, dt: number): boolean {
  let cell = w.get(c.x, c.y, c.z); if (!isRail(cell)) return false;
  for (let left = Math.min(dt, 1); left > 1e-6;) {
    const t = Math.min(left, 1 / 60); left -= t; let p = poseOf(cell, c.x, c.y, c.z, c.s); const m = pushes(c, p.way), up = p.way[1];
    const most = m * up > 0 ? UPHILL : PUSH; let works = false;
    if (m && c.v * m < 0) { c.v += m * BRAKE * t; if (c.go < 0 && c.v * m > 0) c.v = 0; } else if (m && c.v * m <= most) { c.v = m * Math.min(most, c.v * m + HARD * t); works = m * up > 0; }
    if (up && !works) c.v -= Math.sign(up) * PULL * t;
    c.v *= Math.exp(-(c.rider ? .12 : .7) * t); c.v = Math.max(-FASTEST, Math.min(FASTEST, c.v)); if (!up && !m && Math.abs(c.v) < .06) c.v = 0;
    const s = c.s; c.s += c.v * t / p.long; const [lo, hi] = room(w, c, cell); if (c.s < lo || c.s > hi) { if (c.s < lo ? c.v < 0 : c.v > 0) c.v = 0; c.s = .5; }
    turn(c, cell, Math.max(0, Math.min(1, c.s)) - s);
    while (c.s < 0 || c.s > 1) {
      const n = after(w, c.x, c.y, c.z, cell, ENDS[prop(cell, 'shape')][c.s > 1 ? 1 : 0]); if (!n) { c.s = c.s > 1 ? 1 : 0; c.v = 0; break; }          // the end of the line
      const over = (c.s > 1 ? c.s - 1 : -c.s) * p.long, v = Math.abs(c.v); c.x = n.x; c.y = n.y; c.z = n.z; cell = w.get(n.x, n.y, n.z); p = poseOf(cell, c.x, c.y, c.z, 0);
      c.s = n.i ? 1 - over / p.long : over / p.long; c.v = n.i ? -v : v; turn(c, cell, n.i ? c.s - 1 : c.s);
    }
  }
  return true;
}
/** Two carts that touch: the push goes from one to the other. true: something changed. */
export function bump(w: Cells, a: Cart, b: Cart): boolean {
  const p = cartPose(w, a), q = cartPose(w, b), d = [0, 1, 2].map(i => q.at[i] - p.at[i]), l = Math.hypot(d[0], d[1], d[2]); if (l > .98 || l < 1e-6) return false;
  const u = d.map(k => k / l), s = p.way[0] * u[0] + p.way[1] * u[1] + p.way[2] * u[2], t = q.way[0] * u[0] + q.way[1] * u[1] + q.way[2] * u[2], va = a.v * s, vb = b.v * t; if (va - vb < .05) return false;
  a.v = Math.sign(s) * vb; b.v = Math.sign(t) * va; return true;
}
