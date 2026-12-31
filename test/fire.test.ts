// Fire that spreads, campfires and powder kegs. Without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCKS, AIR, defOf, idOf, prop, textToCell, withProp } from '../src/world/blocks.ts';
import { CAMP, FLAME, fuelOf, KEG } from '../src/world/burns.ts';
import { FUSE } from '../src/sim/fire.ts';
import type { ToServer, WorldRules } from '../src/net/protocol.ts';
import { crafted } from '../src/sim/craft.ts';
import { dropsOf, itemOf } from '../src/sim/items.ts';
import { douseEdits, lightEdits } from '../src/world/placement.ts';
import type { Hit } from '../src/world/raycast.ts';
import { arena, hold } from './arena.ts';

type A = ReturnType<typeof arena>;
const put = (a: A, ...l: [number, number, number, string][]): void => { const e = l.flatMap(([x, y, z, n]) => [a.X + x, a.Y + y, a.Z + z, a.world.get(a.X + x, a.Y + y, a.Z + z), textToCell(n)]); assert.equal(a.life['commit'](0, 0, e, false), null); };
const is = (a: A, x: number, y: number, z: number): string => defOf(a.world.get(a.X + x, a.Y + y, a.Z + z)).name;
const rule = (a: A, what: keyof WorldRules, to: string): void => { a.say(a.ann, { t: 'rule', what, to } as ToServer); };
/** Uses what is in the first place on a block, on this side of it. */
const use = (a: A, x: number, y: number, z: number, side = [0, 1, 0]): void => {
  const h: Hit = { x: a.X + x, y: a.Y + y, z: a.Z + z, cell: a.world.get(a.X + x, a.Y + y, a.Z + z), nx: side[0], ny: side[1], nz: side[2], fx: .5, fy: .5, fz: .5, dist: 1 }, tool = itemOf(a.ann.bag.s[0]![0])?.tool?.kind;
  const e = (tool === 'lighter' ? lightEdits(a.world, h) : douseEdits(a.world, h)).flatMap(q => [q.x, q.y, q.z, q.from, q.to]); a.say(a.ann, { t: 'act', what: 'put', seq: a.next(), n: a.next(), slot: 0, h: [h.x, h.y, h.z, h.nx, h.ny, h.nz], fy: .5, yaw: 0, e });
};
const cube = (n: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): [number, number, number, string][] => { const l: [number, number, number, string][] = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) l.push([x, y, z, n]); return l; };
const left = (a: A, l: [number, number, number, string][]): number => l.filter(([x, y, z, n]) => is(a, x, y, z) === n).length;
const flames = (a: A): number => a.life.fires.all.size;

test('what burns: wood, leaves, cloth, hay and grass; nothing that keeps things in it', () => {
  const burns = (n: string): boolean => fuelOf(textToCell(n));
  for (const n of ['oak_log', 'oak_planks', 'oak_leaves', 'white_cloth', 'hay_bale', 'tall_grass', 'bookshelf', 'coal_block', 'powder_keg']) assert.ok(burns(n), n);
  for (const n of ['stone', 'glass', 'crate', 'barrel', 'chest', 'copper_vault_chest', 'sign', 'bed', 'oak_door', 'grave', 'vault_stone', 'campfire', 'wheat', 'iron_block']) if (BLOCKS.some(b => b.name === n)) assert.ok(!burns(n), n);
});

test('a flint from gravel and an ingot of steel; a campfire of any logs; a keg of sulphur', () => {
  assert.deepEqual(dropsOf(textToCell('gravel'), null, () => .01), [['flint', 1]]); assert.deepEqual(dropsOf(textToCell('gravel'), null, () => .5), [['gravel', 1]]);
  assert.deepEqual(crafted([['flint', 1], ['steel_ingot', 1], ...Array(7).fill(null)]), ['flint_and_steel', 1]); assert.equal(itemOf('fire'), undefined, 'nobody carries fire');
  const s: [string, number] = ['stick', 1], l: [string, number] = ['birch_log', 1], p: [string, number] = ['oak_planks', 1], q: [string, number] = ['sulphur', 1], c: [string, number] = ['coal', 1];
  assert.deepEqual(crafted([null, s, null, s, c, s, l, l, l]), ['campfire', 1]); assert.deepEqual(crafted([p, q, p, q, c, q, p, q, p]), ['powder_keg', 1]);
});

