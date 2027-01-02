// Cows, sheep and chickens, and the ones that bite: wolves, bears and boars. Herds, bears and boars appear the first time
// somebody comes near, and stay: every one is saved. Wolves come in the night and are gone in the morning. Spiders, bats, fish
// and sharks (`wild`) come when somebody is where they live, and are gone when nobody is near; they are never saved.
// Only animals near a player move.
import { FLAME } from '../src/world/burns.ts';
import { ANIMALS, BAT, BEAR, BOAR, CROWD, FISH, GROW, HORSE, LOVE, PAUSE, SHARK, SHEEP, SMALL, SPIDER, WOLF, WOOL, type AnimalKind } from '../src/sim/animals.ts';
import { solidAt } from '../src/sim/arrow.ts';
import { current, DRIFT } from '../src/sim/current.ts';
import { cleanTack, COATS, foalOf, steers, wildHorse, type Tack } from '../src/sim/horse.ts';
import { groundAt } from '../src/sim/ground.ts';
import { BIRCH, FOREST, MIN_Y, MOUNTAIN, PLAINS, SEA, SNOW as SNOWFIELD, spot, TAIGA } from '../src/gen/land.ts';
import { GLOW } from '../src/world/light.ts';
import { hash, Rng } from '../src/gen/noise.ts';
import { AIR, blockId, defOf, idOf, isLiquid, isWater, OPAQUE } from '../src/world/blocks.ts';
import type { Cells } from '../src/world/placement.ts';
import type { Store } from './store.ts';
import type { ServerWorld } from './world.ts';

export interface Animal { id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; flee: number; wait: number; walking: boolean; hurt: number; /** How far it has fallen, and seconds until lava burns it again. */ fell: number; hot: number; /** Goes up when it moves, turns or is hit. */ seen: number; saved: boolean;
  /** When it is grown up, and when it can have young again (the world's clock); how many seconds it still looks for another one, and who fed it. */ young: number; rest: number; love: number; by: number; /** A sheep: when its wool is back, 0: it has it. */ bare: number;
  /** A horse: what it is like, and who sits on it (0: nobody; horses.ts). */ tack: Tack | null; rider: number; /** Its rope: held by a player, or tied to the fence there. */ rope: number | [number, number, number] | null; /** Seconds its rider is said to be somewhere else, and of being glad. */ lost: number; glad: number; /** Must be saved with the bags, not only now and then. */ now: boolean;
  /** It comes and goes, and is never saved. */ wild: boolean; /** Where a fish, a shark or a bat is on its way to; fish of one shoal share it. */ goal: Goal | null; /** Seconds a spider still holds on to a wall. */ cling: number; /** The nest of a spider. */ nest: string;
  // only the fierce ones:
  does: 'calm' | 'circle' | 'dash' | 'back' | 'aim' | 'charge' | 'rest' | 'hunt' | 'flee'; /** Seconds until it does something else. */ left: number; /** The player it is after, 0: nobody. */ after: number; /** Seconds since it last got somebody. */ since: number; /** Seconds until it can bite again, until it growls again, and of growling now. */ next: number; quiet: number; voice: number; side: number; pack: Pack | null }
