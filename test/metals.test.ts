// Milestone 5 and saplings: the furnace's places, alloys, traders' prices, trees that grow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growEdits, WOODS } from '../src/gen/trees.ts';
import { Bag, CRATE, GRID, HAND, PLACES } from '../src/sim/bag.ts';
import { RECIPES } from '../src/sim/craft.ts';
import { allItems, ALLOYS, dropsOf, FIRE, FUEL, itemOf, MELT, melts, MIX, OVEN_SIZE, ovenTakes, READY, type Slot } from '../src/sim/items.ts';
import { goodsOf, has, learn, PRICES, trade } from '../src/sim/trade.ts';
import { AIR, blockId, defOf, idOf } from '../src/world/blocks.ts';
import { placeEdits } from '../src/world/placement.ts';
import { flat, put, textToCell } from './helpers.ts';

const oven = (): Bag => { const b = new Bag(); b.crate = Array.from({ length: OVEN_SIZE }, () => null); return b; };
test('the furnace takes only what it can use, and nothing goes in where the result comes out', () => {
  assert.ok(ovenTakes(MELT, 'iron_ore') && ovenTakes(MIX, 'coal') && ovenTakes(FIRE, 'coal') && ovenTakes(FIRE, 'oak_log') && !ovenTakes(FIRE, 'iron_ore') && !ovenTakes(MELT, 'dirt') && !ovenTakes(MELT, 'aluminium_ore') && !ovenTakes(READY, 'iron_ore'));
  const b = oven(), own: Slot[] = b.crate!; b.s[0] = ['dirt', 5]; b.do(['click', 0, false]); for (const p of [0, 1, 2, 3, 4, 20]) b.do(['click', CRATE + p, false]); assert.deepEqual(b.s[HAND], ['dirt', 5]); assert.ok(b.crate!.every(s => !s)); b.do(['click', 0, false]);
  own[READY] = ['iron_ingot', 9]; b.do(['click', CRATE + READY, true]); assert.deepEqual([b.s[HAND], b.crate![READY]], [['iron_ingot', 5], ['iron_ingot', 4]]); b.do(['click', CRATE + READY, false]); assert.deepEqual([b.s[HAND], b.crate![READY]], [['iron_ingot', 9], null]);
  b.do(['click', CRATE + READY, false]); assert.equal(b.crate![READY], null); b.do(['click', CRATE + MELT, false]); assert.deepEqual(b.crate![MELT], ['iron_ingot', 9]);
  b.s[3] = ['coal', 64]; b.s[4] = ['coal', 20]; b.do(['quick', 3]); b.do(['quick', 4]); assert.deepEqual([b.crate![FIRE], b.crate![MIX], b.s[3], b.s[4]], [['coal', 64], ['coal', 20], null, null]); b.do(['quick', CRATE + MIX]); assert.equal(has(b, 'coal'), 20);
});
test('whatever you do at a furnace, nothing appears or is lost', () => {
  let seed = 9; const r = (n: number): number => { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; return (seed >>> 8) % n; };
  const b = oven(), own = b.crate!, l: [string, number][] = [['iron_ore', 70], ['coal', 80], ['dirt', 30], ['steel_ingot', 12], ['nickel_ingot', 9]]; for (const [id, n] of l) b.add([id, n]); own[READY] = ['iron_ingot', 40];
  const count = (id: string): number => [...b.s, ...own].reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
  for (let i = 0; i < 20000; i++) { b.crate = own; b.do(r(3) ? ['click', r(CRATE + 6), r(2) === 0] : r(9) ? ['quick', r(CRATE + 6)] : ['close']); for (const [id, n] of [...l, ['iron_ingot', 40]] as [string, number][]) assert.equal(count(id), n, `${id} after ${i}`); for (let k = 0; k < READY; k++) assert.ok(!own[k] || ovenTakes(k, own[k]![0])); }
});
test('iron and coal make steel, steel and nickel make nickel steel, whichever side they are on', () => {
  const m = (a: Slot, b: Slot): string | undefined => melts([a, b, null, null])?.out;
  assert.equal(m(['iron_ingot', 1], ['coal', 1]), 'steel_ingot'); assert.equal(m(['coal', 1], ['iron_ingot', 1]), 'steel_ingot'); assert.equal(m(['nickel_ingot', 1], ['steel_ingot', 1]), 'nickel_steel_ingot');
  assert.equal(m(['iron_ingot', 1], null), undefined); assert.equal(m(['iron_ingot', 1], ['nickel_ingot', 1]), undefined); assert.equal(m(['iron_ore', 1], ['coal', 1]), 'iron_ingot'); assert.equal(m(null, ['sand', 1]), 'glass'); assert.deepEqual(melts([['iron_ingot', 1], ['coal', 1]])!.from, [MELT, MIX]);
  for (const a of ALLOYS) for (const id of [...a.of, a.out]) assert.ok(itemOf(id), id);
  const t = ['iron', 'steel', 'nickel_steel'].map(k => itemOf(`${k}_pickaxe`)!.tool!); assert.ok(t[0].speed < t[1].speed && t[1].speed < t[2].speed && t[0].uses < t[1].uses && t[1].uses < t[2].uses);
});
test('coins only come from selling, and trading in a circle never makes a profit', () => {
  assert.ok(itemOf('coin')); assert.ok(!RECIPES.some(r => r.out[0] === 'coin') && !ALLOYS.some(a => a.out === 'coin') && !allItems().some(i => i.block !== undefined && dropsOf(i.block, ['nickel_steel_pickaxe', 1], () => 0.1).some(s => s[0] === 'coin')));
  for (const [id, p] of Object.entries(PRICES)) { assert.ok(itemOf(id), id); assert.ok(Number.isInteger(p.gives) && Number.isInteger(p.asks) && p.gives > 0 && p.asks > p.gives, id); }
  for (const a of ALLOYS) assert.ok(PRICES[a.out].gives < a.of.reduce((n, id) => n + (PRICES[id]?.asks ?? 0), 0), a.out);
  for (const r of RECIPES) if (PRICES[r.out[0]]) assert.ok(/_block$/.test(r.any?.[0] ?? ''), 'only from its own block');
});
const ALL = new Set(Object.keys(PRICES));
test('buying and selling: as much as you have, never without room, never something else', () => {
  const b = new Bag(); assert.equal(trade(b, 'copper_ingot', true, 5, 0, ALL), 0); b.add(['copper_ingot', 70]); assert.equal(trade(b, 'copper_ingot', true, 10, 0, ALL), 10); assert.deepEqual([has(b, 'copper_ingot'), has(b, 'coin')], [60, 20]);
  assert.equal(trade(b, 'iron_ingot', false, 10, 0, ALL), 3); assert.deepEqual([has(b, 'iron_ingot'), has(b, 'coin')], [3, 2]); assert.equal(trade(b, 'iron_ingot', false, 1, 0, ALL), 0); for (const id of ['dirt', 'coin', 'toString', '__proto__']) assert.equal(trade(b, id, true, 1, 0, ALL), 0); assert.equal(trade(b, 'copper_ingot', true, -5, 0, ALL), 0);
  const f = new Bag(); f.s.fill(['dirt', 64], 0, PLACES); f.s[7] = ['gold_ingot', 9]; const was = JSON.stringify(f.s); assert.equal(trade(f, 'gold_ingot', true, 2, 0, ALL), 0); assert.equal(JSON.stringify(f.s), was); assert.equal(trade(f, 'gold_ingot', true, 64, 0, ALL), 0);
  f.s[8] = ['coin', 95]; assert.equal(trade(f, 'gold_ingot', true, 9, 0, ALL), 0); f.s[8] = ['coin', 80]; assert.equal(trade(f, 'gold_ingot', true, 9, 0, ALL), 1); assert.deepEqual([f.s[7], f.s[8]], [['gold_ingot', 8], ['coin', 95]]);
  f.s[GRID] = ['gold_ingot', 5]; assert.equal(has(f, 'gold_ingot'), 8);
});
test('saplings: from leaves, only on earth, and they become whole trees that break nothing', () => {
  for (const w of WOODS) {
    let got = 0; for (let i = 0; i < 100; i++) if (dropsOf(blockId(`${w}_leaves`), null, () => i / 100)[0]?.[0] === `${w}_sapling`) got++; assert.equal(got, 8, w);
    const g = flat(), y = 64, id = blockId(`${w}_sapling`), body = { x: 9, y: 90, z: 9, half: .3, tall: 1.8 }, on = (x: number): number => placeEdits(g, { x, y: y - 1, z: 8, cell: g.get(x, y - 1, 8), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, id, 0, body).length;
    put(g, 3, y - 1, 8, 'stone'); put(g, 8, y - 1, 8, 'grass'); assert.equal(on(3), 0); assert.equal(on(8), 1);
    put(g, 8, y, 8, `${w}_sapling`); put(g, 9, y + 5, 8, 'glass');
    for (let s = 0; s < 40; s++) {
      const e = growEdits(g, 8, y, 8, w, s * 7919)!; assert.ok(e.length > 25, `${w} ${s}`); const logs = e.filter(q => q.to === textToCell(`${w}_log`)), leaves = e.filter(q => q.to === textToCell(`${w}_leaves`)); assert.ok(logs.length >= 4 && leaves.length > 15); assert.ok(logs.some(q => q.x === 8 && q.y === y && q.z === 8));
      assert.ok(e.every(q => q.from === AIR || defOf(q.from).kind === 'plant' || (q.y === y - 1 && defOf(q.to).name === 'dirt'))); assert.equal(new Set(e.map(q => `${q.x},${q.y},${q.z}`)).size, e.length);
    }
    put(g, 8, y + 2, 8, 'oak_planks'); assert.equal(growEdits(g, 8, y, 8, w, 1), null, 'no room'); assert.equal(idOf(g.get(8, y, 8)), id);
  }
  assert.ok(FUEL.coal > 0);
});
test('traders sell only what you have had before, or a tool, armour or block of it', () => {
  const b = new Bag(), known = new Set<string>(); b.add(['coin', 100]); assert.equal(learn(known, b), false); assert.equal(trade(b, 'iron_ingot', false, 1, 0, known), 0);
  b.add(['iron_ingot', 1]); assert.equal(learn(known, b), true); assert.equal(learn(known, b), false, 'only once'); assert.equal(trade(b, 'iron_ingot', true, 1, 0, known), 1); assert.equal(has(b, 'iron_ingot'), 0);
  assert.equal(trade(b, 'iron_ingot', false, 2, 0, known), 2, 'also when none is left'); assert.equal(trade(b, 'diamond', false, 1, 0, known), 0);
  for (const [id, l] of [['steel_boots', ['steel_ingot']], ['iron_shield', ['iron_ingot']], ['gold_block', ['gold_ingot']], ['nickel_steel_block', ['nickel_steel_ingot']], ['diamond_block', ['diamond']], ['diamond_hoe', ['diamond']], ['tipped_axe', ['diamond', 'nickel_steel_ingot']], ['fur', ['fur']], ['wooden_axe', []], ['bow', []], ['iron_ore', []], ['coin', []]] as [string, string[]][]) assert.deepEqual(goodsOf(id).sort(), l, id);
});
