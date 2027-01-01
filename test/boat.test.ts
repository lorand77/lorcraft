// Boats: floating, rowing, two in one, getting out, a few blows, keeping it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Boats } from '../server/boats.ts';
import { BOAT, driftBoat, roomFor, ROW, seatOf, waterline } from '../src/sim/boat.ts';
import { crafted } from '../src/sim/craft.ts';
import { DT, Player, type Intent } from '../src/sim/player.ts';
import { AIR, blockId, withProp } from '../src/world/blocks.ts';
import { World } from '../src/world/world.ts';
import { arena, hold } from './arena.ts';

const WATER = blockId('water'), STONE = blockId('stone'), LINE = 9 + 14 / 16;
/** A lake four deep with banks one higher than the water's top block. */
function lake(r = 40): World { const w = new World(64, 0, 48); for (let x = -r - 2; x < r + 2; x++) for (let z = -r - 2; z < r + 2; z++) for (let y = 1; y < 10; y++) { const in1 = Math.abs(x) < r && Math.abs(z) < r; w.set(x, y, z, in1 && y > 5 ? WATER : STONE); } return w; }
const keys = (o: Partial<Intent> = {}): Intent => ({ forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: 0, ...o });
const crew = (w: World, x = .5, y = LINE - BOAT.deep, z = .5): Player => { const p = new Player(w); p.teleport(x, y, z); p.mount = { half: BOAT.half, tall: BOAT.manned, step: .1, speed: ROW, eye: BOAT.eye, boat: true }; return p; };

