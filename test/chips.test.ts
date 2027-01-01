// Cracks and flying pieces: only pictures, but they must grow, fall, land and go away again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chips, coloursOf, crackPixels, MOST } from '../src/render/chips.ts';
import { blockId, BLOCKS, makeCell, textToCell } from '../src/world/blocks.ts';
import { World } from '../src/world/world.ts';

test('cracks begin in the middle of every side, grow the whole time and leave most of the picture free', () => {
  const p = crackPixels(); assert.equal(p.length, 6 * 256);
  for (let f = 0; f < 6; f++) {
    const at = (done: number): number[] => [...Array(256).keys()].filter(i => p[f * 16 + i % 16 + (i >> 4) * 96] < done * 255); let last = 0;
    for (const d of [.1, .25, .5, .75, 1]) { const n = at(d).length; assert.ok(n > last, `side ${f}: ${last} to ${n} at ${d}`); last = n; }
    for (const i of at(.1)) assert.ok(Math.hypot(i % 16 - 7.5, (i >> 4) - 7.5) < 6, `side ${f} begins in the middle`);
    assert.ok(last > 45 && last < 130, `side ${f}: ${last} of 256 cracked at the end`); const end = at(1); assert.ok(end.some(i => i % 16 === 0 || i % 16 === 15 || i < 16 || i > 239), `side ${f}: reaches the edge`);
  }
});

test('pieces have the colours of their block, fall to the ground, lie there and vanish', () => {
  const w = new World(16, 0, 16), eye = [8, 6, 8], stone = textToCell('stone'); for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) w.set(x, 0, z, stone);
  const c = new Chips(w, () => 1), red = textToCell('red_cloth'); w.set(8, 1, 8, red); c.burst(8, 1, 8, red, eye); w.set(8, 1, 8, 0); assert.equal(c.all.length, 28);
  for (const q of c.all) assert.ok(q.c[0] > q.c[1] * 1.5 && q.c[0] > q.c[2] * 1.5, 'red'); const high = Math.max(...c.all.map(q => q.y));
  for (let k = 0; k < 25; k++) c.step(1 / 60); assert.ok(c.all.length > 0 && Math.max(...c.all.map(q => q.y)) < high + 1); for (const q of c.all) assert.ok(q.y > .99, `through the floor: ${q.y}`); for (let k = 0; k < 45; k++) c.step(1 / 60); assert.equal(c.all.length, 0);
  c.scratch(8, 0, 8, stone, [0, 1, 0]); assert.ok(c.all[0].y > 1 && c.all[0].vy > 0, 'jumps off the side'); c.all.length = 0; c.burst(8, 1, 8, red, [80, 1, 8]); assert.equal(c.all.length, 0, 'nothing far away'); c.burst(8, 1, 8, textToCell('water'), eye); assert.equal(c.all.length, 0);
  for (let k = 0; k < 20; k++) c.burst(8, 1, 8, red, eye); assert.equal(c.all.length, MOST); const out = new Float32Array(MOST * 8); assert.equal(c.pack(out, { x: 8, y: 2, z: 8 }), MOST); assert.ok(out.every(Number.isFinite));
});

test('every block has colours for its pieces', () => { for (const b of BLOCKS) if (b.id && b.kind !== 'liquid') assert.ok(coloursOf(makeCell(b.id)).length > 5, b.name); });
test('fires near the eye throw sparks that glow and rise, and smoke; far ones and cold campfires nothing', () => {
  const w = new World(64, 0, 64), c = new Chips(w, () => .5); for (let k = 0; k < 9; k++) w.set(3 + k % 3, 10, 3 + Math.floor(k / 3) * 2, blockId('fire')); for (let k = 0; k < 120; k++) { c.smolder([5, 11, 8], 1 / 60); c.step(1 / 60); }
  const up = c.all.filter(q => q.up === 1), smoke = c.all.filter(q => q.up === 2); assert.ok(up.length > 2 && smoke.length > 1 && c.all.length < MOST, `${up.length} ${smoke.length}`); assert.ok(up.every(q => q.light === 1 && q.vy > 0)); assert.ok(smoke.every(q => q.size < .15)); assert.ok(c.fire < 7, `${c.fire}`);
  const d = new Chips(w, () => .5); for (let k = 0; k < 60; k++) d.smolder([28, 11, 28], 1 / 60); assert.equal(d.all.length, 0); assert.ok(d.fire > 14); for (let k = 0; k < 9; k++) w.set(3 + k % 3, 10, 3 + Math.floor(k / 3) * 2, blockId('campfire')); for (let k = 0; k < 60; k++) d.smolder([5, 11, 8], 1 / 60); assert.equal(d.all.length, 0, 'not lit');
});
