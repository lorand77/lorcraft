// What players do is counted from the first day on, and saved with their bags (server/deeds.ts).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { CAUSES, causeOf, climateAt, foundAt, treasureAt } from '../server/deeds.ts';
import { Store } from '../server/store.ts';
import type { Body } from '../server/survival.ts';
import { ANIMALS, HORSE } from '../src/sim/animals.ts';
import { GRID } from '../src/sim/bag.ts';
import { READY } from '../src/sim/items.ts';
import { has } from '../src/sim/trade.ts';
import { AIR, blockId, defOf, textToCell } from '../src/world/blocks.ts';
import { tombPlace } from '../src/gen/tombs.ts';
import { villagersOf } from '../src/gen/village.ts';
import { breakEdits, placeEdits } from '../src/world/placement.ts';
import { arena, hold } from './arena.ts';

type A = ReturnType<typeof arena>;
const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true }); });
const n = (a: A, who: number, what: string): number => a.life.deeds.of(who).get(what)?.n ?? 0;
const put = (a: A, x: number, y: number, z: number, t: string): void => { assert.equal(a.world.change([a.X + x, a.Y + y, a.Z + z, a.world.get(a.X + x, a.Y + y, a.Z + z), textToCell(t)], 0), null); };
const stand = (a: A, id: number, x: number, z: number, y = 0): void => { a.at.set(id, [a.X + x + .5, a.Y + y, a.Z + z + .5, 0, 0, 0]); };
const act = (a: A, b: Body, what: 'dig' | 'put', x: number, y: number, z: number, block = ''): void => {
  const h = { x: a.X + x, y: a.Y + y, z: a.Z + z, cell: a.world.get(a.X + x, a.Y + y, a.Z + z), nx: 0, ny: 1, nz: 0, fx: .5, fy: .5, fz: .5, dist: 1 }, e = what === 'dig' ? breakEdits(a.world, h) : placeEdits(a.world, h, blockId(block), 0, { x: 0, y: -999, z: 0, half: .3, tall: 1.8 }, false); assert.ok(e.length); b.dug = -999;
  a.say(b, { t: 'act', what, seq: a.next(), n: a.next(), slot: 0, h: [h.x, h.y, h.z, 0, 1, 0], fy: .5, yaw: 0, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) });
};

