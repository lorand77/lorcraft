// Who lives in caves and in the water: spiders and their nests, bats, fish and sharks. Time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Animal } from '../server/animals.ts';
import { WorldMaker } from '../src/gen/generate.ts';
import { MIN_Y } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';
import { ANIMALS, BAT, COW, FISH, SHARK, SPIDER } from '../src/sim/animals.ts';
import { crafted } from '../src/sim/craft.ts';
import { itemOf, SMELT } from '../src/sim/items.ts';
import { beastGives } from '../src/sim/learn.ts';
import { AIR, blockId, defOf, idOf, isWater, OPAQUE } from '../src/world/blocks.ts';
import { arena, hold } from './arena.ts';

const STONE = blockId('stone'), WATER = blockId('water'), WEB = blockId('cobweb'), LANTERN = blockId('lantern');
type Arena = ReturnType<typeof arena>;
/** A pool of this size and nine blocks deep, its top one block under where Ann stands; she and Bob are out of the way. */
function pool(r = 20): Arena & { mid: [number, number, number] } {
  const a = arena(), { X, Y, Z } = a, e: number[] = []; for (let x = -r - 1; x <= r + 1; x++) for (let z = -r - 1; z <= r + 1; z++) for (let y = Y - 10; y < Y; y++) { const at = a.world.get(X + x, y, Z + z), want = Math.abs(x) <= r && Math.abs(z) <= r && y > Y - 10 ? WATER : STONE; if (at !== want) e.push(X + x, y, Z + z, at, want); }
  assert.equal(a.world.change(e, 0), null); a.life.animals.all.clear(); a.at.set(2, [X + 29, Y, Z + 29, 0, 0, 0]); a.at.set(1, [X - 29, Y, Z - 29, 0, 0, 0]); return { ...a, mid: [X + .5, Y - 5, Z + .5] };
}
/** A cave deep under the ground, 21 x 21 and eight high, with both in it. */
function cave(): Arena & { y: number } {
  const a = arena(), X = (a.X >> 4 << 4) + 8, Z = (a.Z >> 4 << 4) + 8, y = a.world.maker.ground(X, Z) - 40, e: number[] = []; for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) for (let u = -1; u <= 8; u++) { const at = a.world.get(X + x, y + u, Z + z), want = Math.abs(x) < 11 && Math.abs(z) < 11 && u >= 0 && u < 8 ? AIR : STONE; if (at !== want) e.push(X + x, y + u, Z + z, at, want); }
  assert.equal(a.world.change(e, 0), null); a.life.animals.all.clear(); a.at.set(1, [X + .5, y, Z + .5, 0, 0, 0]); a.at.set(2, [X + 9.5, y, Z + 9.5, 0, 0, 0]); return { ...a, X, Z, y };
}
const inWater = (a: Arena, q: Animal): boolean => isWater(a.world.get(Math.floor(q.x), Math.floor(q.y + .1), Math.floor(q.z)));

