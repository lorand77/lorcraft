import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meshSection } from '../src/render/mesher.ts';
import { LAYERS, layerOf, THING_LAYERS } from '../src/render/textures.ts';
import { textToCell } from '../src/world/blocks.ts';
import { World } from '../src/world/world.ts';
import { flat, put } from './helpers.ts';
const quads = (w: World, y = 4): number => meshSection(w, 0, y, 0).solid.length / 8;

test('only visible faces are built', () => {
  const w = new World(32, 0, 128);
  put(w, 5, 70, 5, 'stone'); assert.equal(quads(w), 6);
  put(w, 6, 70, 5, 'dirt'); assert.equal(quads(w), 10);
  put(w, 5, 71, 5, 'glass'); put(w, 6, 71, 5, 'glass'); assert.equal(quads(w), 10 + 8);   // glass: no inner wall and no hidden underside; the tops under it stay
});
test('two half blocks in one place keep their side next to a single half block of the same kind', () => {
  const w = new World(32, 0, 128), sides = (d: number): number => { const m = meshSection(w, 0, 4, 0).solid; let n = 0; for (let q = 0; q < m.length; q += 8) if ((m[q] >> 27 & 7) === d && (m[q] & 511) === 6 * 16) n++; return n; };
  put(w, 5, 70, 5, 'stone_bricks_slab[part=double]');
  for (const part of ['bottom', 'top']) { put(w, 6, 70, 5, `stone_bricks_slab[part=${part}]`); assert.equal(sides(0), 1, part); }
  put(w, 6, 70, 5, 'stone_bricks_slab[part=double]'); assert.equal(sides(0), 0, 'nothing between two whole ones');
});
test('water under a beam in the sea has no surface of its own; at the edge of a lake it has', () => {
  const faces = (high: number, over: (w: World) => void): number[] => {       // the water's faces from above that lie lower than its surface, and its sides
    const w = new World(32, 0, 128); for (let y = 66; y <= high; y++) for (let z = -16; z < 32; z++) for (let x = -16; x < 32; x++) put(w, x, y, z, 'water');
    over(w); const m = meshSection(w, 0, 4, 0).blend; let tops = 0, sides = 0;
    for (let q = 0; q < m.length; q += 8) { const d = m[q] >> 27 & 7, y = (m[q] >> 9 & 511) / 16 + 64; if (d === 2 && y < high) tops++; else if (d !== 2 && d !== 3) sides++; }
    return [tops, sides];
  };
  for (const beam of ['spruce_slab[part=top]', 'spruce_slab[part=bottom]', 'spruce_planks', 'spruce_stairs[facing=west,half=top]', 'oak_fence'])
    assert.deepEqual(faces(76, w => { for (let x = 4; x < 9; x++) put(w, x, 71, 6, beam); }), [0, 0], beam);
  assert.deepEqual(faces(76, w => { for (let x = 2; x < 9; x++) for (let z = 2; z < 9; z++) put(w, x, 71, z, 'stone'); }), [0, 0], 'a wide ceiling');
  const tops = (over: (w: World) => void): number => { const w = new World(32, 0, 128); for (let z = -16; z < 32; z++) for (let x = -16; x < 32; x++) put(w, x, 70, z, 'water'); over(w); const m = meshSection(w, 0, 4, 0).blend; let n = 0; for (let q = 0; q < m.length; q += 8) if ((m[q] >> 27 & 7) === 2) n++; return n; };
  assert.equal(tops(w => { for (let x = 0; x < 16; x++) put(w, x, 71, 6, 'spruce_planks'); }), 256, 'a bridge on a lake: the water goes on under it');
  assert.equal(tops(w => { for (let x = 0; x < 16; x++) for (let z = 4; z < 9; z++) put(w, x, 71, z, 'spruce_slab[part=top]'); }), 256, 'a wide pier of slabs');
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
test('every phone can hold all the pictures', () => { for (const n of [LAYERS, THING_LAYERS]) assert.ok(n <= 256, `${n}: WebGL2 promises only 256 layers`); });
test('a torch in a house does not shine through stairs and slabs in its roof', () => {
  // A closed box of stone with a torch in it; one stone of its wall and one of its roof are a stair and a slab.
  const lamps = (block: string, at: [number, number, number], outside: (x: number, y: number, z: number) => boolean): number[] => {
    const w = new World(32, 0, 128); w.addColumn(0, 0, new Uint16Array(4096 * 6), new Uint8Array(4096 * 6)); const e = []; for (let x = 4; x < 9; x++) for (let y = 68; y < 73; y++) for (let z = 4; z < 9; z++) if ([x, y - 64, z].some(q => q === 4 || q === 8)) e.push({ x, y, z, from: 0, to: textToCell('stone') });
    w.apply([...e, { x: 6, y: 69, z: 6, from: 0, to: textToCell('torch') }]); w.apply([{ x: at[0], y: at[1], z: at[2], from: textToCell('stone'), to: textToCell(block) }]);
    const m = meshSection(w, 0, 4, 0).solid, layer = layerOf('cobblestone'), out: number[] = [];
    for (let i = 0; i < m.length; i += 8) if ((m[i + 1] & 1023) === layer) { let x = 0, y = 0, z = 0, l = 0; for (let k = 0; k < 8; k += 2) { x += (m[i + k] & 511) / 64; y += (m[i + k] >>> 9 & 511) / 64; z += (m[i + k] >>> 18 & 511) / 64; l = Math.max(l, m[i + k + 1] >>> 26 & 31); } if (outside(x, y, z)) out.push(l); }
    return out;
  };
  const roof = lamps('cobblestone_slab', [6, 72, 6], (_x, y) => y > 8.1), wall = lamps('cobblestone_stairs[facing=west,half=bottom]', [8, 70, 6], x => x > 8.1);
  assert.ok(roof.length > 0 && wall.length > 0); assert.deepEqual([...roof, ...wall].filter(l => l > 0), [], 'dark outside');
  const inside = lamps('cobblestone_stairs[facing=east,half=bottom]', [8, 70, 6], x => x < 8.6); assert.ok(inside.some(l => l > 10), `lit where it is open to the room: ${inside}`);
});
