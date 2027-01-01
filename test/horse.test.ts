// Horses: what makes them different, taming, riding, saddles, ropes, foals, and that nothing of it gets lost. Time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANIMALS, GROW, HORSE } from '../src/sim/animals.ts';
import { COATS, foalOf, HOP, jumpOf, leapOf, liftOf, MOST, neckOf, RIDER_EYE, speedOf, steers, wildHorse, WIND_UP, type Tack } from '../src/sim/horse.ts';
import { DT, Player, type Intent } from '../src/sim/player.ts';
import { has, OPEN, PRICES, STOCK } from '../src/sim/trade.ts';
import { crafted } from '../src/sim/craft.ts';
import type { Animal } from '../server/animals.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';
import type { World } from '../src/world/world.ts';
import { arena, hold } from './arena.ts';
import { flat, put } from './helpers.ts';

type Arena = ReturnType<typeof arena>;
const TAME: Tack = { coat: 2, quick: 5, leap: 5, trust: 100, tame: true, saddle: true }, still: Intent = { forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: 0 };
const horse = (a: Arena, x: number, z: number, t: Partial<Tack> = {}): Animal => { const h = a.life.animals.add(HORSE, a.X + x, a.Y, a.Z + z); h.tack = { ...TAME, ...t }; h.wait = 99; return h; };
const dice = (seed: number) => (): number => { seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff; return seed / 0x7fffffff; };
const rider = (w: World, t: Tack): Player => { const p = new Player(w); p.mount = { half: ANIMALS[HORSE].half, tall: RIDER_EYE + .1, step: 1.05, speed: speedOf(t), eye: RIDER_EYE }; p.teleport(.5, 64, .5); return p; };
const lies = (a: Arena, id: string): number => [...a.life.ground.values()].filter(q => q.s[0] === id).length;

