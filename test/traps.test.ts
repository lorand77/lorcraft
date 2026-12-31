// The blocks of the vault ruins: plates, levers, arrow slits, floors that break, chests with a lock, spikes, pedestals and clay jars.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Body } from '../server/survival.ts';
import { HOLDS, STAYS_DOWN, STAYS_IN, WHOLE } from '../server/traps.ts';
import { CRATE } from '../src/sim/bag.ts';
import { has } from '../src/sim/trade.ts';
import type { Slot } from '../src/sim/items.ts';
import { AIR, blockId, defOf, idOf, prop, rotateCell, textToCell } from '../src/world/blocks.ts';
import { breakEdits, placeEdits, useEdits } from '../src/world/placement.ts';
import { arena, hold } from './arena.ts';

const COW = 0;
type A = ReturnType<typeof arena>;
const put = (a: A, ...l: [number, number, number, string][]): void => { const e = l.flatMap(([x, y, z, t]) => { const X = a.X + x, Y = a.Y + y, Z = a.Z + z; return [X, Y, Z, a.world.get(X, Y, Z), textToCell(t)]; }); assert.equal(a.world.change(e, 0), null); };
const at = (a: A, x: number, y: number, z: number): number => a.world.get(a.X + x, a.Y + y, a.Z + z), open = (a: A, x: number, z: number): boolean => prop(at(a, x, 0, z), 'open') === 1;
const stand = (a: A, id: number, x: number, z: number, y = 0): void => { a.at.set(id, [a.X + x + .5, a.Y + y, a.Z + z + .5, 0, 0, 0]); };
const door = (a: A, x: number, z: number, name: string, facing = 'south'): void => put(a, [x, 0, z, `${name}[facing=${facing},part=lower]`], [x, 1, z, `${name}[facing=${facing},part=upper]`]);
/** Right-click on the block here, from the side n. */
const use = (a: A, b: Body, x: number, y: number, z: number, n: [number, number, number] = [0, 0, 1], slot = 0): void => {
  const h = { x: a.X + x, y: a.Y + y, z: a.Z + z, cell: at(a, x, y, z), nx: n[0], ny: n[1], nz: n[2], fx: .5, fy: .5, fz: .5, dist: 1 }, e = useEdits(a.world, h).flatMap(q => [q.x, q.y, q.z, q.from, q.to]);
  a.say(b, { t: 'act', what: 'use', seq: a.next(), n: a.next(), slot, h: [h.x, h.y, h.z, ...n], fy: .5, yaw: 0, e });
};
const touch = (a: A, b: Body, x: number, y: number, z: number, slot = 0): void => { a.say(b, { t: 'touch', n: a.next(), x: a.X + x, y: a.Y + y, z: a.Z + z, slot } as never); };

