// Milestone 5 and saplings: the furnace's places, alloys, traders' prices, trees that grow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growEdits, WOODS } from '../src/gen/trees.ts';
import { Bag, CRATE, GRID, HAND, PLACES } from '../src/sim/bag.ts';
import { groupOf, RECIPES } from '../src/sim/craft.ts';
import { allItems, ALLOYS, dropsOf, FIRE, FUEL, itemOf, MELT, melts, MIX, OVEN_SIZE, ovenTakes, READY, type Slot } from '../src/sim/items.ts';
import { goodsOf, has, learn, open, OPEN, PRICES, STOCK, trade, tradeOf, wanted } from '../src/sim/trade.ts';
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
  for (const [id, p] of Object.entries(PRICES)) { assert.ok(itemOf(id), id); assert.ok(Number.isInteger(p.gives) && Number.isInteger(p.asks) && p.gives >= 0 && p.asks > p.gives, id); }
  // the least that everything costs when you buy what it is made of, however many steps it takes; fuel is free
  const cost = new Map<string, number>(Object.entries(PRICES).map(([id, p]) => [id, p.asks])), of = (want: string): number => Math.min(...groupOf(want).map(id => cost.get(id) ?? Infinity)); let more = true;
  const make = (id: string, c: number): void => { if (c < (cost.get(id) ?? Infinity)) { cost.set(id, c); more = true; } };
  while (more) {
    more = false;
    for (const r of RECIPES) make(r.out[0], (r.any ?? r.rows!.flatMap(q => [...q].filter(k => k !== ' ').map(k => r.key![k]))).reduce((n, id) => n + of(id), 0) / r.out[1]);
    for (const a of ALLOYS) make(a.out, a.of.reduce((n, id) => n + (id === 'coal' ? 0 : of(id)), 0));
    for (const i of allItems()) { const m = melts([[i.id, 1], null, null, null]); if (m) make(m.out, of(i.id)); }
  }
  assert.ok(cost.size > Object.keys(PRICES).length); for (const [id, p] of Object.entries(PRICES)) assert.ok(p.gives < cost.get(id)!, `${id}: made for ${cost.get(id)}, sold for ${p.gives}`);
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
  for (const [id, l] of [['steel_boots', ['steel_ingot', 'steel_pickaxe']], ['iron_shield', ['iron_axe', 'iron_ingot', 'iron_pickaxe']], ['gold_block', ['gold_ingot']], ['nickel_steel_block', ['nickel_steel_ingot']], ['diamond_block', ['diamond']], ['diamond_hoe', ['diamond']], ['tipped_axe', ['diamond', 'nickel_steel_ingot']], ['fur', ['fur']], ['wooden_axe', []], ['bow', ['bow']], ['bread', ['bread']], ['iron_ore', []], ['coin', []]] as [string, string[]][]) assert.deepEqual(goodsOf(id).sort(), l, id);
});
test('food, seeds, glass and the like are sold to everybody, what a tomb hides only to who found it', () => {
  const b = new Bag(), none = new Set<string>(); b.add(['coin', 300]);
  for (const id of OPEN) { assert.ok(PRICES[id], id); assert.equal(trade(b, id, false, 1, 0, none), 1, id); assert.ok(open(id, none)); }
  assert.ok(!Object.keys(PRICES).filter(id => OPEN.has(id)).some(id => STOCK.smith.includes(id) || itemOf(id)!.tool), 'no metals and no weapons');
  assert.equal(trade(b, 'sarcophagus', false, 1, 0, none), 0); b.add(['sarcophagus', 1]); assert.equal(trade(b, 'sarcophagus', true, 1, 0, none, 'builder'), 1); assert.ok(!RECIPES.some(r => r.out[0] === 'sarcophagus'), 'or buying gold and selling these would make everybody rich');
});
test('every stall has its own trade, and takes only a little of what grows again', () => {
  for (const [of, l] of Object.entries(STOCK)) { assert.ok(l.length > 4 && l.length <= 12, of); for (const id of l) assert.ok(PRICES[id] && itemOf(id), id); }
  const all = Object.values(STOCK).flat(); assert.deepEqual([...all].sort(), Object.keys(PRICES).sort(), 'everything is sold at one kind of stall');
  for (let s = 0; s < 40; s++) { const l = [0, 1, 2, 3].map(k => tradeOf(s * 7919, k)); assert.equal(l[0], 'smith'); assert.equal(new Set(l).size, 4); }
  const b = new Bag(), sold = new Map<string, number>(); b.add(['bread', 20]); b.add(['iron_ingot', 60]);
  assert.equal(trade(b, 'bread', true, 10, 0, ALL, 'smith', sold), 0, 'the smith wants no bread'); assert.equal(trade(b, 'bread', true, 10, 0, ALL, 'farmer', sold), 4); assert.equal(trade(b, 'bread', true, 10, 0, ALL, 'farmer', sold), 0, 'enough for today');
  assert.deepEqual([has(b, 'bread'), has(b, 'coin'), wanted('bread', sold), wanted('carrot', sold), wanted('bow', sold)], [16, 8, 0, 8, 0]); assert.equal(trade(b, 'iron_ingot', true, 60, 0, ALL, 'smith', sold), 60, 'metals without end'); assert.equal(sold.size, 1);
  b.add(['bow', 1]); assert.equal(trade(b, 'bow', true, 1, 0, ALL, 'hunter', sold), 0, 'sold here, not bought'); assert.equal(trade(b, 'bow', false, 1, 0, ALL, 'hunter', sold), 1); sold.clear(); assert.equal(trade(b, 'bread', true, 3, 1, ALL, 'farmer', sold), 3);
});