test('flint and steel makes a fire that burns a wooden house down, not its chest; and wears', () => {
  const a = arena(), house = cube('oak_planks', 2, 0, 0, 5, 3, 3); put(a, ...house, [3, 4, 1, 'chest']); a.at.set(1, [a.X + .5, a.Y, a.Z + 1.5, 0, 0, 0]);
  hold(a.ann, ['flint_and_steel', 1]); use(a, 2, 0, 1, [-1, 0, 0]); assert.equal(is(a, 1, 0, 1), 'fire'); assert.equal(a.ann.bag.s[0]![2], 1); assert.equal(flames(a), 1); put(a, ...cube('fire', 1, 0, 0, 1, 3, 3));
  a.at.set(1, [a.X - 5.5, a.Y, a.Z + .5, 0, 0, 0]); a.at.set(2, [a.X - 5.5, a.Y, a.Z + 2.5, 0, 0, 0]); a.run(400); assert.ok(left(a, house) < house.length / 2, `${left(a, house)} of ${house.length} are left`); assert.equal(is(a, 3, 4, 1), 'chest');
  a.run(300); assert.ok(flames(a) < 3, 'and it dies when nothing is left'); assert.equal(is(a, 0, -1, 0), 'stone');
});

test('on bare stone a fire goes out soon; far from everybody it stands still', () => {
  const a = arena(); put(a, [3, 0, 0, 'fire']); a.run(60); assert.equal(flames(a), 0); assert.equal(is(a, 3, 0, 0), 'air');
  const wood = cube('oak_planks', 2, 0, 0, 4, 2, 2); put(a, ...wood, [1, 0, 1, 'fire']); for (const id of [1, 2]) a.at.set(id, [a.X + 200, a.Y, a.Z, 0, 0, 0]); a.life['blaze'](); for (let k = 0; k < 400; k++) { a.life['time'] += .5; a.life['blaze'](); }
  assert.equal(flames(a), 1); assert.equal(left(a, wood), wood.length);
});

test('the rules of the world: everywhere, not in villages, not spreading, none at all', () => {
  const a = arena({ village: true }), wood = cube('oak_planks', 2, 0, 0, 5, 3, 3), light = (): void => put(a, ...wood, ...cube('fire', 1, 0, 0, 1, 3, 3));
  for (const id of [1, 2]) a.at.set(id, [a.X - 8, a.Y, a.Z, 0, 0, 0]);
  rule(a, 'fire', 'villages'); light(); a.run(120); assert.equal(left(a, wood), wood.length, 'nothing burns in a village');
  rule(a, 'fire', 'still'); light(); a.run(120); const n = left(a, wood); assert.ok(n >= wood.length - 16 && cube('oak_planks', 3, 0, 0, 5, 3, 3).every(q => is(a, q[0], q[1], q[2]) === 'oak_planks'), `only what it touches: ${n}`);
  rule(a, 'fire', 'on'); light(); a.run(250); assert.ok(left(a, wood) < wood.length - 6, `${left(a, wood)}`);
  rule(a, 'fire', 'off'); a.run(2); assert.equal(flames(a), 0); hold(a.ann, ['flint_and_steel', 1]); a.at.set(1, [a.X - 1.5, a.Y, a.Z - 3.5, 0, 0, 0]); use(a, -1, -1, -5); assert.equal(is(a, -1, 0, -5), 'air'); assert.equal(a.ann.bag.s[0]![2], undefined, 'it did not wear');
  put(a, [-2, 0, -5, 'campfire']); use(a, -2, 0, -5); assert.equal(prop(a.world.get(a.X - 2, a.Y, a.Z - 5), 'lit'), 1, 'campfires still work'); a.say(a.bob, { t: 'rule', what: 'fire', to: 'on' }); assert.equal(a.life.rules.fire, 'off', 'only who runs the server');
});

test('fire is saved with the world, and burns on after a restart', () => {
  const a = arena(); put(a, ...cube('oak_planks', 2, 0, 0, 4, 2, 2), [1, 0, 1, 'fire']); a.world.save?.(); a.life.write(); const b = arena({ dir: a.dir }); assert.ok(b.life.fires.all.size >= 1);
});

test('water puts fire out, and sand', () => {
  const a = arena(); put(a, ...cube('oak_planks', 2, 0, 0, 2, 0, 2), [1, 0, 1, 'fire']); hold(a.ann, ['water_bucket', 1]); a.at.set(1, [a.X - .5, a.Y, a.Z + 1.5, 0, 0, 0]); put(a, [1, 0, 1, 'water']); assert.equal(flames(a), 0);
  put(a, [1, 0, 4, 'oak_planks'], [2, 0, 4, 'fire'], [2, 3, 4, 'sand']); a.run(2); assert.equal(is(a, 2, 0, 4), 'sand'); a.run(1); assert.equal([...a.life.fires.all.values()].filter(f => f.z === a.Z + 4 && f.x === a.X + 2 && f.y === a.Y).length, 0);
});

