// Running water and lava, and buckets, on a small stone floor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flow, LAVA, WATER } from '../src/sim/flow.ts';
import { AIR, blockId, defOf, idOf, prop, textToCell } from '../src/world/blocks.ts';
import { breakEdits, bucketEdits, bucketSees, placeEdits } from '../src/world/placement.ts';
import { raycast } from '../src/world/raycast.ts';
import { World } from '../src/world/world.ts';

const STONE = blockId('stone');
function floor(): { w: World; f: Flow; put: (x: number, y: number, z: number, c: number) => void; settle: () => number } {
  const w = new World(32, 0, 64), f = new Flow(w); for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) for (let y = 1; y < 10; y++) w.set(x, y, z, STONE);
  const put = (x: number, y: number, z: number, c: number): void => { w.set(x, y, z, c); f.wake(x, y, z); };
  const settle = (): number => { let n = 0; for (; f.busy && n < 400; n++) for (const id of [WATER, LAVA]) for (const e of f.step(id)) put(e.x, e.y, e.z, e.to); assert.ok(n < 400, 'it comes to rest'); return n; };
  return { w, f, put, settle };
}
const count = (w: World, id: number, y0 = 1, y1 = 30): number => { let n = 0; for (let x = -20; x < 20; x++) for (let z = -20; z < 20; z++) for (let y = y0; y < y1; y++) if (idOf(w.get(x, y, z)) === id) n++; return n; };

test('water runs 7 blocks on flat ground, lava 3, and both dry up without their spring', () => {
  for (const [id, far, all] of [[WATER, 7, 113], [LAVA, 3, 25]]) {
    const { w, put, settle } = floor(); put(0, 10, 0, id); settle();
    assert.equal(idOf(w.get(far, 10, 0)), id); assert.equal(w.get(far + 1, 10, 0), AIR); assert.equal(count(w, id), all);
    put(0, 10, 0, AIR); settle(); assert.equal(count(w, id), 0);
  }
});
test('it finds the hole near by, falls, and spreads below', () => {
  const { w, put, settle } = floor(); for (let y = 4; y < 10; y++) w.set(3, y, 0, AIR);
  put(0, 10, 0, WATER); settle();
  assert.equal(idOf(w.get(2, 10, 0)), WATER); assert.equal(w.get(-1, 10, 0), AIR, 'not away from the hole'); assert.equal(prop(w.get(3, 6, 0), 'level'), 8); assert.equal(count(w, WATER, 4, 10), 6);
  put(1, 10, 0, STONE); settle(); assert.equal(count(w, WATER, 4, 10), 0, 'a dam stops it');
});
test('a lake runs into a ditch dug beside it and stays full; between two springs a new one comes', () => {
  const { w, put, settle } = floor(); for (let x = -5; x <= 0; x++) for (let z = -3; z <= 3; z++) for (const y of [8, 9]) w.set(x, y, z, WATER);
  put(1, 9, 0, AIR); put(2, 9, 0, AIR); put(3, 9, 0, AIR); settle(); assert.equal(prop(w.get(3, 9, 0), 'level'), 3); assert.equal(idOf(w.get(3, 9, 0)), WATER);
  put(-2, 9, 0, AIR); settle(); assert.equal(w.get(-2, 9, 0), WATER, 'a bucket out of a lake leaves no hole');
});
test('water on lava: obsidian from springs, cobblestone from what ran; torches are washed away', () => {
  const { w, put, settle } = floor(); for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) w.set(x, 9, z, LAVA);
  w.set(-2, 10, 0, blockId('torch')); put(-1, 10, 1, WATER); settle(); assert.equal(count(w, blockId('obsidian')), 16); assert.equal(count(w, LAVA), 0); assert.equal(count(w, blockId('torch')), 0);
  const b = floor(); b.put(0, 10, 0, LAVA); b.settle(); b.put(5, 10, 0, WATER); b.settle(); assert.ok(count(b.w, blockId('cobblestone')) > 0);
  const c = floor(); for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) c.w.set(x, 9, z, WATER); c.put(0, 12, 0, LAVA); c.settle(); assert.equal(c.w.get(0, 9, 0), STONE);
});
test('buckets: scoop springs, not what runs; pour water on lava, or on the ground', () => {
  const { w, put, settle } = floor(); put(0, 10, 0, WATER); settle();
  const see = (item: string, x: number, z: number) => raycast(w, x + .5, 14.5, z + .5, 0, -1, 0, 8, bucketSees(item))!;
  assert.deepEqual(bucketEdits(w, see('bucket', 0, 0), 'bucket').map(e => [e.x, e.y, e.z, e.to]), [[0, 10, 0, AIR]]);
  const h = see('bucket', 2, 0); assert.equal(defOf(h.cell).name, 'stone', 'looks through running water'); assert.deepEqual(bucketEdits(w, h, 'bucket'), []);
  assert.deepEqual(bucketEdits(w, see('water_bucket', 2, 0), 'water_bucket').map(e => [e.y, e.to]), [[10, WATER]]); assert.deepEqual(bucketEdits(w, see('water_bucket', 0, 0), 'water_bucket'), [], 'there is a spring already');
  w.set(9, 9, 9, LAVA); assert.deepEqual(bucketEdits(w, see('water_bucket', 9, 9), 'water_bucket').map(e => [e.y, e.to]), [[10, WATER]]);
  assert.equal(textToCell('water'), WATER); assert.equal(idOf(textToCell('water[level=fall]')), WATER);
});

test('glow-worms hang only from ceilings; moss grows on every side; both fall with what they are on', () => {
  const { w } = floor(); for (let x = -3; x < 4; x++) for (let z = -3; z < 4; z++) w.set(x, 14, z, STONE);
  const body = { x: 9, y: 20, z: 9, half: .3, tall: 1.8 }, h = (x: number, y: number, z: number, ny: number) => ({ x, y, z, cell: w.get(x, y, z), nx: 0, ny, nz: 0, fx: .5, fy: .5, fz: .5, dist: 2 });
  assert.equal(placeEdits(w, h(0, 9, 0, 1), blockId('glow_worms'), 0, body).length, 0); const [e] = placeEdits(w, h(0, 14, 0, -1), blockId('glow_worms'), 0, body); assert.deepEqual([e.y, prop(e.to, 'on')], [13, 1]); w.apply([e]);
  assert.equal(placeEdits(w, h(1, 9, 0, 1), blockId('glow_moss'), 0, body).length, 1); assert.deepEqual(breakEdits(w, h(0, 14, 0, -1)).map(q => q.y), [14, 13]);
});
