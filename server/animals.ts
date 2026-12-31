// Cows, sheep and chickens, and the ones that bite: wolves, bears and boars. Herds, bears and boars appear the first time
// somebody comes near, and stay: every one is saved. Wolves come in the night and are gone in the morning.
// Only animals near a player move.
import { FLAME } from '../src/world/burns.ts';
import { ANIMALS, BEAR, BOAR, CROWD, GROW, HORSE, LOVE, PAUSE, SHEEP, SMALL, WOLF, WOOL, type AnimalKind } from '../src/sim/animals.ts';
import { solidAt } from '../src/sim/arrow.ts';
import { current, DRIFT } from '../src/sim/current.ts';
import { cleanTack, COATS, foalOf, steers, wildHorse, type Tack } from '../src/sim/horse.ts';
import { groundAt } from '../src/sim/ground.ts';
import { BIRCH, FOREST, MOUNTAIN, PLAINS, SNOW as SNOWFIELD, spot, TAIGA } from '../src/gen/land.ts';
import { GLOW } from '../src/world/light.ts';
import { hash, Rng } from '../src/gen/noise.ts';
import { AIR, blockId, defOf, idOf } from '../src/world/blocks.ts';
import type { Cells } from '../src/world/placement.ts';
import type { Store } from './store.ts';
import type { ServerWorld } from './world.ts';

export interface Animal { id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; flee: number; wait: number; walking: boolean; hurt: number; /** How far it has fallen, and seconds until lava burns it again. */ fell: number; hot: number; /** Goes up when it moves, turns or is hit. */ seen: number; saved: boolean;
  /** When it is grown up, and when it can have young again (the world's clock); how many seconds it still looks for another one, and who fed it. */ young: number; rest: number; love: number; by: number; /** A sheep: when its wool is back, 0: it has it. */ bare: number;
  /** A horse: what it is like, and who sits on it (0: nobody; horses.ts). */ tack: Tack | null; rider: number; /** Its rope: held by a player, or tied to the fence there. */ rope: number | [number, number, number] | null; /** Seconds its rider is said to be somewhere else, and of being glad. */ lost: number; glad: number; /** Must be saved with the bags, not only now and then. */ now: boolean;
  // only the fierce ones:
  does: 'calm' | 'circle' | 'dash' | 'back' | 'aim' | 'charge' | 'rest' | 'hunt' | 'flee'; /** Seconds until it does something else. */ left: number; /** The player it is after, 0: nobody. */ after: number; /** Seconds since it last got somebody. */ since: number; /** Seconds until it can bite again, until it growls again, and of growling now. */ next: number; quiet: number; voice: number; side: number; pack: Pack | null }
/** Wolves that came together. They leave in the morning, and run when half of them are dead. */
interface Pack { size: number; all: Animal[] }
/** Somebody an animal could go for. ok: not dead, and not just back from the dead. */
export interface Prey { id: number; x: number; y: number; z: number; ok: boolean; sneaks: boolean; /** What is in their hands. */ holds?: readonly string[] }
const LAVA = blockId('lava'), HAY = blockId('hay_bale'), CHICKEN = 2;
const NEAR = 60, SQUARE = 48, GRASS = blockId('grass'), SNOW = blockId('snow'), OUTSIDE = new Set([GRASS, SNOW, blockId('dirt'), blockId('stone'), blockId('gravel'), blockId('sand')]);
/** Seconds of play until a square whose animals are all gone gets new ones. */
const AGAIN = 3600;

