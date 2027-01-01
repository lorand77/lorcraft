// Villagers and fire: they jump up, run to the nearest safe place, burn when they can't get away, and go back when it is over. Otherwise they never walk.
import type { Villager } from '../src/gen/village.ts';
import { standsAt } from '../src/sim/ground.ts';
import { AIR, blockId, DX, DZ, idOf, isLiquid, isWater } from '../src/world/blocks.ts';
import { FLAME } from '../src/world/burns.ts';
import { solidBoxesOf } from '../src/world/shapes.ts';
import type { Survival } from './survival.ts';

const LAVA = blockId('lava');
/** Seconds somebody burns after leaving the fire, seconds without fire before they go home, how far they run (steps), and seconds for one step. */
const BURNS_ON = 6, CALM = 4, FAR = 14, STEP = .2;
type Cell = [x: number, y: number, z: number];
interface Runaway { v: Villager; path: Cell[]; /** Seconds they still burn, and until it hurts again. */ burn: number; sear: number; /** Who lit the flame they stood in (0: nobody), and whether the village knows. */ by: number; /** Seconds without fire near them, and until they look for a way again. */ calm: number; wait: number }
export const nameOf = (v: Villager): string => `${v.home}/${v.n}`;

export class Folk {
  /** Everybody who isn't at home, or burns. */ readonly all = new Map<string, Runaway>();
  private readonly l: Survival; private told = '[]';
  constructor(l: Survival) { this.l = l; }

  private hot(x: number, y: number, z: number): boolean { const i = idOf(this.l.world.get(x, y, z)); return i === FLAME || i === LAVA; }
  /** Fire or lava so near to this place? */
  private near(x: number, y: number, z: number, far: number): boolean { for (let a = -far; a <= far; a++) for (let c = -far; c <= far; c++) for (let b = -1; b <= 2; b++) if (this.hot(x + a, y + b, z + c)) return true; return false; }
  /** How high something solid fills this place, in blocks. */
  private top(x: number, y: number, z: number): number { const w = this.l.world, c = w.get(x, y, z); if (c === AIR) return 0; const l = solidBoxesOf(c, (a, b, d) => w.get(x + a, y + b, z + d)); return l.length ? Math.max(...l.map(q => q[4])) / 16 : 0; }
  private stands([x, y, z]: Cell): boolean { const w = this.l.world; if (isLiquid(w.get(x, y, z)) || this.top(x, y, z) > .5 || this.top(x, y + 1, z) > 0) return false; const under = this.top(x, y - 1, z); return this.top(x, y, z) > 0 || (under > .5 && under <= 1); }
  /** A way from here to the first place that is good, or null. through: also through the flames. */
  private way(from: Cell, good: (c: Cell) => boolean, through: boolean, last?: Cell): Cell[] | null {
    const came = new Map<string, Cell | null>([[from.join(), null]]), todo: [Cell, number][] = [[from, 0]], back = (c: Cell): Cell[] => { const l: Cell[] = []; for (let q: Cell | null = c; q; q = came.get(q.join()) ?? null) l.unshift(q); return l.slice(1); };
    for (const [c, n] of todo) {
      if (n && good(c)) return back(c); if (last && Math.abs(last[0] - c[0]) + Math.abs(last[2] - c[2]) === 1 && Math.abs(last[1] - c[1]) <= 1) return [...back(c), last]; if (n >= FAR) continue;
      for (let q = 0; q < 4; q++) for (const d of [0, 1, -1, -2]) {
        const to: Cell = [c[0] + DX[q], c[1] + d, c[2] + DZ[q]]; if (!this.stands(to)) continue; if (d > 0 && this.top(c[0], c[1] + 2, c[2]) > 0) continue; if (d < 0 && [0, 1].some(u => this.top(to[0], c[1] + u, to[2]) > 0)) continue;
        if (!came.has(to.join()) && (through || !(this.hot(...to) || this.hot(to[0], to[1] + 1, to[2])))) { came.set(to.join(), c); todo.push([to, n + 1]); } break;
      }
    }
    return null;
  }
  private cell(v: Villager): Cell { return [Math.floor(v.x), Math.floor(Math.min(v.base, v.y + .3)), Math.floor(v.z)]; }
  /** Puts somebody back where they belong: a new one, or one who has walked there. */
  home(v: Villager): void { [v.x, v.base, v.z] = v.at; v.y = standsAt(this.l.world, v.x, v.base, v.z); this.all.delete(nameOf(v)); }

  /** Twice a second: who is afraid? folk: the living villagers near the players. */
  look(folk: readonly Villager[]): void {
    for (const v of folk) {
      const k = nameOf(v), c = this.cell(v), [x, y, z] = c, inside = [y, y + 1].filter(u => this.hot(x, u, z)), afraid = inside.length > 0 || this.near(x, y, z, 1); let r = this.all.get(k); if (!r && !afraid) continue;
      if (!r) this.all.set(k, r = { v, path: [], burn: 0, sear: 0, by: 0, calm: 0, wait: 0 }); r.wait -= .5;
      if (inside.length) {
        if (r.burn <= 0) r.sear = 0; r.burn = BURNS_ON;
        const by = inside.map(u => this.l.fires.lit.get(`${x},${u},${z}`) ?? 0).find(q => q > 0); if (by && !r.by) { r.by = by; const b = this.l.bodies.get(by); if (b) this.l.fight.blame(b, v, false); }
      } else if (isWater(this.l.world.get(x, y, z))) r.burn = 0;
      if (afraid) {
        r.calm = 0; if (r.path.length || r.wait > 0) continue; r.wait = 1;
        const taken = new Set(folk.filter(q => q !== v).map(q => `${Math.floor(q.x)},${Math.floor(q.z)}`)), safe = (q: Cell): boolean => !taken.has(`${q[0]},${q[2]}`) && !this.near(...q, 3);
        r.path = this.way(c, safe, false) ?? this.way(c, safe, true) ?? []; continue;
      }
      r.calm += .5; if (r.path.length || r.calm < CALM || r.burn > 0) continue;
      const at: Cell = [Math.floor(v.at[0]), v.at[1], Math.floor(v.at[2])]; if (v.x === v.at[0] && v.z === v.at[2]) { this.home(v); continue; }
      if (r.wait <= 0 && !this.near(...at, 2)) { r.wait = 5; r.path = this.way(c, () => false, false, at) ?? []; }
    }
  }
  /** Five times a second: one step, and how it burns. */
  walk(): void {
    for (const [k, r] of [...this.all]) {
      const v = r.v, c = r.path.shift(); if (c) { v.x = c[0] + .5; v.base = c[1]; v.z = c[2] + .5; v.y = standsAt(this.l.world, v.x, v.base, v.z); }
      if (r.burn <= 0) continue; r.burn -= STEP; r.sear -= STEP; if (r.sear > 0) continue; r.sear = 1;
      if (this.l.fight.scorch(v, 1, r.by)) this.all.delete(k);
    }
    const l = this.list(), s = JSON.stringify(l); if (s !== this.told) { this.told = s; this.l.host.tell({ t: 'fled', l }); }
  }
  /** Where they all are, for the browsers. */
  list(): [who: string, x: number, y: number, z: number, burns: 0 | 1][] { return [...this.all].map(([k, r]) => [k, r.v.x, r.v.base, r.v.z, r.burn > 0 ? 1 : 0]); }
}