test('a pressure plate opens the doors beside it while somebody stands there; far doors stay shut', () => {
  const a = arena(); stand(a, 2, -20, -20); put(a, [2, 0, 0, 'pressure_plate'], [4, 0, 2, 'pressure_plate']); door(a, 3, 0, 'oak_door'); door(a, 8, 0, 'oak_door');
  stand(a, 1, 0, 0); a.run(.5); assert.ok(!open(a, 3, 0)); stand(a, 1, 2, 0); a.run(.2); assert.ok(open(a, 3, 0) && prop(at(a, 3, 1, 0), 'open') === 1, 'both halves'); assert.ok(!open(a, 8, 0)); assert.equal(prop(at(a, 2, 0, 0), 'pressed'), 1);
  a.run(3); assert.ok(open(a, 3, 0), 'as long as somebody stands there'); stand(a, 2, 4, 2); a.run(.2); stand(a, 1, 0, 0); a.run(STAYS_DOWN + .5); assert.ok(open(a, 3, 0), 'the other plate still holds it'); assert.equal(prop(at(a, 2, 0, 0), 'pressed'), 0);
  stand(a, 2, -20, -20); a.run(STAYS_DOWN + .5); assert.ok(!open(a, 3, 0)); const cow = a.life.animals.add(COW, a.X + 2.5, a.Y, a.Z + .5); cow.wait = 9; a.run(.5); assert.ok(open(a, 3, 0), 'a cow is heavy enough');
});
test('a lever opens and closes, and falls off when its wall goes', () => {
  const a = arena(); put(a, [2, 0, 0, 'stone'], [2, 0, 1, 'lever[wall=north,on=no]']); door(a, 3, 1, 'oak_door'); stand(a, 1, 2, 3); hold(a.ann, null);
  use(a, a.ann, 2, 0, 1); assert.ok(open(a, 3, 1) && prop(at(a, 2, 0, 1), 'on') === 1); use(a, a.ann, 2, 0, 1); assert.ok(!open(a, 3, 1));
  const e = breakEdits(a.world, { x: a.X + 2, y: a.Y, z: a.Z, cell: at(a, 2, 0, 0), nx: 0, ny: 0, nz: 1, fx: 0, fy: 0, fz: 0, dist: 1 }); assert.equal(e.length, 2); assert.equal(defOf(e[1].from).name, 'lever');
  assert.equal(rotateCell(textToCell('arrow_slit[facing=north]'), 1), textToCell('arrow_slit[facing=east]')); assert.equal(rotateCell(textToCell('lever[wall=north,on=yes]'), 1), textToCell('lever[wall=east,on=yes]'));
});
test('a button opens an iron door, which no hand opens, and lets go by itself; a lever beside it keeps the door open', () => {
  const a = arena(); stand(a, 2, -20, -20); put(a, [2, 0, 0, 'stone'], [2, 0, 1, 'button[wall=north,on=no]'], [5, 0, 1, 'lever[wall=none,on=no]'], [2, 1, -4, 'arrow_slit[facing=south]']); door(a, 3, 1, 'iron_door'); put(a, [1, 0, 2, 'iron_trapdoor[facing=north,half=bottom,open=no]']); stand(a, 1, 2, 3); hold(a.ann, null);
  assert.equal(useEdits(a.world, { x: a.X + 3, y: a.Y, z: a.Z + 1, cell: at(a, 3, 0, 1), nx: 0, ny: 0, nz: 1, fx: .5, fy: .5, fz: .5, dist: 1 }).length, 0, 'not by hand'); const s = a.life.stock(a.X + 2, a.Y + 1, a.Z - 4), n = s.reduce((k, q) => k + (q?.[1] ?? 0), 0);
  use(a, a.ann, 2, 0, 1); assert.ok(open(a, 3, 1) && open(a, 1, 2) && prop(at(a, 3, 1, 1), 'open') === 1 && prop(at(a, 2, 0, 1), 'on') === 1); assert.equal(s.reduce((k, q) => k + (q?.[1] ?? 0), 0), n - 1, 'slits hear it too'); a.run(.5); use(a, a.ann, 2, 0, 1); assert.ok(open(a, 3, 1), 'a second push changes nothing');
  a.run(STAYS_IN + .5); assert.ok(!open(a, 3, 1) && !open(a, 1, 2) && prop(at(a, 2, 0, 1), 'on') === 0); use(a, a.ann, 5, 0, 1, [0, 1, 0]); use(a, a.ann, 2, 0, 1); a.run(STAYS_IN + .5); assert.ok(open(a, 3, 1), 'the lever holds it');
  const e = breakEdits(a.world, { x: a.X + 2, y: a.Y, z: a.Z, cell: at(a, 2, 0, 0), nx: 0, ny: 0, nz: 1, fx: 0, fy: 0, fz: 0, dist: 1 }); assert.ok(e.some(q => defOf(q.from).name === 'button')); assert.equal(rotateCell(textToCell('button[wall=north,on=no]'), 1), textToCell('button[wall=east,on=no]'));
});
test('a vault chest: only its own key opens it, once for each player, everybody finds their own things in it, and nobody can break it', () => {
  const a = arena(), X = a.X + 3, open = (b: Body): string | null => { a.got.length = 0; touch(a, b, 3, 0, 0); const m = a.got.find(q => q.to === b.id && q.m.t === 'open')?.m; return m?.t === 'open' ? m.name ?? '' : null; }, told = (): string => a.got.flatMap(q => q.m.t === 'tell' ? [q.m.text] : []).join(); put(a, [3, 0, 0, 'copper_vault_chest[facing=south]'], [6, 0, 0, 'gold_vault_chest[facing=south]']); stand(a, 1, 3, 2); stand(a, 2, 4, 2);
  hold(a.ann, null); assert.equal(open(a.ann), null); assert.match(told(), /Hold a copper key/); hold(a.ann, ['gold_key', 1]); assert.equal(open(a.ann), null); assert.equal(has(a.ann.bag, 'gold_key'), 1, 'the wrong key stays');
  hold(a.ann, ['copper_key', 2]); assert.equal(open(a.ann), 'Vault chest, copper lock'); assert.equal(has(a.ann.bag, 'copper_key'), 1); const hers = JSON.stringify(a.ann.bag.crate); assert.ok(a.ann.bag.crate!.some(s => s?.[0] === 'coin' && s[1] >= 8)); a.say(a.ann, { t: 'op', n: a.next(), op: ['close'] });
  hold(a.ann, null); assert.ok(open(a.ann), 'from now on it is open for her'); assert.equal(JSON.stringify(a.ann.bag.crate), hers, 'and is not filled again'); const i = a.ann.bag.crate!.findIndex(s => s?.[0] === 'coin'), coins = a.ann.bag.crate![i]![1]; a.say(a.ann, { t: 'op', n: a.next(), op: ['quick', CRATE + i] } as never);
  hold(a.bob, null); assert.equal(open(a.bob), null, 'but not for Bob'); hold(a.bob, ['copper_key', 1]); assert.ok(open(a.bob)); assert.notEqual(JSON.stringify(a.bob.bag.crate), hers); assert.equal(has(a.bob.bag, 'copper_key'), 0); assert.ok(a.bob.bag.crate!.some(s => s?.[0] === 'coin'), 'she left him his'); assert.ok(coins >= 8);
  // nobody breaks it, however good the tool
  a.say(a.bob, { t: 'op', n: a.next(), op: ['close'] }); hold(a.bob, ['diamond_pickaxe', 1]); const h = { x: X, y: a.Y, z: a.Z, cell: at(a, 3, 0, 0), nx: 0, ny: 0, nz: 1, fx: .5, fy: .5, fz: .5, dist: 1 }, e = breakEdits(a.world, h).flatMap(q => [q.x, q.y, q.z, q.from, q.to]); a.bob.dug = -999; a.run(30);
  a.say(a.bob, { t: 'act', what: 'dig', seq: a.next(), n: a.next(), slot: 0, h: [X, a.Y, a.Z, 0, 0, 1], fy: .5, yaw: 0, e }); assert.equal(defOf(at(a, 3, 0, 0)).name, 'copper_vault_chest'); assert.ok(Number.isFinite(a.bob.dug));
  // over a restart
  const left = JSON.stringify((a.life.things.get(`${X},${a.Y},${a.Z}`) as { of: Record<number, Slot[]> }).of); a.life.write(true); const b = arena({ dir: a.dir }); assert.equal(JSON.stringify((b.life.things.get(`${X},${a.Y},${a.Z}`) as { of: Record<number, Slot[]> }).of), left);
  hold(a.bob, ['gold_key', 1]); stand(a, 2, 6, 2); touch(a, a.bob, 6, 0, 0); assert.ok(a.bob.bag.crate!.some(s => s && /^diamond_/.test(s[0])), 'gold: something of diamond');
  assert.equal(textToCell('copper_vault_door[facing=north,part=lower,open=yes,hinge=left]'), textToCell('copper_vault_chest[facing=south]'), 'the doors of before'); assert.equal(textToCell('gold_vault_door[facing=north,part=upper,open=no,hinge=left]'), AIR);
});
test('a plate fires the arrow slits near it, as long as they have arrows', () => {
  const a = arena(); put(a, [2, 0, 0, 'pressure_plate'], [2, 1, -5, 'arrow_slit[facing=south]'], [2, 1, 20, 'arrow_slit[facing=north]']); stand(a, 1, 2, 9); a.say(a.ann, { t: 'say', text: 'hi' }); const s = a.life.stock(a.X + 2, a.Y + 1, a.Z - 5); assert.ok(s.some(q => q?.[0] === 'arrow' && q[1] >= 8), 'in a ruin it has arrows');
  s.fill(null); s[0] = ['arrow', 2]; stand(a, 2, 2, 0); a.run(1.5); assert.equal(a.bob.me.hp < 20, true); assert.deepEqual(s[0], ['arrow', 1], 'one arrow, not one after the other'); const hp = a.bob.me.hp; a.run(2); assert.ok(a.bob.me.hp >= hp);
  for (let k = 0; k < 3; k++) { a.bob.safe = 0; stand(a, 2, -9, 0); a.run(1.5); stand(a, 2, 2, 0); a.run(1.5); } assert.equal(s[0], null); assert.ok(a.bob.me.hp >= 20 - 2 * (20 - hp), 'empty: no more than two hits'); a.bob.me.hp = 1; a.bob.safe = 0; s[0] = ['arrow', 1]; stand(a, 2, -9, 0); a.run(1.5); stand(a, 2, 2, 0); a.run(1.5); assert.equal(a.bob.me.dead, 'was shot by a trap');
});
test('a crumbling floor breaks under people, not under animals, and is whole again later, but never around somebody', () => {
  const a = arena(); put(a, [2, -1, 0, 'crumbling_stone'], [2, 0, 0, 'pressure_plate'], [5, -1, 0, 'crumbling_planks']); a.life.animals.add(COW, a.X + 5.5, a.Y, a.Z + .5).wait = 9; stand(a, 2, -9, 0); stand(a, 1, 2, 0); a.run(.2); assert.notEqual(at(a, 2, -1, 0), AIR); a.run(HOLDS + .3);
  assert.equal(at(a, 2, -1, 0), AIR); assert.equal(at(a, 2, 0, 0), AIR, 'what stood on it falls too'); assert.notEqual(at(a, 5, -1, 0), AIR); stand(a, 1, 2, 0, -1); a.run(WHOLE + 2); assert.equal(at(a, 2, -1, 0), AIR, 'somebody is in the hole'); stand(a, 1, -9, 5); a.run(5); assert.equal(at(a, 2, -1, 0), textToCell('crumbling_stone'));
});
test('spikes prick whoever walks over them, and falling on them hurts twice as much', () => {
  const a = arena(); put(a, [2, 0, 0, 'spikes']); a.ann.safe = a.bob.safe = 0; stand(a, 1, 2, 0); a.run(.2); assert.equal(a.ann.me.hp, 17); a.run(1.5); assert.ok(a.ann.me.hp <= 14); stand(a, 1, -5, 0);
  stand(a, 2, 2, 0); a.bob.burn = 9; a.life.hear(2, { t: 'fall', h: 7 }); assert.equal(a.bob.me.hp, 12); stand(a, 2, -9, 0); a.bob.me.hp = 20; a.life.hear(2, { t: 'fall', h: 7 }); assert.equal(a.bob.me.hp, 16);
});
test('a pedestal shows one thing: nobody picks it up by walking past, it is still there after a restart, and it falls out with the pedestal', () => {
  const a = arena(); put(a, [2, 0, 0, 'pedestal']); stand(a, 1, 1, 0); hold(a.ann, ['steel_sword', 1, 40], ['apple', 5]); touch(a, a.ann, 2, 0, 0); assert.equal(a.ann.bag.s[0], null); const on = (l = a.life): Slot[] => [...l.ground.values()].filter(t => t.on).map(t => t.s);
  assert.deepEqual(on(), [['steel_sword', 1, 40]]); a.run(3); assert.equal(has(a.ann.bag, 'steel_sword'), 0); a.life.write(true); const b = arena({ dir: a.dir }); assert.deepEqual(on(b.life), [['steel_sword', 1, 40]]); assert.equal(b.life.ground.size, 1, 'not twice');
  touch(a, a.ann, 2, 0, 0); assert.equal(on().length, 0); assert.ok(a.ann.bag.s.some(s => s?.[0] === 'steel_sword' && s[2] === 40)); const k = a.ann.bag.s.findIndex(s => s?.[0] === 'apple'); touch(a, a.ann, 2, 0, 0, k); assert.deepEqual(on(), [['apple', 1]]); assert.equal(has(a.ann.bag, 'apple'), 4);
  const X = a.X + 2, e = breakEdits(a.world, { x: X, y: a.Y, z: a.Z, cell: at(a, 2, 0, 0), nx: 0, ny: 1, nz: 0, fx: 0, fy: 0, fz: 0, dist: 1 }); hold(a.ann, ['iron_pickaxe', 1]); a.ann.dug = -99; a.run(1);
  a.say(a.ann, { t: 'act', what: 'dig', seq: 1, n: a.next(), slot: 0, h: [X, a.Y, a.Z, 0, 1, 0], fy: 1, yaw: 0, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); assert.equal(at(a, 2, 0, 0), AIR); a.run(3); assert.equal(has(a.ann.bag, 'apple') + [...a.life.ground.values()].filter(t => t.s[0] === 'apple' && !t.on).length, 1, 'neither lost nor doubled');
});
test('how each village stands is remembered over a restart, told to everybody, and slowly forgotten', () => {
  const a = arena(); a.life.market(77).p.set('gold_ingot', 5000); a.life.write(true); const b = arena({ dir: a.dir }); assert.equal(b.life.market(77).p.get('gold_ingot'), 5000); b.got.length = 0; b.run(62); const m = b.got.find(q => q.m.t === 'market')!; assert.deepEqual(m.m, { t: 'market', home: 77, l: [['gold_ingot', 4830]] }); assert.equal(m.to, 0);
  b.life.time += 1200; b.run(1.2); assert.ok(b.life.market(77).p.get('gold_ingot')! < 2500, 'a night slept away counts too'); assert.ok(idOf(textToCell('clay_jar')) > 0);
});
test('the server counts who has found what, tells everybody, remembers it, and forgets who stays away', () => {
  const a = arena(), few = (l = a.life): number => l.market(1).few.get('diamond') ?? 0; for (const [id, name] of [[1, 'Ann'], [2, 'Bob']] as const) a.store.run('INSERT INTO players (id, name, key, pass, created) VALUES (?, ?, ?, ?, 0)', id, name, name, 'x'); a.run(1.2); assert.equal(few(), 20);
  hold(a.ann, ['diamond', 1]); a.life.bagTo(a.ann); assert.equal(few(), 20, 'one of two'); a.got.length = 0; hold(a.bob, ['diamond_sword', 1]); a.life.bagTo(a.bob); assert.equal(few(), 0, 'now both'); assert.ok(a.got.some(q => q.to === 0 && q.m.t === 'few' && !q.m.l.some(e => e[0] === 'diamond')));
  hold(a.ann, ['emerald', 1]); a.life.bagTo(a.ann); a.life.leave(1, () => {}); a.run(1.2); assert.equal(a.life.market(1).few.get('emerald'), 20, 'Ann still counts after leaving'); a.life.join(1, 'Ann', true, JSON.stringify({ known: ['diamond', 'emerald'] })); a.life.write(true);
  assert.ok(JSON.parse(a.store.one<{ life: string }>('SELECT life FROM players WHERE id = 2')!.life).last > 0); const third = (ago: number): number => { a.store.run('INSERT OR REPLACE INTO players (id, name, key, pass, created, life) VALUES (3, ?, ?, ?, 0, ?)', 'Cy', 'cy', 'x', JSON.stringify({ known: [], last: Date.now() - ago })); const b = arena({ dir: a.dir }); b.run(1.2); return few(b.life); };
  assert.equal(third(86400000), 10, 'two of three have it'); assert.equal(third(8 * 86400000), 0, 'away for more than a week: only the two others count');
});

test('vault stone: in survival nobody breaks it, building freely one does; deep rock is not for building', () => {
  const a = arena(), x = a.X + 2, c = textToCell('vault_stone'), put = (w: { get(x: number, y: number, z: number): number }): Parameters<typeof breakEdits>[0] => w as Parameters<typeof breakEdits>[0]; assert.equal(a.world.change([x, a.Y, a.Z, 0, c], 0), null); hold(a.ann, ['tipped_pickaxe', 1]);
  const h = { x, y: a.Y, z: a.Z, cell: c, nx: -1, ny: 0, nz: 0, fx: 0, fy: .5, fz: .5, dist: 1 }, e = breakEdits(put(a.world), h).flatMap(q => [q.x, q.y, q.z, q.from, q.to]); assert.equal(e.length, 5, 'the designer may');
  a.ann.dug = -999; a.say(a.ann, { t: 'act', what: 'dig', seq: a.next(), n: a.next(), slot: 0, h: [x, a.Y, a.Z, -1, 0, 0], fy: .5, yaw: 0, e }); assert.equal(a.world.get(x, a.Y, a.Z), c);
  const far = { x: 0, y: -999, z: 0, half: .3, tall: 1.8 }, on = { ...h, nx: 0, ny: 1, fy: 1 }; assert.equal(placeEdits(put(a.world), on, blockId('vault_stone'), 0, far).length, 1); assert.equal(placeEdits(put(a.world), on, blockId('deep_rock'), 0, far).length, 0);
});
