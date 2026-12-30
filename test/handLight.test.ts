// The light of a torch in the hand: fades, stops at walls, goes around corners, and follows changes of blocks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glowOf, HandLights } from '../src/render/handLight.ts';
import { textToCell } from '../src/world/blocks.ts';
import { World } from '../src/world/world.ts';

const stone = textToCell('stone'), me = { who: 'me', x: 16.5, y: 5.5, z: 16.5, level: 14 };
const room = (): World => { const w = new World(48, 0, 48); for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) { w.set(x, 3, z, stone); w.set(x, 9, z, stone); } return w; };

test('things that glow as blocks glow in the hand, others do not', () => {
  assert.equal(glowOf('torch'), 14); assert.equal(glowOf('lantern'), 15); assert.equal(glowOf('lava_bucket'), 15); assert.ok(glowOf('glow_moss') > 0);
  for (const q of ['stone', 'bucket', 'iron_sword', '', undefined, 'no such thing']) assert.equal(glowOf(q), 0);
});

test('it fades evenly with the distance and ends', () => {
  const w = room(), h = new HandLights(); h.put(w, [me], 1, 0); let last = 15;
  for (let d = 1; d < 13; d++) { const l = h.at(16.5 + d, 5.5, 16.5); assert.ok(Math.abs(l - (14 - d)) < .01, `${d} away: ${l}`); assert.ok(l < last); last = l; }
  assert.equal(h.at(31.5, 5.5, 16.5), 0); assert.ok(Math.abs(h.at(20.5, 5.5, 19.5) - 9) < .01, 'round, not a diamond'); assert.ok(h.at(24.5, 5.5, 25.5) > 1.5, 'also far off on the diagonal');
  h.put(w, [], 1, 0); assert.equal(h.at(17.5, 5.5, 16.5), 0, 'put away');
});

test('a wall stops it, a door lets it around the corner weaker, and digging a hole lets it through at once', () => {
  const w = room(), h = new HandLights(); for (let z = 0; z < 48; z++) for (let y = 4; y < 9; y++) w.set(19, y, z, stone);
  h.put(w, [me], 1, 0); assert.equal(h.at(20.5, 5.5, 16.5), 0); assert.ok(h.at(18.5, 5.5, 16.5) > 11);
  w.set(19, 5, 18, 0); h.put(w, [me], 2, 60); assert.equal(h.at(20.5, 5.5, 16.5), 0, 'not made again too often'); h.put(w, [me], 2, 200);
  const open = h.at(20.5, 5.5, 18.5), corner = h.at(20.5, 5.5, 16.5); assert.ok(open > 9, `${open}`); assert.ok(corner > 4 && corner < 7, `${corner}`);
});

test('a slab in the floor is lit but keeps the light from the cellar', () => {
  const w = room(), h = new HandLights(); w.set(17, 3, 16, textToCell('stone_slab')); w.set(17, 2, 16, 0); h.put(w, [me], 1, 0);
  assert.ok(h.at(17.5, 3.6, 16.5) > 10); assert.equal(h.at(17.5, 2.5, 16.5), 0);
});

test('at most four shine, everybody keeps their map, and near the edge of the world nothing breaks', () => {
  const w = room(), h = new HandLights(), who = [0, 1, 2, 3, 4].map(i => ({ who: `p${i}`, x: 4.5 + i * 9, y: 5.5, z: 2.5, level: 14 }));
  h.put(w, who, 1, 0); assert.equal(h.all.filter(q => q.level).length, 4); const two = h.all.find(q => q.x === 13.5)!; two.fresh = false;
  h.put(w, who.slice(1), 1, 10); assert.equal(two.x, 13.5); assert.equal(two.fresh, false, 'not made again'); assert.equal(h.all.filter(q => q.level).length, 4);
  h.put(w, [{ ...me, x: 1.5, y: 1.5, z: 1.5 }], 1, 20); assert.ok(h.at(1.5, 1.5, 2.5) > 12);
});