export class Animals {
  readonly all = new Map<number, Animal>();
  private readonly herds = new Map<string, number>(); private readonly newHerds: [number, number, number][] = [];
  /** The world's clock. */ time = 0;
  private next = 1; private readonly gone: number[] = [];
  private readonly world: ServerWorld; private readonly store: Store;
  constructor(world: ServerWorld, store: Store) {
    this.world = world; this.store = store;
    for (const r of store.all<{ id: number; kind: number; x: number; y: number; z: number; hp: number; young: number; rest: number; bare: number; more: string | null }>('SELECT * FROM animals')) if (ANIMALS[r.kind]) { const a = this.add(r.kind, r.x, r.y, r.z, r.hp, r.id); a.saved = true; a.young = r.young; a.rest = r.rest; a.bare = r.bare; const m = JSON.parse(r.more ?? '{}') as { horse?: unknown; rope?: unknown }; a.tack = cleanTack(r.kind, m.horse, Math.random); a.rope = Array.isArray(m.rope) && m.rope.length === 3 && m.rope.every(Number.isInteger) ? m.rope as [number, number, number] : m.rope ? -1 : null; }                 // -1: nobody holds it any more, so it falls
    for (const r of store.all<{ gx: number; gz: number; time: number }>('SELECT * FROM herds')) this.herds.set(`${r.gx},${r.gz}`, r.time);
  }
  add(kind: number, x: number, y: number, z: number, hp = ANIMALS[kind].hp, id = this.next): Animal {
    this.next = Math.max(this.next, id + 1);
    const a: Animal = { id, kind, x, y, z, yaw: Math.random() * 6.28, hp, flee: 0, wait: Math.random() * 5, walking: false, hurt: 0, fell: 0, hot: 0, seen: 1, saved: false, young: 0, rest: 0, love: 0, by: 0, bare: 0, does: 'calm', left: 0, after: 0, since: 0, next: 0, quiet: 0, voice: 0, side: Math.random() < .5 ? 1 : -1, pack: null, tack: kind === HORSE ? wildHorse(Math.random) : null, rider: 0, rope: null, lost: 0, glad: 0, now: false };
    this.all.set(id, a); return a;
  }
  remove(a: Animal): void { this.all.delete(a.id); if (a.rider || a.rope || a.tack?.saddle) this.onLeave(a); if (!a.pack) this.gone.push(a.id); else a.pack.all = a.pack.all.filter(q => q !== a); }
  /** An animal got somebody. */
  onBite: (who: number, a: Animal) => void = () => {};
  /** It is gone: what it wore falls down (horses.ts). */ onLeave: (a: Animal) => void = () => {};
  /** Horses with somebody on them, and what is on a rope (horses.ts). true: it knew where to go. */ led: (a: Animal, dt: number) => boolean = () => false;
  /** An animal died of a fall. */
  onFall: (a: Animal) => void = () => {};

