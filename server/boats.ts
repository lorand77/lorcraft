// Boats: where they are, and who sits in them. How they move: src/sim/boat.ts.
import { BOAT, driftBoat, roomFor, waterline } from '../src/sim/boat.ts';
import { damageOf, dropsOf } from '../src/sim/items.ts';
import { restOf } from '../src/sim/arrow.ts';
import type { ToBrowser, ToServer } from '../src/net/protocol.ts';
import { AIR, defOf, isWater } from '../src/world/blocks.ts';
import type { Body, Survival } from './survival.ts';

/** How far away boats are shown, move, and can be reached; how much one takes before it is a thing again. */
const SEE = 72, AWAKE = 96, REACH = 6, WHOLE = 2.6;
/** riders: who sits in front and steers, and behind. */
interface Boat { id: number; x: number; y: number; z: number; yaw: number; vy: number; riders: number[]; seen: number; knocks: number; hitAt: number; /** Seconds a passenger is said to be somewhere else. */ lost: number }
const r = (v: number): number => Math.round(v * 1000) / 1000;

export class Boats {
  readonly all = new Map<number, Boat>(); private next = 1; private readonly l: Survival; private readonly shown = new Map<number, Map<number, number>>();
  constructor(l: Survival) { this.l = l; }
  add(x: number, y: number, z: number, yaw = 0): Boat { const b: Boat = { id: this.next++, x, y, z, yaw, vy: 0, riders: [], seen: 1, knocks: 0, hitAt: -9, lost: 0 }; this.all.set(b.id, b); return b; }
  /** The boat somebody sits in. */
  of(id: number): Boat | null { for (const b of this.all.values()) if (b.riders.includes(id)) return b; return null; }
  /** Blocks a second that somebody in a boat may cover. */
  pace(id: number): number | null { return this.of(id) ? 11 : null; }
  private reach(b: Body, q: Boat): boolean { const p = this.l.host.place(b.id); return !!p && Math.hypot(p[0] - q.x, p[1] + 1 - q.y, p[2] - q.z) < REACH; }
  /** Out of it. Whoever sat behind moves to the front. */
  leave(id: number): void { const b = this.of(id); if (b) { b.riders = b.riders.filter(q => q !== id); b.lost = 0; b.seen++; } }
  /** A browser that knows nothing yet. */
  forget(id: number): void { this.leave(id); this.shown.delete(id); }

  /** Somebody puts one on the water, or on the ground, at the block they aim at. */
  put(b: Body, m: Extract<ToServer, { t: 'boat' }>, slot: number): void {
    const w = this.l.world, p = this.l.host.place(b.id); if (b.bag.s[slot]?.[0] !== 'boat' || !p || !w.inside(m.x, m.y, m.z) || Math.hypot(p[0] - m.x - .5, p[1] + 1.5 - m.y, p[2] - m.z - .5) > REACH + 1) return;
    const x = m.x + .5, z = m.z + .5; let y = m.y; if (isWater(w.get(m.x, m.y, m.z))) { while (isWater(w.get(m.x, y + 1, m.z))) y++; const s = waterline(w, x, y, z); if (s === null) { this.l.say(b, 'No boat floats on falling water'); return; } y = s - BOAT.deep; } else y = m.y + 1.001;
    if (!roomFor(w, x, y, z)) { this.l.say(b, 'There is not enough room for a boat'); return; } if ([...this.all.values()].some(q => Math.hypot(q.x - x, q.z - z) < 1.2 && Math.abs(q.y - y) < 1)) { this.l.say(b, 'There is a boat in the way'); return; }
    b.bag.take(slot); this.add(x, y, z, m.yaw);
  }
  board(b: Body, id: number): void {
    if (!id) { this.leave(b.id); return; } const q = this.all.get(id); if (!q || q.riders.length > 1 || q.riders.includes(b.id) || b.me.asleep || !this.reach(b, q)) return;
    this.l.carts.leave(b.id); this.l.horses.leave(b.id); this.leave(b.id); q.riders.push(b.id); q.lost = 0; q.seen++;
  }
  /** Which way its bow points, says whoever steers. */
  row(b: Body, yaw: number): void { const q = this.of(b.id); if (q?.riders[0] === b.id && q.yaw !== yaw) { q.yaw = yaw; q.seen++; } }
  hit(b: Body, id: number, slot: number): void {
    const q = this.all.get(id), now = performance.now() / 1000, held = b.bag.s[slot]; if (!q || now - b.hits < restOf(held) - .12 || !this.reach(b, q)) return;
    b.hits = now; q.hitAt = this.l.time; q.knocks += Math.max(1, damageOf(held)); if (q.knocks >= WHOLE) this.off(q); else q.seen++;
  }
  off(q: Boat): void { this.all.delete(q.id); this.l.drop(q.x, q.y + .3, q.z, ['boat', 1], 0, .5); }
  /** A powder keg went off here. */
  bang(x: number, y: number, z: number, far: number): void { for (const q of [...this.all.values()]) if (Math.hypot(q.x - x, q.y - y, q.z - z) < far) this.off(q); }
  /** Lilies give way, and lie there as things. */
  private lilies(q: Boat): void {
    const w = this.l.world; for (const a of [-.55, 0, .55]) for (const c of [-.55, 0, .55]) for (const u of [.1, .5]) { const x = Math.floor(q.x + a), y = Math.floor(q.y + u), z = Math.floor(q.z + c), cell = w.get(x, y, z); if (defOf(cell).kind === 'lily' && !this.l.commit(0, 0, [x, y, z, cell, AIR], false)) for (const s of dropsOf(cell, null, Math.random)) this.l.pop(x, y, z, s); }
  }

