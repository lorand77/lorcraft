// Horses: who sits on which, how one comes to trust somebody, saddles, and ropes (for every animal that doesn't bite).
// What makes a horse special: src/sim/horse.ts. Without a saddle, or while it is wild, the horse goes where it wants and the rider with it; with
// one, the browser of the rider moves the two of them like somebody on foot, and the horse is wherever its rider is.
import { ANIMALS, HORSE } from '../src/sim/animals.ts';
import { LIKES, ROPE, speedOf, steers, TRY } from '../src/sim/horse.ts';
import { defOf } from '../src/world/blocks.ts';
import type { MobMore } from '../src/net/protocol.ts';
import type { Animal } from './animals.ts';
import type { Body, Survival } from './survival.ts';

/** How far away an animal can be reached. */
const REACH = 6;
export class Horses {
  private readonly l: Survival;
  constructor(l: Survival) { this.l = l; l.animals.led = (a, dt) => this.led(a, dt); l.animals.onLeave = a => this.fallOff(a); }
  /** The horse somebody sits on. */
  of(id: number): Animal | null { for (const a of this.l.animals.all.values()) if (a.rider === id) return a; return null; }
  /** How fast somebody may be on a horse: blocks a second, with some room. */
  pace(id: number): number | null { const a = this.of(id); return a?.tack ? speedOf(a.tack) * 1.3 + 1.5 : null; }
  private reach(b: Body, a: Animal): boolean { const p = this.l.host.place(b.id); return !!p && Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) < REACH; }
  /** What the browsers must know about it, besides where it is. */
  more(a: Animal): MobMore | null { return a.tack || a.rope ? { ...(a.tack ? { horse: a.tack } : {}), ...(a.rider ? { rider: a.rider } : {}), ...(a.rope ? { rope: a.rope } : {}) } : null; }
  /** Something changed that must be saved together with the bags. */
  private changed(a: Animal): void { a.seen++; a.saved = false; a.now = true; }

  // ---------- riding ----------
  mount(b: Body, id: number): void {
    if (!id) { this.leave(b.id); return; } const a = this.l.animals.all.get(id);
    if (!a?.tack || a.rider || a.rope || b.me.asleep || this.l.animals.isYoung(a) || !this.reach(b, a)) return;
    this.l.carts.leave(b.id); this.l.boats.leave(b.id); this.leave(b.id); a.rider = b.id; a.lost = 0; a.left = 1.8 + Math.random() * 2.2; a.walking = false; a.love = 0; a.seen++;
    if (!a.tack.tame) this.l.host.tell({ t: 'neigh', at: [a.x, a.y, a.z] });
  }
  leave(id: number): void { const a = this.of(id); if (a) { a.rider = 0; a.wait = 4; a.walking = false; a.seen++; a.saved = false; } }
  /** Does it let them stay? */
  private decide(a: Animal, b: Body): void {
    const t = a.tack!; if (Math.random() * 100 < t.trust) { t.tame = true; a.glad = 4; this.changed(a); this.l.deeds.add(b.id, 'tamed', ANIMALS[a.kind].name.toLowerCase()); this.l.say(b, 'It trusts you now! With a saddle on its back it goes where you want. The farmers sell saddles.'); return; }
    t.trust = Math.min(100, t.trust + TRY); this.changed(a); this.leave(b.id); a.flee = 2; this.l.host.tell({ t: 'neigh', at: [a.x, a.y, a.z] });
    this.l.say(b, 'It threw you off, but it trusts you a little more now. Try again, or give it an apple or a carrot.');
  }

  // ---------- food, saddle, rope ----------
  /** Somebody clicks an animal with something in the hand. true: that was for us. */
  gets(b: Body, a: Animal, slot: number): boolean {
    const id = b.bag.s[slot]?.[0], k = ANIMALS[a.kind], t = a.tack, name = k.name.toLowerCase(), A = this.l.animals; if (!id || !this.reach(b, a)) return false;
    if (id === 'rope') {
      if (a.rope) this.untack(b, a.id, 'rope'); else if (k.fierce || k.lives) this.l.say(b, `No rope holds a ${name}`); else if (!a.rider) { b.bag.take(slot); a.rope = b.id; this.changed(a); }
      return true;
    }
    if (!t) return false;
    if (id === 'saddle') {
      if (A.isYoung(a)) this.l.say(b, 'It is too young for a saddle'); else if (!t.tame) this.l.say(b, 'First it has to trust you: get on, again and again, until it lets you stay'); else if (t.saddle) this.l.say(b, 'It has a saddle already'); else { b.bag.take(slot); t.saddle = true; a.walking = false; this.changed(a); }
      return true;
    }
    if (!Object.hasOwn(LIKES, id) || A.isYoung(a)) return false;
    if (a.hp < k.hp) a.hp = Math.min(k.hp, a.hp + 4); else if (!t.tame && t.trust < 100) t.trust = Math.min(100, t.trust + LIKES[id]); else if (!t.tame) { this.l.say(b, 'It isn\'t hungry, and it likes you: get on!'); return true; } else if (id === k.eats) return false; else { this.l.say(b, 'This horse isn\'t hungry now'); return true; }
    b.bag.take(slot); this.changed(a); return true;
  }
  /** Takes the saddle or the rope off; it goes into the bag. */
  untack(b: Body, id: number, what: 'saddle' | 'rope'): void {
    const a = this.l.animals.all.get(id); if (!a || a.rider || !this.reach(b, a)) return;
    if (what === 'rope' && a.rope) { a.rope = null; this.back(b, 'rope'); this.changed(a); } else if (what === 'saddle' && a.tack?.saddle) { a.tack.saddle = false; this.back(b, 'saddle'); this.changed(a); }
  }
  private back(b: Body, id: string): void { const left = b.bag.add([id, 1]), p = this.l.host.place(b.id); if (left && p) this.l.drop(p[0], p[1] + .5, p[2], left, 0, .5); }
  /** Ties everything somebody leads to a fence. */
  tie(b: Body, x: number, y: number, z: number): void {
    const p = this.l.host.place(b.id); if (!p || !this.l.world.inside(x, y, z) || defOf(this.l.world.get(x, y, z)).kind !== 'fence' || Math.hypot(p[0] - x - .5, p[1] + 1 - y, p[2] - z - .5) > REACH) return;
    for (const a of this.l.animals.all.values()) if (a.rope === b.id) { a.rope = [x, y, z]; this.changed(a); }
  }
  /** The rope breaks, or its end is gone: it lies there. */
  private snap(a: Animal): void { a.rope = null; this.changed(a); this.l.drop(a.x, a.y + .6, a.z, ['rope', 1], 0, .5); }
  /** An animal is gone: what it wore lies on the ground. */
  private fallOff(a: Animal): void { a.rider = 0; if (a.tack?.saddle) this.l.drop(a.x, a.y + .6, a.z, ['saddle', 1], 0, .5); if (a.rope) this.l.drop(a.x, a.y + .6, a.z, ['rope', 1], 0, .5); }

  // ---------- where they go ----------
  /** Called for every animal that would else walk about. true: it knew what to do. */
  private led(a: Animal, dt: number): boolean {
    const A = this.l.animals;
    if (a.rider && a.tack && !a.tack.tame) {                                    // it bucks, until it has had enough
      a.left -= dt; if (Math.random() < dt * 2.2) a.yaw += (Math.random() - .5) * 3.4; if (!A.stride(a, 5.5, dt)) a.yaw += 1.4 + Math.random() * 1.4; a.seen++;
      const b = this.l.bodies.get(a.rider); if (a.left <= 0 && b) this.decide(a, b); return true;
    }
    if (a.rope) {
      const led = typeof a.rope === 'number', b = led ? this.l.bodies.get(a.rope as number) : null, to = led ? b && !b.me.dead ? this.l.host.place(b.id) : null : [(a.rope as number[])[0] + .5, (a.rope as number[])[1], (a.rope as number[])[2] + .5];
      if (!to || (!led && defOf(this.l.world.get(...(a.rope as [number, number, number]))).kind !== 'fence')) { this.snap(a); return false; }
      const d = Math.hypot(to[0] - a.x, to[2] - a.z); if (d > ROPE.breaks || Math.abs(to[1] - a.y) > 9) { this.snap(a); return false; }
      if (d > (led ? ROPE.slack : ROPE.post)) { a.yaw = Math.atan2(to[0] - a.x, -(to[2] - a.z)); a.seen++; const v = led ? Math.min(12, 2.5 + (d - ROPE.slack) * 1.8) : 2, n = Math.ceil(v * dt / .3); for (let i = 0; i < n; i++) if (!A.stride(a, v, dt / n)) break; return true; }
      return led;
    }
    return !!a.tack?.saddle && a.flee <= 0 && a.love <= 0;                       // with a saddle on it waits where you left it
  }
  /** Ten times a second, before the animals move: the horses that somebody steers. */
  tick(dt: number): void {
    for (const a of this.l.animals.all.values()) {
      if (!a.rider) continue; const b = this.l.bodies.get(a.rider), p = b && this.l.host.place(b.id); if (!b || !p || b.me.dead || b.me.asleep) { this.leave(a.rider); continue; }
      const d = Math.hypot(p[0] - a.x, p[1] - a.y, p[2] - a.z);
      if (steers(a.tack)) { if (d > 34) { this.leave(b.id); continue; } if (d > .004 || Math.abs(p[3] - a.yaw) > .01) { a.x = p[0]; a.y = p[1]; a.z = p[2]; a.yaw = p[3]; a.seen++; a.saved = false; } }      // teleported away: the horse stays
      else { a.lost = d > 7 ? a.lost + dt : 0; if (d > 30 || a.lost > 2.5) this.leave(b.id); }
    }
  }
}
