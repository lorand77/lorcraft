// The jump hit and the sweep of a sword. Without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToBrowser } from '../src/net/protocol.ts';
import { ANIMALS } from '../src/sim/animals.ts';
import { fallsAt, SWEEP, toPeople } from '../src/sim/arrow.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';
import { arena, hold } from './arena.ts';

type A = ReturnType<typeof arena>;
const blows = (a: A): string[] => a.got.map(q => q.m).filter((m): m is Extract<ToBrowser, { t: 'blow' }> => m.t === 'blow').map(m => m.how);
const hit = (a: A, id = 2): number => { a.bob.me.hp = 20; a.bob.rest = 0; a.got.length = 0; a.say(a.ann, { t: 'hit', what: 'player', id, home: 0, slot: 0 }); return 20 - a.bob.me.hp; };
/** Ann's feet are at these heights above the floor, a tenth of a second each. */
const heights = (a: A, ...l: number[]): void => { for (const h of l) { const p = a.at.get(1)!; a.at.set(1, [p[0], a.Y + h, p[2], p[3], 0, 0]); a.life.tick(.1); } };
const UP = [0, .55, .95, 1.2], DOWN = [1.25, 1.1, .75];

test('a jump hit: only while falling, with any weapon, not going up, standing, in water or on a ladder', () => {
  const a = arena(); hold(a.ann, ['iron_sword', 1]); heights(a, 0, 0, 0); assert.equal(hit(a), toPeople(7)); assert.deepEqual(blows(a), ['sweep'], 'standing');
  heights(a, ...UP); assert.equal(hit(a), toPeople(7), 'going up'); assert.deepEqual(blows(a), []);
  heights(a, ...DOWN); assert.equal(hit(a), toPeople(10.5), 'falling'); assert.deepEqual(blows(a), ['jump']); heights(a, .3, 0); assert.equal(hit(a), toPeople(7), 'landed'); assert.deepEqual(blows(a), ['sweep']);
  hold(a.ann, ['iron_spear', 1]); heights(a, 0, ...UP, ...DOWN); assert.equal(hit(a), toPeople(9), 'a spear'); hold(a.ann, ['iron_axe', 1]); const axe = (heights(a, 0, 0, 0, 0, 0, 0, 0, 0), hit(a)); heights(a, ...UP, ...DOWN); assert.ok(hit(a) > axe, 'an axe');
  for (const c of ['water', 'ladder', 'cobweb']) {
    const w = { get: (_x: number, y: number) => y === 11 ? textToCell(c) : y < 5 ? textToCell('stone') : AIR }; assert.equal(fallsAt(w, .5, 10.5, .5, 12), false, c); assert.equal(fallsAt(w, .5, 7.5, .5, 12), true); assert.equal(fallsAt(w, .5, 7.5, .5, 7.5), false); assert.equal(fallsAt(w, .5, 5, .5, 12), false, 'on the ground');
  }
});

test('a jump hit does not come on top of a running stab, and hurts animals too', () => {
  const a = arena(); a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]); hold(a.ann, ['iron_sword', 1]);
  const cow = (): number => { a.life.animals.all.clear(); const c = a.life.animals.add(0, a.X + 3.5, a.Y, a.Z + .5); a.say(a.ann, { t: 'hit', what: 'animal', id: c.id, home: 0, slot: 0 }); return ANIMALS[0].hp - c.hp; };
  heights(a, 0, 0); assert.equal(cow(), 7); heights(a, ...UP, ...DOWN); assert.equal(cow(), Math.min(ANIMALS[0].hp, Math.round(10.5)));
  hold(a.ann, ['iron_spear', 1]); let k = 12; a.run(1.2, () => { k--; a.at.set(1, [a.X + .5 - k * .58, a.Y + (k > 2 ? 1.2 : k * .3 + .4), a.Z + .5, 0, 0, 0]); }); a.got.length = 0; assert.equal(cow(), 9); assert.deepEqual(blows(a), []);
});

test('a sweep: a sword from the ground also hits the animals close to the first, nobody else does', () => {
  const a = arena(); a.at.set(2, [a.X + 4, a.Y, a.Z + 1.5, 0, 0, 0]); heights(a, 0, 0);
  const herd = (item: string): number[] => { a.life.animals.all.clear(); hold(a.ann, [item, 1]); const l = [0, 1.2, -1.2, 4].map(z => a.life.animals.add(0, a.X + 3.5, a.Y, a.Z + .5 + z)); a.bob.me.hp = 20; a.bob.rest = 0; a.got.length = 0; a.say(a.ann, { t: 'hit', what: 'animal', id: l[0].id, home: 0, slot: 0 }); return l.map(c => ANIMALS[0].hp - c.hp); };
  assert.deepEqual(herd('iron_sword'), [7, SWEEP.hurt, SWEEP.hurt, 0]); assert.equal(a.ann.bag.s[0]![2], 1, 'wears once'); assert.equal(a.bob.me.hp, 20, 'a friend beside the cow is safe'); assert.deepEqual(blows(a), ['sweep']);
  assert.deepEqual(herd('iron_axe').slice(1), [0, 0, 0]); heights(a, ...UP, ...DOWN); assert.deepEqual(herd('iron_sword').slice(1), [0, 0, 0], 'not with a jump hit'); heights(a, 0, 0);
  a.life.animals.all.clear(); const p = a.at.get(1)!; for (const [x, z, n] of [[3.5, 1.7, 2], [3.5, 6, 0]] as const) { const c = a.life.animals.add(0, a.X + x, a.Y, a.Z + z); a.at.set(2, [p[0] + 3, a.Y, p[2], 0, 0, 0]); hit(a); assert.equal(ANIMALS[0].hp - c.hp, n); }
});

test('a sweep at a player also hits another player beside them, but not where fighting is off or they are safe', () => {
  const a = arena(); a.life.join(3, 'Cat', false, null); const cat = a.life.bodies.get(3)!, go = (): number => { cat.me.hp = 20; cat.rest = 0; hit(a); return 20 - cat.me.hp; }; hold(a.ann, ['iron_sword', 1]); heights(a, 0, 0);
  a.at.set(3, [a.X + 3.5, a.Y, a.Z + 1.7, 0, 0, 0]); cat.safe = 0; assert.equal(go(), toPeople(SWEEP.hurt)); cat.safe = 1e12; assert.equal(go(), 0, 'only just joined'); cat.safe = 0;
  const wall: number[] = []; for (let x = 1; x <= 4; x++) for (let y = 0; y < 3; y++) wall.push(a.X + x, a.Y + y, a.Z + 1, AIR, textToCell('stone')); a.at.set(3, [a.X + 3.5, a.Y, a.Z + 2.1, 0, 0, 0]); assert.equal(go(), 1); assert.equal(a.world.change(wall, 0), null); assert.equal(go(), 0, 'behind a wall');
  a.life.rules.pvp = 'off'; a.at.set(3, [a.X + 3.5, a.Y, a.Z - .7, 0, 0, 0]); assert.equal(go(), 0);
});
