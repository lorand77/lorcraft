// Plants of the sea, pumpkins, beehives, and the vault ruins that nobody takes apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECIPES } from '../src/sim/craft.ts';
import { Flow } from '../src/sim/flow.ts';
import type { Stack } from '../src/sim/items.ts';
import { breaksIn, mayChange } from '../src/sim/vault.ts';
import { AIR, blockId, defOf, idOf, isWater, prop, textToCell, withProp } from '../src/world/blocks.ts';
import { GLOW } from '../src/world/light.ts';
import { breakEdits, bucketEdits, placeEdits } from '../src/world/placement.ts';
import type { Hit } from '../src/world/raycast.ts';
import { solidBoxesOf } from '../src/world/shapes.ts';
import { World, type Edit } from '../src/world/world.ts';
import { arena, hold } from './arena.ts';

const WATER = blockId('water'), STONE = blockId('stone'), KELP = blockId('kelp'), GRASS = blockId('seagrass'), CORAL = blockId('pink_coral');
const hit = (w: { get(x: number, y: number, z: number): number }, x: number, y: number, z: number, n = [0, 1, 0]): Hit => ({ x, y, z, cell: w.get(x, y, z), nx: n[0], ny: n[1], nz: n[2], fx: .5, fy: 1, fz: .5, dist: 1 }), far = { x: 0, y: -999, z: 0, half: .3, tall: 1.8 };
/** A pool six deep in stone. */
function pool(): World { const w = new World(32, 0, 64); for (let x = -9; x < 9; x++) for (let z = -9; z < 9; z++) for (let y = 1; y < 12; y++) w.set(x, y, z, y > 4 && y < 11 && Math.abs(x) < 6 && Math.abs(z) < 6 ? WATER : y > 10 && Math.abs(x) < 6 && Math.abs(z) < 6 ? AIR : STONE); return w; }

