// Sand and gravel fall, and leaves go when their tree is cut.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawTree, growEdits, LEAF, LOG, WOODS } from '../src/gen/trees.ts';
import { Rng } from '../src/gen/noise.ts';
import { fallen, Falling, type Fall } from '../src/sim/falling.ts';
import { AIR, cellToText, defOf, idOf, prop, validCell } from '../src/world/blocks.ts';
import { placeEdits } from '../src/world/placement.ts';
import type { World } from '../src/world/world.ts';
import { blockId, flat, put, textToCell } from './helpers.ts';

const Y = 64;
const change = (w: World, f: Falling, x: number, y: number, z: number, text: string): void => { const from = w.get(x, y, z); put(w, x, y, z, text); f.wake(x, y, z, from, 0); };
const step = (w: World, f: Falling): Fall => { const l = f.step(.1); w.apply(l.edits); for (const e of l.edits) f.wake(e.x, e.y, e.z, e.from, 0); return l; };
/** Until all lies still. How many steps that took, and what broke. */
const settle = (w: World, f: Falling): { n: number; broke: Fall['broke'] } => { let n = 0; const broke: Fall['broke'] = []; while (f.busy) { broke.push(...step(w, f).broke); assert.ok(++n < 200); } return { n, broke }; };
const is = (w: World, x: number, y: number, z: number): string => defOf(w.get(x, y, z)).name;

