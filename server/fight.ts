// Fighting, decided by the server: hits, arrows, players against players, and villagers, whose village remembers it.
import { bangs, POWER } from '../src/sim/fire.ts';
import { beastGives } from '../src/sim/learn.ts';
import { villagersOf, type Villager } from '../src/gen/village.ts';
import type { Site } from '../src/gen/sites.ts';
import { DAY_SECONDS, type Place, type ToServer } from '../src/net/protocol.ts';
import { animalDrops, ANIMALS } from '../src/sim/animals.ts';
import { arrowAt, arrowHurt, BOLT, CHARGE, drawTime, HEAVY, fallsAt, isWeapon, JUMP, LEAST, reachOf, restOf, shootFrom, SMITH, solidAt, standsOn, SWEEP, throwHurt, toPeople, TOSS, type Flight } from '../src/sim/arrow.ts';
import { sits, standsAt } from '../src/sim/ground.ts';
import { covers, DOWN, RAISE, shieldAt, SMALL } from '../src/sim/armour.ts';
import { damageOf, itemOf, labelOf, lasts, levelOf, LOADED, wornStack, type Slot, type Stack } from '../src/sim/items.ts';
import { ANGER, FORGET, moodOf, type Mood } from '../src/sim/trade.ts';
import { RIDER_EYE, SEAT } from '../src/sim/horse.ts';
import type { Animal } from './animals.ts';
import type { Body, Survival } from './survival.ts';

/** Room for a slow connection when somebody hits: blocks. */
const ROOM = 1.8, seconds = (): number => performance.now() / 1000;
/** With the rule 'villages' nobody hurts players or is hurt by them this near to the middle of a village. */
export const PEACE = 50;
/** Seconds without danger after coming back from the dead, and after joining (a phone is still loading then). */
export const SAFE_BACK = 12, SAFE_JOIN = 8;
/** After this long somebody new lives in a dead villager's place. */
const AGAIN = DAY_SECONDS * 2, FOLK_HP = 20;
/** How long an arrow stays in a wall or in the ground, and from how far away somebody pulls it out. */
const STAYS = 60, PULL = 2;
/** hurt: what it does to an animal; more: on top of that to players and dangerous animals; push: the level of a harder push. s: what comes back of it; a spear that broke when it was thrown leaves nothing. */
interface Arrow { id: number; by: number; f: Flight; t: number; hurt: number; more: number; push: number; s: Slot; spear: boolean }

export class Fight {
  private readonly l: Survival;
  private readonly arrows = new Map<number, Arrow>(); private nextArrow = 1; private readonly stuck = new Map<number, { at: [number, number, number]; since: number; s: Stack; spear: boolean }>();
  /** Where everybody was in the last moments, one place each tenth of a second: for the running stab and the jump hit. */ private readonly trails = new Map<number, [x: number, z: number, y: number][]>();
  /** Dead villagers, and when somebody new comes; how much the others were hurt, and when. */
  private readonly dead = new Map<string, number>(); private readonly wounds = new Map<string, { hurt: number; at: number }>();
  private readonly folk = new Map<number, Villager[]>();

  constructor(l: Survival, dead: unknown) { this.l = l; if (Array.isArray(dead)) for (const q of dead) if (Array.isArray(q) && typeof q[0] === 'string' && Number.isFinite(q[1])) this.dead.set(q[0], q[1] as number); }
  list(): [string, number][] { return [...this.dead]; }
  get gone(): string[] { return [...this.dead.keys()]; }

  // ---------- what a village thinks ----------
  private points(b: Body, home: number): number { const a = b.anger.get(home); return a ? Math.max(0, a.v - (this.l.time - a.at) / FORGET) : 0; }
  mood(b: Body, home: number): Mood { return moodOf(this.points(b, home)); }
  moods(b: Body): [number, Mood][] { return [...b.anger.keys()].map((h): [number, Mood] => [h, this.mood(b, h)]).filter(m => m[1] > 0); }
  private angry(b: Body, home: number, by: number): void { b.anger.set(home, { v: Math.min(ANGER.most, this.points(b, home) + by), at: this.l.time }); b.dirty = true; this.tellMoods(b); }
  private tellMoods(b: Body): void { const l = this.moods(b), s = JSON.stringify(l); if (s === b.mood) return; b.mood = s; this.l.host.send(b.id, { t: 'moods', l }); }

