import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIR, BLOCKS, cellToText, ID_MASK, makeCell, prop, rotateCell, textToCell } from '../src/world/blocks.ts';
import { copyDesign, designToFile, fileToDesign, fitsSite, loadWorldFile, pasteEdits, rotateDesign, worldToFile } from '../src/world/design.ts';
import { breakEdits, placeEdits, useEdits } from '../src/world/placement.ts';
import { raycast, type Hit } from '../src/world/raycast.ts';
import { boxesOf } from '../src/world/shapes.ts';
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
test('the autosaved world comes back the same', () => {
  const w = flat(); put(w, -5, 70, 7, 'oak_door[facing=west,part=upper,open=yes,hinge=right]'); w.set(3, 63, 3, AIR);
  const f = JSON.parse(JSON.stringify(worldToFile(w))), w2 = flat();
  loadWorldFile(w2, f);
  assert.equal(w2.get(-5, 70, 7), w.get(-5, 70, 7)); assert.equal(w2.get(3, 63, 3), AIR);
  assert.equal(w2.edited.size, w.edited.size);
});