  /** Ten times a second. */
  tick(dt: number, n: number): void {
    const l = [...this.l.bodies.values()].flatMap(b => { const p = this.l.host.place(b.id); return p ? [{ b, p }] : []; });
    for (const q of this.all.values()) {
      if (!l.some(({ p }) => Math.abs(p[0] - q.x) < AWAKE && Math.abs(p[2] - q.z) < AWAKE)) continue; q.knocks = Math.max(0, q.knocks - dt * .25);
      for (const id of [...q.riders]) { const o = l.find(v => v.b.id === id); if (!o || o.b.me.dead || o.b.me.asleep) this.leave(id); }
      const first = l.find(v => v.b.id === q.riders[0]), second = l.find(v => v.b.id === q.riders[1]); let moved = false;
      if (first) {                                                            // it is where the one who steers is; teleported away, the boat stays
        const p = first.p, d = Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z); if (d > 24) this.leave(first.b.id); else if (d > .004) { q.x = p[0]; q.y = p[1]; q.z = p[2]; q.vy = 0; moved = true; this.lilies(q); }
      } else if (!q.riders.length) moved = driftBoat(this.l.world, q, dt);
      if (second && q.riders[1] === second.b.id) { const far = Math.hypot(second.p[0] - q.x, second.p[1] - q.y, second.p[2] - q.z); q.lost = far > 8 ? q.lost + dt : 0; if (far > 30 || q.lost > 2) this.leave(second.b.id); }
      if (moved && n % 2 === 0) q.seen++; else if (moved && !first) q.seen++;
    }
    for (const { b, p } of l) {
      let s = this.shown.get(b.id); if (!s) this.shown.set(b.id, s = new Map()); const out: Extract<ToBrowser, { t: 'boats' }>['l'] = [], gone: number[] = [], near = (q: Boat, far: number): boolean => Math.abs(q.x - p[0]) < far && Math.abs(q.z - p[2]) < far;
      for (const q of this.all.values()) if (s.get(q.id) !== q.seen && near(q, SEE)) { s.set(q.id, q.seen); out.push([q.id, r(q.x), r(q.y), r(q.z), r(q.yaw), q.riders[0] ?? 0, q.riders[1] ?? 0, this.l.time - q.hitAt < .25 ? 1 : 0]); }
      for (const id of s.keys()) { const q = this.all.get(id); if (!q || !near(q, SEE + 12)) { s.delete(id); gone.push(id); } }
      if (out.length || gone.length) this.l.host.send(b.id, { t: 'boats', l: out, gone });
    }
  }
  list(): number[][] { return [...this.all.values()].map(q => [r(q.x), r(q.y), r(q.z), r(q.yaw)]); }
  load(l: unknown): void { if (Array.isArray(l)) for (const q of l) if (Array.isArray(q) && q.length === 4 && q.every(Number.isFinite)) this.add(q[0], q[1], q[2], q[3]); }
}