  private people(s: Site): Villager[] { let l = this.folk.get(s.seed); if (!l) this.folk.set(s.seed, l = villagersOf(s, this.l.world.maker.buildings)); return l; }
  private near(p: readonly number[]): Villager[] { return this.l.world.maker.sites.near('village', p[0] - 60, p[2] - 60, p[0] + 60, p[2] + 60).flatMap(s => this.people(s)).filter(v => { if (this.dead.has(`${v.home}/${v.n}`)) return false; v.y = standsAt(this.l.world, v.x, v.base, v.z); return true; }); }
  /** The living villagers around these places. */
  folkAt(l: readonly (readonly number[])[]): Villager[] { return [...new Set(l.flatMap(p => this.near(p)))]; }
  /** The living trader this player stands at. */
  trader(b: Body, reach: number, who: number): Villager | null { const p = this.l.host.place(b.id); return p ? this.near(p).find(v => v.trade && v.n === who && !this.l.folk.all.has(`${v.home}/${v.n}`) && Math.hypot(v.x - p[0], v.y - p[1], v.z - p[2]) < reach) ?? null : null; }

  // ---------- who may hurt whom ----------
  peace(p: readonly number[]): boolean { return this.l.world.maker.sites.closest('village', p[0], p[2], PEACE) !== null; }
  /** May a hurt b? If not: why. */
  private banned(a: Body, b: Body, p: Place, q: Place): string | null {
    if (this.l.rules.pvp === 'off') return 'Players can\'t hurt each other in this world';
    if (this.l.rules.pvp === 'villages' && (this.peace(p) || this.peace(q))) return 'No fighting between players in a village';
    return b.safe > seconds() ? `${b.name} has only just come back` : null;
  }
  /** Is there no wall between two places? */
  private clear(a: readonly number[], b: readonly number[]): boolean { for (let k = 1; k < 10; k++) if (solidAt(this.l.world, a[0] + (b[0] - a[0]) * k / 10, a[1] + (b[1] - a[1]) * k / 10, a[2] + (b[2] - a[2]) * k / 10)) return false; return true; }
  /** Throws somebody back, away from a place. */
  private push(b: Body, x: number, z: number, hard: number): void {
    const p = this.l.host.place(b.id); if (!p || b.me.dead) return; const dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz) || 1;
    this.l.host.send(b.id, { t: 'push', v: [dx / d * hard, 2.5 + hard * .3, dz / d * hard] });
  }
  /** Does a raised shield stop this? Then it wears instead; an axe also knocks it down for a while. */
  private blocked(b: Body, n: number, x: number, z: number, axe: boolean): boolean {
    const p = this.l.host.place(b.id), i = shieldAt(b.bag, b.slot), now = seconds(); if (b.does !== 3 || !p || i < 0 || b.down > now || now - b.up < RAISE || !covers(p, p[3], x, z)) return false;
    const name = labelOf(b.bag.s[i]!).toLowerCase(); let broke = false; for (let k = 0; k < n && n >= SMALL && !broke; k++) broke = b.bag.wear(i);
    if (broke) this.l.say(b, `Your ${name} broke`, true); if (axe) b.down = now + DOWN;
    this.l.bagTo(b); this.l.host.tell(axe ? { t: 'blocked', id: b.id, down: DOWN } : { t: 'blocked', id: b.id }); return true;
  }
  private harm(b: Body, n: number, why: string, x: number, z: number, hard: number, axe = false, /** Which player did it (0: none). */ by = 0): void {
    if (this.blocked(b, n, x, z, axe)) { this.push(b, x, z, hard * .35); return; }
    this.push(b, x, z, hard); this.l.host.tell({ t: 'struck', id: b.id }); this.l.strike(b, n, why, by); }

  /** An animal bit somebody. */
  bitten(who: number, a: Animal): void { const b = this.l.bodies.get(who), f = ANIMALS[a.kind].fierce; if (b && f && b.safe < seconds()) this.harm(b, f.bite, f.did, a.x, a.z, f.push); }

  // ---------- by hand ----------
  private follow(): void {
    for (const id of this.trails.keys()) if (!this.l.bodies.has(id)) this.trails.delete(id);
    for (const b of this.l.bodies.values()) {
      const p = this.l.host.place(b.id), l = this.trails.get(b.id) ?? [], last = l.at(-1); this.trails.set(b.id, l); if (!p || b.me.dead || (last && Math.hypot(p[0] - last[0], p[2] - last[1]) > 3)) { l.length = 0; continue; }      // a jump of the test commands is no run
      l.push([p[0], p[2], p[1]]); if (l.length > CHARGE.run * 10 + 1) l.shift();
    }
  }
  /** Did they run at (x, z) with a spear just now? Then they need a new run for the next one. */
  private charged(b: Body, slot: number, p: Place, x: number, z: number): boolean {
    const l = this.trails.get(b.id), s = b.bag.s[slot], dx = x - p[0], dz = z - p[2], d = Math.hypot(dx, dz); if (!l || l.length < CHARGE.run * 10 + 1 || d < .01 || !s || itemOf(s[0])?.tool?.kind !== 'spear') return false;
    if (((p[0] - l[0][0]) * dx + (p[2] - l[0][1]) * dz) / d < CHARGE.speed * CHARGE.run) return false; l.length = 0; return true;
  }
  /** Do they fall just now, from a jump or an edge? Where they were in the last moments says it, not the browser. */
  private falls(b: Body, p: Place): boolean { const l = this.trails.get(b.id); return !!l && fallsAt(this.l.world, p[0], p[1], p[2], Math.max(p[1], ...l.slice(-7).map(q => q[2]))); }
  /** A sword also hits what stands close to whoever it hit at (x, y, z): animals always, other players only when it was aimed at a player, villagers never. */
  private sweep(b: Body, held: Slot, p: Place, eye: readonly number[], x: number, y: number, z: number, beast: number, man: number, reach: number): void {
    const close = (u: number, v: number, w: number): boolean => Math.hypot(u - x, w - z) <= SWEEP.near && Math.abs(v - y) <= SWEEP.tall && Math.hypot(u - p[0], v - p[1], w - p[2]) <= reach && this.clear(eye, [u, v + .6, w]);
    for (const a of [...this.l.animals.all.values()]) if (a.id !== beast && a.rider !== b.id && close(a.x, a.y, a.z)) this.hurtAnimal(a, p[0], p[2], SWEEP.hurt, b.id, 1, levelOf(held, 'loot'));
    if (man) for (const o of [...this.l.bodies.values()]) { const q = o === b || o.id === man || o.me.dead ? null : this.l.host.place(o.id); if (q && close(q[0], q[1], q[2]) && !this.banned(b, o, p, q)) this.harm(o, toPeople(SWEEP.hurt), `was killed by ${b.name}`, p[0], p[2], 4, false, b.id); }
  }
  hit(b: Body, m: Extract<ToServer, { t: 'hit' }>, slot: number): void {
    const p = this.l.host.place(b.id), now = seconds(), held = b.bag.s[slot], eye = p && [p[0], p[1] + 1.5, p[2]]; if (!p || !eye || now - b.hits < restOf(held) - .12) return; const far = reachOf(held) + ROOM;
    if (b.does === 3) b.does = 1;                                             // nobody hits from behind a raised shield: it goes down
    let done = false, hurt = damageOf(held), hard = false, jump = false; const at = [0, 0, 0], sword = !!held && itemOf(held[0])?.tool?.kind === 'sword';
    const more = SMITH.hunt * levelOf(held, 'hunt'), push = levelOf(held, 'push');
    const run = (x: number, y: number, z: number): void => { at[0] = x; at[1] = y; at[2] = z; hard = this.charged(b, slot, p, x, z); jump = !hard && this.falls(b, p); hurt *= hard ? CHARGE.more : jump ? JUMP.more : 1; };
    if (m.what === 'animal') { const a = this.l.animals.all.get(m.id); if (a && a.rider !== b.id && Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) <= far) { done = true; run(a.x, a.y, a.z); this.hurtAnimal(a, p[0], p[2], Math.round(hurt + (ANIMALS[a.kind].fierce ? more : 0)), b.id, (hard ? 3 : 1) + SMITH.steps * push, levelOf(held, 'loot')); } }
    else if (m.what === 'folk') { const v = this.near(p).find(q => q.home === m.home && q.n === m.id); if (v && Math.hypot(v.x - p[0], v.y - p[1], v.z - p[2]) <= far && this.clear(eye, [v.x, v.y + 1, v.z])) { done = true; run(v.x, v.y, v.z); this.hurtFolk(b, v, Math.round(hurt)); } }
    else {
      const o = this.l.bodies.get(m.id), q = o && this.l.host.place(o.id); if (!o || !q || o === b || o.me.dead || !isWeapon(held) || Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > far) return;
      if (!this.clear(eye, [q[0], q[1] + 1, q[2]]) && !this.clear(eye, [q[0], q[1] + 1.6, q[2]])) return;
      const no = this.banned(b, o, p, q); if (no) { b.hits = now + 1; this.l.say(b, no); return; }
      done = true; run(q[0], q[1], q[2]); this.harm(o, toPeople(hurt + more), `was killed by ${b.name}`, p[0], p[2], (hard ? 11 : 7) + SMITH.push * push, itemOf(held![0])?.tool?.kind === 'axe', b.id);
    }
    if (!done) return;
    const wide = sword && !jump && m.what !== 'folk' && standsOn(this.l.world, p[0], p[1], p[2]); if (jump || wide) this.l.host.tell({ t: 'blow', id: b.id, how: jump ? 'jump' : 'sweep', at: [at[0], at[1] + (m.what === 'animal' ? .6 : 1.2), at[2]] });
    if (wide) this.sweep(b, held, p, eye, at[0], at[1], at[2], m.what === 'animal' ? m.id : 0, m.what === 'player' ? m.id : 0, far);
    b.hits = now; b.safe = 0;                                                 // whoever fights is not under protection any more
    if (held && itemOf(held[0])?.tool) { if (b.bag.wear(slot)) this.l.say(b, `Your ${labelOf(held).toLowerCase()} broke`); this.l.bagTo(b); }
  }
  private hurtAnimal(a: Animal, x: number, z: number, n: number, by: number, steps = 1, loot = 0): void { if (!this.l.animals.hit(a, x, z, n, by, steps)) return; this.l.deeds.add(by, 'killed', ANIMALS[a.kind].name.toLowerCase()); this.left(a, loot); const b = this.l.bodies.get(by); if (b && !this.l.animals.isYoung(a)) this.l.earn(b, beastGives(a.kind, Math.random)); }
  /** TNT goes off: everybody near it is hurt and thrown back, less with every step and behind every wall. by: who lit it (0: nobody). */
  bang(x: number, y: number, z: number, by: number): void {
    const b = this.l.bodies.get(by), mine = b && this.l.host.place(by), hurt = (u: number, v: number, w: number, tall: number): number => bangs(Math.hypot(u - x, v + tall / 2 - y, w - z) / (POWER * 2), [.1, .5, .95].filter(q => this.clear([x, y, z], [u, v + tall * q, w])).length / 3);
    for (const o of [...this.l.bodies.values()]) {
      const p = this.l.host.place(o.id), n = p && !o.me.dead ? hurt(p[0], p[1], p[2], 1.8) : 0; if (!p || !n || o.safe > seconds() || (b && mine && o !== b && this.banned(b, o, mine, p))) continue;
      this.harm(o, n, b && o !== b ? `was blown up by ${b.name}` : 'was blown up', x, z, Math.min(14, 3 + n * .5), false, b && o !== b ? b.id : 0);
    }
    for (const a of [...this.l.animals.all.values()]) { const n = hurt(a.x, a.y, a.z, .9); if (n) this.hurtAnimal(a, x, z, n, by, 3); }
    if (b) for (const v of this.near([x, y, z])) { const n = hurt(v.x, v.y, v.z, 1.8); if (n) this.hurtFolk(b, v, n); }
  }
  /** What a dead animal leaves behind. */
  left(a: Animal, loot = 0): void {
    if (!this.l.animals.isYoung(a)) for (const s of animalDrops(a.kind, Math.random, loot)) if (!(a.bare && s[0] === 'white_cloth')) this.l.drop(a.x + (Math.random() - .5) * .6, a.y + 0.3, a.z + (Math.random() - .5) * .6, s, 0, 0.4);
  }
  private hurtFolk(b: Body, v: Villager, n: number): void {
    const died = this.wound(v, n, `was killed by ${b.name}`); if (died) this.l.deeds.add(b.id, 'killed', 'villager'); this.blame(b, v, died); this.cry(v);
  }
  /** Fire hurts a villager. by: who lit it (0: nobody). true: dead. */
  scorch(v: Villager, n: number, by: number): boolean {
    const was = this.wounds.get(`${v.home}/${v.n}`); if (was) was.at = Math.max(was.at, this.l.time - 1.5);                               // nobody heals while they burn
    const died = this.wound(v, was ? n + (this.l.time - was.at) / 5 : n, 'burned to death'), b = this.l.bodies.get(by); if (died) this.l.deeds.add(by, 'killed', 'villager'); if (died && b) this.blame(b, v, true); this.cry(v); return died;
  }
  private cry(v: Villager): void { this.l.host.tell({ t: 'folk', gone: this.gone, hit: `${v.home}/${v.n}` }); }
  private wound(v: Villager, n: number, how: string): boolean {
    const k = `${v.home}/${v.n}`, was = this.wounds.get(k), hurt = (was ? Math.max(0, was.hurt - (this.l.time - was.at) / 5) : 0) + n; if (hurt < FOLK_HP) { this.wounds.set(k, { hurt, at: this.l.time }); return false; }
    this.wounds.delete(k); this.dead.set(k, this.l.time + AGAIN); this.l.folk.home(v); this.l.speak('', `${v.name}${v.trade ? `, a ${v.trade},` : ''} ${how}`); return true;
  }
  /** The village remembers what somebody did to one of them. */
  blame(b: Body, v: Villager, died: boolean): void {
    const before = this.mood(b, v.home); this.angry(b, v.home, died ? ANGER.hit + ANGER.kill : ANGER.hit); const now = this.mood(b, v.home);
    if (now > before) this.l.say(b, now === 2 ? 'Nobody in this village trades with you now' : 'The traders here charge you more now', true);
  }

  // ---------- arrows and spears ----------
  /** Puts an arrow into the crossbow. It stays loaded until it is shot. */
  load(b: Body, slot: number): void {
    const held = b.bag.s[slot], now = seconds(), i = b.bag.find('arrow'); if (held?.[0] === 'crossbow' && i >= 0 && now - b.shot > drawTime(held) * .8) { b.shot = now; b.bag.take(i); b.bag.s[slot] = [LOADED, 1, ...held.slice(2)] as Stack; }
    this.l.bagTo(b);
  }
  shoot(b: Body, m: Extract<ToServer, { t: 'shoot' }>, slot: number): boolean {
    if (!Array.isArray(m.d) || m.d.length !== 3 || !m.d.every(Number.isFinite) || !Number.isFinite(m.pull)) return false;
    const p = this.l.host.place(b.id), held = b.bag.s[slot], pull = Math.min(1, m.pull), now = seconds(), i = b.bag.find('arrow'), kind = held && itemOf(held[0])?.tool?.kind;
    const go = (hard: number, hurt: number, s: Slot, item?: string): void => {
      const f = shootFrom(p![0], p![1] + (this.l.horses.of(b.id) ? RIDER_EYE : p![5] & 2 ? 1.42 : 1.62), p![2], m.d, hard), id = this.nextArrow++; b.shot = now;
      this.arrows.set(id, { id, by: b.id, f, t: 0, hurt, more: item === undefined ? 0 : SMITH.hunt * levelOf(held, 'hunt'), push: levelOf(held, 'push'), s, spear: item !== undefined }); this.around(f, { t: 'shot', id, f, item });
    };
    if (p && held && Math.abs(Math.hypot(...m.d) - 1) < .01) {
      if (held[0] === 'bow' && i >= 0 && pull >= LEAST && now - b.shot > pull * drawTime(held) * .8) { b.bag.take(i); if (b.bag.wear(slot)) this.l.say(b, 'Your bow broke'); go(pull, arrowHurt(pull, held), ['arrow', 1]); }
      else if (held[0] === LOADED) { b.bag.s[slot] = ['crossbow', 1, ...held.slice(2)] as Stack; if (b.bag.wear(slot)) this.l.say(b, 'Your crossbow broke'); go(BOLT, arrowHurt(BOLT, held), ['arrow', 1]); }
      else if (kind === 'spear' && pull >= TOSS && now - b.shot > pull * drawTime(held) * .8) {                  // it leaves the hand, and lies or sticks where it comes down
        const worn = (held[2] ?? 0) + 1, broke = worn >= lasts(held); b.bag.take(slot); if (broke) this.l.say(b, `Your ${labelOf(held).toLowerCase()} broke`); go(HEAVY * pull, throwHurt(held, pull), broke ? null : wornStack(held[0], worn, held[3]), held[0]);
      }
    }
    this.l.bagTo(b); return true;
  }
  /** An arrow out of a slit in the wall. Nobody shot it: it hurts whoever is in its way, also where players may not fight. */
  trap(x: number, y: number, z: number, d: readonly number[]): void { const f = shootFrom(x, y, z, d, 1), id = this.nextArrow++; this.arrows.set(id, { id, by: 0, f, t: 0, hurt: arrowHurt(1), more: 0, push: 0, s: ['arrow', 1], spear: false }); this.around(f, { t: 'shot', id, f }); }
  private around(at: readonly number[], m: Parameters<Survival['host']['tell']>[0]): void { for (const b of this.l.bodies.values()) { const p = this.l.host.place(b.id); if (p && Math.hypot(p[0] - at[0], p[2] - at[2]) < 90) this.l.host.send(b.id, m); } }
  private fly(a: Arrow, dt: number): void {
    const by = this.l.bodies.get(a.by), stop = (at: [number, number, number], block: boolean): void => {
      const stays = block && a.s !== null; this.arrows.delete(a.id); if (stays) this.stuck.set(a.id, { at, since: seconds(), s: a.s!, spear: a.spear }); else if (a.spear && a.s) this.l.drop(at[0], at[1], at[2], a.s, 0, .3);           // a spear is never lost: it lies at the feet of whoever it hit
      this.around(at, { t: 'stuck', id: a.id, at, block: stays });
    }, n = Math.ceil(dt / .004);
    const inside = (q: readonly number[], x: number, y: number, z: number, half: number, tall: number): boolean => Math.abs(q[0] - x) < half + .15 && Math.abs(q[2] - z) < half + .15 && q[1] > y - .1 && q[1] < y + tall + .1;
    const folk = this.near(arrowAt(a.f, a.t)), beasts = [...this.l.animals.all.values()].filter(q => Math.hypot(q.x - a.f[0], q.z - a.f[2]) < 150);
    for (let k = 1; k <= n; k++) {                                            // steps of about 15 cm
      const q = arrowAt(a.f, a.t + dt * k / n), from = [a.f[0], a.f[2]] as const;
      if (!this.l.world.inside(Math.floor(q[0]), Math.floor(q[1]), Math.floor(q[2])) && q[1] < 200) { stop(q, false); return; }
      if (solidAt(this.l.world, ...q)) { stop(q, true); return; }
      const e = beasts.find(o => (!o.rider || o.rider !== a.by) && inside(q, o.x, o.y, o.z, ...this.l.animals.body(o))); if (e) { stop(q, false); this.hurtAnimal(e, ...from, a.hurt + (ANIMALS[e.kind].fierce ? a.more : 0), a.by, 1 + SMITH.steps * a.push); return; }
      const v = by && folk.find(o => inside(q, o.x, o.y, o.z, .3, sits(this.l.world, o) ? 1.5 : 1.8)); if (by && v) { stop(q, false); this.hurtFolk(by, v, a.hurt); return; }
      for (const o of this.l.bodies.values()) {
        const p = this.l.host.place(o.id); if (!p || o.id === a.by || o.me.dead || !inside(q, p[0], p[1] + (this.l.horses.of(o.id) ? SEAT : 0), p[2], .3, 1.8)) continue;
        if (!a.by) { stop(q, false); if (o.safe < seconds()) this.harm(o, toPeople(a.hurt), 'was shot by a trap', ...from, 4); return; }
        stop(q, false); const no = by ? this.banned(by, o, this.l.host.place(by.id) ?? p, p) : 'gone'; if (no) { if (by) this.l.say(by, no); return; }
        by!.safe = 0; this.harm(o, toPeople(a.hurt + a.more), `was ${a.spear ? 'speared' : 'shot'} by ${by!.name}`, ...from, 4 + SMITH.push * a.push, false, a.by); return;
      }
    }
    a.t += dt; if (a.t > 8) stop(arrowAt(a.f, a.t), false);
  }

  /** Stuck arrows and spears: whoever comes near gets them back. When the block they were in is gone, they fall; a spear nobody fetched falls too. */
  private pullOut(now: number): void {
    for (const [id, a] of this.stuck) {
      const over = now - a.since > STAYS, [x, y, z] = a.at, loose = !over && !solidAt(this.l.world, x, y, z);
      const b = over || loose || now - a.since < .5 ? undefined : [...this.l.bodies.values()].find(q => { const p = this.l.host.place(q.id); return p && !q.me.dead && Math.hypot(p[0] - x, p[2] - z) < PULL && y > p[1] - 1.2 && y < p[1] + 3 && !q.bag.add(a.s); });
      if (!over && !loose && !b) continue;
      this.stuck.delete(id); this.around(a.at, { t: 'taken', id }); if (loose || (over && a.spear)) this.l.drop(x, y + (loose ? .1 : .5), z, a.s, 0, 0); if (b) this.l.bagTo(b);
    }
  }
  /** Spears that are stuck or in the air, and where: they are saved with what lies on the ground. */
  spears(): [x: number, y: number, z: number, s: Stack][] {
    return [...[...this.stuck.values()].filter(a => a.spear).map((a): [number, number, number, Stack] => [a.at[0], a.at[1] + .5, a.at[2], a.s]), ...[...this.arrows.values()].flatMap((a): [number, number, number, Stack][] => a.spear && a.s ? [[...arrowAt(a.f, a.t), a.s]] : [])];
  }
  /** The server stops: what is stuck lies on the ground then, and is kept. */
  fallAll(): void {
    for (const [x, y, z, s] of this.spears()) this.l.drop(x, y, z, s, 0, 0); for (const a of this.stuck.values()) if (!a.spear) this.l.drop(a.at[0], a.at[1] + .5, a.at[2], a.s, 0, 0);
    this.stuck.clear(); this.arrows.clear();
  }

  /** Ten times a second. */
  tick(dt: number, n: number): void {
    this.follow();
    for (const a of [...this.arrows.values()]) this.fly(a, dt);
    if (n % 2 && this.stuck.size) this.pullOut(seconds());
    if (n % 50) return;                                                       // every five seconds
    let back = false; for (const [k, t] of this.dead) if (this.l.time > t) { this.dead.delete(k); back = true; } if (back) this.l.host.tell({ t: 'folk', gone: this.gone });
    for (const b of this.l.bodies.values()) { for (const h of [...b.anger.keys()]) if (this.points(b, h) <= 0) b.anger.delete(h); this.tellMoods(b); }
  }
}
