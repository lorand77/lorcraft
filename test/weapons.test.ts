// Spear, crossbow and shears, and the sulphur that came with them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOLT, arrowHurt, reachOf, throwHurt, toPeople } from '../src/sim/arrow.ts';
import { ANIMALS, SHEEP, WOOL } from '../src/sim/animals.ts';
import { crafted, mendedWith } from '../src/sim/craft.ts';
import { damageOf, digTime, dropsOf, LOADED, TIERS, usesOf, type Slot, type Stack } from '../src/sim/items.ts';
import { has } from '../src/sim/trade.ts';
import type { ToBrowser } from '../src/net/protocol.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';
import { arena, hold } from './arena.ts';

const SPEAR: Stack = ['iron_spear', 1], lying = (a: ReturnType<typeof arena>, id: string): Stack[] => [...a.life.ground.values()].filter(t => t.s[0] === id).map(t => t.s);
/** The spear has been stuck for longer. */
const later = (a: ReturnType<typeof arena>, s: number): void => { for (const q of a.life.fight['stuck'].values()) q.since -= s; };
const throws = (a: ReturnType<typeof arena>, d: [number, number, number], pull = 1): void => { a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull, d }); };

test('a spear of every material, that reaches further than a sword but is slower', () => {
  for (const t of TIERS) assert.equal(damageOf([`${t.id}_spear`, 1]), t.damage - 1, t.id);
  const s: Slot = ['stick', 1], i: Slot = ['iron_ingot', 1], o = null; assert.deepEqual(crafted([o, o, i, o, s, o, s, o, o]), SPEAR); assert.deepEqual(crafted([i, o, o, o, s, o, o, o, s]), SPEAR, 'mirrored');
  assert.deepEqual(crafted([['nickel_steel_spear', 1], ['diamond', 1], ['diamond', 1], o, o, o, o, o, o]), ['tipped_spear', 1]); assert.equal(mendedWith('iron_spear'), 'iron_ingot');
  const a = arena(), hit = (): void => { a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); }; a.at.set(2, [a.X + 7.4, a.Y, a.Z + .5, 0, 0, 0]);
  hold(a.ann, ['iron_sword', 1]); hit(); assert.equal(a.bob.me.hp, 20, 'too far for a sword'); hold(a.ann, SPEAR); hit(); assert.equal(a.bob.me.hp, 20 - toPeople(6)); assert.ok(reachOf(SPEAR) > reachOf(['iron_sword', 1]));
  a.life.hear(1, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); assert.equal(a.bob.me.hp, 20 - toPeople(6), 'not twice at once');
});

test('a thrown spear leaves the hand, hurts, and is never lost', () => {
  const a = arena(); hold(a.ann, ['iron_spear', 1, 5]); throws(a, [1, 0, 0], .1); assert.equal(has(a.ann.bag, 'iron_spear'), 1, 'hardly raised');
  throws(a, [1, 0, 0]); assert.equal(has(a.ann.bag, 'iron_spear'), 0); const shot = a.got.find(q => q.m.t === 'shot')!.m as Extract<ToBrowser, { t: 'shot' }>; assert.equal(shot.item, 'iron_spear');
  a.run(.4); assert.equal(a.bob.me.hp, 20 - toPeople(throwHurt(SPEAR, 1))); a.run(1.5); assert.deepEqual([...lying(a, 'iron_spear'), ...[a.ann, a.bob].flatMap(b => b.bag.s.filter(s => s?.[0] === 'iron_spear'))], [['iron_spear', 1, 6]], 'at the feet of whoever it hit');
  // in the ground: whoever comes has it back, with its wear; if nobody does, it lies there after a minute
  a.life.ground.clear(); a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]); hold(a.ann, ['iron_spear', 1, 9]); throws(a, [-.8, -.6, 0].map(v => v / Math.hypot(.8, .6)) as [number, number, number]); a.run(1.2); const at = a.got.findLast(q => q.m.t === 'stuck')!.m as Extract<ToBrowser, { t: 'stuck' }>; assert.ok(at.block);
  later(a, 1); a.at.set(1, [at.at[0] + 1, a.Y, at.at[2], 0, 0, 0]); a.run(.5);
  assert.deepEqual(a.ann.bag.s.find(s => s?.[0] === 'iron_spear'), ['iron_spear', 1, 10]);
  throws(a, [-1, 0, 0]); assert.equal(has(a.ann.bag, 'iron_spear'), 0); a.at.set(1, [a.X + 20, a.Y, a.Z + 20, 0, 0, 0]); a.life.closeAll(); assert.equal(lying(a, 'iron_spear').length, 1, 'the server stopped while it flew');
  // the last throw breaks it
  a.life.ground.clear(); hold(a.ann, ['iron_spear', 1, usesOf('iron_spear') - 1]); throws(a, [-1, 0, 0]); a.run(3); assert.ok(a.got.some(q => q.m.t === 'tell' && /iron spear broke/.test(q.m.text))); assert.equal(lying(a, 'iron_spear').length + has(a.ann.bag, 'iron_spear') + has(a.bob.bag, 'iron_spear'), 0);
});

