import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crafted, RECIPES } from '../src/sim/craft.ts';
import { digTime, dropsOf, itemOf, type Slot } from '../src/sim/items.ts';
import { meshSection } from '../src/render/mesher.ts';
import { AIR, blockId, cellToText, COLOURS, PAINTED, POTTED, rotateCell, textToCell as c, validCell } from '../src/world/blocks.ts';
import { breakEdits, placeEdits, useEdits } from '../src/world/placement.ts';
import { raycast } from '../src/world/raycast.ts';
import { solidBoxesOf } from '../src/world/shapes.ts';
import { Player } from '../src/sim/player.ts';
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
// ---------- vaults, tombs and ruins ----------
test('a chest looks at you, a pillar stands or lies, a sarcophagus is two long and breaks as one', () => {
  const w = flat(); w.apply(placeEdits(w, down(w, 0, 0), blockId('chest'), 0, far)); assert.equal(cellToText(w.get(0, 64, 0)), 'chest[facing=south]'); assert.equal(cellToText(rotateCell(w.get(0, 64, 0), 1)), 'chest[facing=west]');
  for (const q of [0, 1, 2, 3]) for (const p of [0, 1]) for (const b of [...solidBoxesOf(rotateCell(c(`sarcophagus[part=${p ? 'head' : 'foot'}]`), q), () => 0), ...solidBoxesOf(rotateCell(c('chest'), q), () => 0)]) assert.ok(b.every(v => v >= 0 && v <= 16) && b[0] < b[3] && b[1] < b[4] && b[2] < b[5]);
  assert.equal(cellToText(rotateCell(c('marble_pillar[axis=x]'), 1)), 'marble_pillar[axis=z]');
  w.apply(placeEdits(w, down(w, 5, 5), blockId('sarcophagus'), 0, far)); assert.deepEqual([w.get(5, 64, 5), w.get(5, 64, 4)].map(cellToText), ['sarcophagus[facing=north,part=foot]', 'sarcophagus[facing=north,part=head]']);
  const e = breakEdits(w, { ...down(w, 5, 5), x: 5, y: 64, z: 4, cell: w.get(5, 64, 4) }); assert.equal(e.length, 2); const pick: Slot = ['stone_pickaxe', 1]; assert.deepEqual(e.flatMap(q => dropsOf(q.from, pick, () => .5)), [['sarcophagus', 1]]);
});
test('a cobweb holds you: slow steps, a slow fall, and out again', () => {
  const go = (web: boolean): { z: number; y: number } => {
    const w = flat(); if (web) for (let z = -6; z < 2; z++) for (let y = 64; y < 74; y++) put(w, 0, y, z, 'cobweb');
    const p = new Player(w); p.teleport(.5, 72, .5); for (let i = 0; i < 45; i++) p.step({ forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: 0 }); const y = p.y; p.teleport(.5, 64, .5); for (let i = 0; i < 60; i++) p.step({ forward: 1, side: 0, jump: false, down: false, sprint: false, yaw: 0 }); return { z: .5 - p.z, y: 72 - y };
  };
  const free = go(false), held = go(true); assert.ok(free.y > 7 && held.y < 1.2 && held.y > .5, `${free.y} ${held.y}`); assert.ok(held.z > .3 && held.z < free.z / 4, `${held.z} ${free.z}`);
  const web = c('cobweb'); assert.deepEqual(dropsOf(web, null, () => .5), [['cobweb', 1]]); assert.ok(digTime(web, ['iron_sword', 1]) < digTime(web, null) / 5);
});
test('everything for vaults, tombs and ruins but a sarcophagus can be made, and all of it broken and drawn', () => {
  const made = new Set(RECIPES.map(r => r.out[0])), l = ['chest', 'cobweb', 'sarcophagus', 'mossy_stone_bricks', 'mossy_stone_bricks_wall', ...PAINTED.map(p => `painted_wall_${p}`), ...['stone', 'limestone', 'marble'].map(m => `${m}_pillar`), ...['polished_granite', 'polished_basalt', 'polished_limestone', 'mossy_stone_bricks'].flatMap(m => [m, `${m}_stairs`, `${m}_slab`])];
  const w = new World(32, 0, 128); for (const n of l) { assert.equal(made.has(n), n !== 'sarcophagus', `${n}: only a sarcophagus has to be found`); assert.ok(itemOf(n)); put(w, 5, 70, 5, n); assert.ok(meshSection(w, 0, 4, 0).solid.length > 0, n); assert.deepEqual(dropsOf(c(n), ['iron_pickaxe', 1], () => .5), [[n, 1]]); }
});
