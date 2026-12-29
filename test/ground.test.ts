// What happens when the ground goes, or something comes in its place: animals, villagers, things, doors.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { villagersOf } from '../src/gen/village.ts';
import { ANIMALS } from '../src/sim/animals.ts';
import { standsAt } from '../src/sim/ground.ts';
import { textToCell, AIR, defOf } from '../src/world/blocks.ts';
import { breakEdits } from '../src/world/placement.ts';
import { arena } from './arena.ts';

type A = ReturnType<typeof arena>; type Put = [x: number, y: number, z: number, block: string];
const put = (a: A, ...l: Put[]): void => { assert.equal(a.life['commit'](0, 0, l.flatMap(([x, y, z, t]) => [a.X + x, a.Y + y, a.Z + z, a.world.get(a.X + x, a.Y + y, a.Z + z), textToCell(t)])), null); };
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: string): Put[] => { const l: Put[] = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) l.push([x, y, z, t]); return l; };
/** An animal that stays where it is, far from the players. */
const animal = (a: A, kind: number, x: number, y: number, z: number): ReturnType<A['life']['animals']['add']> => { const q = a.life.animals.add(kind, a.X + x + .5, a.Y + y, a.Z + z + .5); q.wait = 999; return q; };
const there = (a: A, q: { id: number }): boolean => a.life.animals.all.has(q.id);

