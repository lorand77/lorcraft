// Sand on people, running water that takes things along, hay under a fall, and animals that push each other.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANIMALS } from '../src/sim/animals.ts';
import { current } from '../src/sim/current.ts';
import { Player } from '../src/sim/player.ts';
import { AIR, defOf, textToCell } from '../src/world/blocks.ts';
import { raycast } from '../src/world/raycast.ts';
import { arena } from './arena.ts';
import { flat, put as set } from './helpers.ts';

type A = ReturnType<typeof arena>; type Put = [x: number, y: number, z: number, block: string];
const put = (a: A, ...l: Put[]): void => { assert.equal(a.life['commit'](0, 0, l.flatMap(([x, y, z, t]) => [a.X + x, a.Y + y, a.Z + z, a.world.get(a.X + x, a.Y + y, a.Z + z), textToCell(t)])), null); };
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: string): Put[] => { const l: Put[] = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) l.push([x, y, z, t]); return l; };
const stand = (a: A, x: number, y: number, z: number, flags = 0): void => { a.at.set(1, [a.X + x + .5, a.Y + y, a.Z + z + .5, 0, 0, flags]); };

test('sand falls onto people and smothers them until their head is out', () => {
  const a = arena(); stand(a, 6, 0, 6); put(a, ...box(6, 6, 4, 5, 6, 6, 'sand')); a.run(1.5); assert.deepEqual([0, 1, 2].map(u => defOf(a.world.get(a.X + 6, a.Y + u, a.Z + 6)).name), ['sand', 'sand', 'air']);
  const hp = a.ann.me.hp; a.run(3); assert.ok(a.ann.me.hp <= hp - 5 && a.ann.me.hp >= hp - 7, `one half heart every half second: ${hp} ${a.ann.me.hp}`);
  assert.ok(a.got.some(q => q.to === 0 && q.m.t === 'sand' && q.m.l.length === 2)); stand(a, 8, 0, 6); const out = a.ann.me.hp; a.run(1); assert.ok(a.ann.me.hp >= out);
  stand(a, 6, 0, 6); a.run(12); assert.equal(a.ann.me.dead, 'was smothered by sand');
  const b = arena(); stand(b, 6, 0, 6); put(b, [6, 4, 6, 'gravel']); b.run(4); assert.equal(b.ann.me.hp, 20, 'one block only comes to the hips');
});
test('buried, you dig the block your head is in, and can walk out', () => {
  const w = flat(); for (const y of [64, 65]) set(w, 3, y, 3, 'sand'); const h = raycast(w, 3.5, 65.62, 3.5, 0, 0, -1, 5)!; assert.deepEqual([h.x, h.y, h.z, h.nx, h.ny, h.nz, h.dist], [3, 65, 3, 0, 0, 1, 0]);
  const p = new Player(w); p.teleport(3.5, 64, 3.5); for (let i = 0; i < 40; i++) p.step({ forward: 1, side: 0, jump: false, down: false, sprint: false, yaw: 0 }); assert.ok(p.z < 2.6 && Math.abs(p.y - 64) < .01, `${p.z} ${p.y}`);
});
test('running water takes things and animals along, still water does not', () => {
  const a = arena(); put(a, ...box(4, 14, 0, 1, 4, 6, 'stone')); put(a, ...box(5, 13, 0, 1, 5, 5, 'air')); put(a, [5, 0, 5, 'water']); a.run(4);
  assert.deepEqual(current(a.world, a.X + 7, a.Y, a.Z + 5), [1, 0]); a.life.drop(a.X + 6.5, a.Y + .6, a.Z + 5.5, ['apple', 1], 0, 999); a.life.drop(a.X + 5.5, a.Y + .6, a.Z + 5.5, ['stick', 1], 0, 999);
  const hen = a.life.animals.add(2, a.X + 6.5, a.Y + .5, a.Z + 5.5); a.run(9, () => { hen.wait = 99; hen.walking = false; });
  const at = (n: string): number => [...a.life.ground.values()].find(q => q.s[0] === n)!.x - a.X; assert.ok(at('apple') > 11.5 && at('apple') < 14, `${at('apple')}`); assert.equal(at('stick'), 5.5, 'a spring stands still'); assert.ok(hen.x - a.X > 11, `${hen.x - a.X}`);
  assert.ok(a.got.filter(q => q.to === 1 && q.m.t === 'things' && q.m.l.some(l => l[4] === 'apple')).length > 10, 'and everybody sees it');
});
test('things go down with a waterfall', () => {
  const a = arena(); put(a, ...box(4, 6, 0, 6, 4, 6, 'stone')); put(a, ...box(8, 8, 0, 6, 4, 6, 'stone'), ...box(7, 7, 0, 6, 4, 4, 'stone'), ...box(7, 7, 0, 6, 6, 6, 'stone')); put(a, [5, 6, 5, 'water'], [6, 6, 5, 'air']); a.run(6);
  a.life.drop(a.X + 6.5, a.Y + 6.6, a.Z + 5.5, ['apple', 1], 0, 999); a.run(6); const t = [...a.life.ground.values()][0]; assert.ok(t.y < a.Y + 1 && Math.floor(t.x) === a.X + 7, `${t.x - a.X} ${t.y - a.Y}`);
});
test('hay softens a fall', () => {
  const a = arena(); put(a, [6, 0, 6, 'hay_bale']); stand(a, 6, 1, 6); a.say(a.ann, { t: 'fall', h: 13 }); assert.equal(a.ann.me.hp, 18); stand(a, 8, 0, 6); a.say(a.ann, { t: 'fall', h: 13 }); assert.equal(a.ann.me.hp, 8);
  const c = a.life.animals.add(1, a.X + 6.5, a.Y + 9, a.Z + 6.5), d = a.life.animals.add(1, a.X + 12.5, a.Y + 8, a.Z + 6.5); c.wait = d.wait = 99; a.run(4); assert.ok(c.hp >= ANIMALS[1].hp - 1 && d.hp < c.hp, `${c.hp} ${d.hp}`);
});
test('animals push each other apart and make way for you, never through a fence', () => {
  const a = arena(), l = [0, 1, 2].map(() => a.life.animals.add(0, a.X + 6.5, a.Y, a.Z + 6.5)), quiet = (): void => { for (const q of l) { q.wait = 99; q.walking = false; } }; quiet(); a.run(4, quiet);
  for (const p of l) for (const q of l) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > ANIMALS[0].half * 2 - .12);
  const c = l[0], x = c.x - .3, z = c.z; a.at.set(1, [x, a.Y, z, 0, 0, 0]); a.run(1.5, quiet); assert.ok(Math.hypot(c.x - x, c.z - z) > ANIMALS[0].half + .3 - .12, 'it goes out of your way');
  const b = arena(), f: Put[] = box(5, 8, 0, 0, 5, 8, 'oak_fence').filter(p => p[0] === 5 || p[0] === 8 || p[2] === 5 || p[2] === 8); put(b, ...f); const herd = Array.from({ length: 6 }, () => b.life.animals.add(0, b.X + 7, b.Y, b.Z + 7));
  b.run(60, () => { b.at.set(1, [b.X + 6 + Math.random() * 2, b.Y, b.Z + 6 + Math.random() * 2, 0, 0, 0]); }); assert.ok(herd.every(q => q.x > b.X + 5 && q.x < b.X + 9 && q.z > b.Z + 5 && q.z < b.Z + 9 && q.y < b.Y + 1), 'six cows in a pen for one');
});
test('a crowd pushes nobody over an edge, but you can', () => {
  const a = arena(); put(a, ...box(4, 7, 0, 5, 4, 7, 'stone')); const l = Array.from({ length: 8 }, () => a.life.animals.add(1, a.X + 6, a.Y + 6, a.Z + 6)); a.at.set(1, [a.X - 9, a.Y, a.Z, 0, 0, 0]); a.run(40); assert.ok(l.every(q => q.y > a.Y + 5.9), 'eight sheep on a rock');
  const c = l[0]; a.life.animals.all.clear(); a.life.animals.all.set(c.id, c); c.x = a.X + 7.5; c.z = a.Z + 6; a.run(4, () => { c.wait = 99; c.walking = false; a.at.set(1, [c.x - .3, a.Y + 6, c.z, 0, 0, 0]); }); assert.ok(c.y < a.Y + 1, `${c.y - a.Y}`);
});
test('an animal that stands in you pushes you a little', () => {
  const w = flat(), p = new Player(w); p.teleport(.5, 64, .5); p.shoveX = 1; for (let i = 0; i < 60; i++) p.step({ forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: 0 }); assert.ok(p.x > 1.2 && p.x < 1.7, `${p.x}`); assert.equal(w.get(0, 65, 0), AIR);
});