  /** New herds around a player: at most one square at a time. time: the world's clock. */
  populate(px: number, pz: number, time: number): void {
    const gx0 = Math.floor(px / SQUARE), gz0 = Math.floor(pz / SQUARE);
    for (let gx = gx0 - 1; gx <= gx0 + 1; gx++) for (let gz = gz0 - 1; gz <= gz0 + 1; gz++) {
      const k = `${gx},${gz}`, was = this.herds.get(k); if (was !== undefined && time - was < AGAIN) continue;
      this.herds.set(k, time); this.newHerds.push([gx, gz, time]);
      if (this.wild(gx, gz, was ?? 0)) return;
      if (was !== undefined && [...this.all.values()].some(a => Math.floor(a.x / SQUARE) === gx && Math.floor(a.z / SQUARE) === gz)) return;
      if (this.horses(gx, gz, was ?? 0)) return;
      const m = this.world.maker, r = new Rng(hash(m.seed + 500, gx, Math.floor(was ?? 0), gz)); if (!r.chance(0.5)) return;
      const kind = r.int(3), x = (gx + 0.2 + r.next() * 0.6) * SQUARE, z = (gz + 0.2 + r.next() * 0.6) * SQUARE;
      for (let n = r.range(2, 4); n > 0; n--) {
        const ax = Math.floor(x + r.range(-5, 5)), az = Math.floor(z + r.range(-5, 5)), y = m.ground(ax, az), on = idOf(this.world.get(ax, y, az));
        const free = (u: number): boolean => { const c = this.world.get(ax, y + u, az); return c === AIR || defOf(c).kind === 'plant'; };
        if ((on === GRASS || on === SNOW) && free(1) && free(2)) this.add(kind, ax + 0.5, y + 1, az + 0.5);
      }
      return;
    }
  }
  private readonly o = spot();
  private biome(x: number, z: number): number { const l = this.world.maker.land; return l.biome(l.at(x, z, this.o), x, z, 0); }
  /** Free ground under the open sky? Then the height to stand at. */
  private open(x: number, z: number): number | null {
    const y = this.world.maker.ground(x, z), on = idOf(this.world.get(x, y, z)), free = (u: number): boolean => { const c = this.world.get(x, y + u, z); return c === AIR || defOf(c).kind === 'plant'; };
    return OUTSIDE.has(on) && free(1) && free(2) ? y + 1 : null;
  }
  /** Far enough from villages and from where players begin? */
  private lonely(x: number, z: number): boolean { const m = this.world.maker, [a, , b] = m.start(0); return !m.sites.closest('village', x, z, 110) && Math.hypot(x - a, z - b) > 80; }
  /** A bear or some boars instead of a herd, in some squares of woods, mountains and plains. */
  private wild(gx: number, gz: number, was: number): boolean {
    const r = new Rng(hash(this.world.maker.seed + 501, gx, Math.floor(was), gz)), x = Math.floor((gx + .5) * SQUARE), z = Math.floor((gz + .5) * SQUARE), b = this.biome(x, z), luck = r.next();
    const kind = luck < (b === FOREST || b === BIRCH || b === TAIGA || b === MOUNTAIN ? .06 : 0) ? BEAR : luck > (b === FOREST || b === BIRCH ? .84 : b === PLAINS || b === TAIGA ? .92 : 1) ? BOAR : 0;
    if (!kind || !this.lonely(x, z) || [...this.all.values()].some(a => Math.floor(a.x / SQUARE) === gx && Math.floor(a.z / SQUARE) === gz)) return false;
    let n = kind === BEAR ? 1 : r.range(1, 3); const all = n;
    for (let k = 0; k < 12 && n; k++) { const ax = x + r.range(-7, 7), az = z + r.range(-7, 7), y = this.open(ax, az); if (y !== null) { this.add(kind, ax + .5, y, az + .5); n--; } }
    return n < all;
  }
  /** Wild horses instead of another herd, in one of nine squares of the plains. */
  private horses(gx: number, gz: number, was: number): boolean {
    const r = new Rng(hash(this.world.maker.seed + 502, gx, Math.floor(was), gz)), x = Math.floor((gx + .5) * SQUARE), z = Math.floor((gz + .5) * SQUARE); if (!r.chance(.11) || this.biome(x, z) !== PLAINS) return false;
    let n = r.range(2, 5); const all = n, coat = r.int(COATS.length);
    for (let k = 0; k < 16 && n; k++) { const ax = x + r.range(-9, 9), az = z + r.range(-9, 9), y = this.open(ax, az); if (y !== null) { this.add(HORSE, ax + .5, y, az + .5).tack = wildHorse(() => r.next(), coat); n--; } }
    return n < all;
  }
  /** Tries to let a pack of wolves come near somebody who is outside at night, in woods or snow, away from lamps and villages. */
  prowl(p: Prey): boolean {
    if ([...this.all.values()].some(a => a.pack && Math.hypot(a.x - p.x, a.z - p.z) < 100)) return false;
    const way = Math.random() * 6.28, far = 28 + Math.random() * 12, x = Math.floor(p.x + Math.sin(way) * far), z = Math.floor(p.z + Math.cos(way) * far), b = this.biome(x, z), y = this.world.maker.ground(x, z);
    if (![FOREST, BIRCH, TAIGA, SNOWFIELD].includes(b) || Math.abs(y - p.y) > 14 || !this.lonely(x, z)) return false;
    for (let a = -9; a <= 9; a++) for (let c = -9; c <= 9; c++) for (let u = -3; u <= 6; u++) if (GLOW[this.world.get(x + a, y + u, z + c)] > 6) return false;
    return this.packAt(x, z, 3 + Math.min(2, Math.floor(Math.random() * Math.random() * 3.6))) > 1;                     // mostly three, seldom five
  }
  /** Puts down a pack. Returns how many there was room for. */
  packAt(x: number, z: number, size: number): number {
    const pack: Pack = { size: 0, all: [] };
    for (let k = 0; k < 20 && pack.size < size; k++) { const ax = x + Math.floor(Math.random() * 7) - 3, az = z + Math.floor(Math.random() * 7) - 3, y = this.open(ax, az); if (y === null) continue; const a = this.add(WOLF, ax + .5, y, az + .5); a.pack = pack; pack.all.push(a); pack.size++; }
    return pack.size;
  }