test('animals swim up, burn in lava, and hurt themselves when they fall', () => {
  const a = arena(); put(a, ...box(4, 8, 0, 4, 4, 8, 'stone')); put(a, ...box(5, 7, 0, 3, 5, 7, 'water'));
  const cow = animal(a, 0, 6, 0, 6); a.run(6); assert.ok(cow.y > a.Y + 3 && cow.y < a.Y + 4, `at the top of the water: ${cow.y - a.Y}`); assert.equal(cow.hp, ANIMALS[0].hp);
  put(a, ...box(14, 18, 0, 2, 4, 8, 'stone')); put(a, ...box(15, 17, 1, 2, 5, 7, 'air'), ...box(15, 17, 0, 0, 5, 7, 'lava')); const hot = animal(a, 0, 16, 0, 6); a.run(3); assert.ok(!there(a, hot), 'burned: the walls are too high to flee'); assert.equal([...a.life.ground.values()].length, 0, 'nothing is left');
  const low = animal(a, 1, -5, 3, 5), high = animal(a, 1, -8, 8, 5), dead = animal(a, 1, -11, 40, 5), hen = animal(a, 2, -14, 40, 5); a.run(8);
  assert.equal(low.hp, ANIMALS[1].hp, 'three blocks are nothing'); assert.ok(high.hp < ANIMALS[1].hp && there(a, high)); assert.ok(!there(a, dead)); assert.ok([...a.life.ground.values()].some(t => t.s[0] === 'mutton'), 'its meat lies there'); assert.equal(hen.hp, ANIMALS[2].hp, 'chickens flutter');
  put(a, ...box(-14, -10, 0, 0, 14, 18, 'stone')); put(a, ...box(-13, -11, 0, 0, 15, 17, 'water')); const wet = animal(a, 0, -12, 30, 16); a.run(6); assert.equal(wet.hp, ANIMALS[0].hp, 'water is soft');
});
test('no animal gets out of a fence', () => {
  for (const kind of [0, 1, 2]) {
    const a = arena(), l: Put[] = []; for (const p of box(5, 10, 0, 0, 5, 10, 'oak_fence')) if (p[0] === 5 || p[0] === 10 || p[2] === 5 || p[2] === 10) l.push(p); put(a, ...l); a.at.set(1, [a.X - 20, a.Y, a.Z - 20, 0, 0, 0]);
    const all = [0, 1, 2, 3].map(k => a.life.animals.add(kind, a.X + 6.5 + k, a.Y, a.Z + 7.5)), near = [{ id: 1, x: a.X - 20, y: a.Y, z: a.Z - 20, ok: true, sneaks: false }];
    for (let k = 0; k < 3000; k++) { a.life.animals.tick(.1, near); if (k % 100 === 0) for (const q of all) a.life.animals.hit(q, q.x + Math.random() - .5, q.z + Math.random() - .5, 0); }
    assert.ok(all.every(q => q.x > a.X + 5 && q.x < a.X + 11 && q.z > a.Z + 5 && q.z < a.Z + 11 && q.y < a.Y + 1), ANIMALS[kind].name);
  }
});
test('what lies around comes out when somebody builds over it, and burns in lava', async () => {
  const a = arena(), at = (n: string): number | undefined => { const t = [...a.life.ground.values()].find(q => q.s[0] === n); return t && t.y - a.Y; };
  a.life.drop(a.X + 12.5, a.Y + .3, a.Z + 12.5, ['apple', 1], 0, 999); a.life.drop(a.X + 22.5, a.Y + .3, a.Z + 12.5, ['stick', 1], 0, 999); a.run(1); assert.deepEqual([at('apple'), at('stick')], [0, 0]);
  put(a, [12, 0, 12, 'stone'], [22, 0, 12, 'lava']); a.run(1.2); assert.deepEqual([at('apple'), at('stick')], [1, undefined]);
  put(a, [12, 0, 12, 'air']); a.run(1.2); assert.equal(at('apple'), 0);
});
test('doors and cactus come down with the block they stand on', () => {
  const a = arena(), broken = (x: number, y: number, z: number): number[] => breakEdits(a.world, { x: a.X + x, y: a.Y + y, z: a.Z + z, cell: a.world.get(a.X + x, a.Y + y, a.Z + z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }).map(e => e.y - a.Y).sort();
  put(a, [2, 0, 2, 'stone'], [2, 1, 2, 'oak_door[part=lower]'], [2, 2, 2, 'oak_door[part=upper]'], [4, 0, 2, 'sand'], [4, 1, 2, 'cactus'], [4, 2, 2, 'cactus']);
  assert.deepEqual(broken(2, 0, 2), [0, 1, 2]); assert.deepEqual(broken(2, 1, 2), [1, 2]); assert.deepEqual(broken(2, 2, 2), [1, 2]); assert.deepEqual(broken(4, 0, 2), [0, 1, 2]); assert.deepEqual(broken(4, 1, 2), [1, 2]);
  put(a, [6, 3, 2, 'stone'], [6, 4, 2, 'sand'], [6, 5, 2, 'cactus']); put(a, [6, 3, 2, 'air']); a.run(2); assert.equal(defOf(a.world.get(a.X + 6, a.Y, a.Z + 2)).name, 'sand'); assert.equal(a.world.get(a.X + 6, a.Y + 5, a.Z + 2), AIR, 'the sand went, so did the cactus'); assert.ok([...a.life.ground.values()].some(t => t.s[0] === 'cactus'));
});
test('a villager goes down with the ground, and up again when it is filled', () => {
  const a = arena({ village: true }), v = villagersOf(a.world.maker.sites.spawn(), a.world.maker.buildings).find(q => !q.sitting)!, x = Math.floor(v.x), z = Math.floor(v.z), g = Math.floor(v.y) - 1, was: number[] = [], stands = (): number => standsAt(a.world, v.x, v.base, v.z) - v.base;
  assert.equal(stands(), 0); for (let u = 0; u < 3; u++) was.push(a.world.get(x, g - u, z)); assert.equal(a.life['commit'](0, 0, was.flatMap((c, u) => [x, g - u, z, c, AIR])), null); assert.equal(stands(), -3);
  assert.equal(a.life['commit'](0, 0, was.flatMap((c, u) => [x, g - u, z, AIR, c])), null); assert.equal(stands(), 0);
  for (const q of villagersOf(a.world.maker.sites.spawn(), a.world.maker.buildings)) assert.ok(q.base - standsAt(a.world, q.x, q.base, q.z) < .6, `${q.name} stands on the ground`);
});
