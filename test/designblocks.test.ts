import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crafted, RECIPES } from '../src/sim/craft.ts';
import { digTime, dropsOf, itemOf, type Slot } from '../src/sim/items.ts';
import { meshSection } from '../src/render/mesher.ts';
import { AIR, blockId, cellToText, COLOURS, PAINTED, POTTED, rotateCell, textToCell as c, validCell } from '../src/world/blocks.ts';
import { breakEdits, chestOther, placeEdits, useEdits } from '../src/world/placement.ts';
import { raycast } from '../src/world/raycast.ts';
import { boxesOf, drawnBoxes, halfOf, solidBoxesOf } from '../src/world/shapes.ts';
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
  const w = flat(); w.apply(placeEdits(w, down(w, 0, 0), blockId('chest'), 0, far)); assert.equal(cellToText(w.get(0, 64, 0)), 'chest[facing=south,joins=no]'); assert.equal(cellToText(rotateCell(w.get(0, 64, 0), 1)), 'chest[facing=west,joins=no]');
  for (const q of [0, 1, 2, 3]) for (const p of [0, 1]) for (const b of [...solidBoxesOf(rotateCell(c(`sarcophagus[part=${p ? 'head' : 'foot'}]`), q), () => 0), ...solidBoxesOf(rotateCell(c('chest'), q), () => 0)]) assert.ok(b.every(v => v >= 0 && v <= 16) && b[0] < b[3] && b[1] < b[4] && b[2] < b[5]);
  assert.equal(cellToText(rotateCell(c('marble_pillar[axis=x]'), 1)), 'marble_pillar[axis=z]');
  w.apply(placeEdits(w, down(w, 5, 5), blockId('sarcophagus'), 0, far)); assert.deepEqual([w.get(5, 64, 5), w.get(5, 64, 4)].map(cellToText), ['sarcophagus[facing=north,part=foot]', 'sarcophagus[facing=north,part=head]']);
  const e = breakEdits(w, { ...down(w, 5, 5), x: 5, y: 64, z: 4, cell: w.get(5, 64, 4) }); assert.equal(e.length, 2); const pick: Slot = ['stone_pickaxe', 1]; assert.deepEqual(e.flatMap(q => dropsOf(q.from, pick, () => .5)), [['sarcophagus', 1]]);
});
test('a round column gets its foot and its head by itself, standing or lying', () => {
  const w = flat(), id = blockId('marble_column'), at = (x: number, y: number, z: number) => (a: number, b: number, d: number) => w.get(x + a, y + b, z + d);
  const wide = (x: number, y: number, z: number, axis: number): boolean[] => [0, 16].map(e => drawnBoxes(w.get(x, y, z), at(x, y, z)).some(b => (e ? b[axis + 3] === 16 : b[axis] === 0) && [0, 1, 2].every(a => a === axis || b[a] === 0 && b[a + 3] === 16)));      // a square slab at the low and at the high end?
  for (let y = 64; y < 67; y++) w.apply(placeEdits(w, down(w, 0, 0), id, 0, far));
  assert.deepEqual([64, 65, 66].map(y => cellToText(w.get(0, y, 0))), Array(3).fill('marble_column[axis=y]')); assert.deepEqual([64, 65, 66].map(y => wide(0, y, 0, 1)), [[true, false], [false, false], [false, true]]);
  w.apply(breakEdits(w, { ...down(w, 0, 0), y: 65, cell: w.get(0, 65, 0) })); assert.deepEqual([64, 66].map(y => wide(0, y, 0, 1)), [[true, true], [true, true]], 'broken in the middle: two short ones');
  put(w, 0, 65, 0, 'stone_column'); assert.deepEqual(wide(0, 64, 0, 1), [true, true], 'another stone is another column');
  for (const [axis, dx, dz] of [['x', 1, 0], ['z', 0, 1]] as const) { for (let i = 0; i < 2; i++) put(w, 5 + i * dx, 64, 5 + i * dz, `marble_column[axis=${axis}]`); assert.deepEqual([0, 1].map(i => wide(5 + i * dx, 64, 5 + i * dz, axis === 'x' ? 0 : 2)), [[true, false], [false, true]]); for (let i = 0; i < 2; i++) put(w, 5 + i * dx, 64, 5 + i * dz, 'air'); }
  w.apply(placeEdits(w, { ...down(w, 8, 8), nx: 1, ny: 0, x: 8, y: 66, z: 8 }, id, 0, far)); assert.equal(cellToText(w.get(9, 66, 8)), 'marble_column[axis=x]', 'against a wall it lies, like a log'); assert.equal(cellToText(rotateCell(c('marble_column[axis=x]'), 1)), 'marble_column[axis=z]');
  for (const a of ['x', 'y', 'z']) for (const n of [() => 0, () => c(`marble_column[axis=${a}]`)]) for (const f of [drawnBoxes, boxesOf, solidBoxesOf]) for (const b of f(c(`marble_column[axis=${a}]`), n)) assert.ok(b.every(v => v >= 0 && v <= 16) && b[0] < b[3] && b[1] < b[4] && b[2] < b[5]);
});
test('two chests beside each other become a double one, and break one by one', () => {
  const id = blockId('chest'), put1 = (w: World, x: number, z: number, yaw = 0, low = false): void => { const e = placeEdits(w, down(w, x, z), id, yaw, far, low); assert.ok(e.length); w.apply(e); }, is = (w: World, x: number, z = 0): string => cellToText(w.get(x, 64, z)).replace('chest', '');
  let w = flat(); put1(w, 0, 0); put1(w, 1, 0); assert.deepEqual([is(w, 0), is(w, 1)], ['[facing=south,joins=right]', '[facing=south,joins=left]']); assert.deepEqual([chestOther(w, 0, 64, 0), chestOther(w, 1, 64, 0)], [[1, 64, 0], [0, 64, 0]]);
  put1(w, 2, 0); assert.equal(is(w, 2), '[facing=south,joins=no]', 'the third stays single'); put1(w, 3, 0); assert.deepEqual([chestOther(w, 1, 64, 0), chestOther(w, 2, 64, 0)], [[0, 64, 0], [3, 64, 0]], 'a second pair beside the first');
  const e = breakEdits(w, { ...down(w, 0, 0), cell: w.get(0, 64, 0) }); assert.equal(e.length, 2); w.apply(e); assert.deepEqual([w.get(0, 64, 0), is(w, 1), chestOther(w, 1, 64, 0)], [AIR, '[facing=south,joins=no]', null]);
  for (const yaw of [0, 1, 2, 3].map(q => q * Math.PI / 2)) for (const [dx, dz] of [[1, 0], [0, 1]]) { w = flat(); put1(w, 0, 0, yaw); put1(w, dx, dz, yaw); const side = Math.round(yaw / (Math.PI / 2)) & 1; assert.equal(chestOther(w, 0, 64, 0) !== null, side ? dz === 1 : dx === 1, `${yaw} ${dx} ${dz}: only side by side`);
    if (chestOther(w, 0, 64, 0)) for (const at of [[0, 0], [dx, dz]]) for (const b of boxesOf(w.get(at[0], 64, at[1]), (a, q, c) => w.get(at[0] + a, 64 + q, at[1] + c))) assert.ok(b.every(v => v >= 0 && v <= 16) && b[0] < b[3] && b[2] < b[5]); }
  w = flat(); put1(w, 0, 0); put1(w, 1, 0, Math.PI); assert.equal(chestOther(w, 0, 64, 0), null, 'looking the other way');
  w = flat(); put1(w, 0, 0); put1(w, 1, 0, 0, true); assert.equal(chestOther(w, 0, 64, 0), null, 'sneaking: single');
  w = flat(); put1(w, 0, 0); w.apply(placeEdits(w, { ...down(w, 0, 0), y: 64, nx: 1, ny: 0, cell: w.get(0, 64, 0) }, id, Math.PI / 2, far, true)); assert.deepEqual([is(w, 1), chestOther(w, 0, 64, 0)], ['[facing=south,joins=left]', [1, 64, 0]], 'sneaking on the side of one: joins that one, and looks its way');
  w = flat(); put1(w, 0, 0); put1(w, 1, 0); put(w, 1, 64, 0, 'air'); assert.equal(halfOf(w.get(0, 64, 0), (x, y, z) => w.get(x, 64 + y, z)), null, 'the other half was blown up'); assert.equal(boxesOf(w.get(0, 64, 0), (x, y, z) => w.get(x, 64 + y, z))[0][3], 15); put1(w, 1, 0); assert.ok(chestOther(w, 0, 64, 0), 'and gets a new one');
  put(w, 5, 64, 5, 'copper_vault_chest[facing=south]'); put1(w, 6, 5); assert.equal(chestOther(w, 6, 64, 5), null, 'never with a vault chest'); assert.equal(is(w, 6, 5), '[facing=south,joins=no]');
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
  const made = new Set(RECIPES.map(r => r.out[0])), l = ['chest', 'cobweb', 'sarcophagus', 'mossy_stone_bricks', 'mossy_stone_bricks_wall', ...PAINTED.map(p => `painted_wall_${p}`), ...['stone', 'limestone', 'marble'].map(m => `${m}_pillar`), ...['stone', 'limestone', 'marble', 'sandstone'].map(m => `${m}_column`), ...['polished_granite', 'polished_basalt', 'polished_limestone', 'mossy_stone_bricks'].flatMap(m => [m, `${m}_stairs`, `${m}_slab`])];
  const w = new World(32, 0, 128); for (const n of l) { assert.equal(made.has(n), n !== 'sarcophagus', `${n}: only a sarcophagus has to be found`); assert.ok(itemOf(n)); put(w, 5, 70, 5, n); assert.ok(meshSection(w, 0, 4, 0).solid.length > 0, n); assert.deepEqual(dropsOf(c(n), ['iron_pickaxe', 1], () => .5), [[n, 1]]); }
});