  // ---------- the fierce ones ----------
  private growl(a: Animal): void { if (a.quiet > 0) return; a.quiet = 7; a.voice = .5; a.seen++; }
  /** Its teeth, or its tusks, if somebody is near enough and there is no wall in between. */
  private bite(a: Animal, k: AnimalKind, p: Prey): boolean {
    const f = k.fierce!; if (a.next > 0 || Math.hypot(p.x - a.x, p.z - a.z) > f.reach || Math.abs(p.y - a.y) > 1.6) return false;
    for (const q of [.25, .5, .75]) if (solidAt(this.world, a.x + (p.x - a.x) * q, a.y + .6 + (p.y + .5 - a.y) * q, a.z + (p.z - a.z) * q)) return false;
    a.next = a.kind === BEAR ? 1.9 : 1.3; a.since = 0; this.onBite(p.id, a); return true;
  }
  /** Decides what a fierce animal does. true: it has moved. */
  private hunt(a: Animal, k: AnimalKind, dt: number, prey: readonly Prey[], night: boolean): boolean {
    const f = k.fierce!, away = a.kind === WOLF ? 34 : 20, far = (p: Prey): number => Math.hypot(p.x - a.x, p.z - a.z);
    a.left -= dt; a.next -= dt; a.quiet -= dt; a.since += dt; if (a.voice > 0) { a.voice -= dt; a.seen++; }
    let p = prey.find(q => q.id === a.after && q.ok) ?? null; if (p && (far(p) > away || a.since > 25)) { p = null; a.left = 12; }        // too far, or it can't get there: it gives up for a while
    const to = (q: Prey, turn = 0): void => { a.yaw = Math.atan2(q.x - a.x, -(q.z - a.z)) + turn; a.seen++; };
    /** Goes on; a wall or a drop in the way: tries to get around it. */
    const run = (v: number): boolean => { if (this.go(a, k, v, dt)) return true; const yaw = a.yaw; for (const t of [.9, 1.7]) { a.yaw = yaw + t * a.side; if (this.go(a, k, v, dt)) return true; } a.side = -a.side; return false; };
    if (a.pack && !night && a.does !== 'flee') { a.does = 'flee'; a.left = 99; }
    if (a.does === 'flee') {
      const near = prey.reduce<Prey | null>((b, q) => !b || far(q) < far(b) ? q : b, null); if (near) to(near, Math.PI);
      // After ten seconds nearer is enough: water or a cliff may be in its way. By day it is gone after 15 wherever it is, or one stuck between trees would stand there all day.
      if (a.pack && (!near || far(near) > (a.left < 89 ? 20 : 38) || (!night && a.left < 84))) { this.remove(a); return true; }
      if (a.left <= 0) { a.does = 'calm'; a.left = 6; } else run(k.run); return true;
    }
    if (a.does !== 'calm' && !p) { a.does = 'calm'; a.after = 0; if (a.left < 3) a.left = 3; }
    if (a.does === 'calm') {
      if (a.left > 0) return false;
      const see = prey.filter(q => q.ok && Math.abs(q.y - a.y) < 6).sort((q, w) => far(q) - far(w))[0]; if (!see) return false;
      const d = far(see) * (see.sneaks ? 2 : 1);
      if (d < f.sees) this.anger(a, see.id);
      else if (a.kind === BEAR && d < f.sees * 2) { this.growl(a); if (a.voice > 0) { to(see); return true; } }                       // a warning
      return false;
    }
    const d = far(p!);
    if (a.kind === WOLF) {
      if (a.does === 'dash') { to(p!); if (this.bite(a, k, p!)) { a.does = 'back'; a.left = .8; } else if (a.left <= 0) { a.does = 'circle'; a.left = 1 + Math.random() * 2; } else if (d > 1) run(f.rush); return true; }
      if (a.does === 'back') { to(p!, Math.PI + a.side * .5); run(k.run); if (a.left <= 0) { a.does = 'circle'; a.left = 1 + Math.random() * 2.5; } return true; }
      if (d > 8) { to(p!); run(k.run); } else { to(p!, a.side * (d < 4.5 ? 1.95 : d > 6 ? 1.2 : 1.55)); run(3.6); if (a.left <= 0) { a.does = 'dash'; a.left = 2.5; this.growl(a); } }
    } else if (a.kind === BEAR) { to(p!); if (!this.bite(a, k, p!) && d > 1.1) run(a.next > .7 ? 1.5 : f.rush); }
    else if (a.does === 'aim') { to(p!); if (a.left <= 0) { a.does = 'charge'; a.left = 1.5; } }
    else if (a.does === 'charge') { const got = this.bite(a, k, p!); if (got || !this.go(a, k, f.rush, dt) || a.left <= 0) { a.does = 'rest'; a.left = got ? 1.2 : 1.8; } }
    else if (a.left <= 0) { if (a.hp <= 4) { a.does = 'flee'; a.left = 8; } else { a.does = 'aim'; a.left = .6; this.growl(a); } }          // it got its breath back
    return true;
  }
  /** Now it is after somebody; wolves tell each other. */
  private anger(a: Animal, who: number): void {
    for (const q of a.pack?.all ?? [a]) if (q.does === 'calm') { q.after = who; q.since = 0; q.does = q.kind === WOLF ? 'circle' : q.kind === BEAR ? 'hunt' : 'aim'; q.left = q.kind === WOLF ? 1.5 + Math.random() * 2.5 : .6; }
    this.growl(a);
  }

