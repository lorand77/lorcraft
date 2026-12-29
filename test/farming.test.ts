// Fields, crops, feeding animals and their young, arrows that can be pulled out again, and the second hand. Time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANIMALS, GROW, PAUSE } from '../src/sim/animals.ts';
import { OFF } from '../src/sim/bag.ts';
import { dropsOf, SMELT, type Stack } from '../src/sim/items.ts';
import { has } from '../src/sim/trade.ts';
import { AIR, blockId, cellToText, defOf, idOf, isCrop, isFarmland, prop, RIPE, textToCell, validCell, withProp } from '../src/world/blocks.ts';
import { breakEdits, hoeEdits, placeEdits } from '../src/world/placement.ts';
import type { Hit } from '../src/world/raycast.ts';
import { boxesOf } from '../src/world/shapes.ts';
import { arena, hold } from './arena.ts';

const WET = blockId('wet_farmland'), DRY = blockId('farmland'), far = { x: 0, y: -999, z: 0, half: .3, tall: 1.8 };
type Arena = ReturnType<typeof arena>;
/** Does something with a block like the browser: works out what changes, and tells the server. */
function act(a: Arena, what: 'dig' | 'put', x: number, y: number, z: number, slot = 0): boolean {
  const cell = a.world.get(x, y, z), h: Hit = { x, y, z, cell, nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, held = a.ann.bag.s[slot], w = a.world;
  const e = what === 'dig' ? breakEdits(w, h) : held?.[0].endsWith('_hoe') ? hoeEdits(w, h) : placeEdits(w, h, blockId({ wheat_seeds: 'wheat_crop', carrot: 'carrot_crop', potato: 'potato_crop' }[held![0]] ?? held![0]), 0, far); a.ann.dug = 0;
  a.life.hear(1, { t: 'act', seq: 1, n: a.next(), what, h: [x, y, z, 0, 1, 0], fy: 1, yaw: 0, slot, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); return e.length > 0;
}
/** Dirt on the floor, 5 x 5, with water beside it or not. */
function garden(water: boolean): Arena {
  const a = arena(), e: number[] = []; for (let x = 1; x <= 5; x++) for (let z = -2; z <= 2; z++) e.push(a.X + x, a.Y - 1, a.Z + z, textToCell('stone'), textToCell('dirt')); if (water) e.push(a.X + 6, a.Y - 1, a.Z, textToCell('stone'), textToCell('water'));
  assert.equal(a.world.change(e, 0), null); hold(a.ann, ['iron_hoe', 1], ['wheat_seeds', 9], ['carrot', 5], ['potato', 5], ['torch', 5]); a.at.set(2, [a.X + 25, a.Y, a.Z + 25, 0, 0, 0]); return a;
}

test('a hoe makes farmland of earth, water makes it dark, and without water it turns back', () => {
  const a = garden(true), { X, Y, Z } = a, at = (x: number, z = 0): number => idOf(a.world.get(X + x, Y - 1, Z + z)); assert.ok(act(a, 'put', X + 2, Y - 1, Z)); assert.equal(at(2), DRY); assert.equal(a.ann.bag.s[0]![2], 1, 'the hoe wears');
  a.run(4); assert.equal(at(2), WET); assert.ok(!act(a, 'put', X + 2, Y - 1, Z), 'not twice'); assert.ok(!act(a, 'put', X - 2, Y - 1, Z), 'not on stone'); act(a, 'put', X + 1, Y - 1, Z); a.run(4); assert.equal(at(1), DRY, 'five blocks from the water');
  a.life.time += 2000; a.run(1); for (let k = 0; k < 6; k++) { a.life.time += 100; a.run(1); } assert.equal(at(1), blockId('dirt'), 'back to earth'); assert.equal(at(2), WET);
  act(a, 'put', X + 3, Y - 1, Z); a.run(3); a.world.change([X + 3, Y, Z, AIR, textToCell('stone')], 0); a.life.time += 100; a.run(1); assert.equal(at(3), blockId('dirt'), 'nothing grows under a block');
});
test('crops: only on farmland, grow step by step, need light, and give more when ripe', () => {
  const a = garden(true), { X, Y, Z } = a, at = (x: number): number => a.world.get(X + x, Y, Z); assert.ok(!act(a, 'put', X + 3, Y - 1, Z, 1), 'not on earth');
  for (const x of [2, 3, 4, 5]) act(a, 'put', X + x, Y - 1, Z); a.run(4); act(a, 'put', X + 2, Y - 1, Z, 1); act(a, 'put', X + 3, Y - 1, Z, 2); act(a, 'put', X + 4, Y - 1, Z, 3); act(a, 'put', X + 5, Y - 1, Z, 1);
  assert.deepEqual([2, 3, 4].map(x => defOf(at(x)).name), ['wheat_crop', 'carrot_crop', 'potato_crop']); assert.equal(has(a.ann.bag, 'wheat_seeds'), 7); assert.equal(prop(at(2), 'age'), 0);
  a.world.change([X + 5, Y + 2, Z, AIR, textToCell('stone')], 0);                                                      // a roof over the last one, no lamp
  let old = 0, steps = 0; for (let k = 0; k < 170; k++) { a.life.time += 10; a.run(.5); const n = prop(at(2), 'age'); assert.ok(n >= old && n <= old + 1); if (n > old) steps++; old = n; }
  assert.equal(steps, RIPE); assert.equal(old, RIPE); assert.equal(prop(at(3), 'age'), RIPE); assert.equal(prop(at(5), 'age'), 0, 'it is dark there'); act(a, 'put', X + 5, Y - 1, Z + 1, 4); assert.equal(defOf(a.world.get(X + 5, Y, Z + 1)).name, 'torch');
  for (let k = 0; k < 30; k++) { a.life.time += 10; a.run(.5); } assert.ok(prop(at(5), 'age') > 0, 'a torch is enough');
  a.life.ground.clear(); act(a, 'dig', X + 2, Y, Z); const got = [...a.life.ground.values()].map(q => q.s); assert.equal(at(2), AIR); assert.deepEqual(got.find(s => s[0] === 'wheat'), ['wheat', 1]); assert.ok(got.some(s => s[0] === 'wheat_seeds')); assert.equal(idOf(a.world.get(X + 2, Y - 1, Z)), WET, 'the field stays');
  a.life.ground.clear(); act(a, 'dig', X + 3, Y - 1, Z); assert.equal(at(3), AIR, 'digging the field away takes the crop along'); const l = [...a.life.ground.values()].map(q => q.s[0]).sort(); assert.deepEqual([...new Set(l)], ['carrot', 'dirt']);
});
test('what crops give, seeds in tall grass, and the states of a crop', () => {
  const ripe = (n: string): number => withProp(blockId(n), 'age', RIPE), g = (c: number, r: number): Stack[] => dropsOf(c, null, () => r); assert.deepEqual(g(ripe('wheat_crop'), .99), [['wheat', 1], ['wheat_seeds', 3]]); assert.deepEqual(g(blockId('wheat_crop'), .99), [['wheat_seeds', 1]]);
  assert.deepEqual(g(ripe('carrot_crop'), 0), [['carrot', 2]]); assert.deepEqual(g(ripe('potato_crop'), .99), [['potato', 5]]); assert.deepEqual(g(blockId('potato_crop'), .5), [['potato', 1]]); assert.equal(SMELT.potato, 'baked_potato');
  assert.equal(g(blockId('tall_grass'), .1).length, 2); assert.equal(g(blockId('tall_grass'), .2).length, 1); assert.equal(cellToText(ripe('wheat_crop')), 'wheat_crop[age=7]'); assert.equal(textToCell('wheat_crop[age=7]'), ripe('wheat_crop')); const high = (c: number): number => boxesOf(c, () => 0)[0][4]; assert.ok(high(blockId('wheat_crop')) < 4 && high(ripe('wheat_crop')) > 11, 'one reaches over young ones'); assert.ok(validCell(ripe('potato_crop')) && isCrop(ripe('potato_crop')) && !isCrop(WET) && isFarmland(WET));
});
test('fed animals have young, which grow up; not too often, and only from what they eat', () => {
  const a = arena(), A = a.life.animals, { X, Y, Z } = a, feed = (id: number, slot = 0): void => { a.life.hear(1, { t: 'feed', n: a.next(), id, slot }); }; a.at.set(1, [X + .5, Y, Z + .5, 0, 0, 0]);
  const c = A.add(0, X + 2, Y, Z + .5), d = A.add(0, X - 2, Y, Z + .5); hold(a.ann, ['wheat_seeds', 5], ['wheat', 20]); feed(c.id); assert.equal(has(a.ann.bag, 'wheat_seeds'), 5, 'cows eat no seeds'); feed(c.id, 1); assert.equal(has(a.ann.bag, 'wheat'), 19); feed(c.id, 1); assert.equal(has(a.ann.bag, 'wheat'), 19, 'once is enough');
  const mine = () => [...A.all.values()].filter(q => q.kind === 0 && Math.abs(q.y - Y) < 3); a.run(1); assert.equal(mine().length, 2, 'one alone'); a.ann.bag.s[OFF] = ['wheat', 3]; feed(d.id, OFF); assert.equal(a.ann.bag.s[OFF]![1], 2, 'also from the second hand'); a.run(8); const all = mine(), y = all.find(q => q !== c && q !== d)!; assert.equal(all.length, 3); assert.ok(A.isYoung(y) && !A.isYoung(c));
  assert.ok(A.body(y)[1] < ANIMALS[0].tall); const n = has(a.ann.bag, 'wheat'); feed(c.id, 1); assert.equal(has(a.ann.bag, 'wheat'), n, 'not again so soon'); const was = y.young; y.x = X + 1; y.z = Z + .5; feed(y.id, 1); assert.ok(y.young < was, 'it grows faster'); assert.ok(a.got.some(q => q.m.t === 'mobs' && q.m.l.some(m => m[0] === y.id && m[6] & 4)));
  A.write(); assert.ok(a.store.one<{ young: number }>('SELECT young FROM animals WHERE id = ?', y.id)!.young > 0); a.life.time += PAUSE + 10; a.run(.2); c.x = X + 2; c.z = Z; feed(c.id, 1); assert.ok(c.love > 0, 'after a while again'); a.life.time += GROW; a.run(.2); assert.ok(!A.isYoung(y));
  a.life.ground.clear(); const z = A.add(2, X, Y, Z); z.young = a.life.time + 99; a.ann.hits = -99; a.ann.bag.s[3] = ['steel_sword', 1]; a.life.hear(1, { t: 'hit', what: 'animal', id: z.id, home: 0, slot: 3 }); assert.ok(!A.all.has(z.id)); assert.equal(a.life.ground.size, 0, 'the young give nothing');
});
test('animals run after what they eat, and a fence keeps them', () => {
  const a = arena(), A = a.life.animals, { X, Y, Z } = a; hold(a.ann, ['wheat', 1]); a.at.set(1, [X + .5, Y, Z + .5, 0, 0, 0]); const c = A.add(0, X + 7, Y, Z + .5); a.run(4); assert.ok(Math.hypot(c.x - X - .5, c.z - Z - .5) < 2.4, `${c.x - X}`);
  const e: number[] = []; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 3) e.push(X + 15 + x, Y, Z + z, AIR, textToCell('oak_fence')); a.world.change(e, 0); A.all.clear(); const s = A.add(1, X + 15.5, Y, Z + .5); a.at.set(1, [X + 20.5, Y, Z + .5, 0, 0, 0]); a.run(20); assert.ok(Math.abs(s.x - X - 15.5) < 3 && Math.abs(s.z - Z - .5) < 3, 'still inside');
});
test('stuck arrows come back to whoever walks there; when their block goes, they fall; in animals they are lost', () => {
  const a = arena(), { X, Y, Z } = a, shoot = (d: [number, number, number]): void => { a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull: 1, d }); }, wall: number[] = []; a.at.set(2, [X + 25, Y, Z + 25, 0, 0, 0]);
  for (let y = 0; y < 4; y++) for (let z = -1; z <= 1; z++) wall.push(X + 9, Y + y, Z + z, AIR, textToCell('stone')); a.world.change(wall, 0); hold(a.ann, ['bow', 1], ['arrow', 5]); shoot([1, 0, 0]); a.run(1); assert.equal(has(a.ann.bag, 'arrow'), 4); a.life.time += 1;
  const later = async (): Promise<void> => { await new Promise(r => setTimeout(r, 550)); }; return later().then(async () => {
    a.run(.5); assert.equal(has(a.ann.bag, 'arrow'), 4, 'too far away'); a.at.set(1, [X + 7.8, Y, Z + .5, Math.PI / 2, 0, 0]); a.run(.5); assert.equal(has(a.ann.bag, 'arrow'), 5); assert.ok(a.got.some(q => q.m.t === 'taken')); a.at.set(1, [X + .5, Y, Z + .5, Math.PI / 2, 0, 0]);
    a.ann.bag.s[OFF] = ['arrow', 2]; shoot([1, 0, 0]); assert.equal(a.ann.bag.s[OFF]![1], 1, 'first from the second hand'); a.run(1); await later(); a.world.change(wall.map((v, i) => i % 5 === 3 ? textToCell('stone') : i % 5 === 4 ? AIR : v), 0); a.run(.5); assert.ok([...a.life.ground.values()].some(q => q.s[0] === 'arrow'), 'it fell');
    a.life.ground.clear(); const c = a.life.animals.add(0, X + 5, Y, Z + .5); shoot([1, -.05, 0].map(v => v / Math.hypot(1, .05)) as [number, number, number]); a.run(1); assert.ok(c.hp < ANIMALS[0].hp); assert.equal(a.life.ground.size, 0);
  });
});
test('the second hand builds, eats and is cheat-proof', () => {
  const a = arena(), { X, Y, Z } = a; hold(a.ann, ['iron_pickaxe', 1]); a.ann.bag.s[OFF] = ['torch', 3]; act(a, 'put', X + 2, Y - 1, Z, OFF); assert.equal(defOf(a.world.get(X + 2, Y, Z)).name, 'torch'); assert.equal(a.ann.bag.s[OFF]![1], 2);
  a.ann.bag.s[OFF] = ['bread', 2]; a.ann.me.food = 10; a.life.hear(1, { t: 'eat', n: a.next(), slot: OFF }); assert.equal(a.ann.me.food, 15); assert.equal(a.ann.bag.s[OFF]![1], 1);
  a.ann.bag.s[20] = ['bread', 2]; a.ann.ate = 0; a.life.hear(1, { t: 'eat', n: a.next(), slot: 20 }); assert.equal(a.ann.bag.s[20]![1], 2, 'not from the depths of the bag');
});
