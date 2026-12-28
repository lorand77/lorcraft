import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIR, BLOCKS, cellToText, ID_MASK, makeCell, prop, rotateCell, textToCell, validCell } from '../src/world/blocks.ts';
import { copyDesign, designToFile, fileToDesign, fitsSite, loadWorldFile, pasteEdits, pushSide, rotateDesign, sideAt, worldToFile } from '../src/world/design.ts';
import { breakEdits, bucketEdits, placeEdits, placeSees, useEdits } from '../src/world/placement.ts';
import { raycast, type Hit } from '../src/world/raycast.ts';
import { boxesOf, solidBoxesOf } from '../src/world/shapes.ts';
import { History, type World } from '../src/world/world.ts';
import { blockId, flat, put } from './helpers.ts';

const far = { x: 20, y: 64, z: 20, half: 0.3, tall: 1.8 };
const look = (w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): Hit => {
  const n = Math.hypot(dx, dy, dz), h = raycast(w, ox, oy, oz, dx / n, dy / n, dz / n, 10);
  assert.ok(h, 'nothing hit'); return h;
};
const near = (w: World, x: number, y: number, z: number) => (a: number, b: number, c: number) => w.get(x + a, y + b, z + c);

test('block names are unique and ids fit', () => {
  assert.equal(new Set(BLOCKS.map(b => b.name)).size, BLOCKS.length);
  assert.ok(BLOCKS.length <= ID_MASK);
});
test('every state survives being written as text, and four quarter turns', () => {
  for (const b of BLOCKS) for (let s = 0; s < 64; s++) {
    const cell = textToCell(cellToText(makeCell(b.id, s)));
    assert.equal(textToCell(cellToText(cell)), cell);
    assert.equal(rotateCell(rotateCell(rotateCell(rotateCell(cell, 1), 1), 1), 1), cell);
  }
});
test('aiming finds the block, the side and shaped blocks', () => {
  const w = flat();
  const h = look(w, 0.5, 66, 0.5, 0, -1, 0);
  assert.deepEqual([h.x, h.y, h.z, h.ny], [0, 63, 0, 1]);
  put(w, 0, 64, -3, 'oak_slab');
  assert.equal(look(w, 0.5, 64.25, 0.5, 0, 0, -1).z, -3);
  assert.equal(raycast(w, 0.5, 64.75, 0.5, 0, 0, -1, 10), null, 'over the slab');
});
test('placing: facing, halves, double slabs, doors, not inside the player', () => {
  const w = flat(), floor = look(w, 0.5, 66, 0.5, 0, -1, 0);
  const st = placeEdits(w, floor, blockId('oak_stairs'), Math.PI / 2, far);
  assert.equal(cellToText(st[0].to), 'oak_stairs[facing=east,half=bottom]');
  assert.equal(placeEdits(w, floor, blockId('stone'), 0, { ...far, x: 0.5, z: 0.5 }).length, 0);
  w.apply(placeEdits(w, floor, blockId('oak_slab'), 0, far));
  w.apply(placeEdits(w, look(w, 0.5, 66, 0.5, 0, -1, 0), blockId('oak_slab'), 0, far));
  assert.equal(cellToText(w.get(0, 64, 0)), 'oak_slab[part=double]');
  assert.equal(w.get(0, 65, 0), AIR);
  const f2 = look(w, 5.5, 66, 0.5, 0, -1, 0);
  w.apply(placeEdits(w, f2, blockId('oak_door'), 0, far));
  assert.equal(prop(w.get(5, 65, 0), 'part'), 1);
  w.apply(useEdits(w, look(w, 5.5, 65.5, 3, 0, 0, -1)));
  assert.equal(prop(w.get(5, 64, 0), 'open'), 1);
  assert.equal(prop(w.get(5, 65, 0), 'open'), 1);
  w.apply(breakEdits(w, look(w, 5.1, 65.5, 3, 0, 0, -1)));
  assert.equal(w.get(5, 64, 0) + w.get(5, 65, 0), 0);
});
test('stairs make corners, fences connect', () => {
  const w = flat();
  put(w, 0, 64, 0, 'oak_stairs[facing=north,half=bottom]');
  assert.equal(boxesOf(w.get(0, 64, 0), near(w, 0, 64, 0)).length, 2);
  put(w, 0, 64, 1, 'oak_stairs[facing=east,half=bottom]');                  // behind it: inner corner, 3 boxes
  assert.equal(boxesOf(w.get(0, 64, 0), near(w, 0, 64, 0)).length, 3);
  put(w, 8, 64, 0, 'oak_fence'); put(w, 9, 64, 0, 'birch_fence');
  assert.equal(boxesOf(w.get(8, 64, 0), near(w, 8, 64, 0)).length, 3);
});
test('bell, lantern, sign, trapdoor, table, chair, wall: placing, using, turning, coming down', () => {
  const w = flat(), far = { x: 50, y: 64, z: 50, half: .3, tall: 1.8 }, at = (x: number, y: number, z: number, nx: number, ny: number, nz: number, fy = .5) => ({ x, y, z, cell: w.get(x, y, z), nx, ny, nz, fx: .5, fy, fz: .5, dist: 2 });
  const lay = (name: string, h: ReturnType<typeof at>, yaw = 0): number => { const e = placeEdits(w, h, blockId(name), yaw, far); w.apply(e); return e.length; };
  const text = (x: number, y: number, z: number): string => cellToText(w.get(x, y, z));
  // a lantern on the ground, one under a fence, none in the air beside a wall; both come down with what holds them
  assert.equal(lay('lantern', at(0, 63, 0, 0, 1, 0)), 1); assert.equal(text(0, 64, 0), 'lantern[hang=floor]'); assert.equal(breakEdits(w, at(0, 63, 0, 0, 1, 0)).length, 2);
  put(w, 4, 67, 0, 'oak_fence'); assert.equal(lay('lantern', at(4, 67, 0, 0, -1, 0)), 1); assert.equal(text(4, 66, 0), 'lantern[hang=ceiling]'); assert.equal(breakEdits(w, at(4, 67, 0, 1, 0, 0)).length, 2);
  put(w, 8, 67, 0, 'stone'); assert.equal(lay('lantern', at(8, 67, 0, 1, 0, 0)), 0);
  // the bell: every ring is a change that everybody gets
  assert.equal(lay('bell', at(0, 63, 4, 0, 1, 0)), 1); const [ring] = useEdits(w, at(0, 64, 4, 0, 1, 0)); assert.equal(cellToText(ring.to), 'bell[facing=north,hang=floor,swung=yes]'); w.apply([ring]); assert.equal(cellToText(useEdits(w, at(0, 64, 4, 0, 1, 0))[0].to), 'bell[facing=north,hang=floor,swung=no]');
  // signs: on a wall it looks away from the wall, on the ground at you; using it goes through all pictures and back
  put(w, 0, 65, 8, 'stone'); assert.equal(lay('sign', at(0, 65, 8, 1, 0, 0)), 1); assert.equal(text(1, 65, 8), 'sign[facing=east,stand=no,shows=blank]'); assert.equal(breakEdits(w, at(0, 65, 8, 1, 0, 0)).length, 2);
  assert.equal(lay('sign', at(5, 63, 8, 0, 1, 0)), 1); assert.equal(text(5, 64, 8), 'sign[facing=south,stand=yes,shows=blank]'); assert.equal(lay('sign', at(0, 65, 8, 0, -1, 0)), 0);
  for (let i = 1; i <= 8; i++) { w.apply(useEdits(w, at(5, 64, 8, 0, 1, 0))); assert.equal(prop(w.get(5, 64, 8), 'shows'), i % 8); }
  // trapdoor: hinge at the wall you click, thin when shut, upright when open
  put(w, 0, 65, 12, 'stone'); lay('oak_trapdoor', at(0, 65, 12, 1, 0, 0, .8)); assert.equal(text(1, 65, 12), 'oak_trapdoor[facing=west,half=top,open=no]'); assert.deepEqual(boxesOf(w.get(1, 65, 12), near(w, 1, 65, 12)), [[0, 13, 0, 16, 16, 16]]);
  w.apply(useEdits(w, at(1, 65, 12, 1, 0, 0))); assert.deepEqual(boxesOf(w.get(1, 65, 12), near(w, 1, 65, 12)), [[0, 0, 0, 3, 16, 16]]);
  // tables grow together, walls run smooth, chairs look at you
  put(w, 0, 64, 16, 'oak_table'); assert.equal(boxesOf(w.get(0, 64, 16), near(w, 0, 64, 16)).length, 5); put(w, 1, 64, 16, 'oak_table'); assert.equal(boxesOf(w.get(0, 64, 16), near(w, 0, 64, 16)).length, 3); put(w, 2, 64, 16, 'oak_table'); assert.equal(boxesOf(w.get(1, 64, 16), near(w, 1, 64, 16)).length, 1);
  for (const x of [0, 1, 2]) put(w, x, 64, 20, 'cobblestone_wall'); assert.equal(boxesOf(w.get(1, 64, 20), near(w, 1, 64, 20)).length, 1); assert.equal(boxesOf(w.get(0, 64, 20), near(w, 0, 64, 20)).length, 2); assert.equal(solidBoxesOf(w.get(1, 64, 20), near(w, 1, 64, 20))[0][4], 24, 'too high to jump over');
  lay('oak_chair', at(5, 63, 16, 0, 1, 0)); assert.equal(text(5, 64, 16), 'oak_chair[facing=south]');
  for (const t of ['bell[facing=east,hang=ceiling,swung=yes]', 'sign[facing=west,stand=yes,shows=right]', 'spruce_trapdoor[facing=north,half=top,open=yes]', 'birch_chair[facing=south]']) { const c = textToCell(t); assert.equal(cellToText(c), t); assert.ok(validCell(c)); assert.notEqual(rotateCell(c, 1), c); assert.equal(rotateCell(c, 4), c); }
});
test('undo and redo, and the floor of the world stays', () => {
  const w = flat(), h = new History(w), e = { x: 1, y: 63, z: 1, from: w.get(1, 63, 1), to: AIR };
  assert.equal(h.do([e]), 1); assert.equal(w.get(1, 63, 1), AIR);
  assert.equal(h.undo(), 1); assert.equal(w.get(1, 63, 1), e.from);
  assert.equal(h.redo(), 1); assert.equal(w.get(1, 63, 1), AIR);
  assert.equal(h.do([{ x: 1, y: 32, z: 1, from: w.get(1, 32, 1), to: AIR }]), 0);
});
test('designs: save, load, turn, paste, undo', () => {
  const w = flat(), h = new History(w);
  put(w, 0, 64, 0, 'oak_stairs[facing=north,half=top]'); put(w, 2, 65, 1, 'spruce_log[axis=x]');
  const d = copyDesign(w, [2, 65, 1], [0, 64, 0], 'test', 'house');
  assert.deepEqual([d.w, d.h, d.l], [3, 2, 2]);
  const back = fileToDesign(JSON.parse(JSON.stringify(designToFile(d))));
  assert.deepEqual(back, d);
  const r = rotateDesign(d, 1);
  assert.deepEqual([r.w, r.l], [2, 3]);
  assert.equal(cellToText(r.cells[1]), 'oak_stairs[facing=east,half=top]');   // north-west corner goes to the north-east
  assert.deepEqual(rotateDesign(r, 3), d);
  put(w, 11, 65, 10, 'stone'); put(w, 11, 64, 11, 'dirt');
  assert.equal(h.do(pasteEdits(w, d, [10, 64, 10], false)), 2);
  assert.notEqual(w.get(11, 65, 10), AIR);
  h.undo();
  assert.equal(h.do(pasteEdits(w, d, [10, 64, 10], true)), 3);
  assert.equal(w.get(11, 65, 10), AIR);
  assert.notEqual(w.get(11, 64, 11), AIR, 'the lowest layer never digs');
  assert.ok(fitsSite('tomb', 25, 10, 15) && !fitsSite('house', 10, 5, 9));
});
test('the sides of a marked box: which one you look at, and moving it', () => {
  const a = [4, 66, 9] as const, b = [0, 64, 0] as const;                          // x 0..5, y 64..67, z 0..10 (outer faces)
  assert.deepEqual(sideAt(a, b, [2.5, 65.5, 20], [0, 0, -1]), { axis: 2, far: true }); assert.deepEqual(sideAt(a, b, [2.5, 65.5, -9], [0, 0, 1]), { axis: 2, far: false });
  assert.deepEqual(sideAt(a, b, [2.5, 80, 5], [.01, -1, .01]), { axis: 1, far: true }); assert.deepEqual(sideAt(a, b, [-5, 65, 5], [1, .01, 0]), { axis: 0, far: false });
  assert.deepEqual(sideAt(a, b, [2.5, 65.5, 5], [0, 1, 0]), { axis: 1, far: true }, 'from inside: the side in front of your eyes'); assert.deepEqual(sideAt(a, b, [2.5, 65.5, 5], [-1, 0, 0]), { axis: 0, far: false });
  assert.equal(sideAt(a, b, [2.5, 65.5, 20], [0, 0, 1]), null, 'behind you'); assert.equal(sideAt(a, b, [2.5, 90, 20], [0, 0, -1]), null, 'over it');
  assert.deepEqual(pushSide(a, b, { axis: 1, far: true }, 1), [[0, 64, 0], [4, 67, 9]]); assert.deepEqual(pushSide(a, b, { axis: 2, far: false }, 1), [[0, 64, -1], [4, 66, 9]]);
  assert.deepEqual(pushSide(a, b, { axis: 0, far: false }, -4), [[4, 64, 0], [4, 66, 9]]); assert.equal(pushSide(a, b, { axis: 0, far: true }, -5), null, 'never thinner than one block');
});
test('the autosaved world comes back the same', () => {
  const w = flat(); put(w, -5, 70, 7, 'oak_door[facing=west,part=upper,open=yes,hinge=right]'); w.set(3, 63, 3, AIR);
  const f = JSON.parse(JSON.stringify(worldToFile(w))), w2 = flat();
  loadWorldFile(w2, f);
  assert.equal(w2.get(-5, 70, 7), w.get(-5, 70, 7)); assert.equal(w2.get(3, 63, 3), AIR);
  assert.equal(w2.edited.size, w.edited.size);
});
test('reeds stand on banks and on each other, and come down together', () => {
  const w = flat(), R = blockId('reeds'), on = (x: number, y: number, z: number, nx = 0, ny = 1, nz = 0): Hit => ({ x, y, z, cell: w.get(x, y, z), nx, ny, nz, fx: .5, fy: .5, fz: .5, dist: 1 }), go = (h: Hit) => placeEdits(w, h, R, 0, far);
  for (const soil of ['grass', 'dirt', 'sand', 'gravel', 'clay', 'stone']) { put(w, 8, 63, 8, soil); assert.equal(go(on(8, 63, 8)).length, 0, `${soil}, dry`); put(w, 9, 63, 8, 'water'); assert.equal(go(on(8, 63, 8)).length, soil === 'stone' ? 0 : 1, soil); put(w, 9, 63, 8, 'stone'); }
  put(w, 8, 63, 8, 'sand'); put(w, 9, 63, 8, 'water'); w.apply(go(on(8, 63, 8))); w.apply(go(on(8, 64, 8, 1, 0))); w.apply(go(on(8, 64, 8, 0, 0, 1)));       // clicked at the foot: the new one goes on top
  assert.deepEqual([64, 65, 66, 67].map(y => w.get(8, y, 8)), [R, R, R, AIR]);
  assert.deepEqual(placeEdits(w, on(8, 64, 8, 0, 0, 1), blockId('stone'), 0, far).map(e => [e.x, e.y, e.z]), [[8, 64, 9]], 'nothing takes their place');
  assert.deepEqual(breakEdits(w, on(8, 65, 8)).map(e => e.y), [65, 66]); assert.deepEqual(breakEdits(w, on(8, 63, 8)).map(e => e.y), [63, 64, 65, 66]);
});
test('a water lily lies on still water, carries people, and goes with its water', () => {
  const w = flat(), L = blockId('water_lily'), hit = (y: number, ny = 1): Hit => ({ x: 8, y, z: 8, cell: w.get(8, y, 8), nx: 0, ny, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }), sees = placeSees(L)!;
  assert.ok(sees(textToCell('water')) && !sees(textToCell('water[level=3]')) && !sees(textToCell('stone'))); assert.equal(placeSees(blockId('stone')), null);
  assert.equal(placeEdits(w, hit(63), L, 0, far).length, 0, 'not on land'); put(w, 8, 63, 8, 'water[level=2]'); assert.equal(placeEdits(w, hit(63), L, 0, far).length, 0, 'not on running water');
  put(w, 8, 63, 8, 'water'); const e = placeEdits(w, hit(63), L, 0, far); assert.deepEqual(e.map(q => [q.x, q.y, q.z, q.to]), [[8, 64, 8, L]]); w.apply(e);
  assert.equal(solidBoxesOf(L, near(w, 8, 64, 8)).length, 1); assert.deepEqual(bucketEdits(w, hit(63), 'bucket').map(q => [q.y, q.to]), [[63, AIR], [64, AIR]]);
});
test('ivy hangs on walls and falls with them', () => {
  const w = flat(); put(w, 8, 65, 8, 'stone'); const e = placeEdits(w, { x: 8, y: 65, z: 8, cell: w.get(8, 65, 8), nx: 1, ny: 0, nz: 0, fx: 1, fy: .5, fz: .5, dist: 1 }, blockId('ivy'), 0, far); assert.equal(cellToText(e[0].to), 'ivy[wall=west]'); w.apply(e);
  assert.equal(breakEdits(w, { x: 8, y: 65, z: 8, cell: w.get(8, 65, 8), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }).length, 2);
});