  /** One step the way it looks. false: something is in the way. */
  private go(a: Animal, k: AnimalKind, v: number, dt: number): boolean {
    const w = this.world, dx = Math.sin(a.yaw), dz = -Math.cos(a.yaw), x = a.x + dx * v * dt, z = a.z + dz * v * dt, front = k.half + 0.1;
    const g = groundAt(w, a.x + dx * (front + v * dt), a.y, a.z + dz * (front + v * dt)), here = groundAt(w, x, a.y, z);
    const wet = defOf(w.get(Math.floor(x + dx * front), Math.floor((g ?? a.y) - 0.1), Math.floor(z + dz * front))).kind === 'liquid', was = defOf(w.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z))).kind === 'liquid';
    if (g === null || here === null || g > a.y + 1.05 || here > a.y + 1.05 || g < a.y - 2.1 || (wet && !was)) return false;
    a.x = x; a.z = z; if (here > a.y) a.y = here; a.seen++; a.saved = false; return true;
  }
  /** The same for horses.ts. */
  stride(a: Animal, v: number, dt: number): boolean { return this.go(a, ANIMALS[a.kind], v, dt); }
  /** Pushes it a little, but not into a wall or a fence. safe: nor over an edge. */
  private nudge(a: Animal, dx: number, dz: number, safe = false): void {
    const half = this.body(a)[0], free = (x: number, z: number): boolean => { const g = groundAt(this.world, x, a.y, z); return g === null ? !safe : g <= a.y + .6 && !(safe && g < a.y - 2.1); }; let moved = false;
    if (Math.abs(dx) > .002 && free(a.x + dx, a.z) && free(a.x + dx + Math.sign(dx) * half, a.z)) { a.x += dx; moved = true; }
    if (Math.abs(dz) > .002 && free(a.x, a.z + dz) && free(a.x, a.z + dz + Math.sign(dz) * half)) { a.z += dz; moved = true; }
    if (moved) { a.seen++; a.saved = false; }
  }
  /** Animals that stand in each other or in a player move apart. */
  private crowd(l: Animal[], players: readonly Prey[]): void {
    const apart = (a: Animal, x: number, y: number, z: number, room: number, tall: number, much: number, most: number, other: number): void => {
      const [half, high] = this.body(a), dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), over = half + room - d; if (over < .05 || y > a.y + high || a.y > y + tall) return;
      const v = Math.min(most, over * much), way = (d > .01 ? Math.atan2(dz, dx) : a.id * 2.4 + (a.id < other ? 0 : 3)) + (other ? 0 : a.side * .6); this.nudge(a, Math.cos(way) * v, Math.sin(way) * v, other > 0);      // around a player, not only back
    };
    l = l.filter(a => !a.rider).sort((a, b) => a.x - b.x);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].x - l[i].x < 1.6; j++) {
      const a = l[i], b = l[j], [ra, ta] = this.body(a), [rb, tb] = this.body(b), { x, y, z } = a; if (Math.abs(b.z - z) > ra + rb) continue;
      apart(a, b.x, b.y, b.z, rb, tb, .3, .1, b.id); apart(b, x, y, z, ra, ta, .3, .1, a.id);
    }
    for (const p of players) if (p.ok) for (const a of l) if (Math.abs(a.x - p.x) < 1.5 && Math.abs(a.z - p.z) < 1.5) apart(a, p.x, p.y, p.z, .3, 1.8, .5, .25, 0);
  }
  /** dt: seconds since the last time. */
  tick(dt: number, players: readonly Prey[], night = false): void {
    const near: Animal[] = [];
    for (const a of [...this.all.values()]) {
      if (a.young && a.young <= this.time) { a.young = 0; a.seen++; a.saved = false; }                                              // grown up
      if (a.bare && a.bare <= this.time) { a.bare = 0; a.seen++; a.saved = false; }
      if (!players.some(p => Math.abs(p.x - a.x) < NEAR && Math.abs(p.z - a.z) < NEAR)) { if (a.pack) this.remove(a); continue; }
      near.push(a);
      const k = ANIMALS[a.kind], w = this.world, under = groundAt(w, a.x, a.y, a.z, 0);
      if (a.hurt > 0) a.hurt -= dt; if (a.glad > 0 && (a.glad -= dt) <= 0) a.seen++;
      const on = (u: number): number => w.get(Math.floor(a.x), Math.floor(a.y) + u, Math.floor(a.z)), wet = defOf(on(0)).kind === 'liquid', steered = a.rider > 0 && steers(a.tack); if (steered) a.fell = 0;
      if (!steered && wet && defOf(on(1)).kind === 'liquid' && idOf(on(0)) !== LAVA) { a.y += Math.min(1.6 * dt, 1); a.fell = 0; a.seen++; a.saved = false; continue; }      // up to the air
      if (!steered && (under === null || under < a.y - 0.02)) { const y = Math.max(under ?? a.y - 8 * dt, a.y - 8 * dt); a.fell += a.y - y; a.y = y; a.seen++; a.saved = false; if (y < -64) this.remove(a); continue; }
      if (!steered && under !== null && under > a.y) { a.y = under; a.seen++; }
      const fell = a.fell; a.fell = 0;
      if (fell > 3.5 && defOf(on(0)).kind !== 'liquid' && a.kind !== CHICKEN && this.ache(a, Math.floor((fell - 2.5) * (idOf(w.get(Math.floor(a.x), Math.floor(a.y - .01), Math.floor(a.z))) === HAY ? .2 : 1)))) { this.onFall(a); continue; }                 // chickens flutter
      a.hot -= dt; if (idOf(on(0)) === FLAME && a.hot <= 0) { a.hot = .5; a.flee = 2; if (this.ache(a, 1)) continue; } if (idOf(on(0)) === LAVA && a.hot <= 0) { a.hot = .5; a.flee = 2; if (this.ache(a, 4)) continue; }                     // nothing is left of it
      if (steered) continue; if (wet) { const [x, z] = current(w, Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)); if (x || z) this.nudge(a, x * DRIFT * dt, z * DRIFT * dt); }
      if (k.fierce && this.hunt(a, k, dt, players, night)) continue;
      a.flee -= dt; a.wait -= dt; if (this.led(a, dt) || (!a.rider && this.tame(a, k, dt, players))) continue;
      if (a.wait <= 0 && a.flee <= 0) { a.walking = !a.walking && Math.random() < 0.7; a.wait = a.walking ? 1.5 + Math.random() * 3 : 2 + Math.random() * 6; a.yaw += (Math.random() - 0.5) * 3; a.seen++; }
      if (!a.walking && a.flee <= 0) continue;
      if (!this.go(a, k, a.flee > 0 ? k.run : k.walk, dt)) { a.yaw += 1.6 + Math.random() * 1.6; a.seen++; }
    }
    this.crowd(near.filter(a => this.all.has(a.id)), players);
  }
  // ---------- herds of your own ----------
  /** Who fed the parents of the young ones that were just born: they learn something (survival.ts). */ readonly born: number[] = [];
  isYoung(a: Animal): boolean { return a.young > this.time; }
  /** Somebody gives it something to eat. 'eaten', or why it doesn't want it. */
  feed(a: Animal, item: string, by = 0): 'eaten' | 'wrong' | 'full' | 'crowd' {
    if (ANIMALS[a.kind].eats !== item) return 'wrong';
    if (this.isYoung(a)) { a.young -= (a.young - this.time) * .1; a.saved = false; return 'eaten'; }
    if (a.love > 0 || a.rest > this.time) return 'full';
    let n = 0; for (const o of this.all.values()) if (o.kind === a.kind && Math.hypot(o.x - a.x, o.z - a.z) < 24) n++; if (n >= CROWD) return 'crowd';
    a.love = LOVE; a.by = by; a.seen++; return 'eaten';
  }
  /** Cuts a sheep's wool. How much; 0: it has none, or it is too young. */
  shear(a: Animal): number { if (a.kind !== SHEEP || a.bare || this.isYoung(a)) return 0; a.bare = this.time + WOOL; a.seen++; a.saved = false; return 1 + Math.floor(Math.random() * 3); }
  /** Goes towards a place, not nearer than `near`. */
  private follow(a: Animal, k: AnimalKind, x: number, z: number, near: number, v: number, dt: number): void {
    const yaw = Math.atan2(x - a.x, -(z - a.z)); if (Math.abs(Math.sin((yaw - a.yaw) / 2)) > .03) { a.yaw = yaw; a.seen++; } if (Math.hypot(x - a.x, z - a.z) > near) this.go(a, k, v, dt);
  }
  /** A tame one: looks for another that was fed too, or runs after somebody who holds what it eats. true: it knew what to do. */
  private tame(a: Animal, k: AnimalKind, dt: number, players: readonly Prey[]): boolean {
    if (!k.eats || a.flee > 0) return false;
    if (a.love > 0) {
      a.love -= dt; if (a.love <= 0) a.seen++; let o: Animal | null = null, far = 9;
      for (const q of this.all.values()) { const d = Math.hypot(q.x - a.x, q.z - a.z); if (q !== a && q.kind === a.kind && q.love > 0 && Math.abs(q.y - a.y) < 2 && d < far) { o = q; far = d; } }
      if (o && far < k.half * 2 + .4) {
        const y = this.add(a.kind, (a.x + o.x) / 2, Math.max(a.y, o.y), (a.z + o.z) / 2); y.young = this.time + GROW; if (a.tack && o.tack) y.tack = foalOf(a.tack, o.tack, Math.random); this.born.push(a.by || o.by);
        for (const q of [a, o]) { q.love = 0; q.rest = this.time + PAUSE; q.seen++; q.saved = false; } return true;
      }
      if (o) { this.follow(a, k, o.x, o.z, 0, 1.6, dt); return true; }
    }
    const p = players.filter(q => q.ok && q.holds?.includes(k.eats!) && Math.hypot(q.x - a.x, q.z - a.z) < 9 && Math.abs(q.y - a.y) < 4).sort((q, w) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(w.x - a.x, w.z - a.z))[0];
    if (p) this.follow(a, k, p.x, p.z, 1.8, 2.3, dt); return !!p;
  }

  /** It hurts itself. true: it is dead. */
  ache(a: Animal, n: number): boolean { a.hp -= n; a.hurt = .4; a.seen++; a.saved = false; if (a.hp > 0) return false; this.remove(a); return true; }
  /** Somebody at (x, z) hits it. by: who; steps: how far that throws it, half a block each. true: it is dead. */
  hit(a: Animal, x: number, z: number, damage: number, by = 0, steps = 1): boolean {
    const k = ANIMALS[a.kind]; a.hp -= damage; a.saved = false; a.hurt = 0.4; a.seen++;
    const yaw = a.yaw; a.yaw = Math.atan2(a.x - x, -(a.z - z)); for (let i = steps; i; i--) this.go(a, k, 5, .1); a.yaw = yaw;                                      // thrown back a little
    if (k.fierce) {
      if (a.hp <= 0) { const pack = a.pack; this.remove(a); if (pack && pack.all.length * 2 <= pack.size) for (const q of pack.all) { q.does = 'flee'; q.left = 99; } return true; }
      if (a.does === 'calm' && by) { a.left = 0; this.anger(a, by); } else if (by) { a.after = by; a.since = 0; }
      return false;
    }
    a.flee = 4 + Math.random() * 2; a.yaw = Math.atan2(a.x - x, -(a.z - z)) + (Math.random() - 0.5) * 0.8;
    if (a.hp <= 0) { this.remove(a); return true; }
    return false;
  }
  /** Half of its width, and how tall it is, now. */
  body(a: Animal): [half: number, tall: number] { const k = ANIMALS[a.kind], f = this.isYoung(a) ? SMALL : 1; return [k.half * f, k.tall * f]; }
  /** Called inside the server's save. The dead go at once, together with what they left behind; where the others are only now and then. */
  private taken: { gone: number[]; all: Animal[]; herds: [number, number, number][] } | null = null;
  unwrite(): void { const t = this.taken; if (!t) return; this.taken = null; this.gone.push(...t.gone); this.newHerds.push(...t.herds); for (const a of t.all) { a.saved = false; a.now = true; } }
  write(all = true): void {
    const t = this.taken = { gone: this.gone.splice(0), all: [...this.all.values()].filter(a => !a.saved && !a.pack && (all || a.now)), herds: this.newHerds.splice(0) };
    for (const id of t.gone) this.store.run('DELETE FROM animals WHERE id = ?', id);
    for (const a of t.all) { a.saved = true; a.now = false; this.store.run('INSERT OR REPLACE INTO animals (id, kind, x, y, z, hp, young, rest, bare, more) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', a.id, a.kind, a.x, a.y, a.z, a.hp, a.young, a.rest, a.bare, a.tack || a.rope ? JSON.stringify({ horse: a.tack ?? undefined, rope: a.rope ?? undefined }) : null); }
    for (const [gx, gz, at] of t.herds) this.store.run('INSERT OR REPLACE INTO herds VALUES (?, ?, ?)', gx, gz, at);
  }
}