test('a spear that nobody fetches falls out of the wall, and a dug wall lets it go', () => {
  const a = arena(), wall: number[] = []; for (let u = 0; u < 4; u++) for (let z = -2; z <= 2; z++) wall.push(a.X - 10, a.Y + u, a.Z + z, AIR, textToCell('stone')); a.world.change(wall, 0); a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]);
  hold(a.ann, SPEAR); throws(a, [-1, .12, 0].map(v => v / Math.hypot(1, .12)) as [number, number, number]); a.run(1); const s = a.got.findLast(q => q.m.t === 'stuck')!.m as Extract<ToBrowser, { t: 'stuck' }>; assert.ok(s.block); assert.equal(a.life.fight.spears().length, 1);
  a.world.change([Math.floor(s.at[0]), Math.floor(s.at[1]), Math.floor(s.at[2]), textToCell('stone'), AIR], 0); a.run(.5); assert.equal(a.life.fight.spears().length, 0); assert.deepEqual(lying(a, 'iron_spear'), [['iron_spear', 1, 1]]);
  a.life.ground.clear(); hold(a.ann, SPEAR); throws(a, [-1, .3, 0].map(v => v / Math.hypot(1, .3)) as [number, number, number]); a.run(1); assert.equal(a.life.fight.spears().length, 1); later(a, 61); a.run(.5); assert.equal(a.life.fight.spears().length, 0); assert.deepEqual(lying(a, 'iron_spear'), [['iron_spear', 1, 1]], 'after a minute');
});

test('a crossbow: loading takes an arrow and time, it stays loaded, shoots once, and harder than a bow', () => {
  const a = arena(), load = (): void => { a.say(a.ann, { t: 'load', n: a.next(), slot: 0 }); }; const st: Slot = ['stick', 1], c: Slot = ['red_cloth', 1]; assert.deepEqual(crafted([st, ['iron_ingot', 1], st, c, st, c, null, st, null]), ['crossbow', 1]);
  hold(a.ann, ['crossbow', 1, 7]); load(); assert.equal(a.ann.bag.s[0]![0], 'crossbow', 'no arrows'); hold(a.ann, ['crossbow', 1, 7], ['arrow', 3]); throws(a, [1, 0, 0]); assert.ok(!a.got.some(q => q.m.t === 'shot'), 'not loaded');
  load(); assert.deepEqual(a.ann.bag.s.slice(0, 2), [[LOADED, 1, 7], ['arrow', 2]]); load(); assert.equal(has(a.ann.bag, 'arrow'), 2, 'only one goes in');
  throws(a, [1, 0, 0], .01); assert.deepEqual(a.ann.bag.s[0], ['crossbow', 1, 8]); a.run(.4); assert.equal(a.bob.me.hp, 20 - toPeople(arrowHurt(BOLT))); assert.ok(arrowHurt(BOLT) > arrowHurt(1));
  a.life.hear(1, { t: 'load', n: a.next(), slot: 0 }); assert.equal(a.ann.bag.s[0]![0], 'crossbow', 'loading takes time');
  assert.equal(crafted([[LOADED, 1, 9], [LOADED, 1, 9], null, null, null, null, null, null, null]), null, 'no arrow gets lost by mending'); assert.ok(crafted([['crossbow', 1, 200], ['crossbow', 1, 200], null, null, null, null, null, null, null]));
  hold(a.ann, [LOADED, 1, usesOf(LOADED) - 1]); throws(a, [1, 0, 0]); assert.equal(a.ann.bag.s[0], null, 'worn out'); a.life.hear(1, { t: 'hold', slot: 0, does: 2 });
});

