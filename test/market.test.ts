// Prices that move: every village has its own, much sold makes cheap, much bought makes dear, and nobody gets rich by carrying things around.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bag } from '../src/sim/bag.ts';
import { ease, fewer, has, PRICES, RARE, stock, STOCK, sum, trade, trend, usual, type Market, type Trade } from '../src/sim/trade.ts';

const ALL = new Set(Object.keys(PRICES)), IDS = Object.keys(PRICES), at = (home: number, few: ReadonlyMap<string, number> = new Map()): Market => ({ seed: 20270104, home, p: new Map(), few });
const DAY = 20, wait = (m: Market, days: number): void => { for (let i = 0; i < days * DAY; i++) ease(m.p); };

test('every village pays its own prices, always the same ones', () => {
  const homes = [...Array(60).keys()].map(i => i * 7919 - 200000); for (const id of ['iron_ingot', 'fur', 'gold_ingot']) { const l = new Set(homes.map(h => usual(5, h, id))); assert.ok(l.size >= 5, id); assert.ok(Math.min(...l) === 88 && Math.max(...l) === 120); }
  assert.equal(usual(5, homes[3], 'fur'), usual(5, homes[3], 'fur')); assert.ok(homes.some(h => usual(5, h, 'iron_ingot') > 110 && usual(5, h, 'fur') < 95) && homes.some(h => usual(5, h, 'iron_ingot') < 95 && usual(5, h, 'fur') > 110));
  assert.ok(homes.some(h => usual(5, h, 'fur') !== usual(6, h, 'fur')), 'another world, other prices');
});
test('without a market the prices are those of the list, and an angry village asks more and pays less', () => {
  for (const id of IDS) { const p = PRICES[id]; assert.equal(sum(id, false, 10, 0).coins, p.asks * 10); assert.equal(sum(id, true, 10, 0).coins, p.gives * 10); for (const k of [0, 1] as const) { const a = sum(id, false, 1, k).coins, g = sum(id, true, 1, k).coins; assert.ok(a > g && (g > 0) === (p.gives > 0), id); } assert.ok(sum(id, false, 1, 1).coins > p.asks); }
});
test('selling much makes the price fall, buying makes it rise, and after some days it is forgotten', () => {
  const m = at(1), b = new Bag(); b.add(['gold_ingot', 64]); const first = sum('gold_ingot', true, 1, 0, m).coins; assert.equal(trade(b, 'gold_ingot', true, 10, 0, ALL, 'smith', undefined, m), 10);
  const got = has(b, 'coin'), then = sum('gold_ingot', true, 1, 0, m).coins; assert.ok(then < first && got < first * 10 && got > then * 10); for (let i = 0; i < 40; i++) trade(b, 'gold_ingot', true, 1, 0, ALL, 'smith', undefined, m);
  const low = sum('gold_ingot', true, 1, 0, m).coins; assert.ok(low >= Math.floor(first / 2) && low <= Math.ceil(first / 2) + 1, 'never under half'); assert.equal(trend('gold_ingot', m), -1);
  wait(m, 1); const day = sum('gold_ingot', true, 1, 0, m).coins; assert.ok(day > low && day < first); wait(m, 5); assert.ok(sum('gold_ingot', true, 1, 0, m).coins >= first - 1); wait(m, 30); assert.equal(m.p.size, 0); assert.equal(ease(m.p), false);
  const c = new Bag(); for (let i = 0; i < 20; i++) c.add(['coin', 99]); const asks = sum('steel_ingot', false, 1, 0, m).coins; assert.equal(trade(c, 'steel_ingot', false, 40, 0, ALL, 'smith', undefined, m), 40); assert.ok(sum('steel_ingot', false, 1, 0, m).coins > asks); assert.equal(trend('steel_ingot', m), 1);
});
test('ten at once or one by one: the same coins, and never more than somebody has', () => {
  for (const id of ['copper_ingot', 'gold_ingot', 'fur']) { const run = (n: number): [number, Market] => { const m = at(77), b = new Bag(); b.add([id, 60]); for (let i = 0; i < 60; i += n) assert.equal(trade(b, id, true, n, 0, ALL, undefined, undefined, m), n); return [has(b, 'coin'), m]; }; const [a, m] = run(1), [b, k] = run(10); assert.equal(a, b, id); assert.deepEqual([...m.p], [...k.p]); }
  const b = new Bag(), m = at(3); b.add(['coin', 90]); const n = trade(b, 'nickel_ingot', false, 64, 0, ALL, 'smith', undefined, m); assert.ok(n > 5 && n < 14); assert.equal(has(b, 'nickel_ingot'), n); assert.ok(has(b, 'coin') < sum('nickel_ingot', false, 1, 0, m).coins);
});
test('no room in the bag: neither the bag nor the market changes', () => { const f = new Bag(), m = at(9); f.s.fill(['dirt', 64]); f.s[7] = ['gold_ingot', 9]; assert.equal(trade(f, 'gold_ingot', true, 2, 0, ALL, 'smith', undefined, m), 0); assert.equal(m.p.size, 0); });
test('the few things a day of what grows again: always the same price', () => { const m = at(4), b = new Bag(), sold = new Map<string, number>(); b.add(['bread', 9]); trade(b, 'bread', true, 9, 0, ALL, 'farmer', sold, m); assert.equal(sold.get('bread'), 4); assert.equal(sum('bread', true, 1, 0, m).coins, sum('bread', true, 1, 0, at(4)).coins); assert.equal(stock('bread', m), stock('bread', at(4)) + 4, 'but the stall has it now'); });
test('a stall has only so many: whoever buys them all finds none, and some days later there are new ones', () => {
  const m = at(5), b = new Bag(); for (let i = 0; i < 20; i++) b.add(['coin', 100]); const n = stock('gold_ingot', m), first = sum('gold_ingot', false, 1, 0, m).coins; assert.equal(n, 32); assert.equal(stock('diamond', m), 18); let last = 0, got = 0;
  for (; got < 99; got++) { last = sum('gold_ingot', false, 1, 0, m).coins; assert.equal(stock('gold_ingot', m), n - got); if (!trade(b, 'gold_ingot', false, 1, 0, ALL, 'smith', undefined, m)) break; } assert.equal(got, n); assert.ok(last >= Math.floor(first * 1.5) - 1); assert.ok(has(b, 'coin') > 500, 'not for want of money');
  assert.equal(trade(b, 'gold_ingot', false, 64, 0, ALL, 'smith', undefined, m), 0); trade(b, 'gold_ingot', true, 3, 0, ALL, 'smith', undefined, m); assert.equal(stock('gold_ingot', m), 3); assert.equal(trade(b, 'gold_ingot', false, 64, 0, ALL, 'smith', undefined, m), 3, 'as many as there are'); wait(m, 1); assert.ok(stock('gold_ingot', m) > 14); wait(m, 8); assert.equal(stock('gold_ingot', m), n);
  for (const id of IDS) assert.ok(stock(id, m) >= (id === 'sarcophagus' ? 8 : 14) && stock(id, m) <= 400, id);
});
test('what only few players have found is worth more, and when all have it, no more', () => {
  assert.deepEqual([fewer(1, 3), fewer(2, 3), fewer(3, 3), fewer(1, 1), fewer(1, 2), fewer(2, 2), fewer(0, 3)], [RARE, RARE / 2, 0, 0, RARE, 0, RARE]); const m = at(5), r = at(5, new Map([['diamond', RARE]]));
  assert.ok(sum('diamond', true, 1, 0, r).coins > sum('diamond', true, 1, 0, m).coins && sum('diamond', false, 1, 0, r).coins > sum('diamond', false, 1, 0, m).coins); assert.equal(sum('gold_ingot', true, 1, 0, r).coins, sum('gold_ingot', true, 1, 0, m).coins);
});
test('carrying things from the cheapest village to the dearest earns nothing', () => {
  const homes = [...Array(200).keys()].map(i => at(i * 7919));
  for (const id of IDS) { const low = Math.min(...homes.map(m => sum(id, false, 1, 0, m).coins)), high = Math.max(...homes.map(m => sum(id, true, 1, 0, m).coins)); assert.ok(high <= low, `${id}: bought for ${low}, sold for ${high}`); }
  // not even bought while all know it, and sold when somebody new came who doesn't
  const rare = [...Array(200).keys()].map(i => at(i * 7919, new Map(IDS.map(id => [id, RARE])))); for (const id of IDS) { const low = Math.min(...homes.map(m => sum(id, false, 1, 0, m).coins)), high = Math.max(...rare.map(m => sum(id, true, 1, 0, m).coins)); assert.ok(high <= low, `${id}: bought for ${low}, sold for ${high}`); }
});
test('buying and selling in one village for ten days never earns a coin, however it is done', () => {
  let r = 7; const rnd = (n: number): number => (r = Math.imul(r, 1103515245) + 12345 >>> 0) % 65536 % n;
  for (let k = 0; k < 40; k++) {
    const m = at(k * 31), of = (['smith', 'hunter', 'builder'] as Trade[])[k % 3], b = new Bag(); b.add(['coin', 99]); b.add(['coin', 99]); b.add(['coin', 99]); let best = 0;
    for (let i = 0; i < 400; i++) { const id = STOCK[of][rnd(STOCK[of].length)], sell = rnd(2) > 0; trade(b, id, sell, 1 + rnd(20), 0, ALL, of, undefined, m); if (!rnd(6)) wait(m, .25); if (i % 40 === 39) { for (const q of STOCK[of]) while (trade(b, q, true, 64, 0, ALL, of, undefined, m)); best = Math.max(best, has(b, 'coin')); } }
    assert.ok(best <= 297, `${of}: ${best}`);
  }
});