test('what grows in water leaves water, and nothing runs in or out around it', () => {
  const w = pool(), put = (id: number, x: number, y: number, z: number): Edit[] => placeEdits(w, hit(w, x, y, z), id, 0, far);
  w.apply(put(GRASS, 0, 4, 0)); assert.equal(w.get(0, 5, 0), GRASS); assert.ok(isWater(GRASS)); assert.equal(solidBoxesOf(GRASS, () => AIR).length, 0);
  w.apply(put(KELP, 2, 4, 0)); for (let k = 0; k < 3; k++) w.apply(put(KELP, 2, 5, 0)); assert.deepEqual([5, 6, 7, 8, 9].map(y => w.get(2, y, 0)), [KELP, KELP, KELP, KELP, WATER], 'a click on kelp puts one more on top');
  for (let k = 0; k < 9; k++) w.apply(put(KELP, 2, 5, 0)); assert.equal(w.get(2, 11, 0), AIR, 'never out of the water');
  assert.equal(put(CORAL, 0, 5, 0).length, 1, 'coral in the place of seagrass'); assert.equal(put(GRASS, 2, 7, 0).length, 0); assert.equal(put(CORAL, 8, 11, 8).length, 0, 'not on dry land'); assert.equal(put(CORAL, 1, 9, 1).length, 0, 'not on nothing');
  w.apply(breakEdits(w, hit(w, 2, 7, 0))); assert.deepEqual([5, 6, 7, 8, 10].map(y => w.get(2, y, 0)), [KELP, KELP, WATER, WATER, WATER], 'what stood above comes down');
  w.apply(breakEdits(w, hit(w, 2, 4, 0))); assert.equal(w.get(2, 5, 0), WATER, 'and all of it with the ground'); assert.equal(w.get(2, 6, 0), WATER);
  w.apply(put(STONE, 0, 4, 0)); assert.equal(w.get(0, 5, 0), STONE, 'building in the place of a plant');
  const f = new Flow(w), change = (x: number, y: number, z: number, c: number): void => { w.set(x, y, z, c); f.wake(x, y, z); }; w.apply(put(GRASS, 3, 4, 3)); change(3, 4, 4, AIR); change(4, 5, 3, AIR); for (let n = 0; f.busy && n < 200; n++) for (const e of f.step(WATER)) change(e.x, e.y, e.z, e.to);
  assert.equal(w.get(3, 5, 3), GRASS, 'water runs around it, not over it'); assert.ok(isWater(w.get(4, 5, 3)));
  assert.equal(bucketEdits(w, hit(w, 3, 5, 3), 'bucket').length, 0, 'a bucket takes water, not plants');
});
test('a pumpkin with a torch in it shines and looks at you; recipes', () => {
  const w = pool(), e = placeEdits(w, hit(w, 8, 11, 8), blockId('pumpkin_lamp'), 0, far); assert.equal(prop(e[0].to, 'facing'), 2, 'you look north, so it looks south'); assert.equal(GLOW[idOf(e[0].to)], 15); assert.equal(GLOW[blockId('pumpkin')], 0);
  const made = (id: string) => RECIPES.filter(r => r.out[0] === id).length; for (const id of ['pumpkin_pie', 'pumpkin_lamp', 'beehive']) assert.equal(made(id), 1, id);
});
test('honey: a full hive gives it and the bees sting, smoke calms them, and flowers fill it again', () => {
  const g = arena(), { life, world, ann, say, run, next, X, Y, Z } = g, x = X, y = Y + 2, z = Z - 2, full = withProp(textToCell('beehive'), 'honey', 1), set = (a: number, b: number, c: number, cell: number): void => { assert.equal(life.commit(0, 0, [a, b, c, world.get(a, b, c), cell]), null); };
  set(x, y, z, full); hold(ann); const honey = (): number => ann.bag.s.reduce((n, s) => n + (s?.[0] === 'honey' ? s[1] : 0), 0), take = (): void => { say(ann, { t: 'touch', n: next(), x, y, z, slot: 0 }); };
  ann.me.hp = 20; take(); assert.equal(honey(), 2); assert.equal(ann.me.hp, 17); assert.equal(prop(world.get(x, y, z), 'honey'), 0); take(); assert.equal(honey(), 2, 'it is empty'); assert.equal(ann.me.hp, 17);
  life.time += 1000; run(1); assert.equal(prop(world.get(x, y, z), 'honey'), 0, 'no flowers'); set(x + 3, Y, z, textToCell('grass')); set(x + 3, Y + 1, z, textToCell('pink_flower')); life.time += 120; run(1); assert.equal(prop(world.get(x, y, z), 'honey'), 1);
  const camp = withProp(textToCell('campfire'), 'lit', 1); set(x, Y, z, camp); ann.me.hp = 20; take(); assert.equal(honey(), 4); assert.equal(ann.me.hp, 20, 'smoke');
  const dig = (): void => { const h = hit(world, x, y, z); ann.dug = -99; say(ann, { t: 'act', seq: 1, n: next(), what: 'dig', h: [x, y, z, 0, 1, 0], fy: 1, yaw: 0, slot: 0, e: breakEdits(world, h).flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); };
  set(x, Y, z, withProp(camp, 'lit', 0)); dig(); assert.equal(world.get(x, y, z), AIR); assert.equal(ann.me.hp, 17, 'they also sting whoever takes the hive');
});
test('a vault ruin: jars, cobwebs, cracked floors and torches, nothing else', () => {
  const c = textToCell, on = withProp(c('lever'), 'on', 1); assert.ok(mayChange(c('lever'), on) && mayChange(c('clay_jar'), AIR) && mayChange(c('cobweb'), AIR) && mayChange(AIR, c('torch')) && mayChange(c('torch'), AIR));
  assert.ok(!mayChange(c('stone'), AIR) && !mayChange(AIR, c('stone')) && !mayChange(AIR, WATER) && !mayChange(WATER, AIR) && !mayChange(c('oak_log'), c('oak_planks')) && !mayChange(c('chest'), AIR) && !mayChange(c('iron_door'), AIR));
  const g = arena(), { life, world, ann, say, run, next, X, Y, Z, got } = g, set = (a: number, b: number, d: number, cell: number): void => { assert.equal(life.commit(0, 0, [a, b, d, world.get(a, b, d), cell]), null); }, cracked = [...Array(1023).keys()].find(i => i && defOf(i)?.name && breaksIn(i) && !['jar', 'web', 'torch'].includes(defOf(i).kind))!;
  life.seal([[X - 5, Y - 1, Z - 9, X + 5, Y + 6, Z - 1]]); assert.ok(got.some(q => q.m.t === 'sealed')); const act = (what: 'dig' | 'put', x: number, y: number, z: number, e: Edit[]): void => { ann.dug = -99; say(ann, { t: 'act', seq: 1, n: next(), what, h: [x, y, z, 0, 1, 0], fy: 1, yaw: 0, slot: 0, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); }, dig = (x: number, y: number, z: number): void => act('dig', x, y, z, breakEdits(world, hit(world, x, y, z)));
  const put = (s: Stack, x: number, y: number, z: number): void => { hold(ann, s); act('put', x, y, z, s[0] === 'water_bucket' ? bucketEdits(world, hit(world, x, y, z), s[0]) : placeEdits(world, hit(world, x, y, z), blockId(s[0]), 0, far)); };
  hold(ann, ['diamond_pickaxe', 1]); for (const [k, id] of ['oak_planks', 'glass', 'chest', 'clay_jar', 'cobweb'].entries()) set(X - 2 + k, Y, Z - 2, c(id)); for (let k = 0; k < 5; k++) dig(X - 2 + k, Y, Z - 2);
  assert.deepEqual([0, 1, 2, 3, 4].map(k => world.get(X - 2 + k, Y, Z - 2) === AIR), [false, false, false, true, true]);
  put(['stone', 3], X, Y - 1, Z - 3); assert.equal(world.get(X, Y, Z - 3), AIR); assert.equal(ann.bag.s[0]![1], 3); put(['water_bucket', 1], X, Y - 1, Z - 3); assert.equal(world.get(X, Y, Z - 3), AIR); put(['torch', 3], X, Y - 1, Z - 3); assert.equal(defOf(world.get(X, Y, Z - 3)).kind, 'torch'); put(['stone', 3], X, Y - 1, Z + 2); assert.equal(idOf(world.get(X, Y, Z + 2)), STONE, 'outside everything is as always');
  const lies = (): number => [...life.ground.values()].length, n = lies(); set(X + 1, Y - 1, Z - 4, cracked); hold(ann, ['diamond_pickaxe', 1]); dig(X + 1, Y - 1, Z - 4); assert.equal(world.get(X + 1, Y - 1, Z - 4), AIR); assert.equal(lies(), n, 'nothing to take along'); life.time += 31; run(1); assert.equal(world.get(X + 1, Y - 1, Z - 4), cracked, 'whole again for the next one');
  set(X, Y, Z - 6, blockId('powder_keg')); set(X + 2, Y, Z - 6, c('clay_jar')); life.rules.kegs = 'on'; const planks = (): number => { let k = 0; for (let a = -5; a <= 5; a++) for (let b = -9; b <= -1; b++) if (world.get(X + a, Y - 1, Z + b) !== AIR) k++; return k; }, was = planks(); life.ignite(X, Y, Z - 6, 0, .1); run(1); assert.equal(world.get(X, Y, Z - 6), AIR); life.time += 31; run(1); assert.equal(planks(), was, 'powder takes nothing');
  hold(ann, ['flint_and_steel', 1]); assert.ok(!mayChange(AIR, blockId('fire')));
});
