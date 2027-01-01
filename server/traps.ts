// The traps of the vault ruins, decided by the server: pressure plates, arrow slits, floors that break, and pedestals.
// There are no wires: a plate, a button or a lever works on whatever is near it (placement.ts: DOOR_FAR, here: SLIT_FAR).
import { dropsOf, itemOf, type Slot, type Stack } from '../src/sim/items.ts';
import { FUSE } from '../src/sim/fire.ts';
import { KEG } from '../src/world/burns.ts';
import { AIR, blockId, crumbles, defOf, DX, DZ, idOf, prop, withProp } from '../src/world/blocks.ts';
import { breakEdits, DOOR_FAR, swings } from '../src/world/placement.ts';
import type { Edit } from '../src/world/world.ts';
import type { Body, Survival } from './survival.ts';

export const PLATE = blockId('pressure_plate'), LEVER = blockId('lever'), BUTTON = blockId('button'), SLIT = blockId('arrow_slit'), SPIKES = blockId('spikes'), PEDESTAL = blockId('pedestal'), JAR = blockId('clay_jar');
/** How far a plate or a lever fires arrow slits; and the shortest time between two arrows of one slit. */
export const SLIT_FAR = 6, RELOAD = .5;
/** Seconds until a floor breaks under somebody, and until it is whole again; how long a plate stays down after the last foot. */
export const HOLDS = .5, WHOLE = 30, STAYS_DOWN = .8;
/** Seconds a button stays in: enough to walk through a door. */
export const STAYS_IN = 1.5;
/** What spikes do, and how long until they do it again. */
export const PRICK = 3, PRICKS = .6;
/** Places under somebody's feet: the middle and the corners. */
const FEET = [[0, 0], [.22, .22], [-.22, .22], [.22, -.22], [-.22, -.22]];
const flat = (l: readonly Edit[]): number[] => l.flatMap(q => [q.x, q.y, q.z, q.from, q.to]);

export class Traps {
  private readonly l: Survival; private readonly shot = new Map<string, number>();
  constructor(l: Survival) { this.l = l; }

  // ---------- feet ----------
  /** Somebody, or an animal, stands here: what is under their feet? */
  step(x: number, y: number, z: number, heavy: boolean): void {
    const w = this.l.world, at = Math.floor(y + .05); if (y - at > .2) return;                    // in the air, or on a slab
    for (const [a, c] of FEET) {
      const u = Math.floor(x + a), v = Math.floor(z + c); if (!w.inside(u, at - 1, v)) continue;
      if (idOf(w.get(u, at, v)) === PLATE) this.press(u, at, v);
      if (heavy && crumbles(w.get(u, at - 1, v))) { const k = `${u},${at - 1},${v}`; if (!this.l.things.has(k)) this.l.setThing(u, at - 1, v, { k: 'crumble', t: this.l.time + HOLDS }); }
    }
  }
  private press(x: number, y: number, z: number): void {
    const c = this.l.world.get(x, y, z), t = this.l.things.get(`${x},${y},${z}`); if (t?.k === 'plate' && prop(c, 'pressed')) { t.t = this.l.time + STAYS_DOWN; return; }
    if (this.l.commit(0, 0, [x, y, z, c, withProp(c, 'pressed', 1), ...flat(swings(this.l.world, x, y, z, true))], false)) return;
    this.l.setThing(x, y, z, { k: 'plate', t: this.l.time + STAYS_DOWN }); this.fire(x, y, z);
  }
  /** Somebody pressed this button. */
  button(x: number, y: number, z: number): void { this.l.setThing(x, y, z, { k: 'plate', t: this.l.time + STAYS_IN }); this.fire(x, y, z); }
  /** Nobody stands on it any more, a button comes out again, or it is gone. A door that another one or a lever still holds open stays open. */
  release(k: string): void {
    const [x, y, z] = k.split(',').map(Number), w = this.l.world, c = w.get(x, y, z), R = DOOR_FAR; this.l.setThing(x, y, z, null);
    const down = [...this.l.things].filter(([q, t]) => t.k === 'plate' && q !== k).map(([q]) => q.split(',').map(Number)), lever = (e: Edit): boolean => { for (let a = -R; a <= R; a++) for (let b = -R - 1; b <= R + 1; b++) for (let d = -R; d <= R; d++) { const q = w.get(e.x + a, e.y + b, e.z + d); if (idOf(q) === LEVER && prop(q, 'on')) return true; } return false; };
    const held = (e: Edit): boolean => lever(e) || down.some(q => Math.abs(q[0] - e.x) <= DOOR_FAR && Math.abs(q[2] - e.z) <= DOOR_FAR && Math.abs(q[1] - e.y) <= DOOR_FAR + 1);
    const e = [...(idOf(c) === PLATE ? [x, y, z, c, withProp(c, 'pressed', 0)] : idOf(c) === BUTTON ? [x, y, z, c, withProp(c, 'on', 0)] : []), ...flat(swings(w, x, y, z, false).filter(e => !held(e)))]; if (e.length) this.l.commit(0, 0, e, false);
  }
  /** The floor gives way. Whatever stood on it falls down too. */
  collapse(k: string): void {
    const [x, y, z] = k.split(',').map(Number), cell = this.l.world.get(x, y, z); if (!crumbles(cell)) { this.l.setThing(x, y, z, null); return; }
    const e = breakEdits(this.l.world, { x, y, z, cell, nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 0 }); if (this.l.commit(0, 0, flat(e), false)) return;
    for (const q of e.slice(1)) for (const s of dropsOf(q.from, null, Math.random)) this.l.pop(q.x, q.y, q.z, s);
    this.l.setThing(x, y, z, { k: 'mend', t: this.l.time + WHOLE, cell });
  }
  /** It is whole again, if nothing is there now. */
  mend(k: string, t: { t: number; cell: number }): void {
    const [x, y, z] = k.split(',').map(Number), now = this.l.world.get(x, y, z); if (now !== AIR && !['grave', 'liquid', 'plant'].includes(defOf(now).kind)) { this.l.setThing(x, y, z, null); return; }      // somebody built here
    const by = (p: readonly number[] | null): boolean => !!p && Math.abs(p[0] - x - .5) < 1 && Math.abs(p[2] - z - .5) < 1 && p[1] > y - 2 && p[1] < y + 1;
    if (defOf(now).kind === 'grave' || [...this.l.bodies.keys()].some(id => by(this.l.host.place(id))) || this.l.commit(0, 0, [x, y, z, now, t.cell], false)) t.t = this.l.time + 3; else this.l.setThing(x, y, z, null);
  }

