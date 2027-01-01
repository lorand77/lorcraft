// Villagers in a fire, and lava that lights wood. Without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nameOf } from '../server/folk.ts';
import { villagersOf, type Villager } from '../src/gen/village.ts';
import { sits } from '../src/sim/ground.ts';
import { AIR, blockId, idOf, textToCell } from '../src/world/blocks.ts';
import { FLAME } from '../src/world/burns.ts';
import { arena, hold } from './arena.ts';

const STONE = blockId('stone'), LAVA = blockId('lava'), PLANKS = blockId('oak_planks');
type Arena = ReturnType<typeof arena>;
/** The first village, with Ann ten steps from its middle, and its people as the server knows them. */
function village(world = 'fightland'): Arena & { folk: Villager[]; put: (...l: [number, number, number, number][]) => void } {
  const a = arena({ village: true, world, designs: ['long-house', 'square-house', 'churchwithbell', 'well', 'smith', 'farmer', 'hunter', 'builder', 'wheatfarm', 'carrotfarm', 'potatofarm'] }), s = a.world.maker.sites.spawn(), g = a.world.maker.ground(s.x, s.z) + 1; a.at.set(1, [s.x + 10.5, g, s.z + 10.5, 0, 0, 0]); a.at.set(2, [s.x + 11.5, g, s.z + 10.5, 0, 0, 0]); a.life.animals.all.clear();
  const put = (...l: [number, number, number, number][]): void => { assert.equal(a.life.commit(0, 0, l.flatMap(([x, y, z, c]) => [x, y, z, a.world.get(x, y, z), c]), false), null); }; return { ...a, folk: a.life.fight.folkAt([[s.x, g, s.z]]), put };
}
const cell = (v: Villager): [number, number, number] => [Math.floor(v.x), v.base, Math.floor(v.z)];
const hurt = (a: Arena, v: Villager): number => (a.life.fight as unknown as { wounds: Map<string, { hurt: number }> }).wounds.get(nameOf(v))?.hurt ?? 0;

