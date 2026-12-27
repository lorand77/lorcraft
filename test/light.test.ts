import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorldMaker } from '../src/gen/generate.ts';
import { MAX_Y, MIN_Y } from '../src/gen/land.ts';
import { Rng, seedOf } from '../src/gen/noise.ts';
import { GLOW, joinColumn, lightColumn, STOPS } from '../src/world/light.ts';
import { History, lightFlatWorld, World, type Edit } from '../src/world/world.ts';
import { flat, put, textToCell } from './helpers.ts';

/** The slow but simple way: repeat over the whole box until nothing changes. Returns the first cell that differs. */
function wrong(w: World, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, edge: boolean): string {
  const W = x1 - x0, H = y1 - y0, L = z1 - z0, at = (x: number, y: number, z: number): number => x + z * W + y * W * L;
  for (const shift of [4, 0]) {
    const l = new Uint8Array(W * H * L), rim = (x: number, y: number, z: number): boolean => edge && (x === 0 || z === 0 || x === W - 1 || z === L - 1);
    for (let y = 0; y < H; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) { const c = w.get(x0 + x, y0 + y, z0 + z); l[at(x, y, z)] = rim(x, y, z) ? w.light(x0 + x, y0 + y, z0 + z) >> shift & 15 : shift ? (y === H - 1 && !STOPS[c] ? 15 : 0) : GLOW[c]; }
    for (let go = true; go;) {
      go = false;
      for (let y = H - 1; y >= 0; y--) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) {
        const s = STOPS[w.get(x0 + x, y0 + y, z0 + z)]; if (s === 15 || rim(x, y, z)) continue;
        let v = l[at(x, y, z)];
        for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]]) { const p = x + a, q = y + b, r = z + c; if (p < 0 || q < 0 || r < 0 || p >= W || q >= H || r >= L) continue; const n = l[at(p, q, r)]; v = Math.max(v, b === 1 && shift && n === 15 && !s ? 15 : n - 1 - s); }
        if (v > l[at(x, y, z)]) { l[at(x, y, z)] = v; go = true; }
      }
    }
    for (let y = 0; y < H; y++) for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) { const v = w.light(x0 + x, y0 + y, z0 + z) >> shift & 15; if (v !== l[at(x, y, z)]) return `${shift ? 'day' : 'lamp'} at ${x0 + x} ${y0 + y} ${z0 + z}: ${v}, should be ${l[at(x, y, z)]}`; }
  }
  return '';
}

test('light: a house is dark inside, a torch lights it, a door-sized hole lets the day in', () => {
  const w = flat(); lightFlatWorld(w); const h = new History(w), wall: Edit[] = [];
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) for (let y = 64; y < 69; y++) if (x === 0 || z === 0 || x === 6 || z === 6 || y === 68) wall.push({ x, y, z, from: 0, to: textToCell(y === 68 ? 'oak_stairs' : 'stone') });
  h.do(wall); assert.equal(w.light(3, 64, 3), 0); assert.equal(w.light(3, 70, 3), 0xF0);
  h.do([{ x: 3, y: 64, z: 3, from: 0, to: textToCell('torch') }]); assert.equal(w.light(3, 64, 3), 14); assert.equal(w.light(5, 64, 3), 12);
  h.do([{ x: 0, y: 64, z: 3, from: textToCell('stone'), to: 0 }]); assert.equal(w.light(1, 64, 3) >> 4, 13); assert.equal(w.light(-1, 64, 3) >> 4, 15);
  h.undo(); h.undo(); assert.equal(w.light(3, 64, 3), 0); h.undo(); assert.equal(w.light(3, 64, 3), 0xF0);
});
test('light: 400 random changes give the same light as working everything out again', () => {
  const w = flat(); for (let i = 0; i < 300; i++) put(w, i * 7 % 24, 58 + i * 5 % 14, i * 11 % 24, 'stone'); lightFlatWorld(w);
  const r = new Rng(4), kinds = ['air', 'air', 'stone', 'oak_leaves', 'torch', 'lava', 'water', 'oak_slab', 'glass'].map(textToCell);
  for (let k = 0; k < 40; k++) {
    const e: Edit[] = []; for (let i = 0; i < 10; i++) { const x = r.int(24), y = 58 + r.int(14), z = r.int(24); if (!e.some(q => q.x === x && q.y === y && q.z === z)) e.push({ x, y, z, from: w.get(x, y, z), to: r.pick(kinds) }); }
    w.apply(e); if (k % 8 === 7) assert.equal(wrong(w, -32, 32, -32, 32, 96, 32, false), '');
  }
});
test('light: columns joined in any order agree, across borders and in caves', () => {
  const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.closest('mine', m.sites.spawn().x, m.sites.spawn().z, 900)!, cx = v.x >> 4, cz = v.z >> 4;
  const cols: [number, number][] = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cols.push([cx + i, cz + j]);
  const w = new World(32000, MIN_Y, MAX_Y, true); let ms = 0;
  for (const [a, b] of [...cols].sort((p, q) => (p[0] * 7 + p[1] * 3) % 5 - (q[0] * 7 + q[1] * 3) % 5)) { const { cells } = m.column(a, b), t = performance.now(), l = lightColumn(cells); ms += performance.now() - t; w.addColumn(a, b, cells, l); const t2 = performance.now(); joinColumn(w, a, b); ms += performance.now() - t2; }
  console.log(`light: ${(ms / 9).toFixed(1)} ms per column`); assert.equal(wrong(w, cx * 16, MIN_Y, cz * 16, cx * 16 + 48, 160, cz * 16 + 48, false), '');
});
test('a column that was changed and left comes back as it was', () => {
  const w = new World(32000, MIN_Y, MAX_Y, true), cells = new Uint16Array(4096 * 6).fill(textToCell('stone'), 0, 4096 * 5); w.addColumn(0, 0, cells, lightColumn(cells));
  assert.equal(w.set(20, 0, 0, 1), false); w.apply([{ x: 3, y: 5, z: 3, from: w.get(3, 5, 3), to: 0 }]); w.dropColumn(0, 0); assert.equal(w.get(1, 1, 1), 0); assert.equal(w.inside(3, 5, 3), false);
  const kept = w.storedIn(0, 0); assert.equal(kept.length, 1); const again = new Uint16Array(4096 * 6).fill(textToCell('stone'), 0, 4096 * 5); again.set(kept[0][1], (kept[0][0] + 4) * 4096); w.addColumn(0, 0, again, lightColumn(again));
  assert.equal(w.get(3, 5, 3), 0); assert.equal(w.get(3, 6, 3), textToCell('stone')); assert.equal(w.stored.size, 0); assert.equal(w.changedCells([0, 0, 0])[3 | 3 << 4 | 5 << 8], 0);
});