/** Somewhere in the water or in the air; left: seconds until it is time for another one. */
interface Goal { x: number; y: number; z: number; left: number }
/** Wolves that came together. They leave in the morning, and run when half of them are dead. */
interface Pack { size: number; all: Animal[] }
/** Somebody an animal could go for. ok: not dead, and not just back from the dead. */
export interface Prey { id: number; x: number; y: number; z: number; ok: boolean; sneaks: boolean; /** What is in their hands. */ holds?: readonly string[]; /** In the water, and not in a boat. */ wet?: boolean }
const LAVA = blockId('lava'), HAY = blockId('hay_bale'), CHICKEN = 2;
/** How far an animal reaches from its middle: back, front, and to the side. For the others half of them is enough. */
const LONG: Record<number, [number, number, number]> = { 0: [.3, .7, .4], [SHEEP]: [.2, .5, .36], [HORSE]: [.45, 1.25, .35] };
const NEAR = 60, SQUARE = 48, GRASS = blockId('grass'), SNOW = blockId('snow'), OUTSIDE = new Set([GRASS, SNOW, blockId('dirt'), blockId('stone'), blockId('gravel'), blockId('sand')]);
/** Seconds of play until a square whose animals are all gone gets new ones. */
const AGAIN = 3600;
/** So long nobody new comes to a nest where a spider died, nor another shark; and how near players must be for a nest to wake, and how far away at least. */
const EMPTY = 600, NEST_FAR = 38, NEST_NEAR = 11, WEB = blockId('cobweb');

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
    const a: Animal = { id, kind, x, y, z, yaw: Math.random() * 6.28, hp, flee: 0, wait: Math.random() * 5, walking: false, hurt: 0, fell: 0, hot: 0, seen: 1, saved: false, young: 0, rest: 0, love: 0, by: 0, bare: 0, wild: kind >= SPIDER, goal: null, cling: 0, nest: '', does: 'calm', left: 0, after: 0, since: 0, next: 0, quiet: 0, voice: 0, side: Math.random() < .5 ? 1 : -1, pack: null, tack: kind === HORSE ? wildHorse(Math.random) : null, rider: 0, rope: null, lost: 0, glad: 0, now: false };
    this.all.set(id, a); return a;
  }
  remove(a: Animal): void { this.all.delete(a.id); if (a.rider || a.rope || a.tack?.saddle) this.onLeave(a); if (a.pack) a.pack.all = a.pack.all.filter(q => q !== a); else if (!a.wild) this.gone.push(a.id); }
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
      if (was !== undefined && [...this.all.values()].some(a => !a.wild && Math.floor(a.x / SQUARE) === gx && Math.floor(a.z / SQUARE) === gz)) return;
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
    if (!kind || !this.lonely(x, z) || [...this.all.values()].some(a => !a.wild && Math.floor(a.x / SQUARE) === gx && Math.floor(a.z / SQUARE) === gz)) return false;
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
    a.next = a.kind === BEAR ? 1.9 : a.kind === SPIDER ? 1.1 : 1.3; a.since = 0; this.onBite(p.id, a); return true;
  }
  /** Decides what a fierce animal does. true: it has moved. */
  private hunt(a: Animal, k: AnimalKind, dt: number, prey: readonly Prey[], night: boolean): boolean {
    const f = k.fierce!, away = a.kind === WOLF ? 34 : 20, far = (p: Prey): number => Math.hypot(p.x - a.x, p.z - a.z);
    a.left -= dt; a.next -= dt; a.quiet -= dt; a.since += dt; if (a.voice > 0) { a.voice -= dt; a.seen++; }
    let p = prey.find(q => q.id === a.after && q.ok) ?? null; if (p && (far(p) > away || a.since > 25)) { p = null; a.left = 12; }        // too far, or it can't get there: it gives up for a while
    const to = (q: Prey, turn = 0): void => { a.yaw = Math.atan2(q.x - a.x, -(q.z - a.z)) + turn; a.seen++; };
    /** Goes on; a wall or a drop in the way: tries to get around it. */
    const run = (v: number): boolean => { if (this.go(a, k, v, dt) || (a.kind === SPIDER && this.climb(a, k, dt, (p?.y ?? a.y) + 5))) return true; const yaw = a.yaw; for (const t of [.9, 1.7]) { a.yaw = yaw + t * a.side; if (this.go(a, k, v, dt)) return true; } a.side = -a.side; return false; };
    if (p && a.kind === SPIDER && !this.below(p.x, p.y, p.z)) { p = null; a.left = 8; }                                                // it never follows into the daylight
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
      const see = prey.filter(q => q.ok && Math.abs(q.y - a.y) < 6 && (a.kind !== SPIDER || this.below(q.x, q.y, q.z))).sort((q, w) => far(q) - far(w))[0]; if (!see) return false;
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
    else if (a.kind === SPIDER) { to(p!); if (!this.bite(a, k, p!) && d > .9) run(a.next > .6 ? 1.2 : f.rush); else if (d <= .9 && p!.y > a.y + 1.2) this.climb(a, k, dt, p!.y + 2); }
    else if (a.does === 'aim') { to(p!); if (a.left <= 0) { a.does = 'charge'; a.left = 1.5; } }
    else if (a.does === 'charge') { const got = this.bite(a, k, p!); if (got || !this.go(a, k, f.rush, dt) || a.left <= 0) { a.does = 'rest'; a.left = got ? 1.2 : 1.8; } }
    else if (a.left <= 0) { if (a.hp <= 4) { a.does = 'flee'; a.left = 8; } else { a.does = 'aim'; a.left = .6; this.growl(a); } }          // it got its breath back
    return true;
  }
  /** Now it is after somebody; wolves tell each other. */
  private anger(a: Animal, who: number): void {
    for (const q of a.pack?.all ?? [a]) if (q.does === 'calm') { q.after = who; q.since = 0; q.does = q.kind === WOLF || q.kind === SHARK ? 'circle' : q.kind === BEAR || q.kind === SPIDER ? 'hunt' : 'aim'; q.left = q.kind === WOLF || q.kind === SHARK ? 1.5 + Math.random() * 2.5 : .6; }
    this.growl(a);
  }

  /** Under the ground, in a cave or a mine? */
  private below(x: number, y: number, z: number): boolean { return y < this.world.maker.ground(Math.floor(x), Math.floor(z)) - 5; }
  /** A spider goes up the wall in front of it, but not far above whoever it is after. false: there is no wall, or the ceiling is in the way. */
  private climb(a: Animal, k: AnimalKind, dt: number, top: number): boolean {
    if (a.y > top) return false; const w = this.world, x = a.x + Math.sin(a.yaw) * (k.half + .3), z = a.z - Math.cos(a.yaw) * (k.half + .3); if (!solidAt(w, x, a.y + .1, z) && !solidAt(w, x, a.y + .6, z)) return false;
    if (solidAt(w, a.x, a.y + k.tall + .12, a.z)) return false; a.y += 2.6 * dt; a.fell = 0; a.cling = .3; a.seen++; return true;
  }
  /** One step the way it looks. false: something is in the way. */
  private go(a: Animal, k: AnimalKind, v: number, dt: number): boolean {
    const w = this.world, dx = Math.sin(a.yaw), dz = -Math.cos(a.yaw), x = a.x + dx * v * dt, z = a.z + dz * v * dt, front = k.half + 0.1;
    const down = a.kind === SPIDER && a.does === 'hunt' ? 9 : 2.1, g = groundAt(w, a.x + dx * (front + v * dt), a.y, a.z + dz * (front + v * dt), 1, down > 3 ? 11 : 5), here = groundAt(w, x, a.y, z, 1, down > 3 ? 11 : 5);      // a spider lets itself down on a thread
    const wet = isLiquid(w.get(Math.floor(x + dx * front), Math.floor((g ?? a.y) - 0.1), Math.floor(z + dz * front))), was = isLiquid(w.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)));
    if (g === null || here === null || g > a.y + 1.05 || here > a.y + 1.05 || g < a.y - down || (wet && !was)) return false;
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
  /** Villagers near players (survival.ts says who): animals make room for them too. */ folk: readonly { x: number; y: number; z: number }[] = [];
  /** An animal that stands in a villager steps aside, with its whole length: a horse also with its head. */
  private makeWay(a: Animal): void {
    const k = this.isYoung(a) ? SMALL : 1, [back, front, wide] = (LONG[a.kind] ?? [0, 0, ANIMALS[a.kind].half]).map(q => q * k), tall = this.body(a)[1], sx = Math.sin(a.yaw), sz = -Math.cos(a.yaw);
    for (const v of this.folk) {
      let dx = a.x - v.x, dz = a.z - v.z; if (Math.abs(dx) > 2.5 || Math.abs(dz) > 2.5 || v.y > a.y + tall || a.y > v.y + 1.8) continue;
      const along = Math.max(-back, Math.min(front, -dx * sx - dz * sz)); dx += sx * along; dz += sz * along; const d = Math.hypot(dx, dz), over = wide + .3 - d; if (over < .03) continue;
      if (d < .05) { dx = -sz * a.side; dz = sx * a.side; } const l = Math.hypot(dx, dz), m = Math.min(.25, over * .5), x = a.x, z = a.z;
      this.nudge(a, dx / l * m, dz / l * m, true); if (a.x === x && a.z === z) { this.nudge(a, -sz * a.side * .1, sx * a.side * .1, true); if (a.x === x && a.z === z) a.side = -a.side; }      // a wall behind it: along the wall
    }
  }
  /** Animals that stand in each other or in a player move apart. */
  private crowd(l: Animal[], players: readonly Prey[]): void {
    const apart = (a: Animal, x: number, y: number, z: number, room: number, tall: number, much: number, most: number, other: number): void => {
      const [half, high] = this.body(a), dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), over = half + room - d; if (over < .05 || y > a.y + high || a.y > y + tall) return;
      const v = Math.min(most, over * much), way = (d > .01 ? Math.atan2(dz, dx) : a.id * 2.4 + (a.id < other ? 0 : 3)) + (other ? 0 : a.side * .6); this.nudge(a, Math.cos(way) * v, Math.sin(way) * v, other > 0);      // around a player, not only back
    };
    l = l.filter(a => !a.rider && !ANIMALS[a.kind].lives).sort((a, b) => a.x - b.x);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].x - l[i].x < 1.6; j++) {
      const a = l[i], b = l[j], [ra, ta] = this.body(a), [rb, tb] = this.body(b), { x, y, z } = a; if (Math.abs(b.z - z) > ra + rb) continue;
      apart(a, b.x, b.y, b.z, rb, tb, .3, .1, b.id); apart(b, x, y, z, ra, ta, .3, .1, a.id);
    }
    if (this.folk.length) for (const a of l) this.makeWay(a);
    for (const p of players) if (p.ok) for (const a of l) if (Math.abs(a.x - p.x) < 1.5 && Math.abs(a.z - p.z) < 1.5) apart(a, p.x, p.y, p.z, .3, 1.8, .5, .25, 0);
  }
  /** dt: seconds since the last time. */
  tick(dt: number, players: readonly Prey[], night = false): void {
    const near: Animal[] = [];
    for (const a of [...this.all.values()]) {
      if (a.young && a.young <= this.time) { a.young = 0; a.seen++; a.saved = false; }                                              // grown up
      if (a.bare && a.bare <= this.time) { a.bare = 0; a.seen++; a.saved = false; }
      if (!players.some(p => Math.abs(p.x - a.x) < NEAR && Math.abs(p.z - a.z) < NEAR)) { if (a.pack || a.wild) this.remove(a); continue; }
      near.push(a);
      const k = ANIMALS[a.kind], w = this.world; if (k.lives) { if (a.hurt > 0) a.hurt -= dt; if (a.kind === BAT) this.flutter(a, k, dt, players); else this.swim(a, k, dt, players); continue; }
      const under = groundAt(w, a.x, a.y, a.z, 0), clings = a.cling > 0 && (a.cling -= dt) > 0;
      if (a.hurt > 0) a.hurt -= dt; if (a.glad > 0 && (a.glad -= dt) <= 0) a.seen++;
      const on = (u: number): number => w.get(Math.floor(a.x), Math.floor(a.y) + u, Math.floor(a.z)), wet = isLiquid(on(0)), steered = a.rider > 0 && steers(a.tack); if (steered) a.fell = 0;
      if (!steered && wet && isLiquid(on(1)) && idOf(on(0)) !== LAVA) { a.y += Math.min(1.6 * dt, 1); a.fell = 0; a.seen++; a.saved = false; continue; }      // up to the air
      if (!steered && !clings && (under === null || under < a.y - 0.02)) { const y = Math.max(under ?? a.y - 8 * dt, a.y - 8 * dt); a.fell += a.y - y; a.y = y; a.seen++; a.saved = false; if (y < -64) this.remove(a); continue; }
      if (!steered && under !== null && under > a.y) { a.y = under; a.seen++; }
      const fell = a.fell; a.fell = 0;
      if (fell > 3.5 && !isLiquid(on(0)) && a.kind !== CHICKEN && a.kind !== SPIDER && this.ache(a, Math.floor((fell - 2.5) * (idOf(w.get(Math.floor(a.x), Math.floor(a.y - .01), Math.floor(a.z))) === HAY ? .2 : 1)))) { this.onFall(a); continue; }                 // chickens flutter, spiders hang on a thread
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
  // ---------- in caves and in the water ----------
  /** The nests found so far, by column: their webs, and until when nobody comes. */
  private readonly nests = new Map<string, { webs: [number, number, number][]; until: number }>();
  /** No shark until then. */ private calmSea = 0;
  /** The cobwebs under the ground of a column. */
  private nestAt(cx: number, cz: number): { webs: [number, number, number][]; until: number } | null {
    const m = this.world.maker, k = `${cx},${cz}`; if (!m.nestIn(cx, cz)) return null; let n = this.nests.get(k); if (n) return n;
    n = { webs: [], until: 0 }; for (let x = cx * 16; x < cx * 16 + 16; x++) for (let z = cz * 16; z < cz * 16 + 16; z++) for (let y = MIN_Y + 8, g = Math.min(m.ground(x, z) - 6, 70); y < g; y++) if (idOf(this.world.get(x, y, z)) === WEB) n.webs.push([x, y, z]);
    this.nests.set(k, n); return n;
  }
  private air(x: number, y: number, z: number): boolean { return this.world.get(x, y, z) === AIR; }
  /** Once a second for one player: who lives where they are comes near. */
  stir(p: Prey): void {
    if (!p.ok) return; const count = (kind: number, far: number): number => { let n = 0; for (const a of this.all.values()) if (a.kind === kind && Math.hypot(a.x - p.x, a.z - p.z) < far) n++; return n; }, dice = (n: number): number => Math.floor(Math.random() * (2 * n + 1)) - n;
    if (this.below(p.x, p.y, p.z)) {
      const px = Math.floor(p.x) >> 4, pz = Math.floor(p.z) >> 4;
      for (let cx = px - 2; cx <= px + 2; cx++) for (let cz = pz - 2; cz <= pz + 2; cz++) {
        const n = this.nestAt(cx, cz); if (!n || !n.webs.length || n.until > this.time) continue; const key = `${cx},${cz}`, [x, y, z] = n.webs[n.webs.length >> 1], d = Math.hypot(x - p.x, y - p.y, z - p.z);
        if (d < NEST_NEAR || d > NEST_FAR || [...this.all.values()].some(a => a.nest === key)) continue;
        if (n.webs.filter(q => idOf(this.world.get(...q)) === WEB).length < 3) { n.until = this.time + EMPTY; continue; }                                 // somebody tore it down
        let lamp = false; for (let a = -6; a <= 6 && !lamp; a++) for (let b = -4; b <= 4 && !lamp; b++) for (let c = -6; c <= 6; c++) if (GLOW[this.world.get(x + a, y + b, z + c)] > 11) { lamp = true; break; } if (lamp) continue;      // moss and glow-worms don't trouble them
        let want = 1 + Math.floor(Math.random() * 2.5); for (let t = 0; t < 40 && want; t++) { const q = n.webs[Math.floor(Math.random() * n.webs.length)], a = q[0] + dice(2), c = q[2] + dice(2); let b = q[1]; while (b > q[1] - 4 && this.air(a, b - 1, c)) b--; if (!this.air(a, b, c) || !OPAQUE[this.world.get(a, b - 1, c)]) continue; const s = this.add(SPIDER, a + .5, b, c + .5); s.nest = key; want--; }
      }
      if (count(BAT, 50) < 2 && Math.random() < .12) for (let t = 0; t < 30; t++) {
        const x = Math.floor(p.x) + dice(20), y = Math.floor(p.y) + dice(8), z = Math.floor(p.z) + dice(20); if (Math.hypot(x - p.x, z - p.z) < 9 || !this.air(x, y, z) || !this.air(x, y - 1, z) || !this.below(x, y, z)) continue;
        this.add(BAT, x + .5, y, z + .5); if (Math.random() < .5) this.add(BAT, x + .5, y - .8, z + .5); break;
      }
      return;
    }
    if (p.y < SEA - 40 || p.y > SEA + 20) return; const deep = SEA - this.world.maker.ground(Math.floor(p.x), Math.floor(p.z));
    if (count(FISH, 44) < 9 && Math.random() < .35) for (let t = 0; t < 12; t++) {
      const way = Math.random() * 6.28, far = 14 + Math.random() * 20, x = Math.floor(p.x + Math.sin(way) * far), z = Math.floor(p.z + Math.cos(way) * far), y = SEA - 1 - Math.floor(Math.random() * 7); if (!this.water(x, y, z) || !this.water(x, y - 1, z)) continue;
      const goal: Goal = { x: x + .5, y, z: z + .5, left: 6 }; for (let n = 3 + Math.floor(Math.random() * 4), k = 0; k < 20 && n; k++) { const a = x + .5 + dice(4) * .4, b = y + dice(2) * .4, c = z + .5 + dice(4) * .4; if (!this.water(a, b, c) || !this.water(a, b + .5, c)) continue; this.add(FISH, a, b, c).goal = goal; n--; } break;
    }
    if (!p.wet || deep < 9 || this.calmSea > this.time || count(SHARK, 90)) return; const wreck = this.world.maker.sites.closest('ship', Math.floor(p.x), Math.floor(p.z), 45) !== null; if (Math.random() > (wreck ? .05 : .012)) return;
    for (let t = 0; t < 16; t++) { const way = Math.random() * 6.28, far = 24 + Math.random() * 8, x = p.x + Math.sin(way) * far, z = p.z + Math.cos(way) * far, y = SEA - 4; if ([0, -2, -4].every(u => this.water(x, y + u, z))) { this.add(SHARK, x, y, z); return; } }
  }
  /** For tests: puts one into the water about so far from here. false: there is none. */
  inWater(kind: number, x: number, z: number, far: number): boolean { for (let t = 0; t < 400; t++) { const way = Math.random() * 6.28, d = far + t * .06, a = x + Math.sin(way) * d, c = z + Math.cos(way) * d; for (const y of [SEA - 2, SEA - 1, SEA]) if (this.water(a, y, c) && this.water(a, y + .6, c)) { this.add(kind, a, y, c); return true; } } return false; }
  private water(x: number, y: number, z: number): boolean { return isWater(this.world.get(Math.floor(x), Math.floor(y), Math.floor(z))); }
  /** One step through the water, or through the air for a bat: ahead, and up or down. false: something is in the way. */
  private glide(a: Animal, k: AnimalKind, v: number, rise: number, dt: number): boolean {
    const dx = Math.sin(a.yaw), dz = -Math.cos(a.yaw), x = a.x + dx * v * dt, z = a.z + dz * v * dt, front = k.half + .15;
    const free = (x: number, y: number, z: number): boolean => k.lives === 'water' ? this.water(x, y, z) : this.air(Math.floor(x), Math.floor(y), Math.floor(z)); let y = a.y + rise * dt, ok = false;
    if (!free(x, y, z) || !free(x, y + k.tall + (k.lives === 'water' ? .2 : 0), z)) y = a.y;
    if (free(x + dx * front, y + .05, z + dz * front) && free(x + dx * front, y + k.tall, z + dz * front) && free(x, y + .05, z)) { a.x = x; a.z = z; ok = true; } if (y !== a.y) a.y = y; a.seen++; return ok;
  }
  /** Turns towards a place, as fast as it can (radians a second), and goes that way. false: something is in the way. */
  private towards(a: Animal, k: AnimalKind, x: number, y: number, z: number, v: number, turn: number, dt: number): boolean {
    let d = Math.atan2(x - a.x, -(z - a.z)) - a.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; a.yaw += Math.max(-turn * dt, Math.min(turn * dt, d)); const up = y - a.y; return this.glide(a, k, v, Math.max(-v * .7, Math.min(v * .7, up * 2)), dt);
  }
  /** Another place to go to, in the same water or air. */
  private choose(a: Animal, k: AnimalKind, far: number): Goal {
    for (let t = 0; t < 10; t++) {
      const way = a.yaw + (Math.random() - .5) * (1.6 + t * .5), d = far * (.4 + Math.random() * .6), x = a.x + Math.sin(way) * d, z = a.z - Math.cos(way) * d, y = a.y + (Math.random() - .5) * Math.min(6, far * .6);
      if (k.lives === 'water' ? this.water(x, y, z) && this.water(x, y + k.tall + .3, z) && (a.kind !== SHARK || this.water(x, y - 1.5, z)) : this.air(Math.floor(x), Math.floor(y), Math.floor(z)) && this.air(Math.floor(x), Math.floor(y + .6), Math.floor(z)) && this.below(x, y, z)) return { x, y, z, left: 4 + Math.random() * 6 };
    }
    a.yaw += 2 + Math.random() * 2; return { x: a.x + Math.sin(a.yaw) * 2, y: a.y, z: a.z - Math.cos(a.yaw) * 2, left: 1 };
  }
  /** Fish and sharks. On dry land they fall, and don't live long. */
  private swim(a: Animal, k: AnimalKind, dt: number, players: readonly Prey[]): void {
    a.left -= dt; a.next -= dt; a.quiet -= dt; a.since += dt; a.hot -= dt; a.flee -= dt; if (a.voice > 0) { a.voice -= dt; a.seen++; }
    if (!this.water(a.x, a.y + .1, a.z)) {
      const g = groundAt(this.world, a.x, a.y, a.z, 0), y = Math.max(g ?? a.y - 8 * dt, a.y - 8 * dt); if (y < a.y) { a.y = y; a.seen++; if (y < MIN_Y) { this.remove(a); return; } }
      if (a.hot <= 0) { a.hot = 1; a.yaw += (Math.random() - .5) * 2; if (this.ache(a, 1)) return; } return;
    }
    if (a.kind === SHARK && this.stalk(a, k, dt, players)) return;
    const near = players.filter(p => p.ok && p.wet && Math.abs(p.y - a.y) < 3).map(p => ({ p, d: Math.hypot(p.x - a.x, p.z - a.z) * (p.sneaks ? 2 : 1) })).sort((p, q) => p.d - q.d)[0];
    if (a.kind === FISH && near && near.d < 2.4 && a.flee <= 0 && a.wait <= this.time) { a.flee = .7; a.wait = this.time + 2.2; a.yaw = Math.atan2(a.x - near.p.x, -(a.z - near.p.z)) + (Math.random() - .5) * 1.4; }      // it darts away, but only for a moment: then somebody quick can catch it
    if (a.flee > 0) { if (!this.glide(a, k, k.run, 0, dt)) a.yaw += 1.2 + Math.random(); return; }
    let g = a.goal; if (!g || (g.left -= dt / 3) <= 0 || Math.hypot(g.x - a.x, g.z - a.z) < 1) { const n = this.choose(a, k, a.kind === SHARK ? 20 : 11); if (g) Object.assign(g, n); else a.goal = n; g = a.goal!; }
    const o = a.kind === FISH ? a.id * 2.4 : 0, r = a.kind === FISH ? .35 + a.id % 3 * .3 : 0;                                                 // each in its own place in the shoal
    if (!this.towards(a, k, g.x + Math.sin(o) * r, g.y + Math.cos(o * 1.7) * r * .6, g.z + Math.cos(o) * r, k.walk * (.85 + a.id % 5 * .08), a.kind === SHARK ? 1.6 : 4, dt)) { if (a.kind === SHARK) a.goal = this.choose(a, k, 14); else g.left -= dt * 2; a.yaw += dt * 3 * a.side; }
  }
  /** A shark that smells somebody in the water: circles them, comes in, bites, and swims off a little. true: it has moved. */
  private stalk(a: Animal, k: AnimalKind, dt: number, players: readonly Prey[]): boolean {
    const f = k.fierce!, far = (p: Prey): number => Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z); let p = players.find(q => q.id === a.after && q.ok && q.wet) ?? null; if (p && (far(p) > 34 || a.since > 30)) { p = null; a.left = 15; }
    if (a.does === 'flee') { if (a.left <= 0) { a.does = 'calm'; a.left = 20; } else { const q = players.reduce<Prey | null>((b, o) => !b || far(o) < far(b) ? o : b, null); if (q && !this.towards(a, k, 2 * a.x - q.x, a.y - 1, 2 * a.z - q.z, k.run, 4, dt)) a.yaw += dt * 5 * a.side; return true; } }
    if (!p) { if (a.does !== 'calm') { a.does = 'calm'; a.after = 0; a.left = Math.max(a.left, 4); } if (a.left > 0) return false; const see = players.filter(q => q.ok && q.wet).sort((q, w) => far(q) - far(w))[0]; if (see && far(see) * (see.sneaks ? 1.6 : 1) < f.sees) { this.anger(a, see.id); a.left = 3 + Math.random() * 2; } return false; }
    let y = p.y + .2; if (!this.water(p.x, y + k.tall + .2, p.z)) y = p.y - .7; if (a.hp <= 7) { a.does = 'flee'; a.left = 20; return true; }
    if (a.does === 'dash') { if (this.bite(a, k, p)) { a.does = 'back'; a.left = 1.6; } else if (a.left <= 0) { a.does = 'circle'; a.left = 2 + Math.random() * 2; } else if (!this.towards(a, k, p.x, y, p.z, f.rush, 7, dt)) a.yaw += dt * 4 * a.side; return true; }
    if (a.does === 'back') { if (!this.towards(a, k, 2 * a.x - p.x + a.side * 2, a.y - .6, 2 * a.z - p.z, k.run, 5, dt)) a.yaw += dt * 5 * a.side; if (a.left <= 0) { a.does = 'circle'; a.left = 2.5 + Math.random() * 2.5; } return true; }
    const way = Math.atan2(a.x - p.x, a.z - p.z) + a.side * .55; if (!this.towards(a, k, p.x + Math.sin(way) * 6.5, y - .6, p.z + Math.cos(way) * 6.5, k.run, 4, dt)) { a.side = -a.side; a.yaw += .4 * a.side; }
    if (a.left <= 0) { a.does = 'dash'; a.left = 3; } return true;
  }
  /** Bats hang from the ceiling and sleep until somebody comes, then they fly around for a while. */
  private flutter(a: Animal, k: AnimalKind, dt: number, players: readonly Prey[]): void {
    a.left -= dt; a.flee -= dt; const near = players.some(p => p.ok && Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < (p.sneaks ? 2 : 4.5)), x = Math.floor(a.x), z = Math.floor(a.z), held = (): boolean => OPAQUE[this.world.get(x, Math.floor(a.y + k.tall + .1), z)] > 0;
    if (!a.walking) { if (!near && a.flee <= 0 && a.left > 0 && held()) return; a.walking = true; a.left = 8 + Math.random() * 12; a.goal = null; }
    if (a.left <= 0 && !near) {                                             // tired: up to the ceiling, if there is one close above
      for (let u = 1; u < 6; u++) { const c = this.world.get(x, Math.floor(a.y) + u, z); if (c === AIR) continue; if (!OPAQUE[c]) break; const top = Math.floor(a.y) + u - k.tall - .02; if (top - a.y > .12) { a.y += Math.min(3 * dt, top - a.y); a.seen++; } else { a.y = top; a.walking = false; a.left = 20 + Math.random() * 60; a.seen++; } return; }
      a.left = 2 + Math.random() * 4;
    }
    let g = a.goal; if (!g || (g.left -= dt) <= 0 || Math.hypot(g.x - a.x, g.z - a.z) < .8) g = a.goal = this.choose(a, k, 9);
    if (!this.towards(a, k, g.x, g.y, g.z, a.flee > 0 ? k.run : k.walk, 7, dt)) a.goal = this.choose(a, k, 6);
  }
  // ---------- herds of your own ----------
  /** Who fed the parents of the young ones that were just born: they learn something (survival.ts). */ readonly born: { by: number; kind: number }[] = [];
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
        const y = this.add(a.kind, (a.x + o.x) / 2, Math.max(a.y, o.y), (a.z + o.z) / 2); y.young = this.time + GROW; if (a.tack && o.tack) y.tack = foalOf(a.tack, o.tack, Math.random); this.born.push({ by: a.by || o.by, kind: a.kind });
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
    const yaw = a.yaw; a.yaw = Math.atan2(a.x - x, -(a.z - z)); for (let i = steps; i; i--) if (k.lives) this.glide(a, k, 5, 0, .1); else this.go(a, k, 5, .1); a.yaw = yaw;                                      // thrown back a little
    if (k.fierce) {
      if (a.hp <= 0) { const pack = a.pack; if (a.nest) this.nests.get(a.nest)!.until = this.time + EMPTY; if (a.kind === SHARK) this.calmSea = this.time + EMPTY; this.remove(a); if (pack && pack.all.length * 2 <= pack.size) for (const q of pack.all) { q.does = 'flee'; q.left = 99; } return true; }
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
    const t = this.taken = { gone: this.gone.splice(0), all: [...this.all.values()].filter(a => !a.saved && !a.pack && !a.wild && (all || a.now)), herds: this.newHerds.splice(0) };
    for (const id of t.gone) this.store.run('DELETE FROM animals WHERE id = ?', id);
    for (const a of t.all) { a.saved = true; a.now = false; this.store.run('INSERT OR REPLACE INTO animals (id, kind, x, y, z, hp, young, rest, bare, more) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', a.id, a.kind, a.x, a.y, a.z, a.hp, a.young, a.rest, a.bare, a.tack || a.rope ? JSON.stringify({ horse: a.tack ?? undefined, rope: a.rope ?? undefined }) : null); }
    for (const [gx, gz, at] of t.herds) this.store.run('INSERT OR REPLACE INTO herds VALUES (?, ?, ?)', gx, gz, at);
  }
}
