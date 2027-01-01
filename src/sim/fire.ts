// Fire that burns and spreads, and what TNT tears apart. Only survival, only on the server. Every flame has a clock of its own and
// grows old; an old one spreads less. The rules are those players know from Minecraft: wind and rain don't exist here.
import { AIR, blockId, defOf, idOf, prop, withProp } from '../world/blocks.ts';
import { burnsAway, catches, FLAME, fuelOf, KEG } from '../world/burns.ts';
import { kindles, type Cells } from '../world/placement.ts';
import type { Edit } from '../world/world.ts';
import { Draft } from './falling.ts';
import { tough } from './items.ts';

/** Where fire may burn: 'on' everywhere, 'villages' not in villages, 'still' it never spreads, 'off' there is none. */
export type FireRule = 'on' | 'villages' | 'still' | 'off';
/** The oldest a flame gets, and how many there may be at once: a burning forest must not stop the game. */
const OLD = 15, LAVA = blockId('lava'); export const MOST = 300;
/** Something that burns beside lava is looked at every 3 to 7 seconds, and one time in so many it catches fire: after about a minute each. */
const GLOWS = 12;
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]];
export interface Flame { x: number; y: number; z: number; age: number; when: number }
export interface Blaze { edits: Edit[]; /** Kegs that caught fire. */ kegs: [number, number, number][] }

export class Fires {
  readonly all = new Map<string, Flame>(); private readonly w: Cells;
  /** Flames that somebody lit by hand, and who. */ readonly lit = new Map<string, number>();
  /** What burns and lies at lava. Only what was put there or what lava ran to: what the world was made with stays whole. */ readonly embers = new Map<string, { x: number; y: number; z: number; when: number }>();
  constructor(w: Cells) { this.w = w; }
  private add(x: number, y: number, z: number, age: number, now: number): void { this.all.set(`${x},${y},${z}`, { x, y, z, age, when: now + 1.5 + Math.random() * .5 }); }
  /** This place just became `to`. */
  wake(x: number, y: number, z: number, to: number, now: number): void { const k = `${x},${y},${z}`; if (idOf(to) !== FLAME) { this.all.delete(k); this.lit.delete(k); } else if (!this.all.has(k)) this.add(x, y, z, 0, now); }

  /** Lava beside this place, or up to two below it? */
  private heated(x: number, y: number, z: number): boolean { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let b = -2; b <= 0; b++) if (idOf(this.w.get(x + a, y + b, z + c)) === LAVA) return true; return false; }
  /** This place just became `to`: does lava now lie beside something that burns? */
  warm(x: number, y: number, z: number, to: number, now: number): void {
    const add = (u: number, v: number, t: number): void => { const k = `${u},${v},${t}`; if (!this.embers.has(k) && fuelOf(this.w.get(u, v, t)) && this.heated(u, v, t)) this.embers.set(k, { x: u, y: v, z: t, when: now + 3 + Math.random() * 4 }); };
    if (fuelOf(to)) add(x, y, z); else if (idOf(to) === LAVA) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let b = 0; b <= 2; b++) add(x + a, y + b, z + c);
  }

  /** Every flame whose time has come. near: is somebody there to see it? Far from everybody fire stands still. may: may things burn there? */
  step(now: number, rule: FireRule, near: (x: number, z: number) => boolean, may: (x: number, y: number, z: number) => boolean, chance: () => number = Math.random): Blaze {
    const w = new Draft(this.w), kegs: Blaze['kegs'] = [], int = (n: number): number => Math.floor(chance() * n), older = (age: number): number => Math.min(OLD, age + (int(5) >> 2));
    const out = (f: Flame): void => { this.all.delete(`${f.x},${f.y},${f.z}`); w.set(f.x, f.y, f.z, AIR); };
    for (const [k, q] of this.embers) {
      if (now < q.when) continue; q.when = now + 3 + chance() * 4; if (!near(q.x, q.z)) continue; if (!fuelOf(w.get(q.x, q.y, q.z)) || !this.heated(q.x, q.y, q.z)) { this.embers.delete(k); continue; }
      if (rule === 'off' || rule === 'still' || this.all.size >= MOST || int(GLOWS)) continue; const free = SIDES.map(([a, b, c]) => [q.x + a, q.y + b, q.z + c] as const).filter(p => w.inside(...p) && w.get(...p) === AIR && may(...p)); if (!free.length) continue;
      const p = free[int(free.length)]; w.set(...p, FLAME); this.add(...p, 0, now);
    }
    for (const f of [...this.all.values()]) {
      const { x, y, z } = f; if (idOf(w.get(x, y, z)) !== FLAME) { this.all.delete(`${x},${y},${z}`); continue; }
      if (rule === 'off') { out(f); continue; } if (now < f.when) continue; f.when = now + 1.5 + chance() * .5; if (!near(x, z)) continue;
      const fed = SIDES.some(([a, b, c]) => fuelOf(w.get(x + a, y + b, z + c))); if (!kindles(w, x, y, z)) { out(f); continue; }
      f.age = Math.min(OLD, f.age + (int(3) >> 1));
      if (!fed && f.age > 3) { out(f); continue; } if (f.age === OLD && !fuelOf(w.get(x, y - 1, z)) && !int(4)) { out(f); continue; }
      // what it touches burns away, and sometimes burns on in its place
      for (const [a, b, c] of SIDES) {
        const u = x + a, v = y + b, t = z + c, cell = w.get(u, v, t), n = burnsAway(cell); if (!n || int(b ? 250 : 300) >= n || !may(u, v, t)) continue;
        if (idOf(cell) === KEG) { if (!prop(cell, 'lit') && !kegs.some(q => q[0] === u && q[1] === v && q[2] === t)) kegs.push([u, v, t]); continue; }
        w.loosen(u, v, t); if (rule !== 'still' && int(f.age + 10) < 5 && this.all.size < MOST) { w.set(u, v, t, FLAME); this.add(u, v, t, older(f.age), now); } else w.set(u, v, t, AIR);
      }
      if (rule === 'still') continue;
      // and it jumps to empty places beside something that burns, upwards the furthest
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let b = -1; b <= 4; b++) {
        const u = x + a, v = y + b, t = z + c; if (this.all.size >= MOST || !w.inside(u, v, t) || w.get(u, v, t) !== AIR) continue;
        let most = 0; for (const [i, j, k] of SIDES) most = Math.max(most, catches(w.get(u + i, v + j, t + k))); if (!most) continue;
        if (int(b > 1 ? b * 100 : 100) <= Math.floor((most + 54) / (f.age + 30)) && may(u, v, t)) { w.set(u, v, t, FLAME); this.add(u, v, t, older(f.age), now); }
      }
    }
    return { edits: w.edits(), kegs };
  }
  /** For saving. */
  list(): number[] { return [...[...this.all.values()].flatMap(f => [f.x, f.y, f.z, f.age]), ...[...this.embers.values()].flatMap(q => [q.x, q.y, q.z, -1])]; }                    // -1: lies at lava, doesn't burn yet
  load(l: unknown, now: number): void { if (Array.isArray(l)) for (let i = 0; i + 3 < l.length; i += 4) { const [x, y, z, age] = l.slice(i, i + 4) as number[]; if (![x, y, z, age].every(Number.isInteger)) continue; if (age < 0) this.embers.set(`${x},${y},${z}`, { x, y, z, when: now + 3 }); else this.add(x, y, z, Math.max(0, Math.min(OLD, age)), now); } }
}

