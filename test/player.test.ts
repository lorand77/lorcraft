import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Player, type Intent } from '../src/sim/player.ts';
import type { World } from '../src/world/world.ts';
import { flat, put } from './helpers.ts';

const still: Intent = { forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: 0 };
function run(p: Player, seconds: number, i: Partial<Intent> = {}, each?: () => void): void {
  for (let n = 0; n < seconds * 60; n++) { p.step({ ...still, ...i }); each?.(); }
}
const at = (w: World, x: number, y: number, z: number): Player => { const p = new Player(w); p.teleport(x, y, z); return p; };

test('falls onto the grass and stays exactly on it', () => {
  const p = at(flat(), 0.5, 70, 0.5); run(p, 2);
  assert.equal(p.onGround, true); assert.ok(Math.abs(p.y - 64) < 1e-6);
});
test('jumps a little over one block', () => {
  const p = at(flat(), 0.5, 64, 0.5); run(p, 0.1);
  let top = 0; run(p, 0.5, { jump: true }, () => { top = Math.max(top, p.y - 64); });
  assert.ok(top > 1.1 && top < 1.45, `jump height ${top}`);
});
test('walls stop you, slabs and stairs do not, fences cannot be jumped', () => {
  const w = flat();
  for (let x = -3; x <= 3; x++) put(w, x, 64, -3, 'stone');
  const p = at(w, 0.5, 64, 0.5); run(p, 2, { forward: 1 });
  assert.ok(Math.abs(p.z - -1.7) < 1e-3, `z ${p.z}`);
  const w2 = flat(); put(w2, 0, 64, -2, 'oak_slab'); put(w2, 0, 64, -3, 'oak_slab[part=double]'); put(w2, 0, 65, -4, 'oak_stairs[facing=north]'); put(w2, 0, 65, -5, 'stone');
  put(w2, 0, 64, -4, 'stone'); put(w2, 0, 64, -5, 'stone');
  const q = at(w2, 0.5, 64, 0.5); run(q, 1.25, { forward: 1 });
  assert.ok(Math.abs(q.y - 66) < 1e-3, `climbed to ${q.y}, z ${q.z}`);
  const w3 = flat(); for (let x = -9; x <= 9; x++) put(w3, x, 64, -3, 'oak_fence');
  const r = at(w3, 0.5, 64, 0.5); run(r, 3, { forward: 1, jump: true });
  assert.ok(r.z > -2.4, `z ${r.z}`);
});
test('sneaking does not fall off an edge', () => {
  const w = flat(); put(w, 0, 70, 0, 'stone');
  const p = at(w, 0.5, 71, 0.5); run(p, 0.2); run(p, 3, { forward: 1, down: true });
  assert.ok(Math.abs(p.y - 71) < 1e-6, `y ${p.y}`);
  run(p, 2, { forward: 1 }); assert.ok(p.y < 65);
});
test('flies, climbs ladders, swims up, and stays inside the world', () => {
  const w = flat(), p = at(w, 0.5, 64, 0.5);
  p.flying = true; run(p, 1, { jump: true }); assert.ok(p.y > 70);
  run(p, 5, { forward: 1, sprint: true }); assert.ok(p.z >= -32 + 0.29);
  for (let y = 64; y < 70; y++) { put(w, 5, y, 5, 'ladder[wall=north]'); put(w, 5, y, 4, 'stone'); }
  const l = at(w, 5.5, 64, 5.5); run(l, 1.5, { forward: 1 }); assert.ok(l.y > 67, `ladder ${l.y}`);
  for (let y = 58; y < 64; y++) for (let x = 9; x < 12; x++) for (let z = 9; z < 12; z++) put(w, x, y, z, 'water');
  const s = at(w, 10.5, 58, 10.5); run(s, 4, { jump: true }); assert.ok(s.y > 62.5, `swim ${s.y}`);
});
test('steps off a ladder that ends in a hole in the floor, backwards and sideways; forward does not climb over the wall behind it', () => {
  const w = flat(); for (let y = 64; y < 70; y++) { put(w, 5, y, 4, 'stone'); put(w, 5, y, 5, 'ladder[wall=north]'); } for (let x = 3; x < 8; x++) for (let z = 4; z < 9; z++) if (x !== 5 || z > 5) put(w, x, 69, z, 'stone');
  for (const y of [70, 71, 72]) put(w, 5, y, 4, 'stone');
  for (const i of [{ forward: -1 }, { side: 1 }, { side: -1 }]) { const p = at(w, 5.5, 64, 5.5); run(p, 3, { forward: 1 }); run(p, .4, i); run(p, .3); assert.ok(p.onGround && p.y === 70, `${JSON.stringify(i)} ${p.y}`); }
  put(w, 5, 72, 4, 'air'); put(w, 5, 70, 5, 'ladder[wall=north]'); const p = at(w, 5.5, 64, 5.5); run(p, 5, { forward: 1 }); assert.ok(p.z > 5, `${p.z}`);
});
test('never ends up inside a block when running around a rough place', () => {
  const w = flat(); let seed = 5; const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const kinds = ['stone', 'oak_slab', 'oak_slab[part=top]', 'oak_stairs[facing=east]', 'oak_fence', 'glass_pane', 'oak_door[facing=south]'];
  for (let n = 0; n < 500; n++) put(w, Math.floor(rnd() * 24) - 12, 64 + Math.floor(rnd() * 4), Math.floor(rnd() * 24) - 12, kinds[Math.floor(rnd() * kinds.length)]);
  const p = at(w, 0.5, 72, 0.5); let i: Partial<Intent> = {};
  const overlap = (): boolean => (p as unknown as { collect(...a: number[]): number[][] }).collect(p.x - .3, p.y, p.z - .3, p.x + .3, p.y + 1.8, p.z + .3)
    .some(s => p.x + .3 > s[0] + 1e-4 && p.x - .3 < s[3] - 1e-4 && p.y + 1.8 > s[1] + 1e-4 && p.y < s[4] - 1e-4 && p.z + .3 > s[2] + 1e-4 && p.z - .3 < s[5] - 1e-4);
  for (let n = 0; n < 200; n++) {
    i = { forward: Math.floor(rnd() * 3) - 1, side: Math.floor(rnd() * 3) - 1, jump: rnd() < .5, sprint: rnd() < .5, down: rnd() < .2, yaw: rnd() * 6.3 };
    run(p, 0.4, i, () => assert.ok(!overlap(), `stuck at ${p.x} ${p.y} ${p.z}`));
  }
});
test('phones: jumps up one block by itself, not two, and not without being asked', () => {
  const row = (high: number): World => { const w = flat(); for (let x = -3; x <= 3; x++) for (let z = -3; z > -9; z--) for (let y = 0; y < high; y++) put(w, x, 64 + y, z, 'stone'); return w; };
  const p = at(row(1), 0.5, 64, 0.5); run(p, 1.5, { forward: 1, hop: true }); assert.ok(p.y > 64.99 && p.z < -2.5, `y ${p.y}, z ${p.z}`);
  const q = at(row(1), 0.5, 64, 0.5); run(q, 1.5, { forward: 1 }); assert.ok(q.y < 64.01);
  let top = 0; const r = at(row(2), 0.5, 64, 0.5); run(r, 1.5, { forward: 1, hop: true }, () => { top = Math.max(top, r.y); }); assert.ok(top < 64.01, `hopped to ${top}`);
});