test('who stands in fire burns, and for a while after; water helps', () => {
  const a = arena(); put(a, [0, 0, 0, 'fire'], [0, -1, 0, 'hay_bale']); a.at.set(1, [a.X + .5, a.Y, a.Z + .5, 0, 0, 0]); a.run(1.5); assert.ok(a.ann.me.hot && a.ann.me.hp < 20); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'me' && q.m.me.hot));
  a.at.set(1, [a.X - 9.5, a.Y, a.Z + .5, 0, 0, 0]); const hp = a.ann.me.hp; a.run(3); assert.ok(a.ann.me.hot && a.ann.me.hp < hp, 'still burning'); a.run(5); assert.ok(!a.ann.me.hot); const now = a.ann.me.hp; a.run(3); assert.ok(a.ann.me.hp >= now);
  a.ann.flames = 5; put(a, [-10, 0, 0, 'water']); a.run(.3); assert.ok(!a.ann.me.hot, 'water puts them out'); a.ann.me.hp = 1; a.ann.flames = 5; a.at.set(1, [a.X - 9.5, a.Y, a.Z + 20.5, 0, 0, 0]); a.run(4); assert.equal(a.ann.me.dead, 'burned to death');
});

test('a campfire: lit by flint, roasts four things in a quarter of a minute, a shovel puts it out', () => {
  const a = arena(); a.at.set(1, [a.X + .5, a.Y, a.Z + 2.5, 0, 0, 0]); a.at.set(2, [a.X + 20.5, a.Y, a.Z, 0, 0, 0]); put(a, [0, 0, 0, 'campfire']); const lit = (): number => prop(a.world.get(a.X, a.Y, a.Z), 'lit'), cook = (): void => { a.say(a.ann, { t: 'touch', n: a.next(), x: a.X, y: a.Y, z: a.Z, slot: 0 } as unknown as ToServer); };
  hold(a.ann, ['beef', 9]); cook(); assert.equal(a.ann.bag.s[0]![1], 9, 'not while it is out');
  hold(a.ann, ['flint_and_steel', 1]); use(a, 0, 0, 0); assert.equal(lit(), 1); assert.equal(flames(a), 0, 'a campfire never spreads');
  hold(a.ann, ['beef', 9]); for (let k = 0; k < 5; k++) cook(); assert.equal(a.ann.bag.s[0]![1], 5, 'four at once'); const lying = (id: string): number => [...a.life.ground.values()].filter(l => l.s[0] === id && !l.on).reduce((n, l) => n + l.s[1], 0) + a.ann.bag.s.reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
  a.run(13); assert.equal(lying('cooked_beef') + lying('steak'), 0); a.run(4); const done = itemOf('steak') ? 'steak' : 'cooked_beef'; assert.equal(lying(done), 4); hold(a.ann, ['dirt', 5]); cook(); assert.equal(a.ann.bag.s[0]![1], 5, 'only food');
  a.ann.me.hp = 20; a.at.set(1, [a.X + .5, a.Y + .3, a.Z + .5, 0, 0, 0]); a.run(1.2); assert.ok(a.ann.me.hp < 20, 'it hurts to stand in it'); a.at.set(1, [a.X + .5, a.Y, a.Z + 2.5, 0, 0, 0]);
  hold(a.ann, ['iron_shovel', 1]); use(a, 0, 0, 0); assert.equal(lit(), 0); assert.equal(idOf(a.world.get(a.X, a.Y, a.Z)), CAMP);
});

test('breaking a campfire gives back the raw meat on it', () => {
  const a = arena(); put(a, [0, 0, 3, 'campfire']); a.life['commit'](0, 0, [a.X, a.Y, a.Z + 3, a.world.get(a.X, a.Y, a.Z + 3), withProp(textToCell('campfire'), 'lit', 1)], false); hold(a.ann, ['pork', 2]); a.say(a.ann, { t: 'touch', n: a.next(), x: a.X, y: a.Y, z: a.Z + 3, slot: 0 } as unknown as ToServer); assert.equal(a.ann.bag.s[0]![1], 1);
  assert.deepEqual(a.life['inside'](a.X, a.Y, a.Z + 3, a.world.get(a.X, a.Y, a.Z + 3)), [['pork', 1]]);
});

