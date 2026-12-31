// What a smith does for coins: sharper or faster, and longer lasting; and that nothing on the way loses it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bag, GRID, HAND, OFF, WORN } from '../src/sim/bag.ts';
import { crafted } from '../src/sim/craft.ts';
import { throwHurt } from '../src/sim/arrow.ts';
import { allItems, BEST, cleanStack, damageOf, digTime, lasts, LOADED, nameOf, packed, usesOf, type Slot, type Stack } from '../src/sim/items.ts';
import { costs, improve } from '../src/sim/smithing.ts';
import { has } from '../src/sim/trade.ts';
import { defOf, textToCell } from '../src/world/blocks.ts';
import { breakEdits, peelEdits } from '../src/world/placement.ts';
import { arena, hold } from './arena.ts';

const bag = (...s: Slot[]): Bag => { const b = new Bag(); s.forEach((q, i) => { b.s[i] = q; }); return b; };
test('three levels, each dearer; a sharper sword hurts more, a faster pickaxe digs faster, and what lasts longer lasts longer', () => {
  const b = bag(['iron_sword', 1, 30], ['iron_pickaxe', 1], ['coin', 100], ['coin', 100]); assert.deepEqual([1, 2, 3, 4].map(() => { const was = has(b, 'coin'); improve(b, 0, 'edge', 0); return was - has(b, 'coin'); }), [16, 32, 48, 0]); assert.equal(b.s[0]![2], 30, 'it stays as worn as it was');
  assert.equal(damageOf(b.s[0]), damageOf(['iron_sword', 1]) + BEST); assert.ok(improve(b, 1, 'edge', 0)); const stone = textToCell('stone'); assert.ok(digTime(stone, b.s[1]) < digTime(stone, ['iron_pickaxe', 1])); assert.equal(damageOf(b.s[1]), damageOf(['iron_pickaxe', 1]), 'a pickaxe is no weapon'); assert.equal(nameOf(b.s[0]!), 'Iron sword, sharper III');
  assert.ok(improve(b, 1, 'last', 0)); assert.equal(nameOf(b.s[1]!), 'Iron pickaxe, faster I, lasts longer I'); assert.equal(lasts(b.s[1]!), Math.round(usesOf('iron_pickaxe') * 1.3)); let n = 0; while (b.s[1]) { b.wear(1); n++; } assert.equal(n, lasts(['iron_pickaxe', 1, 0, packed(0, 1)]));
  assert.equal(costs(['iron_sword', 1], 'last', 1), 24, 'dearer in a village that is angry'); assert.equal(costs(['iron_sword', 1], 'last', 2), 0); const poor = bag(['iron_sword', 1], ['coin', 15]); assert.equal(improve(poor, 0, 'edge', 0), false); assert.equal(has(poor, 'coin'), 15);
  for (const i of allItems()) if (i.tool || i.armour) assert.ok(costs([i.id, 1], 'last', 0) > 0, i.id); else assert.equal(costs([i.id, 1], 'last', 0), 0, i.id); assert.equal(costs(['bow', 1], 'edge', 0), 0); assert.equal(costs(['iron_helmet', 1], 'edge', 0), 0);
  const c = bag(['coin', 100]); c.s[WORN] = ['iron_helmet', 1]; c.s[OFF] = ['iron_shield', 1]; c.s[HAND] = ['iron_sword', 1]; assert.ok(improve(c, WORN, 'last', 0) && improve(c, OFF, 'last', 0) && !improve(c, HAND, 'last', 0) && !improve(c, 999, 'last', 0) && !improve(c, .5, 'last', 0));
});
test('nothing loses it: moves in the bag, mending, diamond tips, the recipe book, saving', () => {
  const good = packed(2, 1), s: Stack = ['nickel_steel_pickaxe', 1, 100, good], b = bag([...s] as Stack); b.do(['quick', 0]); assert.deepEqual(b.s.find(q => q), s); const at = b.s.findIndex(q => q); b.do(['click', at, false]); b.do(['click', GRID, false]); b.do(['close']); assert.deepEqual(b.s.find(q => q), s);
  const g = (...l: Slot[]): Stack | null => crafted([...l, ...Array(9 - l.length).fill(null)]); const tipped = g(s, ['diamond', 1], ['diamond', 1])!; assert.equal(tipped[0], 'tipped_pickaxe'); assert.equal(tipped[3], good); assert.equal(g(['nickel_steel_pickaxe', 1, 0, good], ['diamond', 1], ['diamond', 1])![3], good, 'also when it is new');
  assert.equal(g(s, ['nickel_steel_ingot', 1])![3], good); assert.equal(g(['iron_sword', 1, 50, packed(3, 0)], ['iron_sword', 1, 60, packed(1, 2)])![3], packed(3, 2), 'the better of both'); assert.deepEqual(cleanStack([...s]), s); assert.deepEqual(cleanStack(['bow', 1, 0, 15]), ['bow', 1, 0, packed(0, 3)]); assert.deepEqual(cleanStack(['iron_sword', 1, 3, 99]), ['iron_sword', 1, 3]); assert.deepEqual(cleanStack(['dirt', 5, 1, 5]), ['dirt', 5]);
});
test('a thrown spear and a loaded crossbow keep it; the smith must be there', () => {
  const a = arena(), good = packed(3, 1); a.life.animals.populate = () => {}; a.at.set(2, [a.X - 20, a.Y, a.Z - 20, 0, 0, 0]); hold(a.ann, ['iron_spear', 1, 4, good], ['crossbow', 1, 0, good], ['arrow', 5]); assert.equal(throwHurt(a.ann.bag.s[0], 1), throwHurt(['iron_spear', 1], 1) + 3); a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull: 1, d: [0, 0, -1] }); a.run(3);
  assert.ok([...a.life.fight.spears().map(q => q[3]), ...[...a.life.ground.values()].map(t => t.s)].some(s => s[0] === 'iron_spear' && s[2] === 5 && s[3] === good)); a.say(a.ann, { t: 'load', n: a.next(), slot: 1 }); assert.deepEqual(a.ann.bag.s[1], [LOADED, 1, 0, good]); a.say(a.ann, { t: 'shoot', n: a.next(), slot: 1, pull: 1, d: [1, 0, 0] }); assert.deepEqual(a.ann.bag.s[1], ['crossbow', 1, 1, good]);
  hold(a.ann, ['iron_sword', 1], ['coin', 50]); for (const who of [0, 1, 2]) a.say(a.ann, { t: 'improve', n: a.next(), place: 0, what: 'edge', who }); assert.deepEqual(a.ann.bag.s[0], ['iron_sword', 1]); assert.equal(has(a.ann.bag, 'coin'), 50);
  const v = arena({ village: true }); v.at.set(1, [v.X, v.life.world.maker.ground(v.X, v.Z), v.Z, 0, 0, 0]); const smith = Array.from({ length: 40 }, (_, k) => v.life.fight.trader(v.ann, 99, k)).find(q => q?.trade === 'smith')!; v.at.set(1, [smith.x + 1, smith.y, smith.z, 0, 0, 0]); hold(v.ann, ['iron_sword', 1], ['coin', 50]); v.say(v.ann, { t: 'improve', n: v.next(), place: 0, what: 'edge', who: smith.n }); assert.deepEqual(v.ann.bag.s[0], ['iron_sword', 1, 0, 1]); assert.equal(has(v.ann.bag, 'coin'), 34);
});
test('an axe takes the bark off a log, and the leaves stay', () => {
  const a = arena(), [x, y, z] = [a.X + 2, a.Y, a.Z], log = textToCell('oak_log[axis=x]'); a.world.change([x, y, z, 0, log, x, y + 1, z, 0, textToCell('oak_leaves')], 0); hold(a.ann, ['iron_axe', 1]); const peel = (): void => { const h = { x, y, z, cell: a.world.get(x, y, z), nx: 0, ny: 0, nz: 1, fx: .5, fy: .5, fz: .5, dist: 1 }, e = peelEdits(a.world, h).flatMap(q => [q.x, q.y, q.z, q.from, q.to]); a.say(a.ann, { t: 'act', what: 'put', seq: a.next(), n: a.next(), slot: 0, h: [x, y, z, 0, 0, 1], fy: .5, yaw: 0, e }); };
  peel(); assert.equal(a.world.get(x, y, z), textToCell('bare_oak_log[axis=x]')); assert.deepEqual(a.ann.bag.s[0], ['iron_axe', 1, 1]); peel(); assert.deepEqual(a.ann.bag.s[0], ['iron_axe', 1, 1], 'only once'); a.run(15); assert.equal(defOf(a.world.get(x, y + 1, z)).name, 'oak_leaves');
  const e = breakEdits(a.world, { x, y, z, cell: a.world.get(x, y, z), nx: 0, ny: 0, nz: 1, fx: 0, fy: 0, fz: 0, dist: 1 }); a.ann.dug = -999; a.say(a.ann, { t: 'act', what: 'dig', seq: a.next(), n: a.next(), slot: 0, h: [x, y, z, 0, 0, 1], fy: .5, yaw: 0, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); a.run(15); assert.equal(a.world.get(x, y + 1, z), 0, 'without any log they go'); assert.deepEqual(crafted([['bare_oak_log', 1], ...Array(8).fill(null)]), ['oak_planks', 4]);
});