  // ---------- arrow slits ----------
  /** Every slit near this place that still has an arrow shoots, and every block of TNT catches fire. */
  fire(x: number, y: number, z: number): void {
    const w = this.l.world, now = this.l.time, R = SLIT_FAR;
    for (let a = x - R; a <= x + R; a++) for (let b = y - R; b <= y + R; b++) for (let c = z - R; c <= z + R; c++) {
      const cell = w.get(a, b, c); if (idOf(cell) === KEG && Math.max(Math.abs(a - x), Math.abs(b - y), Math.abs(c - z)) <= DOOR_FAR) this.l.ignite(a, b, c, 0, FUSE); if (idOf(cell) !== SLIT) continue; const k = `${a},${b},${c}`; if (now - (this.shot.get(k) ?? -9) < RELOAD) continue;
      const s = this.l.stock(a, b, c), i = s.findIndex(q => q?.[0] === 'arrow'); if (i < 0) continue;
      const q = s[i]!; s[i] = q[1] > 1 ? [q[0], q[1] - 1] : null; this.shot.set(k, now); this.l.touched(k);
      const f = prop(cell, 'facing'); this.l.fight.trap(a + .5 + DX[f] * .65, b + .55, c + .5 + DZ[f] * .65, [DX[f], .03, DZ[f]]);
    }
  }

  // ---------- pedestals ----------
  /** Shows what stands on a pedestal: it hangs above it like a thing on the ground, but nobody picks it up by walking past. */
  show(k: string, s: Slot): void {
    for (const t of this.l.ground.values()) if (t.on === k) this.l.ground.delete(t.id); if (!s) return;
    const [x, y, z] = k.split(',').map(Number); this.l.lay(x + .5, y + .92, z + .5, s, k);
  }
  /** Takes the thing off it, or puts one of what is in the hand on it. */
  swap(b: Body, x: number, y: number, z: number, slot: number): void {
    const k = `${x},${y},${z}`, t = this.l.things.get(k), on = t?.k === 'stand' ? t.s[0] : null;
    if (on) { const left = b.bag.add([...on] as Stack); if (left) { this.l.say(b, 'There is no room in your bag', true); return; } this.l.setThing(x, y, z, null); this.show(k, null); return; }
    const h = b.bag.s[slot]; if (!h || !itemOf(h[0])) { this.l.say(b, 'Hold something to put it on the pedestal'); return; }
    const one = [h[0], 1, ...h.slice(2)] as Stack; b.bag.take(slot); this.l.setThing(x, y, z, { k: 'stand', s: [one] }); this.show(k, one);
  }
}
