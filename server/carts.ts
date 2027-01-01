// Minecarts: where they roll, who sits in them. How they roll: src/sim/cart.ts.
import { bump, CART, cartPose, isRail, stepCart, type Cart } from '../src/sim/cart.ts';
import { damageOf } from '../src/sim/items.ts';
import { restOf } from '../src/sim/arrow.ts';
import type { ToBrowser, ToServer } from '../src/net/protocol.ts';
import type { Body, Survival } from './survival.ts';

/** How far away carts are shown, roll, and can be reached; how much a cart takes before it comes off the rails. */
const SEE = 72, ROLL = 96, REACH = 6, WHOLE = 2.6;
interface Rolling extends Cart { /** Goes up when the browsers should hear of it. */ seen: number; knocks: number; /** When it was last hit. */ hitAt: number; /** Seconds the rider is said to be somewhere else. */ lost: number; /** When somebody got out. */ outAt: number }
const r = (v: number): number => Math.round(v * 1000) / 1000;

export class Carts {
  readonly all = new Map<number, Rolling>(); private next = 1; private readonly l: Survival; private readonly shown = new Map<number, Map<number, number>>();
  constructor(l: Survival) { this.l = l; }
  add(x: number, y: number, z: number, s = .5, v = 0): Rolling { const c: Rolling = { id: this.next++, x, y, z, s, v, rider: 0, go: 0, yaw: 0, seen: 1, knocks: 0, hitAt: -9, lost: 0, outAt: -9 }; this.all.set(c.id, c); return c; }
  /** The cart somebody sits in. */
  of(id: number): Rolling | null { for (const c of this.all.values()) if (c.rider === id) return c; return null; }
  private at(c: Cart): [number, number, number] { return isRail(this.l.world.get(c.x, c.y, c.z)) ? cartPose(this.l.world, c).at : [c.x + .5, c.y + .1, c.z + .5]; }
  private reach(b: Body, c: Cart): boolean { const p = this.l.host.place(b.id), q = this.at(c); return !!p && Math.hypot(p[0] - q[0], p[1] + 1 - q[1], p[2] - q[2]) < REACH; }
  leave(id: number): void { const c = this.of(id); if (c) { c.rider = c.go = 0; c.outAt = this.l.time; c.seen++; } }
  /** A browser that knows nothing yet. */
  forget(id: number): void { this.leave(id); this.shown.delete(id); }

  /** Somebody puts a cart on a rail. true: it left the bag. */
  put(b: Body, m: Extract<ToServer, { t: 'cart' }>, slot: number): void {
    const w = this.l.world, p = this.l.host.place(b.id); if (b.bag.s[slot]?.[0] !== 'minecart' || !p || !w.inside(m.x, m.y, m.z) || !isRail(w.get(m.x, m.y, m.z)) || Math.hypot(p[0] - m.x - .5, p[1] + 1 - m.y, p[2] - m.z - .5) > REACH) return;
    if ([...this.all.values()].some(c => { const q = this.at(c); return Math.hypot(q[0] - m.x - .5, q[1] - m.y, q[2] - m.z - .5) < 1; })) { this.l.say(b, 'There is a cart in the way'); return; }
    b.bag.take(slot); this.add(m.x, m.y, m.z);
  }
  ride(b: Body, id: number): void {
    if (!id) { this.leave(b.id); return; } const c = this.all.get(id); if (!c || c.rider || b.me.asleep || !this.reach(b, c)) return;
    this.leave(b.id); c.rider = b.id; c.go = 0; c.lost = 0; c.seen++;
  }
  steer(b: Body, go: number, yaw: number): void { const c = this.of(b.id); if (c && (c.go !== go || c.yaw !== yaw)) { c.go = go; c.yaw = yaw; c.seen++; } }
  hit(b: Body, id: number, slot: number): void {
    const c = this.all.get(id), now = performance.now() / 1000, held = b.bag.s[slot]; if (!c || now - b.hits < restOf(held) - .12 || !this.reach(b, c)) return;
    b.hits = now; c.hitAt = this.l.time; c.knocks += Math.max(1, damageOf(held)); if (c.knocks >= WHOLE) this.off(c); else c.seen++;
  }
  /** It lies on the ground as a thing. */
  off(c: Cart): void { const [x, y, z] = this.at(c); this.all.delete(c.id); this.l.drop(x, y + .2, z, ['minecart', 1], 0, .5); }
  /** A powder keg went off here. */
  bang(x: number, y: number, z: number, far: number): void { for (const c of [...this.all.values()]) { const q = this.at(c); if (Math.hypot(q[0] - x, q[1] - y, q[2] - z) < far) this.off(c); } }