test('somebody on a bench jumps up from a fire, burns a little, waits at a safe distance, comes back and stands, for the bench is gone; with a new one they sit', () => {
  const a = village('lorcraft'), v = a.folk.find(q => q.sitting)!; assert.ok(sits(a.world, v)); const [x, y, z] = cell(v), bench = a.world.get(x, y, z); a.life.rules.fire = 'still';
  a.put([x, y + 1, z, FLAME]); a.run(3); assert.ok(Math.hypot(v.x - x, v.z - z) > 2.5, `${v.x - x} ${v.z - z}`); assert.ok(!sits(a.world, v)); assert.ok(hurt(a, v) > 0 && hurt(a, v) < 10, `${hurt(a, v)}`); assert.ok(a.got.some(q => q.m.t === 'fled' && q.m.l.some(w => w[0] === nameOf(v) && w[4] === 1)));
  assert.equal(a.life.fight.trader(a.ann, 99, v.n), null); a.put([x, y + 1, z, AIR], [x, y, z, AIR]); a.run(25); assert.ok(!a.life.folk.all.has(nameOf(v)), 'at home again'); assert.deepEqual([v.x, v.base, v.z], v.at.slice(0, 3)); assert.ok(!sits(a.world, v), 'nothing to sit on');
  a.put([x, y, z, bench]); assert.ok(sits(a.world, v)); assert.equal(a.life.fight.mood(a.ann, v.home), 0, 'nobody lit it'); const last = a.got.filter(q => q.m.t === 'fled').at(-1)!.m; assert.ok(last.t === 'fled' && !last.l.length);
});
test('every villager gets away from a fire at their feet, also the traders behind their stalls', () => {
  const stuck: string[] = []; let n = 0;
  for (const world of ['fightland', 'lorcraft', 'w4']) {
    const a = village(world); a.life.rules.fire = 'still'; n += a.folk.length;
    for (const v of a.folk) { const [x, y, z] = cell(v), at = a.world.get(x, y, z), free = at === AIR ? y : y + 1, was = a.world.get(x, free, z); a.put([x, free, z, FLAME]); a.run(3); if (Math.hypot(v.x - v.at[0], v.z - v.at[2]) < 2) stuck.push(`${world} ${v.name} ${v.trade}`); a.put([x, free, z, was]); a.run(1); }
  }
  console.log(`got away: ${n - stuck.length} of ${n}`); assert.deepEqual(stuck, []); assert.ok(n > 20);
});
test('who is trapped burns to death after about 20 seconds; the village blames who lit it, and nobody for fire that spread', () => {
  for (const by of [1, 0]) {
    const a = village(), v = a.folk.find(q => !q.sitting && !q.trade)!, [x, y, z] = cell(v); a.life.rules.fire = 'still'; a.put(...[[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([p, q]): [number, number, number, number][] => [0, 1, 2].map(u => [x + p, y + u, z + q, STONE])), [x, y + 2, z, STONE]);
    let t = 0, dead = 0; a.run(40, () => { t += .1; if (dead) return; if (a.world.get(x, y, z) === AIR) { a.put([x, y, z, FLAME]); if (by) a.life.fires.lit.set(`${x},${y},${z}`, by); } if (a.life.fight.gone.includes(nameOf(v))) dead = t; }); assert.ok(dead > 15 && dead < 30, `${dead}`);
    assert.equal(a.life.fight.mood(a.ann, v.home), by ? 2 : 0); assert.equal(a.life.fight.mood(a.bob, v.home), 0); assert.ok(a.got.some(q => q.m.t === 'said' && q.m.text.includes('burned to death'))); assert.deepEqual([v.x, v.base, v.z], v.at.slice(0, 3));
  }
});
test('a fire lit with flint and steel is known by who lit it; once it is out it is forgotten', () => {
  const a = arena(), F = a.life.fires, [x, y, z] = [a.X + 2, a.Y - 1, a.Z]; hold(a.ann, ['flint_and_steel', 1]);
  a.say(a.ann, { t: 'act', what: 'put', seq: a.next(), n: a.next(), slot: 0, h: [x, y, z, 0, 1, 0], fy: .5, yaw: 0, e: [x, y + 1, z, AIR, FLAME] } as never); assert.equal(idOf(a.world.get(x, y + 1, z)), FLAME); assert.equal(F.lit.get(`${x},${y + 1},${z}`), 1); a.life.commit(0, 0, [x, y + 1, z, FLAME, AIR], false); assert.equal(F.lit.size, 0);
});
test('lava sets fire to wood that somebody lays beside it, not to stone, not when fire may not spread, and what the world was made with stays', () => {
  const go = (rule: 'on' | 'still' | 'off', block: number, seconds: number): boolean => {
    const a = arena(), e: number[] = []; for (let x = 4; x < 9; x++) for (let z = -2; z <= 2; z++) e.push(a.X + x, a.Y - 1, a.Z + z, STONE, LAVA); a.life.rules.fire = rule; assert.equal(a.life.commit(0, 0, e, false), null); for (let x = 5; x < 8; x++) a.life.commit(0, 0, [a.X + x, a.Y - 1, a.Z, a.world.get(a.X + x, a.Y - 1, a.Z), block], false);
    let burns = false; a.run(seconds, () => { a.ann.me.hp = a.bob.me.hp = 20; burns ||= a.life.fires.all.size > 0; }); return burns;
  };
  assert.ok(go('on', PLANKS, 300)); assert.ok(!go('on', textToCell('cobblestone'), 120)); assert.ok(!go('still', PLANKS, 120)); assert.ok(!go('off', PLANKS, 120));
  const a = arena(); a.world.change([a.X + 5, a.Y - 1, a.Z, STONE, LAVA, a.X + 5, a.Y, a.Z, AIR, PLANKS], 0); a.run(120); assert.equal(a.life.fires.embers.size, 0);
  a.life.commit(0, 0, [a.X + 6, a.Y, a.Z, AIR, PLANKS], false); assert.equal(a.life.fires.embers.size, 1); const l = a.life.fires.list(); a.life.fires.embers.clear(); a.life.fires.load(l, 0); assert.equal(a.life.fires.embers.size, 1, 'also after a restart');
});
