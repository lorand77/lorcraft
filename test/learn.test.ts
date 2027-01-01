// Experience: how it is earned, how levels go, what happens to it when somebody dies, and that the smith takes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANIMALS, BEAR, SHEEP, WOLF } from '../src/sim/animals.ts';
import { CRATE } from '../src/sim/bag.ts';
import { beastGives, levelAt, meltGives, oreGives, partAt, pointsTo, spend, whole } from '../src/sim/learn.ts';
import { BEST, BETTER, itemOf, READY, SMELT_SECONDS, suits, withLevel, type Stack } from '../src/sim/items.ts';
import { improve, LEVELS, RARE, rareFor } from '../src/sim/smithing.ts';
import { AIR, blockId, defOf, idOf, textToCell } from '../src/world/blocks.ts';
import { arena, hold } from './arena.ts';

test('levels take more and more points, and spending keeps the way to the next one', () => {
  assert.deepEqual([0, 1, 3, 6, 10, 16, 17, 30, 31, 32].map(pointsTo), [0, 7, 27, 72, 160, 352, 394, 1395, 1507, 1628]);
  for (let l = 0; l < 60; l++) { assert.ok(Number.isInteger(pointsTo(l))); assert.equal(levelAt(pointsTo(l)), l); if (l) assert.equal(levelAt(pointsTo(l) - 1), l - 1); }
  assert.equal(spend(pointsTo(10), 3), pointsTo(7)); assert.equal(spend(pointsTo(5), 9), 0); const half = pointsTo(12) + 15; assert.equal(levelAt(spend(half, 6)), 6); assert.ok(Math.abs(partAt(spend(half, 6)) - partAt(half)) < .06);
  let n = 0; for (let i = 0; i < 1000; i++) n += whole(.35, () => i / 1000); assert.equal(n, 350); assert.equal(oreGives('stone', () => .5), 0); assert.equal(oreGives('diamond_ore', () => .999), 7); assert.equal(meltGives('cooked_beef'), .35);
  for (const [k, a] of ANIMALS.entries()) assert.ok(beastGives(k, () => .5) >= (a.fierce ? 5 : a.drops.length ? 1 : 0), a.name); assert.equal(beastGives(BEAR, () => 0), 10);
});
test('the smith takes levels as well as coins, and refuses without them', () => {
  const a = arena(), b = a.ann.bag, me = { xp: pointsTo(LEVELS[0]) - 1 }; hold(a.ann, ['iron_sword', 1], ['coin', 64], ['coin', 64]); assert.equal(improve(b, 0, 'edge', 0, me), false); me.xp++; assert.ok(improve(b, 0, 'edge', 0, me)); assert.equal(me.xp, 0);
  me.xp = pointsTo(20); assert.ok(improve(b, 0, 'edge', 0, me)); assert.equal(levelAt(me.xp), 14); hold(a.ann, b.s[0], ['coin', 5]); const was = me.xp; assert.equal(improve(b, 0, 'edge', 0, me), false); assert.equal(me.xp, was, 'too few coins: the levels stay');
});
test('the last step also takes something rare, and nothing is lost without it', () => {
  const a = arena(), b = a.ann.bag, all = ['iron_sword', 'bow']; for (const what of BETTER) {
    const id = all.find(i => suits(i, what))!, [r, n] = RARE[what], s = (l: number): Stack => [id, 1, 0, withLevel(0, what, l)], me = { xp: pointsTo(30) }; assert.ok(itemOf(r), r); assert.equal(rareFor(s(BEST - 2), what), null); assert.deepEqual(rareFor(s(BEST - 1), what), [r, n]);
    hold(a.ann, s(BEST - 1), ['coin', 64], ['coin', 64], [r, n - 1 || 1]); if (n === 1) b.s[3] = null; const was = JSON.stringify(b.s); assert.equal(improve(b, 0, what, 0, me), false, what); assert.equal(JSON.stringify(b.s), was); assert.equal(me.xp, pointsTo(30));
    b.s[3] = [r, n + 1]; assert.ok(improve(b, 0, what, 0, me), what); assert.deepEqual(b.s[3], [r, 1]); assert.deepEqual(b.s[0], s(BEST)); assert.equal(levelAt(me.xp), 20); }
});
test('ores, animals and what comes out of the furnace teach something; a stone does not', () => {
  const a = arena(), me = a.ann.me; a.life.animals.populate = () => {}; const dig = (name: string, held: Stack): number => {
    const was = me.xp, x = a.X + 1, y = a.Y, z = a.Z, c = textToCell(name); assert.equal(a.world.change([x, y, z, a.world.get(x, y, z), c], 0), null); hold(a.ann, held); a.ann.dug = -999;
    a.say(a.ann, { t: 'act', what: 'dig', seq: a.next(), n: a.next(), slot: 0, h: [x, y, z, -1, 0, 0], fy: .5, yaw: 0, e: [x, y, z, c, AIR] }); assert.equal(a.world.get(x, y, z), AIR, name); return me.xp - was; };
  const got = dig('diamond_ore', ['steel_pickaxe', 1]); assert.ok(got >= 3 && got <= 7, String(got)); assert.equal(dig('diamond_ore', ['wooden_pickaxe', 1]), 0, 'nothing comes out, nothing learned'); assert.equal(dig('stone', ['steel_pickaxe', 1]), 0); assert.equal(dig('iron_ore', ['steel_pickaxe', 1]), 0, 'that comes with melting');
  let was = me.xp; const kill = (kind: number, young: number): number => { was = me.xp; const w = a.life.animals.add(kind, a.X + 1.5, a.Y, a.Z + .5); w.young = young; hold(a.ann, ['diamond_sword', 1]); for (let i = 0; i < 9 && a.life.animals.all.has(w.id); i++) { w.x = a.X + 1.5; w.z = a.Z + .5; a.say(a.ann, { t: 'hit', what: 'animal', id: w.id, home: 0, slot: 0 }); } assert.ok(!a.life.animals.all.has(w.id)); return me.xp - was; };
  assert.equal(kill(WOLF, 0), 5); const s = kill(SHEEP, 0); assert.ok(s >= 1 && s <= 3); assert.equal(kill(SHEEP, a.life.time + 999), 0, 'young ones teach nothing');
  const [x, y, z] = [a.X + 2, a.Y, a.Z]; a.world.change([x, y, z, AIR, blockId('furnace')], 0); hold(a.ann, ['iron_ore', 30], ['coal', 9]); a.say(a.ann, { t: 'touch', n: a.next(), x, y, z, slot: 0 }); for (const i of [0, 1]) a.say(a.ann, { t: 'op', n: a.next(), op: ['quick', i] }); a.run(SMELT_SECONDS * 20 + 1);
  was = me.xp; a.say(a.ann, { t: 'op', n: a.next(), op: ['quick', CRATE + READY] }); assert.ok(a.ann.bag.s.some(q => q?.[0] === 'iron_ingot' && q[1] === 20), JSON.stringify(a.ann.bag.s.filter(q => q))); assert.equal(me.xp - was, 14); a.say(a.ann, { t: 'op', n: a.next(), op: ['quick', CRATE + READY] }); assert.equal(me.xp - was, 14, 'only once');
});
test('two animals that have young teach whoever fed them', () => {
  const a = arena(); a.life.animals.populate = () => {}; const l = [0, .6].map(d => a.life.animals.add(SHEEP, a.X + 1.5 + d, a.Y, a.Z + .5)), eats = ANIMALS[SHEEP].eats!; hold(a.ann, [eats, 5]); for (const q of l) a.say(a.ann, { t: 'feed', n: a.next(), id: q.id, slot: 0 }); assert.equal(a.ann.me.xp, 0); a.run(8);
  assert.ok([...a.life.animals.all.values()].some(q => a.life.animals.isYoung(q))); assert.ok(a.ann.me.xp >= 1 && a.ann.me.xp <= 7, String(a.ann.me.xp)); assert.equal(a.bob.me.xp, 0);
});
test('dying: it waits in the grave with the things, or stays, as the rules say; and it is saved', () => {
  const a = arena(), b = a.ann; b.me.xp = 100; hold(b, ['dirt', 3]); a.life.hurt(b, 99, 'fell'); assert.equal(b.me.xp, 100, 'here everybody keeps everything'); a.say(b, { t: 'respawn' }); assert.equal(b.me.xp, 100);
  a.life.rules.death = 'grave'; a.at.set(1, [a.X + .5, a.Y, a.Z + .5, 0, 0, 0]); hold(b); a.life.hurt(b, 99, 'fell'); assert.equal(b.me.xp, 0); const [k, g] = [...a.life.things].find(q => q[1].k === 'grave')!; assert.equal(g.k === 'grave' && g.xp, 100, 'also without any things');
  a.say(b, { t: 'respawn' }); const [x, y, z] = k.split(',').map(Number); assert.equal(defOf(a.world.get(x, y, z)).name, 'grave'); a.at.set(1, [x + 1.5, y, z + .5, 0, 0, 0]); a.say(b, { t: 'touch', n: a.next(), x, y, z, slot: 0 }); assert.equal(idOf(a.world.get(x, y, z)), AIR); assert.equal(b.me.xp, 100);
  a.store.run('INSERT INTO players (id, name, key, pass, created) VALUES (1, ?, ?, ?, 0)', 'Ann', 'ann', 'x'); b.dirty = true; a.life.write(true); const saved = JSON.parse(a.store.one<{ life: string }>('SELECT life FROM players WHERE id = ?', 1)!.life) as { me: { xp: number } }; assert.equal(saved.me.xp, 100);
});