  /** Ten times a second. */
  tick(dt: number, n: number): void {
    const w = this.l.world, l = [...this.l.bodies.values()].flatMap(b => { const p = this.l.host.place(b.id); return p ? [{ b, p }] : []; });
    const awake = [...this.all.values()].filter(c => l.some(({ p }) => Math.abs(p[0] - c.x) < ROLL && Math.abs(p[2] - c.z) < ROLL));
    for (const c of awake) {
      if (c.rider) {
        const o = l.find(q => q.b.id === c.rider), q = this.at(c); if (!o || o.b.me.dead || o.b.me.asleep) this.leave(c.rider);
        else { const far = Math.hypot(o.p[0] - q[0], o.p[1] - q[1], o.p[2] - q[2]); c.lost = far > 7 ? c.lost + dt : 0; if (far > 24 || c.lost > 2) this.leave(c.rider); }      // teleported away
      }
      c.knocks = Math.max(0, c.knocks - dt * .25); const was = c.v, rail = w.get(c.x, c.y, c.z); if (!isRail(rail)) { this.off(c); continue; }
      if (!c.rider && this.l.time - c.outAt > 1) for (const { b, p } of l) {     // whoever walks into an empty one pushes it, but not by getting out
        if (b.me.dead || b.me.asleep || this.of(b.id)) continue; const q = cartPose(w, c), dx = q.at[0] - p[0], dz = q.at[2] - p[2]; if (Math.hypot(dx, dz) > CART.half + .27 || Math.abs(p[1] - q.at[1]) > 1.1) continue;
        const to = dx * q.way[0] + dz * q.way[2] < 0 ? -1 : 1; if (c.v * to < 2.5) c.v = 2.5 * to;
      }
      stepCart(w, c, dt); if ((c.v !== was && (!c.v || !was || Math.sign(c.v) !== Math.sign(was))) || (c.v && n % 4 === 0)) c.seen++;
    }
    for (const c of awake) if (c.v && this.all.has(c.id)) for (const o of this.all.values()) if (o !== c && Math.abs(o.x - c.x) < 3 && Math.abs(o.z - c.z) < 3 && Math.abs(o.y - c.y) < 3 && isRail(w.get(o.x, o.y, o.z)) && isRail(w.get(c.x, c.y, c.z)) && bump(w, c, o)) { c.seen++; o.seen++; }
    for (const { b, p } of l) {
      let s = this.shown.get(b.id); if (!s) this.shown.set(b.id, s = new Map()); const out: Extract<ToBrowser, { t: 'carts' }>['l'] = [], gone: number[] = [], near = (c: Cart, far: number): boolean => Math.abs(c.x - p[0]) < far && Math.abs(c.z - p[2]) < far;
      for (const c of this.all.values()) if (s.get(c.id) !== c.seen && near(c, SEE)) { s.set(c.id, c.seen); out.push([c.id, c.x, c.y, c.z, r(c.s), r(c.v), c.rider, c.go, r(c.yaw), this.l.time - c.hitAt < .25 ? 1 : 0]); }
      for (const id of s.keys()) { const c = this.all.get(id); if (!c || !near(c, SEE + 12)) { s.delete(id); gone.push(id); } }
      if (out.length || gone.length) this.l.host.send(b.id, { t: 'carts', l: out, gone });
    }
  }
  list(): number[][] { return [...this.all.values()].map(c => [c.x, c.y, c.z, r(c.s), r(c.v)]); }
  load(l: unknown): void { if (Array.isArray(l)) for (const q of l) if (Array.isArray(q) && q.length === 5 && q.every(Number.isFinite)) this.add(q[0], q[1], q[2], Math.max(0, Math.min(1, q[3])), q[4]); }
}