/** How strong a keg is. It hurts up to twice as many blocks away. */
export const POWER = 4;
/** Seconds from the fuse to the bang; when another keg sets it off it goes sooner. */
export const FUSE = 4, SOON = .5;
/** The blocks a bang in the middle of this place reaches: rays to all sides, and every block on the way takes some of their strength. */
export function blast(w: Cells, x: number, y: number, z: number, chance: () => number = Math.random): [number, number, number, number][] {
  const hit = new Map<string, [number, number, number, number]>(), N = 15;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    if (i % N && j % N && k % N) continue; const a = i / N * 2 - 1, b = j / N * 2 - 1, c = k / N * 2 - 1, l = Math.hypot(a, b, c) / .3; let u = x + .5, v = y + .5, t = z + .5;
    for (let p = POWER * (.7 + chance() * .6); p > 0; p -= .225, u += a / l, v += b / l, t += c / l) {
      const X = Math.floor(u), Y = Math.floor(v), Z = Math.floor(t); if (!w.inside(X, Y, Z)) break; const cell = w.get(X, Y, Z); if (cell === AIR) continue;
      p -= (tough(cell) + .3) * .3; if (p > 0 && defOf(cell).kind !== 'liquid') hit.set(`${X},${Y},${Z}`, [X, Y, Z, cell]);
    }
  }
  return [...hit.values()];
}
/** What becomes of these blocks: they are gone with all that hung on them. Kegs among them stay, to go off next. */
export function rubble(w: Cells, l: readonly (readonly [number, number, number, number])[]): Blaze {
  const d = new Draft(w), kegs: Blaze['kegs'] = []; for (const [x, y, z, cell] of l) if (idOf(cell) === KEG) kegs.push([x, y, z]); else if (d.get(x, y, z) !== AIR) { d.loosen(x, y, z); d.set(x, y, z, AIR); }
  return { edits: d.edits(), kegs };
}
/** The hurt of a bang so far away (0: right there, 1: out of reach), when so much of somebody (0 to 1) is not behind a wall. */
export const bangs = (far: number, seen: number): number => { const i = Math.max(0, 1 - far) * seen; return i > 0 ? Math.floor((i * i + i) / 2 * 7 * POWER * 2 + 1) : 0; };
export const lit = (cell: number): number => withProp(cell, 'lit', 1);