test('digging, building, ores and crops', () => {
  const a = arena(); stand(a, 1, 0, 0); hold(a.ann, ['iron_pickaxe', 1]);
  put(a, 2, 0, 0, 'iron_ore'); act(a, a.ann, 'dig', 2, 0, 0); put(a, 2, 0, 0, 'stone'); act(a, a.ann, 'dig', 2, 0, 0); assert.deepEqual(['dug:iron_ore', 'mined:iron_ore', 'dug:stone', 'mined:stone'].map(q => n(a, 1, q)), [1, 1, 1, 0]);
  hold(a.ann, null); put(a, 2, 0, 0, 'iron_ore'); act(a, a.ann, 'dig', 2, 0, 0); assert.deepEqual([n(a, 1, 'dug:iron_ore'), n(a, 1, 'mined:iron_ore')], [2, 1], 'by hand it gives nothing');
  put(a, 3, -1, 0, 'farmland'); put(a, 3, 0, 0, 'wheat_crop[age=7]'); act(a, a.ann, 'dig', 3, 0, 0); put(a, 3, 0, 0, 'wheat_crop[age=2]'); act(a, a.ann, 'dig', 3, 0, 0); assert.deepEqual([n(a, 1, 'dug:wheat_crop'), n(a, 1, 'harvested:wheat_crop')], [2, 1]);
  put(a, 1, 0, 0, 'oak_door[facing=south,part=lower]'); put(a, 1, 1, 0, 'oak_door[facing=south,part=upper]'); act(a, a.ann, 'dig', 1, 0, 0); assert.equal(n(a, 1, 'dug:oak_door'), 1, 'a door is one');
  hold(a.ann, ['oak_planks', 5]); act(a, a.ann, 'put', -2, -1, 0, 'oak_planks'); assert.equal(n(a, 1, 'placed:oak_planks'), 1);
  const was = [...a.life.deeds.of(1)].join(); a.say(a.ann, { t: 'act', what: 'dig', seq: 1, n: a.next(), slot: 0, h: [a.X + 20, a.Y - 1, a.Z, 0, 1, 0], fy: .5, yaw: 0, e: [a.X + 20, a.Y - 1, a.Z, textToCell('stone'), AIR] }); assert.equal([...a.life.deeds.of(1)].join(), was, 'what the server refuses does not count');
  assert.equal(a.life.deeds.of(2).size, 0, 'Bob did nothing');
});
test('making, mending, melting, roasting and eating', () => {
  const a = arena(), op = (...o: unknown[]): void => { assert.ok(a.say(a.ann, { t: 'op', n: a.next(), op: o as never })); }; stand(a, 1, 0, 0); stand(a, 2, -20, -20);
  hold(a.ann); a.ann.bag.s[GRID] = ['oak_log', 3]; op('make', true); assert.equal(n(a, 1, 'made:oak_planks'), 12); assert.equal(n(a, 1, 'had:oak_planks'), 1);
  a.ann.bag.s[GRID] = ['oak_log', 1]; op('make', false); assert.equal(n(a, 1, 'made:oak_planks'), 16); op('close');
  hold(a.ann); a.ann.bag.s[GRID] = ['iron_pickaxe', 1, 200]; a.ann.bag.s[GRID + 1] = ['iron_pickaxe', 1, 200]; op('make', 'bag'); assert.deepEqual([n(a, 1, 'mended:iron_pickaxe'), n(a, 1, 'made:iron_pickaxe')], [1, 0]);
  put(a, 2, 0, 0, 'furnace'); a.say(a.ann, { t: 'touch', n: a.next(), x: a.X + 2, y: a.Y, z: a.Z, slot: 0 }); const t = a.life.things.get(`${a.X + 2},${a.Y},${a.Z}`)!; assert.ok(t.k === 'furnace'); t.s[READY] = ['iron_ingot', 5];
  op('click', 51 + READY, true); assert.equal(n(a, 1, 'melted:iron_ingot'), 3); op('click', 10, false); op('quick', 51 + READY); assert.equal(n(a, 1, 'melted:iron_ingot'), 5); op('quick', 10); op('close'); assert.equal(n(a, 1, 'melted:iron_ingot'), 5);
  put(a, 0, 0, 2, 'campfire[lit=yes]'); hold(a.ann, ['mutton', 2]); a.say(a.ann, { t: 'touch', n: a.next(), x: a.X, y: a.Y, z: a.Z + 2, slot: 0 }); assert.equal(n(a, 1, 'roasted:cooked_mutton'), 1);
  hold(a.ann, ['bread', 2]); a.ann.me.food = 5; a.ann.ate = -99; a.say(a.ann, { t: 'eat', n: a.next(), slot: 0 }); a.say(a.ann, { t: 'eat', n: a.next(), slot: 0 }); assert.equal(n(a, 1, 'ate:bread'), 1, 'the second was too early');
});
test('kills, by hand, with an arrow and with TNT, and what somebody died of', () => {
  const a = arena(), beast = (kind: number, x: number): void => { const q = a.life.animals.add(kind, a.X + x + .5, a.Y, a.Z + .5); q.hp = 1; }; stand(a, 1, 0, 0); stand(a, 2, -20, -20); hold(a.ann, ['iron_sword', 1]);
  beast(0, 2); a.say(a.ann, { t: 'hit', n: a.next(), what: 'animal', id: [...a.life.animals.all.keys()].at(-1)!, slot: 0 } as never); assert.equal(n(a, 1, 'killed:cow'), 1);
  hold(a.ann, ['bow', 1], ['arrow', 3]); beast(3, 6); a.at.set(1, [a.X + .5, a.Y, a.Z + .5, Math.PI / 2, 0, 0]); a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull: 1, d: [.99649, -.08371, 0] }); a.run(1.5, () => { const w = [...a.life.animals.all.values()].find(q => q.kind === 3); if (w) Object.assign(w, { x: a.X + 6.5, z: a.Z + .5 }); }); assert.equal(n(a, 1, 'killed:wolf'), 1);
  stand(a, 2, 2, 0); a.bob.me.hp = 1; a.bob.safe = 0; hold(a.ann, ['iron_sword', 1]); a.say(a.ann, { t: 'hit', n: a.next(), what: 'player', id: 2, slot: 0 } as never); assert.ok(a.bob.me.dead); assert.deepEqual([n(a, 1, 'killed:player'), n(a, 2, 'died:player')], [1, 1]);
  a.ann.me.hp = 1; a.life.fight.bang(a.X + 1.5, a.Y + .5, a.Z + .5, 1); assert.ok(a.ann.me.dead); assert.deepEqual([n(a, 1, 'died:tnt'), n(a, 1, 'killed:player')], [1, 1], 'your own TNT is no fight');
  const b = arena(); stand(b, 1, 0, 0); b.say(b.ann, { t: 'fall', n: b.next(), h: 60 } as never); assert.equal(n(b, 1, 'died:fall'), 1); b.say(b.ann, { t: 'fall', n: b.next(), h: 60 } as never); assert.equal(n(b, 1, 'died:fall'), 1, 'dead is dead');
});
test('every way to die that the server knows has a word of its own, and the words never change', () => {
  const text = ['survival', 'fight'].map(f => readFileSync(new URL(`../server/${f}.ts`, import.meta.url), 'utf8')).join('\n'), l = [...text.matchAll(/\.(?:hurt|strike|harm)\([^;`]*?'((?:was|fell|burned|stood|stepped|drowned|tested)[^']*)'/g)].map(m => m[1]); assert.ok(l.length >= 11, `${l.length}`);
  for (const q of [...l, 'fell from a high place', 'was blown up', ...ANIMALS.flatMap(a => a.fierce?.did ?? [])]) assert.notEqual(causeOf(q), 'other', q);
  assert.equal(causeOf('was smothered by sand'), 'smothered'); assert.deepEqual([...new Set(Object.values(CAUSES))].sort(), ['bear', 'bees', 'boar', 'cactus', 'campfire', 'drowned', 'fall', 'fire', 'lava', 'shark', 'spider', 'spikes', 'test', 'tnt', 'trap', 'void', 'wolf']);
  assert.deepEqual(ANIMALS.slice(0, 11).map(a => a.name.toLowerCase()), ['cow', 'sheep', 'chicken', 'wolf', 'bear', 'boar', 'horse', 'spider', 'bat', 'fish', 'shark'], 'these names are stored');
});
test('ways: on foot, swimming, on a horse, in a minecart, in a boat; time only while somebody does something', () => {
  const a = arena(); stand(a, 1, 0, 0); stand(a, 2, -20, -20); a.life.moved(1, 3); a.life.moved(1, 2.5); assert.equal(n(a, 1, 'went:foot'), 5.5);
  put(a, 0, 0, 0, 'water'); put(a, 0, 1, 0, 'water'); a.life.moved(1, 2); assert.deepEqual([n(a, 1, 'went:swim'), n(a, 1, 'went:foot')], [2, 5.5]); put(a, 0, 0, 0, 'air'); put(a, 0, 1, 0, 'air');
  const h = a.life.animals.add(HORSE, a.X + 1, a.Y, a.Z + .5); Object.assign(h.tack!, { tame: true, saddle: true }); a.say(a.ann, { t: 'mount', id: h.id }); a.life.moved(1, 7); assert.equal(n(a, 1, 'went:horse'), 7); a.say(a.ann, { t: 'mount', id: 0 });
  put(a, 2, 0, 0, 'rail'); hold(a.ann, ['minecart', 1]); a.say(a.ann, { t: 'cart', n: a.next(), x: a.X + 2, y: a.Y, z: a.Z, slot: 0 }); a.say(a.ann, { t: 'ride', id: a.life.carts.list().length && [...a.life.carts.all.keys()][0] }); a.life.moved(1, 4); assert.equal(n(a, 1, 'went:cart'), 4); a.say(a.ann, { t: 'ride', id: 0 });
  hold(a.ann, ['boat', 1]); a.say(a.ann, { t: 'boat', n: a.next(), x: a.X, y: a.Y - 1, z: a.Z - 3, yaw: 0, slot: 0 }); a.say(a.ann, { t: 'board', id: [...a.life.boats.all.keys()][0] }); a.life.moved(1, 6); assert.equal(n(a, 1, 'went:boat'), 6); a.say(a.ann, { t: 'board', id: 0 });
  a.ann.me.dead = 'x'; a.life.moved(1, 9); assert.equal(n(a, 1, 'went:foot'), 5.5); a.ann.me.dead = null;
  const t0 = n(a, 1, 'time'); a.run(3); assert.ok(Math.abs(n(a, 1, 'time') - t0 - 3) < .01); a.ann.busy -= 400; a.run(3); assert.ok(Math.abs(n(a, 1, 'time') - t0 - 3) < .01, 'away'); a.life.moved(1, 1); a.run(1); assert.ok(Math.abs(n(a, 1, 'time') - t0 - 4) < .01);
});
test('a horse is tamed, calves are born, a sheep is shorn, a night slept through', () => {
  const a = arena(); stand(a, 1, 0, 0); stand(a, 2, -20, -20); const h = a.life.animals.add(HORSE, a.X + 1, a.Y, a.Z + .5); h.tack!.trust = 100; a.say(a.ann, { t: 'mount', id: h.id }); a.run(5); assert.equal(n(a, 1, 'tamed:horse'), 1);
  a.say(a.ann, { t: 'mount', id: 0 }); hold(a.ann, ['wheat', 5], ['shears', 1]); const c = [0, 1].map(i => a.life.animals.add(0, a.X + 2 + i * .8, a.Y, a.Z + .5)); for (const q of c) a.say(a.ann, { t: 'feed', n: a.next(), id: q.id, slot: 0 }); a.run(4); assert.equal(n(a, 1, 'bred:cow'), 1);
  const s = a.life.animals.add(1, a.X + 1, a.Y, a.Z + 1); for (let i = 0; i < 2; i++) a.say(a.ann, { t: 'feed', n: a.next(), id: s.id, slot: 1 }); assert.equal(n(a, 1, 'sheared:sheep'), 1);
  a.night(); a.ann.me.asleep = true; a.run(5); assert.equal(n(a, 1, 'slept'), 1); assert.equal(n(a, 2, 'slept'), 0);
});
test('coins at a trader and at the smith: what is sold, bought, earned and spent', () => {
  const a = arena({ village: true }), m = a.world.maker, l = m.sites.near('village', a.X - 5, a.Z - 5, a.X + 5, a.Z + 5).flatMap(s => villagersOf(s, m.buildings)), v = l.find(q => q.trade === 'smith')!; a.at.set(1, [v.x + 1, v.y, v.z, 0, 0, 0]); stand(a, 2, 200, 200);
  hold(a.ann, ['copper_ingot', 10]); a.life.bagTo(a.ann); const trade = (what: string, sell: boolean, of: number): void => { a.say(a.ann, { t: 'trade', n: a.next(), what, sell, of, who: v.n }); }; trade('copper_ingot', true, 4); const got = has(a.ann.bag, 'coin'); assert.ok(got > 0); assert.deepEqual([n(a, 1, 'sold:copper_ingot'), n(a, 1, 'coins:earned')], [4, got]);
  trade('copper_ingot', false, 1); const left = has(a.ann.bag, 'coin'); assert.deepEqual([n(a, 1, 'bought:copper_ingot'), n(a, 1, 'coins:spent')], [1, got - left]); trade('copper_ingot', false, 64); const now = has(a.ann.bag, 'coin'); assert.equal(n(a, 1, 'coins:spent'), got - now, 'as many as there were coins for'); trade('diamond', true, 1); assert.equal(n(a, 1, 'sold:diamond'), 0);
  hold(a.ann, ['iron_sword', 1], ['coin', 500], ['diamond', 20], ['emerald', 20], ['silver_ingot', 20]); a.ann.me.xp = 99999; a.say(a.ann, { t: 'improve', n: a.next(), place: 0, what: 'hunt', who: v.n }); assert.equal(n(a, 1, 'improved:hunt'), 1); assert.equal(n(a, 1, 'coins:spent'), got - now + 500 - has(a.ann.bag, 'coin'));
});
test('structures: each one once, with its place; climates; a buried treasure at its chest', () => {
  const a = arena(), m = a.world.maker, v = m.sites.spawn(), y = m.ground(v.x, v.z) + 1;
  assert.ok(foundAt(m, v.x, y, v.z).includes(`village:${v.x},${v.z}`)); assert.ok(!foundAt(m, v.x + 300, y, v.z).includes(`village:${v.x},${v.z}`)); assert.ok(!foundAt(m, v.x, -40, v.z).some(q => q.startsWith('village')));
  for (const kind of ['mine', 'geode', 'crater'] as const) { const s = m.sites.closest(kind, v.x, v.z, 3000)!; assert.ok(foundAt(m, s.x + .5, s.y + .5, s.z + .5).includes(`${kind}:${s.x},${s.z}`), kind); assert.ok(!foundAt(m, s.x + 90, s.y, s.z).includes(`${kind}:${s.x},${s.z}`)); }
  for (const kind of ['ship', 'castle', 'ghost'] as const) { const s = m.sites.closest(kind, v.x, v.z, 6000)!; assert.ok(!foundAt(m, s.x, s.y + 1, s.z).some(q => q.startsWith(kind)), `a world without that design has no ${kind}`); }
  assert.equal(treasureAt(m, v.x, y, v.z), null); assert.equal(climateAt(m, v.x, -40, v.z), null); assert.match(climateAt(m, v.x, y, v.z)!, /^[a-z_]+$/);
  a.at.set(1, [v.x + .5, y, v.z + .5, 0, 0, 0]); a.run(3); assert.equal(n(a, 1, `found:village:${v.x},${v.z}`), 1); assert.equal([...a.life.deeds.of(1).keys()].filter(k => k.startsWith('been:')).length, 1); a.run(3); assert.equal(n(a, 1, `found:village:${v.x},${v.z}`), 1);
});
test('with the designs in the world: ships, castles, ghost towns, tombs, cities and the chest of a treasure', () => {
  const a = arena({ designs: ['ship', 'treasure', 'castle', 'egyptian-tomb', 'large-pyramid', 'square-house'] }), m = a.world.maker, v = m.sites.spawn(), at = (x: number, y: number, z: number): string => foundAt(m, x, y, z).join(' ');
  for (const kind of ['ship', 'castle', 'ghost', 'city'] as const) { assert.ok(m.buildings[kind === 'ghost' ? 'house' : kind === 'city' ? 'pyramid' : kind].length, kind); const s = m.sites.closest(kind, v.x, v.z, 6000)!; assert.ok(at(s.x, kind === 'ship' ? s.y + 3 : m.ground(s.x, s.z) + 1, s.z).includes(`${kind}:${s.x},${s.z}`), kind); }
  const t = m.sites.near('tombs', v.x - 6000, v.z - 6000, v.x + 6000, v.z + 6000).flatMap(s => m.tombs(s))[0], [x, z] = tombPlace(t, t.door, 3); assert.equal(at(x + .5, t.y, z + .5), `tomb:${t.x},${t.z}`);
  const s = m.sites.closest('treasure', v.x, v.z, 3000)!, w = a.world; let c: [number, number, number] | null = null; for (let u = -3; u <= 3; u++) for (let q = -3; q <= 3; q++) for (let y = s.y - 12; y < s.y + 6; y++) if (defOf(w.get(s.x + u, y, s.z + q)).name === 'chest') c = [s.x + u, y, s.z + q];
  assert.ok(c, 'its chest'); a.at.set(1, [c[0] + .5, c[1] + 2, c[2] + .5, 0, 0, 0]); a.run(2); assert.ok(![...a.life.deeds.of(1).keys()].some(k => k.startsWith('found:treasure')), 'not by walking over it'); for (const k of [1, 2]) { void k; a.say(a.ann, { t: 'touch', n: a.next(), x: c[0], y: c[1], z: c[2], slot: 0 }); } assert.equal(n(a, 1, `found:treasure:${s.x},${s.z}`), 1);
});
test('it is saved with the bags: a restart keeps it, a failed save neither loses nor doubles', () => {
  const a = arena(); stand(a, 1, 0, 0); stand(a, 2, -20, -20); hold(a.ann, null); const dig = (): void => { put(a, 2, 0, 0, 'dirt'); act(a, a.ann, 'dig', 2, 0, 0); }, save = (): void => a.world.save(() => a.life.write()); dig(); dig(); save(); const first = a.life.deeds.of(1).get('dug:dirt')!.first;
  dig(); const run = a.store.run.bind(a.store); a.store.run = (t, ...v) => { if (t.includes('players') || t.includes('meta')) throw new Error('database or disk is full'); return run(t, ...v); }; assert.throws(save); a.life.unwrite(); a.store.run = run;
  const read = (): number | undefined => a.store.one<{ n: number }>("SELECT n FROM deeds WHERE player = 1 AND what = 'dug:dirt'")?.n; assert.equal(read(), 2, 'nothing of a save that failed stays'); save(); assert.equal(read(), 3); save(); assert.equal(read(), 3);
  const b = arena({ dir: a.dir }); assert.deepEqual(b.life.deeds.of(1).get('dug:dirt'), { n: 3, first }); assert.ok(!b.got.concat(a.got).some(q => JSON.stringify(q.m).includes('dug:')), 'no browser hears of it');
});
test('a world from before 2 January 2027 gets its table', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lorcraft-deeds-')); dirs.push(dir); new Store(dir).close(); const db = new DatabaseSync(join(dir, 'lorcraft.db')); db.exec('DROP TABLE deeds'); db.close();
  const s = new Store(dir); s.run('INSERT INTO deeds VALUES (1, ?, 1, 1)', 'slept'); assert.equal(s.all('SELECT * FROM deeds').length, 1); s.close();
});