test('shears: wool without killing the sheep, and it grows again; leaves come down whole', () => {
  const a = arena(), sheep = a.life.animals.add(SHEEP, a.X + 2, a.Y, a.Z + .5), cut = (slot = 0): void => { a.say(a.ann, { t: 'feed', n: a.next(), id: sheep.id, slot }); }, wool = (): number => lying(a, 'white_cloth').reduce((n, s) => n + s[1], 0) + has(a.ann.bag, 'white_cloth') + has(a.bob.bag, 'white_cloth');
  hold(a.ann, ['shears', 1]); cut(); const n = wool(); assert.ok(n >= 1 && n <= 3, `${n}`); assert.equal(sheep.hp, ANIMALS[SHEEP].hp); assert.equal(a.ann.bag.s[0]![2], 1); cut(); assert.equal(wool(), n, 'it is bare now'); assert.equal(a.ann.bag.s[0]![2], 1);
  a.run(.3); assert.ok(a.got.some(q => q.m.t === 'mobs' && q.m.l.some(m => m[0] === sheep.id && m[6] & 16))); a.life.animals.write(); assert.ok(a.store.one<{ bare: number }>('SELECT bare FROM animals WHERE id = ?', sheep.id)!.bare > 0, 'saved');
  a.life.fight.left(sheep); assert.equal(wool(), n, 'a bare one leaves no wool when it dies'); a.life.time += WOOL; a.run(.2); assert.equal(sheep.bare, 0); sheep.young = a.life.time + 99; cut(); assert.equal(wool(), n, 'not the young'); sheep.young = 0; cut(); assert.ok(wool() > n);
  const c = textToCell, S: Slot = ['shears', 1]; for (let q = 0; q < 1; q += .05) assert.deepEqual(dropsOf(c('oak_leaves'), S, () => q), [['oak_leaves', 1]]);
  for (const b of ['oak_leaves', 'red_cloth', 'cobweb', 'ivy', 'blue_carpet']) assert.ok(digTime(c(b), S) < digTime(c(b), null) / 4, b); assert.equal(digTime(c('dirt'), S), digTime(c('dirt'), null));
});

test('sulphur: one from each ore, with a stone pickaxe or better', () => {
  const o = textToCell('sulphur_ore'); assert.deepEqual(dropsOf(o, ['stone_pickaxe', 1], () => .5), [['sulphur', 1]]); assert.deepEqual(dropsOf(o, ['wooden_pickaxe', 1], () => .5), []); assert.deepEqual(dropsOf(o, null, () => .5), []);
});

test('a running stab: a run straight at somebody makes a spear hurt more, once; walking does not, nor a sword', () => {
  const a = arena(), hit = (): number => { a.bob.me.hp = 20; a.bob.rest = 0; a.got.length = 0; a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); return 20 - a.bob.me.hp; };
  /** Ann goes at Bob, from the west (or away from him, backwards), and is 4 blocks from him at the end. */
  const go = (speed: number, way = 1): void => { a.at.set(2, [a.X + 10.5, a.Y, a.Z + .5, 0, 0, 0]); let k = 12; a.run(1.2, () => { k--; a.at.set(1, [a.X + 6.5 - way * k * speed / 10, a.Y, a.Z + .5, Math.PI / 2, 0, 0]); }); a.run(.1); };
  hold(a.ann, SPEAR); a.at.set(2, [a.X + 4.5, a.Y, a.Z + .5, 0, 0, 0]); assert.equal(hit(), toPeople(6), 'standing');
  go(4.3); assert.equal(hit(), toPeople(6), 'walking'); go(5.8); assert.equal(hit(), toPeople(9), 'running'); const push = a.got.find(q => q.m.t === 'push')!.m as Extract<ToBrowser, { t: 'push' }>; assert.ok(Math.hypot(push.v[0], push.v[2]) > 10); assert.equal(hit(), toPeople(6), 'a new run for the next one');
  go(5.8, -1); assert.equal(hit(), toPeople(6), 'running away from them'); hold(a.ann, ['iron_sword', 1]); go(5.8); assert.equal(hit(), toPeople(7), 'a sword');
  hold(a.ann, SPEAR); a.at.set(1, [a.X - 25, a.Y, a.Z + .5, 0, 0, 0]); a.run(1); a.at.set(1, [a.X + 6.5, a.Y, a.Z + .5, 0, 0, 0]); a.run(.2); assert.equal(hit(), toPeople(6), 'a jump is no run');
  a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]); const cow = (): [number, number] => { a.life.animals.all.clear(); a.run(.1); const c = a.life.animals.add(0, a.X + 10.5, a.Y, a.Z + .5); a.say(a.ann, { t: 'hit', what: 'animal', id: c.id, home: 0, slot: 0 }); return [ANIMALS[0].hp - c.hp, c.x - a.X - 10.5]; };
  a.at.set(1, [a.X + 6.5, a.Y, a.Z + .5, 0, 0, 0]); a.run(1); const [n, far] = cow(); let k = 12; a.run(1.2, () => { k--; a.at.set(1, [a.X + 6.5 - k * .58, a.Y, a.Z + .5, 0, 0, 0]); }); const [m, further] = cow(); assert.deepEqual([n, m], [6, 9]); assert.ok(further > far * 2, `${far} ${further}`);
});