test('every horse is different, and a foal is like its parents', () => {
  const r = dice(7), l = Array.from({ length: 600 }, () => wildHorse(r)); for (const t of l) assert.ok(t.quick >= 0 && t.quick <= MOST && t.leap >= 0 && t.leap <= MOST && COATS[t.coat] && !t.tame && !t.saddle);
  assert.equal(new Set(l.map(t => t.coat)).size, COATS.length); assert.ok(new Set(l.map(t => t.quick)).size > 7); const mid = l.reduce((n, t) => n + t.quick, 0) / l.length; assert.ok(mid > 4 && mid < 6, `${mid}`);
  assert.equal(speedOf({ ...TAME, quick: 0 }), 7); assert.equal(speedOf({ ...TAME, quick: MOST }), 12); assert.ok(jumpOf({ ...TAME, leap: 0 }) > 1.2 && jumpOf({ ...TAME, leap: MOST }) < 4);
  const herd = Array.from({ length: 200 }, () => wildHorse(r, 4)); assert.ok(herd.filter(t => t.coat === 4).length > 120, 'a herd has a colour');
  const good = Array.from({ length: 300 }, () => foalOf({ ...TAME, quick: 9, coat: 1 }, { ...TAME, quick: 9, coat: 1 }, r)), bad = Array.from({ length: 300 }, () => foalOf({ ...TAME, quick: 1 }, { ...TAME, quick: 1 }, r)); assert.ok(good.every(t => t.tame && !t.saddle && t.quick > 5) && bad.every(t => t.quick < 5)); assert.ok(good.some(t => t.quick > 9), 'it can be better than both');
});
test('the body of a horse with a rider: fast, over single blocks without a jump, over a fence with one, and through water', () => {
  const run = (p: Player, s: number, i: Partial<Intent>): void => { for (let n = 0; n < s / DT; n++) p.step({ ...still, ...i }); };
  const p = rider(flat(), TAME); run(p, 1, { forward: 1 }); const z = p.z; run(p, 1, { forward: 1 }); assert.ok(Math.abs(z - p.z - speedOf(TAME)) < .2, `${z - p.z}`); run(p, 2, {}); assert.ok(Math.hypot(p.vx, p.vz) < .1);
  const w = flat(); for (let x = -4; x <= 4; x++) { put(w, x, 64, -4, 'stone'); for (let c = -30; c < -4; c++) put(w, x, 64, c, 'stone'); put(w, x, 65, -14, 'oak_fence'); } const q = rider(w, TAME); run(q, 1, { forward: 1 }); assert.ok(Math.abs(q.y - 65) < .01, `up the step: ${q.y}`);
  run(q, 2, { forward: 1 }); assert.ok(q.z > -14 && q.z < -12, `the fence stops it: ${q.z}`); q.teleport(.5, 65, -9); run(q, .1, {}); run(q, .25, { forward: 1 }); q.leap = leapOf(TAME, 9); run(q, 1.2, { forward: 1 }); assert.ok(q.z < -15, `over the fence: ${q.z}`);
  for (const [t, held] of [[{ ...TAME, leap: 0 }, 9], [TAME, 9], [{ ...TAME, leap: MOST }, 9], [TAME, 0]] as [Tack, number][]) { const o = rider(flat(), t); run(o, .1, {}); o.leap = leapOf(t, held); let top = 0; for (let n = 0; n < 90; n++) { o.step(still); top = Math.max(top, o.y - 64); } assert.ok(Math.abs(top - leapOf(t, held)) < .12, `${top} for ${leapOf(t, held)}`); }
  assert.ok(leapOf(TAME, WIND_UP / 2) < leapOf(TAME, WIND_UP) && HOP < 1); const s = flat(); for (let x = -3; x <= 3; x++) for (let c = -12; c <= -3; c++) for (let y = 60; y < 64; y++) put(s, x, y, c, 'water'); const o = rider(s, TAME); let low = 99; for (let n = 0; n < 8 / DT; n++) { o.step({ ...still, forward: 1 }); if (o.z < -4 && o.z > -11) low = Math.min(low, o.y); } assert.ok(low > 62 && o.z < -13 && o.y > 63.9, `swims, and gets out: ${low} ${o.z} ${o.y}`);
  const n = flat(); for (let x = -3; x <= 3; x++) put(n, x, 66, -3, 'stone'); const u = rider(n, TAME); run(u, 1, { forward: 1 }); assert.ok(u.z > -1.7, 'not under a low ceiling'); assert.ok(!u.fits(.5, 64, -2.6) && u.fits(.5, 64, .5));
});
test('taming: it throws you off until it trusts you; food helps; then a saddle, and it goes where its rider is', () => {
  const a = arena(), { X, Y, Z } = a, h = horse(a, 2.5, .5, { tame: false, saddle: false, trust: 0 }); hold(a.ann, ['saddle', 1], ['apple', 5]); a.at.set(2, [X + 20, Y, Z + 20, 0, 0, 0]); a.at.set(1, [X + .5, Y, Z + .5, 0, 0, 0]);
  const follow = (): void => { if (h.rider === 1 && !steers(h.tack)) a.at.set(1, [h.x, h.y, h.z, 0, 0, 0]); }, sit = (): void => { a.say(a.ann, { t: 'mount', id: h.id }); };
  a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 0 }); assert.ok(!h.tack!.saddle && has(a.ann.bag, 'saddle') === 1, 'no saddle on a wild one'); sit(); assert.equal(h.rider, 1); a.run(5, follow); assert.equal(h.rider, 0, 'thrown off'); assert.equal(h.tack!.trust, 10); assert.ok(!h.tack!.tame);
  h.x = X + 2.5; h.z = Z + .5; a.at.set(1, [X + .5, Y, Z + .5, 0, 0, 0]); a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 1 }); assert.equal(h.tack!.trust, 20); assert.equal(has(a.ann.bag, 'apple'), 4);
  h.tack!.trust = 100; sit(); a.run(5, follow); assert.ok(h.tack!.tame && h.rider === 1, 'it lets her stay'); a.say(a.ann, { t: 'mount', id: 0 }); assert.equal(h.rider, 0); a.at.set(1, [h.x + 1, Y, h.z, 0, 0, 0]);
  a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 1 }); assert.equal(has(a.ann.bag, 'apple'), 4, 'it is not hungry'); a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 0 }); assert.ok(h.tack!.saddle); assert.equal(has(a.ann.bag, 'saddle'), 0);
  const [x, z] = [h.x, h.z]; h.wait = 0; a.at.set(1, [x + 3, Y, z, 0, 0, 0]); a.run(20); assert.ok(Math.hypot(h.x - x, h.z - z) < .8, 'with a saddle it waits'); a.at.set(1, [h.x + 1, Y, h.z, 0, 0, 0]);
  sit(); a.at.set(1, [h.x + 4, Y, h.z + 2, 1, 0, 0]); a.run(.2); assert.deepEqual([h.x, h.z, h.yaw], [x + 4, z + 2, 1].map((v, i) => i < 2 ? a.at.get(1)![i * 2] : v)); assert.ok(a.life.horses.pace(1)! > speedOf(h.tack!)); assert.equal(a.life.horses.pace(2), null);
  a.at.set(2, [h.x + 1, Y, h.z, 0, 0, 0]); a.say(a.bob, { t: 'mount', id: h.id }); assert.equal(h.rider, 1, 'nobody takes her horse'); a.say(a.ann, { t: 'untack', n: a.next(), id: h.id, what: 'saddle' }); assert.ok(h.tack!.saddle, 'not while she sits on it');
  a.ann.me.hp = 20; a.say(a.ann, { t: 'fall', h: 6 }); assert.equal(a.ann.me.hp, 20, 'a horse lands softly'); a.say(a.ann, { t: 'fall', h: 14 }); assert.equal(a.ann.me.hp, 16); assert.equal(h.hp, ANIMALS[HORSE].hp - 4);
  a.at.set(1, [h.x + 60, Y, h.z, 0, 0, 0]); a.run(.2); assert.equal(h.rider, 0, 'teleported: the horse stays'); a.at.set(1, [h.x + 1, Y, h.z, 0, 0, 0]); a.say(a.ann, { t: 'untack', n: a.next(), id: h.id, what: 'saddle' }); assert.ok(!h.tack!.saddle && has(a.ann.bag, 'saddle') === 1);
});
test('nobody hits the horse they sit on; when one dies its saddle lies there, and the rider is on foot', () => {
  const a = arena(), h = horse(a, 1.5, .5); a.at.set(2, [a.X + 4, a.Y, a.Z + .5, 0, 0, 0]); a.say(a.ann, { t: 'mount', id: h.id }); a.run(.2); hold(a.ann, ['steel_sword', 1], ['bow', 1], ['arrow', 3]); a.say(a.ann, { t: 'hit', what: 'animal', id: h.id, home: 0, slot: 0 }); assert.equal(h.hp, 24);
  a.say(a.ann, { t: 'shoot', n: a.next(), slot: 1, pull: 1, d: [0, -1, 0] }); a.run(.5); assert.equal(h.hp, 24, 'nor shoots it'); hold(a.bob, ['steel_sword', 1]); for (let k = 0; k < 4; k++) a.say(a.bob, { t: 'hit', what: 'animal', id: h.id, home: 0, slot: 0 });
  assert.ok(!a.life.animals.all.has(h.id)); assert.equal(lies(a, 'saddle'), 1); assert.equal(a.life.horses.of(1), null);
});
test('riding makes nobody hungry, walking does', () => {
  const a = arena(), h = horse(a, 1.5, .5), food = (): number => { a.ann.me.food = 20; a.ann.tired = 0; a.ann.moved = -99; a.run(60, () => { a.life.moved(1, .5); }); return a.ann.me.food; }; assert.equal(food(), 19); a.say(a.ann, { t: 'mount', id: h.id }); assert.equal(food(), 20); assert.equal(h.rider, 1);
});
test('a spear from a galloping horse hurts half as much again, as from running feet', () => {
  const a = arena(), h = horse(a, 1.5, .5), hurt = (gallop: boolean): number => {
    a.at.set(1, [a.X - 11.5, a.Y, a.Z + .5, Math.PI / 2, 0, 0]); h.x = a.X - 11.5; h.z = a.Z + .5; hold(a.ann, ['iron_spear', 1]); a.say(a.ann, { t: 'mount', id: h.id }); a.run(1.2); let x = -11.5; if (gallop) a.run(1.2, () => { x += .95; a.at.set(1, [a.X + x, a.Y, a.Z + .5, Math.PI / 2, 0, 0]); }); assert.equal(h.rider, 1);
    const bear = a.life.animals.add(4, a.X + x + 3, a.Y, a.Z + .5), was = bear.hp; a.say(a.ann, { t: 'hit', what: 'animal', id: bear.id, home: 0, slot: 0 }); const n = was - bear.hp; a.life.animals.remove(bear); a.say(a.ann, { t: 'mount', id: 0 }); return n;
  }; a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]); const slow = hurt(false), fast = hurt(true); assert.ok(slow > 0); assert.equal(fast, Math.round(slow * 1.5));
});
test('ropes: an animal comes along, stays at its fence, and nothing holds a bear', () => {
  const a = arena(), { X, Y, Z } = a, h = horse(a, 2.5, .5, { saddle: false }), at = (x: number, z = .5): void => { a.at.set(1, [X + x, Y, Z + z, 0, 0, 0]); }; a.at.set(2, [X - 25, Y, Z - 25, 0, 0, 0]); at(.5); hold(a.ann, ['rope', 3]); a.world.change([X + 14, Y, Z, AIR, textToCell('oak_fence')], 0);
  a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 0 }); assert.equal(h.rope, 1); assert.equal(has(a.ann.bag, 'rope'), 2); a.say(a.ann, { t: 'mount', id: h.id }); assert.equal(h.rider, 0, 'not while it is on a rope');
  let x = .5; a.run(3, () => { x = Math.max(-14, x - .5); at(x); }); a.run(2); assert.ok(Math.hypot(h.x - X + 14, h.z - Z - .5) < 5, `it came along: ${h.x - X}`); a.run(6, () => { x = Math.min(12, x + .5); at(x); }); a.run(1); assert.ok(h.x > X + 7);
  a.say(a.ann, { t: 'tie', x: X + 14, y: Y - 1, z: Z }); assert.equal(h.rope, 1, 'stone holds no rope'); a.say(a.ann, { t: 'tie', x: X + 14, y: Y, z: Z }); assert.deepEqual(h.rope, [X + 14, Y, Z]); h.wait = 0; let far = 0; a.run(1.5); a.run(60, () => { far = Math.max(far, Math.hypot(h.x - X - 14.5, h.z - Z - .5)); }); assert.ok(far < 5.5, `${far}`);
  a.life.animals.write(false); assert.match(a.store.one<{ more: string }>('SELECT more FROM animals WHERE id = ?', h.id)!.more, /"rope":\[/, 'saved with the bags'); a.world.change([X + 14, Y, Z, textToCell('oak_fence'), AIR], 0); a.life.ground.clear(); a.run(.2); assert.ok(h.rope === null && lies(a, 'rope') === 1, 'no post, no hold');
  a.life.ground.clear(); hold(a.ann, ['rope', 3]); const cow = a.life.animals.add(0, X + 12, Y, Z + 2), bear = a.life.animals.add(4, X + 12, Y, Z - 2); for (const q of [cow, bear]) a.say(a.ann, { t: 'feed', n: a.next(), id: q.id, slot: 0 }); assert.equal(cow.rope, 1); assert.equal(bear.rope, null); a.life.animals.remove(bear);
  a.say(a.ann, { t: 'untack', n: a.next(), id: cow.id, what: 'rope' }); assert.equal(cow.rope, null); assert.equal(has(a.ann.bag, 'rope'), 3); a.say(a.ann, { t: 'feed', n: a.next(), id: cow.id, slot: 0 }); at(-12); a.run(.2); assert.ok(cow.rope === null && lies(a, 'rope') === 1, 'too far: it breaks');
});
test('two tame ones have a foal, and everything comes back after a restart', () => {
  const a = arena(), { X, Y, Z } = a, p = horse(a, 2, .5, { saddle: false, quick: 8 }), q = horse(a, 1, 2, { quick: 8 }), wild = horse(a, -2, .5, { tame: false, saddle: false, trust: 100 }); hold(a.ann, ['carrot', 9]); a.at.set(2, [X + 25, Y, Z + 25, 0, 0, 0]);
  a.say(a.ann, { t: 'feed', n: a.next(), id: wild.id, slot: 0 }); assert.equal(wild.love, 0, 'a wild one has other things in mind'); for (const h of [p, q]) a.say(a.ann, { t: 'feed', n: a.next(), id: h.id, slot: 0 }); assert.equal(has(a.ann.bag, 'carrot'), 7); a.ann.bag.s.fill(null); a.run(8);
  const foal = [...a.life.animals.all.values()].find(h => h.young); assert.ok(foal?.tack?.tame && foal.tack.quick > 4); a.at.set(1, [foal.x, Y, foal.z + 1, 0, 0, 0]); a.say(a.ann, { t: 'mount', id: foal.id }); assert.equal(foal.rider, 0, 'too young'); p.rope = 1; p.saved = false;
  a.world.save(() => a.life.write(true)); const b = arena({ dir: a.dir }), l = b.life.animals.all, was = { ...foal.tack }; assert.deepEqual(l.get(foal.id)!.tack, was); assert.ok(l.get(q.id)!.tack!.saddle); b.at.set(1, [p.x, Y, p.z + 1, 0, 0, 0]); b.run(.2); assert.ok(l.get(p.id)!.rope === null && lies(b, 'rope') === 1, 'nobody holds it any more: it lies there'); a.life.time += GROW + 1; a.run(.2); assert.equal(foal.young, 0);
});
test('wild herds live on the plains, and farmers sell saddles to everybody', () => {
  const a = arena({ village: true }), A = a.life.animals, v = a.world.maker.sites.spawn(); A.all.clear(); for (let k = 0; k < 900; k++) A.populate(v.x + (k % 30 - 15) * 60, v.z + (Math.floor(k / 30) - 15) * 60, 5); const l = [...A.all.values()].filter(h => h.kind === HORSE);
  assert.ok(l.length > 12 && l.length < A.all.size / 4, `${l.length} of ${A.all.size}`); assert.ok(l.every(h => h.tack && !h.tack.tame)); assert.ok(STOCK.farmer.includes('saddle') && OPEN.has('saddle') && PRICES.saddle.asks > PRICES.saddle.gives); const L: [string, number] = ['leather', 1]; assert.deepEqual(crafted([null, L, null, L, ['iron_ingot', 1], L, null, null, null]), ['saddle', 1]);
});
test('a horse lifts its head when a wall is in front of it, and only then', () => {
  const w = flat(), N = 0, E = Math.PI / 2; assert.equal(liftOf(w, 5.5, 64, 5.5, N), 0);
  for (let x = 2; x < 9; x++) for (let y = 64; y < 68; y++) put(w, x, y, 3, 'stone');                                                         // its south side is at z = 4
  const at = (z: number, yaw = N): number => liftOf(w, 5.5, 64, z, yaw); assert.equal(at(4.61), 1, 'against the wall'); assert.equal(at(5.7), 0, 'the head just fits'); assert.equal(at(4.61, E), 0, 'along the wall'); assert.equal(at(4.61, Math.PI), 0, 'its back to the wall');
  let last = 1; for (let z = 4.61; z < 6; z += .05) { const l = at(z); assert.ok(l <= last, 'less and less'); last = l; } assert.ok(at(5.1) > 0 && at(5.1) < 1, `${at(5.1)}`);
  const up = neckOf(1), on = neckOf(0), low = neckOf(0, 1); assert.ok(up.front < on.front - .4 && up.up > on.up && low.up < on.up - .15);
  const f = flat(); for (let x = 2; x < 9; x++) { put(f, x, 64, 3, 'oak_fence'); } assert.equal(liftOf(f, 5.5, 64, 4.61, N), 0, 'it looks over a fence'); put(f, 5, 65, 3, 'tall_grass'); put(f, 5, 65, 2, 'water'); assert.equal(liftOf(f, 5.5, 64, 4.61, N), 0, 'plants and water are no walls');
});
test('animals step aside for villagers, a horse with its whole length', () => {
  const clear = (q: Animal, v: { x: number; z: number }, back: number, front: number): number => { const sx = Math.sin(q.yaw), sz = -Math.cos(q.yaw), dx = v.x - q.x, dz = v.z - q.z, t = Math.max(-back, Math.min(front, dx * sx + dz * sz)); return Math.hypot(dx - sx * t, dz - sz * t); };
  for (const [ox, oz] of [[0, 0], [0, .8], [0, -1.2], [.3, -.7], [-.2, .3]]) {                                                               // in it, at its rump, at its head
    const a = arena(), v = { x: a.X + 10.5, y: a.Y, z: a.Z + 10.5 }; a.life.fight.folkAt = () => [v] as never; const h = horse(a, 10.5 - ox, 10.5 - oz); h.yaw = 0; a.run(4);
    assert.ok(clear(h, v, .45, 1.25) > .58, `${ox} ${oz}: ${clear(h, v, .45, 1.25)}`); assert.ok(Math.hypot(h.x - v.x, h.z - v.z) < 2.5, 'not further than it must');
  }
  const a = arena(), v = { x: a.X + 10.5, y: a.Y, z: a.Z + 10.5 }; a.life.fight.folkAt = () => [v] as never; for (let x = 8; x <= 13; x++) a.world.change([a.X + x, a.Y, a.Z + 12, 0, textToCell('stone')], 0);
  const cow = a.life.animals.add(0, a.X + 10.5, a.Y, a.Z + 11.3); cow.yaw = Math.PI / 2; a.run(6, () => { cow.wait = 99; cow.walking = false; }); assert.ok(clear(cow, v, .3, .7) > .6 && cow.z < a.Z + 12, 'also between a villager and a wall');
  const b = arena({ village: true }), s = b.world.maker.sites.spawn(), l = b.life.fight.folkAt([[s.x, s.y, s.z], [s.x + 3, s.y, s.z]]); assert.ok(l.length > 2); assert.equal(new Set(l.map(q => q.n)).size, l.length, 'everybody once');
});