test('fish stay in the water and together, dart away from a swimmer, can be caught and cooked', () => {
  const a = pool(), A = a.life.animals, [x, y, z] = a.mid, goal = { x, y, z, left: 5 }, l = [0, 1, 2, 3].map(k => { const f = A.add(FISH, x + k * .4, y, z); f.goal = goal; return f; }); let far = 0;
  a.run(40, () => { for (const f of l) { assert.ok(inWater(a, f), `${f.x} ${f.y} ${f.z}`); far = Math.max(far, Math.hypot(f.x - x, f.z - z)); } }); assert.ok(far > 4, 'they swim about'); for (const f of l) assert.ok(Math.hypot(f.x - l[0].x, f.z - l[0].z) < 6, 'one shoal');
  const f = l[0], was = [f.x, f.z]; a.at.set(1, [f.x + 1, f.y - .5, f.z, 0, 0, 0]); a.run(.3); assert.ok(f.flee > 0); a.run(.6); assert.ok(Math.hypot(f.x - was[0], f.z - was[1]) > 1);
  hold(a.ann); for (let k = 0; k < 3 && A.all.has(f.id); k++) { a.at.set(1, [f.x + 1, f.y, f.z, 0, 0, 0]); a.say(a.ann, { t: 'hit', what: 'animal', id: f.id, home: 0, slot: 0 }); } assert.ok(!A.all.has(f.id), 'two blows with a bare hand'); assert.ok([...a.life.ground.values()].some(q => q.s[0] === 'fish'));
  assert.equal(SMELT.fish, 'cooked_fish'); assert.ok(itemOf('cooked_fish')!.food! > itemOf('fish')!.food!); const dry = A.add(FISH, a.X + 25, a.Y, a.Z); a.at.set(1, [a.X + 28, a.Y, a.Z, 0, 0, 0]); a.run(4); assert.ok(!A.all.has(dry.id), 'not on dry land');
});
test('a shark circles a swimmer, bites and comes back; nobody on land or in a boat is bitten; it flees when it is badly hurt', () => {
  const a = pool(), A = a.life.animals, [x, y, z] = a.mid, s = A.add(SHARK, x + 12, y, z); a.run(12); assert.equal(s.does, 'calm'); s.x = x + 12; s.y = y; s.z = z; a.at.set(1, [x, y, z, 0, 0, 0]); a.ann.me.hp = 20; let bitten = 0, first = 0, t = 0;
  a.run(30, () => { t += .1; a.at.set(1, [x, y, z, 0, 0, 0]); a.ann.me.air = 15; if (a.ann.me.hp < 20) { if (!bitten) first = t; bitten++; a.ann.me.hp = 20; } assert.ok(inWater(a, s)); }); assert.ok(bitten >= 2 && bitten < 12, `${bitten}`); assert.ok(first > 2, `it shows itself before: ${first}`);
  a.at.set(1, [x, a.Y + .01, z - 24, 0, 0, 0]); a.ann.me.hp = 20; a.run(6); assert.equal(s.does, 'calm'); assert.equal(a.ann.me.hp, 20, 'on land');
  for (const q of [s]) { q.does = 'calm'; q.left = 0; q.x = x + 8; q.y = y; q.z = z; } let top = 0; a.run(20, () => { a.at.set(1, [x, a.Y + .1 + (top++ % 2) * -.5, z, 0, 0, 0]); }); assert.ok(a.ann.me.hp < 20, 'who bobs on the surface is in the water too'); a.ann.me.hp = 20;
  const b = a.life.boats.add(x, a.Y - .5, z); b.riders.push(1); a.at.set(1, [b.x, b.y, b.z, 0, 0, 0]); a.run(8, () => { a.at.set(1, [b.x, b.y, b.z, 0, 0, 0]); }); assert.equal(a.ann.me.hp, 20, 'in a boat'); assert.deepEqual(b.riders, [1]); b.riders = [];
  s.hp = 6; s.left = 0; s.x = x + 5; s.z = z; s.y = y; a.at.set(1, [x, y, z, 0, 0, 0]); A.hit(s, x, z, 1, 1); a.run(.5); assert.equal(s.does, 'flee'); assert.ok(beastGives(SHARK, () => 0) === 10);
});
test('a spider comes over walls, bites, and never follows into the daylight; its silk makes a bow and cloth', () => {
  const a = cave(), A = a.life.animals, { X, y, Z } = a; a.at.set(2, [X + 60, 200, Z, 0, 0, 0]); const wall: number[] = []; for (let z = -10; z <= 10; z++) for (let u = 0; u < 4; u++) wall.push(X + 4, y + u, Z + z, AIR, STONE); a.world.change(wall, 0);
  const s = A.add(SPIDER, X + 7.5, y, Z + .5); let top = 0, hurt = false; a.ann.me.hp = 20; a.run(12, () => { top = Math.max(top, s.y - y); if (a.ann.me.hp < 20) hurt = true; }); assert.ok(top > 3.8, `up the wall: ${top}`); assert.ok(hurt, 'and it bites'); assert.equal(s.hp, ANIMALS[SPIDER].hp, 'coming down does not hurt it');
  const high: number[] = []; for (let z = -10; z <= 10; z++) for (let u = 4; u < 7; u++) high.push(X + 4, y + u, Z + z, AIR, STONE); a.world.change(high, 0); s.x = X + 7.5; s.y = y; s.z = Z + .5; s.since = 0; top = 0; a.run(10, () => { a.ann.me.hp = 20; top = Math.max(top, s.y - y); }); assert.ok(top < 5.6, `not up and up: ${top}`);
  a.at.set(1, [X + .5, 200, Z + .5, 0, 0, 0]); a.run(1); assert.equal(s.does, 'calm'); const S: [string, number] = ['silk', 1], T: [string, number] = ['stick', 1]; assert.deepEqual(crafted([T, S, null, T, null, S, T, S, null]), ['bow', 1]); assert.deepEqual(crafted([S, S, null, S, S, null, null, null, null]), ['white_cloth', 1]);
});
test('a nest sends out spiders while its webs hang and no lamp burns; the dead are not replaced at once', () => {
  const a = cave(), A = a.life.animals, { X, y, Z, world } = a, m = world.maker; const cx = X >> 4, cz = Z >> 4; m.nestIn = (q, w) => q === cx && w === cz; a.at.set(2, [X + 60, 200, Z, 0, 0, 0]);
  const webs: number[] = []; for (const [p, q] of [[1, 1], [2, 1], [1, 3], [3, 2], [2, 4]]) { const wx = (cx << 4) + p + 2, wz = (cz << 4) + q + 2; for (let u = -1; u < 2; u++) { const at = world.get(wx, y + u, wz); if (u < 0 ? at !== STONE : at !== (u ? AIR : WEB)) webs.push(wx, y + u, wz, at, u < 0 ? STONE : u ? AIR : WEB); } } world.change(webs, 0);
  const spiders = (): Animal[] => [...A.all.values()].filter(q => q.kind === SPIDER), far = (): void => { a.at.set(1, [(cx << 4) + 4.5 + 14, y, (cz << 4) + 4.5 + 6, 0, 0, 0]); a.ann.me.hp = 20; }; far(); a.run(3, far); const n = spiders(); assert.ok(n.length >= 1 && n.length <= 3, `${n.length}`);
  for (const s of n) { assert.ok(idOf(world.get(Math.floor(s.x), Math.floor(s.y - .1), Math.floor(s.z))) !== AIR); A.hit(s, s.x + 1, s.z, 99, 1); } assert.equal(spiders().length, 0); a.run(60, far); assert.equal(spiders().length, 0, 'ten minutes of peace'); a.life.time += 700; a.run(2, far); assert.ok(spiders().length > 0);
  a.life.time += 700; for (const s of spiders()) A.remove(s); const lamp = [(cx << 4) + 6, y + 1, (cz << 4) + 6] as const; world.change([...lamp, world.get(...lamp), LANTERN], 0); a.run(3, far); assert.equal(spiders().length, 0, 'not beside a lamp'); world.change([...lamp, LANTERN, AIR], 0);
  const gone: number[] = []; for (let k = 0; k < webs.length; k += 5) if (webs[k + 4] === WEB) gone.push(webs[k], webs[k + 1], webs[k + 2], WEB, AIR); world.change(gone, 0); a.run(3, far); assert.equal(spiders().length, 0, 'not without webs');
});
test('bats fly about inside their cave and hang themselves up again; what comes and goes is not saved and does not keep herds away', () => {
  const a = cave(), A = a.life.animals, b = A.add(BAT, a.X + 5.5, a.y + 4, a.Z + 5.5); let hung = 0, moved = 0; a.at.set(2, [a.X + 60, 200, a.Z, 0, 0, 0]); a.at.set(1, [a.X - 9, a.y, a.Z - 9, 0, 0, 0]);
  a.run(120, () => { assert.equal(a.world.get(Math.floor(b.x), Math.floor(b.y + .05), Math.floor(b.z)), AIR, `${b.x} ${b.y} ${b.z}`); if (b.walking) moved++; else hung++; }); assert.ok(hung > 50 && moved > 50, `${hung} ${moved}`); assert.equal(a.ann.me.hp, 20); assert.equal(beastGives(BAT, () => 0), 0);
  A.add(SPIDER, a.X + 5, a.y, a.Z); A.add(COW, a.X, 200, a.Z); a.life.write(); assert.deepEqual(a.store.all<{ kind: number }>('SELECT kind FROM animals').map(r => r.kind).filter(k => k >= SPIDER), []); a.at.set(1, [a.X + 90, 200, a.Z, 0, 0, 0]); a.at.set(2, [a.X + 90, 200, a.Z, 0, 0, 0]); a.run(.3); assert.ok(![...A.all.values()].some(q => q.kind >= SPIDER && Math.hypot(q.x - a.X, q.z - a.Z) < 30));
  hold(a.ann, ['rope', 1]); a.at.set(1, [a.X, 200, a.Z, 0, 0, 0]); const c = A.add(BAT, a.X + 1, 200, a.Z); a.say(a.ann, { t: 'feed', n: a.next(), id: c.id, slot: 0 }); assert.ok(!c.rope, 'no rope on a bat');
});
test('nests: only cobwebs in caves, each on something solid, and not too few', () => {
  let n = 0, tried = 0; for (const name of ['lorcraft', 'w4']) {
    const m = new WorldMaker(seedOf(name)), v = m.sites.spawn(); for (let i = -16; i < 16; i++) for (let j = -16; j < 16; j++) {
      const cx = (v.x >> 4) + i, cz = (v.z >> 4) + j; if (!m.nestIn(cx, cz)) continue; tried++; const { cells } = m.column(cx, cz), get = (x: number, y: number, z: number): number => cells[x | z << 4 | (y - MIN_Y) << 8] ?? 0; let webs = 0;
      for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = MIN_Y + 8; y < 150; y++) if (idOf(get(x, y, z)) === WEB) { webs++; const g = m.ground(cx * 16 + x, cz * 16 + z); assert.ok(y <= g - 8, `${y} ${g}`); assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => x + a < 0 || x + a > 15 || z + c < 0 || z + c > 15 || OPAQUE[get(x + a, y, z + c)]), defOf(get(x, y - 1, z)).name); }
      if (webs) { n++; assert.ok(webs >= 5); }
    }
  }
  console.log(`nests: ${n} of ${tried} places`); assert.ok(n > tried * .6 && tried > 100);
});