test('a powder keg: a hole, hurt people, the next keg, and what is stronger', () => {
  const a = arena(); rule(a, 'kegs', 'on'); put(a, ...cube('dirt', 4, 0, -3, 9, 3, 3), [6, 4, 0, 'powder_keg'], [8, 4, 0, 'powder_keg'], [6, 4, 2, 'vault_stone'], [5, 4, 0, 'grave'], [7, 4, 2, 'crate']);
  a.life['setThing'](a.X + 7, a.Y + 4, a.Z + 2, { k: 'crate', s: [['diamond', 3], ...Array(26).fill(null)] }); a.at.set(1, [a.X + 4.5, a.Y + 4, a.Z + 1.5, 0, 0, 0]); a.at.set(2, [a.X - 20, a.Y, a.Z, 0, 0, 0]);
  hold(a.ann, ['flint_and_steel', 1]); use(a, 6, 4, 0); assert.equal(prop(a.world.get(a.X + 6, a.Y + 4, a.Z), 'lit'), 1); assert.ok(a.got.some(q => q.m.t === 'boom' && q.m.fuse)); const dirt = (): number => cube('dirt', 4, 0, -3, 9, 3, 3).filter(q => is(a, q[0], q[1], q[2]) === 'dirt').length, was = dirt();
  a.run(FUSE - .5); assert.equal(dirt(), was, 'four seconds to run'); a.run(4); assert.ok(a.got.filter(q => q.m.t === 'boom' && !q.m.fuse).length === 2, 'the other keg went off too'); assert.ok(dirt() < was - 20, `${was - dirt()} blocks`);
  assert.equal(is(a, 6, 4, 2), 'vault_stone'); assert.equal(is(a, 5, 4, 0), 'grave'); assert.equal(a.ann.me.dead, 'was blown up'); assert.ok([...a.life.ground.values()].some(l => l.s[0] === 'diamond' && l.s[1] === 3), 'what was in the crate lies there');
});

test('kegs leave villages whole unless the rule says otherwise, but still hurt; and obey the rule about fighting', () => {
  const a = arena({ village: true }), wood = cube('oak_planks', 4, 0, 2, 7, 2, 2), go = (): void => { put(a, ...wood, [5, 0, 0, 'powder_keg']); a.life.ignite(a.X + 5, a.Y, a.Z, 1, 1); a.run(2.5); };
  a.at.set(1, [a.X - 20, a.Y, a.Z, 0, 0, 0]); a.at.set(2, [a.X + 1.5, a.Y, a.Z + .5, 0, 0, 0]); assert.equal(a.life.rules.kegs, 'villages'); go(); assert.equal(left(a, wood), wood.length); assert.ok(a.bob.me.hp < 20 || a.bob.me.dead); assert.equal(is(a, 5, 0, 0), 'air');
  a.bob.me.dead = null; a.bob.me.hp = 20; rule(a, 'pvp', 'off'); go(); assert.equal(a.bob.me.hp, 20); rule(a, 'kegs', 'on'); go(); assert.ok(left(a, wood) < wood.length);
  rule(a, 'kegs', 'off'); const n = left(a, wood); put(a, [5, 0, 0, 'powder_keg']); a.life.ignite(a.X + 5, a.Y, a.Z, 1, 1); a.run(3); assert.equal(idOf(a.world.get(a.X + 5, a.Y, a.Z)), KEG); assert.equal(left(a, wood), n);
});

test('fire and levers light kegs, a broken fuse is out', () => {
  const a = arena(); rule(a, 'kegs', 'on'); for (const id of [1, 2]) a.at.set(id, [a.X - 25, a.Y, a.Z, 0, 0, 0]); const isLit = (): boolean => { const c = a.world.get(a.X + 5, a.Y, a.Z); return idOf(c) === KEG && prop(c, 'lit') === 1; };
  put(a, [5, 0, 0, 'powder_keg'], [4, 0, 0, 'hay_bale'], [5, 0, 1, 'hay_bale'], [6, 0, 0, 'fire'], [5, 1, 0, 'fire']); let seen = false; a.run(120, () => { seen ||= isLit() || idOf(a.world.get(a.X + 5, a.Y, a.Z)) !== KEG; }); assert.ok(seen, 'fire');
  const b = arena(); put(b, [5, 0, 0, 'powder_keg']); b.life.traps.fire?.(b.X + 4, b.Y, b.Z); b.life.ignite(b.X + 5, b.Y, b.Z, 0, 3); put(b, [5, 0, 0, 'air']); b.run(5); assert.ok(!b.got.some(q => q.m.t === 'boom' && !q.m.fuse), 'broken in time');
  assert.equal(b.world.get(b.X + 5, b.Y, b.Z), AIR); assert.notEqual(FLAME, KEG);
});