test('a heap of sand falls together, faster and faster, with what stands on it; nothing is lost', () => {
  const w = flat(), f = new Falling(w); put(w, 3, Y + 5, 3, 'stone'); for (const u of [6, 7, 8]) put(w, 3, Y + u, 3, u === 7 ? 'gravel' : 'sand'); put(w, 3, Y + 9, 3, 'torch'); put(w, 4, Y + 7, 3, 'torch[wall=west]');
  assert.equal(f.busy, false); change(w, f, 3, Y + 5, 3, 'air'); const l = step(w, f); assert.equal(l.edits.filter(e => defOf(e.from).kind === 'torch').length, 2, 'the torches come off');
  assert.deepEqual(l.began.map(g => [g.y - Y, defOf(g.cell).name]), [[6, 'sand'], [7, 'gravel'], [8, 'sand']]); assert.deepEqual([6, 7, 8].map(u => is(w, 3, Y + u, 3)), ['air', 'air', 'air']);
  const { n, broke } = settle(w, f); assert.ok(n >= 8 && n <= 12, `six blocks take a little less than a second: ${n}`); assert.equal(broke.length, 0); assert.deepEqual([0, 1, 2, 3].map(u => is(w, 3, Y + u, 3)), ['sand', 'gravel', 'sand', 'air']);
});
test('sand breaks plants, sinks in water, and breaks on torches, slabs and carpets', () => {
  const w = flat(), f = new Falling(w); put(w, 0, Y, 0, 'red_flower'); change(w, f, 0, Y + 2, 0, 'sand'); settle(w, f); assert.equal(is(w, 0, Y, 0), 'sand');
  put(w, 2, Y, 0, 'water'); change(w, f, 2, Y + 1, 0, 'gravel'); settle(w, f); assert.equal(is(w, 2, Y, 0), 'gravel');
  for (const [x, t] of [[4, 'torch'], [6, 'oak_slab'], [7, 'red_carpet'], [9, 'chest']] as const) { put(w, x, Y, 0, t); change(w, f, x, Y + 3, 0, 'sand'); const { broke } = settle(w, f); assert.deepEqual(broke.map(b => [b[0], b[1], defOf(b[3]).name]), [[x, Y, 'sand']], t); assert.equal(is(w, x, Y, 0), t); assert.equal(w.get(x, Y + 1, 0), AIR); }
  put(w, 12, Y, 0, 'torch'); change(w, f, 12, Y + 1, 0, 'sand'); settle(w, f); assert.equal(is(w, 12, Y + 1, 0), 'sand', 'put on a torch it stays there');
  put(w, 14, Y, 0, 'oak_fence'); change(w, f, 14, Y + 4, 0, 'sand'); settle(w, f); assert.equal(is(w, 14, Y + 1, 0), 'sand', 'on a fence it lies');
});
test('sand in the air: something in its way, a deep fall, and a restart', () => {
  const w = flat(), f = new Falling(w); change(w, f, 0, Y + 9, 0, 'sand'); for (let k = 0; k < 6; k++) step(w, f); const g = [...f.air.values()][0], at = Math.floor(g.y - fallen(g.t)); put(w, 0, at, 0, 'stone'); settle(w, f); assert.equal(is(w, 0, at + 1, 0), 'sand', 'on top of what somebody built there');
  put(w, 10, Y + 6, 0, 'sand'); assert.equal(f.busy, false, 'nobody touched it'); change(w, f, 10, Y + 5, 0, 'dirt'); change(w, f, 10, Y + 5, 0, 'air'); for (let k = 0; k < 4; k++) step(w, f); assert.equal(f.air.size, 1);
  const h = new Falling(w); h.load(JSON.parse(JSON.stringify(f.list())), 0); settle(w, h); assert.equal(is(w, 10, Y, 0), 'sand', 'also after a restart');
  const many = new Falling(w); for (let u = 2; u < 14; u++) { put(w, 20, Y + u * 2, 0, 'sand'); many.wake(20, Y + u * 2, 0, AIR, 0); } settle(w, many); assert.deepEqual(Array.from({ length: 13 }, (_, u) => is(w, 20, Y + u, 0)), [...Array(12).fill('sand'), 'air'], 'twelve, one above the other with gaps: twelve lie there');
  assert.ok(Math.abs(fallen(2.5) - 50) < 1e-9 && fallen(3) - fallen(2.9) < 4.01);
});
test('a log holds every leaf of the trees we grow, and when the last log goes they all go', () => {
  for (const w of WOODS) for (let s = 1; s < 60; s++) {
    const logs: number[][] = [], leaves: number[][] = []; drawTree(w, 0.3, new Rng(s * 7919), s * 7919, 0, 0, 0, (...p) => leaves.push(p), (...p) => logs.push(p));
    const held = new Set(logs.map(String)); let edge = logs; const all = new Set(leaves.map(String));
    for (let n = 0; n < 4; n++) { const next: number[][] = []; for (const [x, y, z] of edge) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const k = `${x + a},${y + b},${z + c}`; if (all.has(k) && !held.has(k)) { held.add(k); next.push([x + a, y + b, z + c]); } } edge = next; }
    assert.ok(leaves.every(l => held.has(String(l))), `${w} ${s}`);
  }
  for (const wood of WOODS) for (const s of [1, 2, 3, 4, 5, 6]) {
    const w = flat(), f = new Falling(w); put(w, 0, Y - 1, 0, 'grass'); const tree = growEdits(w, 0, Y, 0, wood, s * 31)!; w.apply(tree); put(w, 1, Y, 1, `${wood}_leaves[placed=yes]`); put(w, -6, Y, 0, wood === 'oak' ? 'birch_leaves' : 'oak_leaves');
    const logs = tree.filter(e => e.to === LOG[wood]).sort((a, b) => a.y - b.y), count = (): number => tree.filter(e => e.to === LEAF[wood] && w.get(e.x, e.y, e.z) === e.to).length, n = count();
    change(w, f, logs[0].x, logs[0].y, logs[0].z, 'air'); assert.ok(count() > n * .9 || logs.length < 3); for (const e of logs.slice(1)) change(w, f, e.x, e.y, e.z, 'air');
    assert.equal(count(), n, 'not at once'); assert.equal(f.rot(.5).length, 0); const some = f.rot(6); w.apply(some); assert.ok(some.length > 0 && some.length < n); w.apply(f.rot(11)); assert.equal(count(), 0, `${wood} ${s}`);
    assert.equal(is(w, 1, Y, 1), `${wood}_leaves`, 'what somebody put there stays'); assert.notEqual(w.get(-6, Y, 0), AIR); assert.equal(f.busy, false);
  }
});
test('a tree beside it keeps its leaves, and leaves put down by hand are marked', () => {
  const w = flat(), f = new Falling(w); for (let u = 0; u < 4; u++) { put(w, 0, Y + u, 0, 'oak_log'); put(w, 6, Y + u, 0, 'oak_log'); } for (let x = -3; x <= 9; x++) if (x !== 0 && x !== 6) put(w, x, Y + 3, 0, 'oak_leaves'); put(w, -2, Y + 2, 0, 'lantern[hang=ceiling]');
  for (let u = 0; u < 4; u++) change(w, f, 0, Y + u, 0, 'air'); const l = f.rot(99); assert.ok(l.some(e => defOf(e.from).kind === 'lantern')); w.apply(l); assert.deepEqual([-3, -2, -1, 1, 2, 3, 5, 9].map(x => w.get(x, Y + 3, 0) !== AIR), [false, false, false, false, true, true, true, true]);
  const e = placeEdits(w, { x: 3, y: Y - 1, z: 8, cell: w.get(3, Y - 1, 8), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, blockId('birch_leaves'), 0, { x: 9, y: 90, z: 9, half: .3, tall: 1.8 })[0].to;
  assert.equal(prop(e, 'placed'), 1); assert.equal(idOf(e), blockId('birch_leaves')); assert.ok(validCell(e) && !validCell(e + (1 << 11))); assert.equal(cellToText(e), 'birch_leaves[placed=yes]'); assert.equal(textToCell(cellToText(e)), e); assert.equal(cellToText(blockId('birch_leaves')), 'birch_leaves');
});