test('it floats, glides to its speed and out again, and stops at the bank', () => {
  const w = lake(), p = crew(w), run = (s: number, i: Intent): void => { for (let k = 0; k < s * 60; k++) p.step(i); }; run(2, keys()); assert.ok(p.afloat && !p.inWater && !p.eyesInWater); assert.ok(Math.abs(p.y - LINE + BOAT.deep) < .02, `${p.y}`);
  run(1, keys({ forward: 1 })); const slow = -p.vz; run(3, keys({ forward: 1 })); const fast = -p.vz; assert.ok(slow > 3 && slow < 7 && fast > 7.5 && fast <= ROW + .01, `${slow} ${fast}`); const z = p.z; run(3, keys()); assert.ok(z - p.z > 4 && z - p.z < 9, `glides ${z - p.z}`); assert.ok(Math.abs(p.vz) < .5);
  run(9, keys({ forward: 1 })); assert.ok(Math.abs(p.z + 39 - BOAT.half) < .01, `${p.z}`); assert.ok(p.afloat); assert.ok(Math.abs(p.y - LINE + BOAT.deep) < .05);
  const q = crew(w, .5, 20); for (let k = 0; k < 300; k++) q.step(keys()); assert.ok(Math.abs(q.y - LINE + BOAT.deep) < .05, 'from a height into the water'); w.set(0, 10, -2, blockId('water_lily')); const s = crew(w); for (let k = 0; k < 120; k++) s.step(keys({ forward: 1 })); assert.ok(s.z < -4, 'lilies do not stop it');
  const d = crew(w, 41, 10.001, 0); for (let k = 0; k < 60; k++) d.step(keys({ forward: 1 })); assert.ok(d.z < 0 && d.z > -1, `slow on land: ${d.z}`); assert.equal(DT, 1 / 60);
});
test('an empty one floats up, runs along with a current, and falls', () => {
  const w = lake(), b = { x: .5, y: 7, z: .5, vy: 0 }; for (let k = 0; k < 40; k++) driftBoat(w, b, .1); assert.ok(Math.abs(b.y - LINE + BOAT.deep) < .01); assert.equal(driftBoat(w, b, .1), false, 'then it rests'); b.y = 25; for (let k = 0; k < 40; k++) driftBoat(w, b, .1); assert.ok(Math.abs(b.y - LINE + BOAT.deep) < .01);
  const l = { x: 41, y: 14, z: 0, vy: 0 }; for (let k = 0; k < 40; k++) driftBoat(w, l, .1); assert.ok(l.y >= 10 && l.y < 10.1, `on land ${l.y}`); assert.equal(waterline(w, 41, 10, 0), null); assert.ok(!roomFor(w, 39.8, 9.6, 0)); assert.equal(waterline({ get: () => withProp(WATER, 'level', 8) }, 0, 5, 0), null, 'falling water carries nothing');
  const r = new World(32, 0, 32); for (let x = -9; x < 9; x++) for (let z = -3; z < 4; z++) { r.set(x, 4, z, STONE); r.set(x, 5, z, Math.abs(z) > 1 ? STONE : x < 0 ? WATER : withProp(WATER, 'level', Math.min(7, x + 1))); } const c = { x: 1.5, y: 5.2, z: .5, vy: 0 }; for (let k = 0; k < 20; k++) driftBoat(r, c, .1); assert.ok(c.x > 2.5, `${c.x}`);
});
test('from planks onto the water, two in it, out again, and a few blows', () => {
  const P: [string, number] = ['oak_planks', 1]; assert.deepEqual(crafted([P, null, P, P, P, P, null, null, null]), ['boat', 1]);
  const a = arena(), { X, Y, Z, ann, bob, life, world } = a, e: number[] = []; for (let x = 1; x < 20; x++) for (let z = -8; z < 8; z++) { e.push(X + x, Y - 2, Z + z, AIR, STONE, X + x, Y - 1, Z + z, STONE, WATER); } assert.equal(world.change(e, 0), null);
  const put = (x: number, y = Y - 1): void => { a.say(ann, { t: 'boat', n: a.next(), x: X + x, y, z: Z, slot: 0, yaw: 0 }); }; hold(ann, ['boat', 1]); put(15); assert.equal(life.boats.all.size, 0, 'too far'); put(3); assert.equal(life.boats.all.size, 1); assert.equal(ann.bag.s[0], null); hold(ann, ['boat', 1]); put(3); assert.equal(life.boats.all.size, 1, 'not two in one place');
  const b = [...life.boats.all.values()][0]; a.run(.3); assert.ok(a.got.some(q => q.to === 2 && q.m.t === 'boats')); assert.ok(Math.abs(b.y - (Y - 1 + 14 / 16 - BOAT.deep)) < .01);
  a.say(ann, { t: 'board', id: b.id }); a.say(bob, { t: 'board', id: b.id }); assert.deepEqual(b.riders, [1, 2]); a.say(bob, { t: 'row', yaw: 2 }); assert.equal(b.yaw, 0, 'only who sits in front steers'); a.say(ann, { t: 'row', yaw: Math.PI / 2 }); assert.equal(b.yaw, Math.PI / 2); assert.ok(life.boats.pace(1)! > ROW);
  world.change([X + 8, Y, Z, AIR, blockId('water_lily')], 0); const sit = (x: number): void => { a.at.set(1, [X + x, b.y, Z + .5, 0, 0, 0]); const p = seatOf(X + x, b.y, Z + .5, b.yaw, 1, true); a.at.set(2, [...p, 0, 0, 0]); }; for (let x = 4; x < 12; x++) { sit(x); a.run(.1); } assert.ok(Math.abs(b.x - X - 11) < .01); assert.equal(world.get(X + 8, Y, Z), AIR, 'the lily gives way'); assert.ok([...life.ground.values()].some(q => q.s[0] === 'water_lily'));
  a.say(ann, { t: 'board', id: 0 }); assert.deepEqual(b.riders, [2], 'whoever sat behind steers now'); a.at.set(2, [X - 20, Y, Z, 0, 0, 0]); a.run(.2); assert.deepEqual(b.riders, [], 'teleported away: the boat stays'); assert.ok(Math.abs(b.x - X - 11) < .1);
  a.say(ann, { t: 'board', id: b.id }); ann.me.dead = 'x'; a.run(.1); assert.deepEqual(b.riders, []); ann.me.dead = null; a.say(ann, { t: 'board', id: b.id }); a.say(ann, { t: 'ride', id: 99 }); assert.deepEqual(b.riders, [], 'one seat at a time');
  const again = new Boats(life); again.load(life.boats.list()); assert.equal(again.all.size, 1); life.write(); assert.equal(JSON.parse(a.store.meta('boats')!).length, 1); hold(ann); for (let k = 0; k < 4 && life.boats.all.size; k++) a.say(ann, { t: 'hit', what: 'boat', id: b.id, home: 0, slot: 0 }); assert.equal(life.boats.all.size, 0); assert.ok([...life.ground.values()].some(q => q.s[0] === 'boat'));
});
