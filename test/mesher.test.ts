import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meshSection } from '../src/render/mesher.ts';
import { World } from '../src/world/world.ts';
import { flat, put } from './helpers.ts';
const quads = (w: World, y = 4): number => meshSection(w, 0, y, 0).solid.length / 8;

test('only visible faces are built', () => {
  const w = new World(32, 0, 128);
  put(w, 5, 70, 5, 'stone'); assert.equal(quads(w), 6);
  put(w, 6, 70, 5, 'dirt'); assert.equal(quads(w), 10);
  put(w, 5, 71, 5, 'glass'); put(w, 6, 71, 5, 'glass'); assert.equal(quads(w), 10 + 8);   // glass: no inner wall and no hidden underside; the tops under it stay
});
test('faces against the next section are hidden too, and flat ground is one layer of tops', () => {
  assert.equal(meshSection(flat(), 0, 3, 0).solid.length / 8, 256);
  assert.equal(meshSection(flat(), 0, 2, 0).solid.length, 0);             // nobody sees the underside of the world
});
test('every corner of every face points outwards (counter-clockwise), and inside the texture', () => {
  const w = new World(32, 0, 128);
  const kinds = ['stone', 'oak_stairs[facing=west,half=top]', 'oak_slab', 'oak_fence', 'oak_door[facing=east,open=yes]', 'torch[wall=west]', 'ladder[wall=south]', 'spruce_log[axis=x]', 'oak_gate'];
  kinds.forEach((k, i) => put(w, (i % 4) * 4 + 1, 66, Math.floor(i / 4) * 4 + 1, k));
  const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], m = meshSection(w, 0, 4, 0).solid;
  for (let q = 0; q < m.length; q += 8) {
    const p = [0, 1, 2].map(k => { const a = m[q + k * 2]; return [a & 511, a >> 9 & 511, a >> 18 & 511]; }), n = N[m[q] >> 27 & 7];
    const u = p[1].map((v, i) => v - p[0][i]), v = p[2].map((c, i) => c - p[0][i]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0, `face ${q / 8}`);
    for (let k = 0; k < 4; k++) { const b = m[q + k * 2 + 1]; assert.ok((b >> 10 & 31) <= 16 && (b >> 15 & 31) <= 16); }
  }
});
test('a section is built quickly', () => {
  const w = flat(); for (let i = 0; i < 1500; i++) put(w, i * 7 % 16, 64 + i * 5 % 16, i * 11 % 16, i % 3 ? 'oak_leaves' : 'oak_stairs');
  for (let i = 0; i < 20; i++) meshSection(w, 0, 4, 0);
  const t = performance.now(); for (let i = 0; i < 20; i++) meshSection(w, 0, 4, 0);
  const ms = (performance.now() - t) / 20; console.log(`busy section: ${ms.toFixed(2)} ms`); assert.ok(ms < 30);
});
test('stairs deep under water show no walls of water around them, but those at the surface do', () => {
  const water = (high: number): number => { const w = new World(32, 0, 128); for (let x = 4; x < 7; x++) for (let z = 4; z < 7; z++) for (let y = 68; y < 68 + high; y++) put(w, x, y, z, x === 5 && z === 5 && y === 68 ? 'oak_stairs' : 'water'); return meshSection(w, 0, 4, 0).blend.length / 8; };
  const outside = 3 * 3 * 2 + 4 * 3; assert.equal(water(1), outside - 2 + 4, 'at the surface'); assert.equal(water(2), outside + 4 * 3 - 1, 'below it: only the outside of the water');
});
test('ice is solid, and there is no second wall or gap between ice and water', () => {
  const w = new World(32, 0, 128);
  put(w, 5, 70, 5, 'ice'); put(w, 5, 69, 5, 'water'); put(w, 6, 70, 5, 'water');
  const m = meshSection(w, 0, 4, 0), tops: number[] = [];
  assert.equal(m.solid.length / 8, 6);                                    // all of the ice
  assert.equal(m.blend.length / 8, 5 + 5);                                // the water, without its faces against the ice
  for (let i = 0; i < m.blend.length; i += 2) tops.push(m.blend[i] >> 9 & 511);
  assert.ok(tops.includes(6 * 16), 'water under ice reaches up to it');
  assert.equal(Math.max(...tops), 6 * 16 + 14);                           // open water stays a little lower
});
