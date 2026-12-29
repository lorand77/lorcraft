import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crafted, RECIPES } from '../src/sim/craft.ts';
import { dropsOf, itemOf, type Slot } from '../src/sim/items.ts';
import { meshSection } from '../src/render/mesher.ts';
import { AIR, blockId, cellToText, COLOURS, POTTED, rotateCell, textToCell as c, validCell } from '../src/world/blocks.ts';
import { breakEdits, placeEdits, useEdits } from '../src/world/placement.ts';
import { raycast } from '../src/world/raycast.ts';
import { solidBoxesOf } from '../src/world/shapes.ts';
import { World } from '../src/world/world.ts';
import { flat, put } from './helpers.ts';
const far = { x: 99, y: 64, z: 99, half: .3, tall: 1.8 }, down = (w: World, x: number, z: number, y = 70) => raycast(w, x + .5, y, z + .5, 0, -1, 0, 20)!;

test('carpets lie on something, are no step, and go when it goes', () => {
  const w = flat(); w.apply(placeEdits(w, down(w, 0, 0), blockId('red_carpet'), 0, far)); assert.equal(w.get(0, 64, 0), blockId('red_carpet')); assert.equal(solidBoxesOf(w.get(0, 64, 0), () => 0).length, 0);
  put(w, 3, 66, 0, 'stone'); assert.equal(placeEdits(w, { ...down(w, 3, 0), nx: 1, ny: 0, x: 3, y: 66, z: 0, cell: w.get(3, 66, 0) }, blockId('red_carpet'), 0, far).length, 0, 'not in the air');
  w.apply(breakEdits(w, { ...down(w, 0, 0), x: 0, y: 63, z: 0, cell: w.get(0, 63, 0) })); assert.equal(w.get(0, 64, 0), AIR);
});
test('a flower pot takes a flower or a sapling, gives it back, and breaks into both', () => {
  const w = flat(); w.apply(placeEdits(w, down(w, 0, 0), blockId('flower_pot'), 0, far)); assert.equal(useEdits(w, down(w, 0, 0)).length, 0);
  w.apply(placeEdits(w, down(w, 0, 0), blockId('blue_flower'), 0, far)); assert.equal(cellToText(w.get(0, 64, 0)), 'flower_pot[holds=blue_flower]'); assert.equal(w.get(0, 65, 0), AIR);
  assert.deepEqual(dropsOf(w.get(0, 64, 0), null, () => .5), [['flower_pot', 1], ['blue_flower', 1]]); w.apply(useEdits(w, down(w, 0, 0))); assert.equal(cellToText(w.get(0, 64, 0)), 'flower_pot[holds=none]');
  for (const n of POTTED) { assert.ok(n === 'none' || itemOf(n), n); assert.ok(validCell(c(`flower_pot[holds=${n}]`))); }
  assert.notEqual(cellToText(placeEdits(w, down(w, 0, 0), blockId('stone'), 0, far)[0].to), 'flower_pot[holds=none]', 'a stone goes on top');
});
test('chains hang any way round and hold lanterns; barrels, hay and chains turn with a design', () => {
  const w = flat(); put(w, 0, 68, 0, 'stone'); const under = { ...down(w, 5, 5), x: 0, y: 68, z: 0, nx: 0, ny: -1, nz: 0, cell: c('stone') };
  w.apply(placeEdits(w, under, blockId('chain'), 0, far)); assert.equal(cellToText(w.get(0, 67, 0)), 'chain[axis=y]'); w.apply(placeEdits(w, { ...under, y: 67, cell: w.get(0, 67, 0) }, blockId('lantern'), 0, far)); assert.match(cellToText(w.get(0, 66, 0)), /^lantern\[hang=ceiling/);
  w.apply(breakEdits(w, { ...under, y: 67, cell: w.get(0, 67, 0) })); assert.equal(w.get(0, 66, 0), AIR, 'the lantern falls with its chain');
  for (const n of ['chain', 'barrel', 'hay_bale']) assert.equal(cellToText(rotateCell(c(`${n}[axis=x]`), 1)), `${n}[axis=z]`);
});
test('coloured glass: see-through, no walls inside a window', () => {
  const faces = (l: [number, number, number, string][]): number => { const w = new World(32, 0, 128); for (const q of l) put(w, ...q); const m = meshSection(w, 0, 4, 0); assert.equal(m.solid.length, 0); return m.blend.length / 8; };
  assert.equal(faces([[5, 70, 5, 'red_glass'], [6, 70, 5, 'red_glass']]), 10); assert.equal(faces([[5, 70, 5, 'red_glass'], [6, 70, 5, 'blue_glass']]), 12);
  const wall: [number, number, number, string][] = []; for (let x = 4; x < 7; x++) for (let y = 68; y < 71; y++) wall.push([x, y, 5, 'red_glass_pane']);
  assert.equal(faces(wall), 6 * 5 + 3 * 2 + 5 * 2, 'two ends, the middle, and the rims above and below');
});
test('every new block can be made', () => {
  const made = new Set(RECIPES.map(r => r.out[0])); for (const n of ['chain', 'barrel', 'hay_bale', 'flower_pot', 'stone_stairs', 'stone_slab', 'plaster_stairs', 'plaster_ochre_slab', 'grey_cloth', 'light_blue_cloth', ...COLOURS.flatMap(q => [`${q}_carpet`, `${q}_glass`, `${q}_glass_pane`])]) assert.ok(made.has(n), n);
  const g: Slot = ['glass', 1], _ = null; assert.deepEqual(crafted([g, g, g, g, ['pink_cloth', 1], g, g, g, g]), ['pink_glass', 8]); const p: Slot = ['oak_planks', 1], s: Slot = ['birch_slab', 1]; assert.deepEqual(crafted([p, s, p, p, _, p, p, s, p]), ['barrel', 1]);
  assert.deepEqual(crafted([['hay_bale', 1], _, _, _, _, _, _, _, _]), ['wheat', 9]);
});
