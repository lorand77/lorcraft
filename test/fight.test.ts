// Fighting: wolves, bears and boars, arrows, players against players, and villagers. Without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ServerWorld } from '../server/world.ts';
import { Store } from '../server/store.ts';
import { Survival, type Body, type Host } from '../server/survival.ts';
import { villagersOf } from '../src/gen/village.ts';
import type { Place, ToBrowser, ToServer } from '../src/net/protocol.ts';
import { DAY_PART, DAY_SECONDS } from '../src/net/protocol.ts';
import { ANIMALS, BEAR, BOAR, WOLF } from '../src/sim/animals.ts';
import { arrowAt, DRAW, shootFrom, toPeople } from '../src/sim/arrow.ts';
import { Bag } from '../src/sim/bag.ts';
import { crafted } from '../src/sim/craft.ts';
import type { Slot } from '../src/sim/items.ts';
import { ANGER, has, moodOf, priceOf, PRICES, trade } from '../src/sim/trade.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';

const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true }); });
/** A world with a stone floor high in the air, 60 x 60, far from any village; Ann (1) and Bob (2) on it. */
function arena(o: { pvp?: boolean; dir?: string; village?: boolean } = {}) {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'lorcraft-fight-')); if (!o.dir) dirs.push(dir);
  const store = new Store(dir), world = new ServerWorld(store, 'fightland', []), at = new Map<number, Place>(), got: { to: number; m: ToBrowser }[] = [];
  const host: Host = { send: (to, m) => { got.push({ to, m }); }, tell: m => { got.push({ to: 0, m }); }, commit: (by, _seq, e, log) => world.change(e, by, log ?? true), refuse: () => {}, place: id => at.get(id) ?? null, move: (id, p) => { at.set(id, p); } };
  const life = new Survival(world, store, host, { death: 'keep', test: true, pvp: o.pvp ?? true }), v = world.maker.sites.spawn();
  let X = v.x, Z = v.z; const Y = 200; if (!o.village) while (world.maker.sites.closest('village', X, Z, 150)) X += 40;
  const e: number[] = []; for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) e.push(X + x, Y - 1, Z + z, AIR, textToCell('stone')); if (!o.dir) assert.equal(world.change(e, 0), null);
  for (const [id, name] of [[1, 'Ann'], [2, 'Bob']] as const) { life.join(id, name, id === 1, store.one<{ life: string }>('SELECT life FROM players WHERE id = ?', id)?.life ?? null); at.set(id, [X + .5 + (id - 1) * 3, Y, Z + .5, Math.PI / 2, 0, 0]); }
  const ann = life.bodies.get(1)!, bob = life.bodies.get(2)!, say = (b: Body, m: ToServer): boolean => { b.hits = b.shot = -99; return life.hear(b.id, m); }; ann.safe = bob.safe = 0; let n = 0;
  const run = (seconds: number, each: () => void = () => {}): void => { for (let k = 0; k < seconds * 10; k++) { life.tick(.1); each(); } };
  return { life, world, store, at, got, ann, bob, say, run, X, Y, Z, dir, next: () => ++n, night: () => { life.time = DAY_SECONDS * (DAY_PART + .05); }, day: () => { life.time = DAY_SECONDS * .2; } };
}
const hold = (b: Body, ...s: Slot[]): void => { b.bag.s.fill(null); s.forEach((q, i) => { b.bag.s[i] = q; }); };

test('swords and axes hurt people, hands and blocks do not, and the other is thrown back', () => {
  const a = arena(); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]);
  const hit = (): void => { a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); };
  hit(); hold(a.ann, ['dirt', 5]); hit(); hold(a.ann, ['iron_pickaxe', 1]); hit(); assert.equal(a.bob.me.hp, 20);
  hold(a.ann, ['iron_sword', 1]); hit(); assert.equal(a.bob.me.hp, 20 - toPeople(7)); assert.equal(a.ann.bag.s[0]![2], 1, 'the sword wears');
  const push = a.got.find(q => q.to === 2 && q.m.t === 'push')!.m as Extract<ToBrowser, { t: 'push' }>; assert.ok(push.v[0] > 5 && push.v[1] > 2 && Math.abs(push.v[2]) < .01, 'away from Ann');
  a.ann.hits = performance.now() / 1000; a.life.hear(1, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); assert.equal(a.bob.me.hp, 20 - toPeople(7), 'not twice at once');
  a.at.set(2, [a.X + 9, a.Y, a.Z + .5, 0, 0, 0]); hit(); assert.equal(a.bob.me.hp, 20 - toPeople(7), 'too far away'); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]);
  const wall = [0, 1, 2].flatMap(u => [-1, 0, 1].flatMap(z => [a.X + 1, a.Y + u, a.Z + z, AIR, textToCell('stone')])); a.world.change(wall, 0); hit(); assert.equal(a.bob.me.hp, 20 - toPeople(7), 'not through a wall'); for (let i = 0; i < wall.length; i += 5) [wall[i + 3], wall[i + 4]] = [wall[i + 4], wall[i + 3]]; a.world.change(wall, 0);
  for (let k = 0; k < 4; k++) hit(); assert.equal(a.bob.me.dead, 'was killed by Ann'); assert.ok(a.got.some(q => q.m.t === 'said' && q.m.text === 'Bob was killed by Ann'));
  a.life.hear(2, { t: 'respawn' }); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]); hit(); assert.equal(a.bob.me.hp, 20, 'safe for a moment after coming back');
  hold(a.bob, ['stone_axe', 1]); a.say(a.bob, { t: 'hit', what: 'player', id: 1, home: 0, slot: 0 }); assert.ok(a.ann.me.hp < 20); hit(); assert.ok(a.bob.me.hp < 20, 'but not if you fight yourself');
});

test('no fighting between players in a village, or anywhere when it is switched off', () => {
  for (const o of [{ village: true }, { pvp: false }]) { const a = arena(o); hold(a.ann, ['steel_sword', 1], ['bow', 1], ['arrow', 9]); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]); a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); a.say(a.ann, { t: 'shoot', n: 1, slot: 1, pull: 1, d: [1, 0, 0] }); a.run(.5); assert.equal(a.bob.me.hp, 20); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'tell')); assert.equal(has(a.ann.bag, 'arrow'), 8); }
});

test('arrows: they cost an arrow, fall in a curve, stop at walls and hurt whom they hit', () => {
  const a = arena(), shoot = (d: [number, number, number], pull = 1): void => { a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull, d }); };
  shoot([1, 0, 0]); hold(a.ann, ['bow', 1]); shoot([1, 0, 0]); assert.ok(!a.got.some(q => q.m.t === 'shot'), 'no bow, no arrows: nothing');
  hold(a.ann, ['bow', 1], ['arrow', 20]); shoot([1, 0, 0], .05); assert.equal(has(a.ann.bag, 'arrow'), 20, 'hardly drawn'); shoot([1, 0, 0]); assert.equal(has(a.ann.bag, 'arrow'), 19); assert.equal(a.ann.bag.s[0]![2], 1);
  a.run(.4); assert.equal(a.bob.me.hp, 20 - toPeople(8)); assert.ok(a.got.some(q => q.m.t === 'stuck' && !q.m.block)); shoot([1, 0, 0], .3); a.run(.6); assert.equal(a.bob.me.hp, 20 - toPeople(8) - toPeople(3), 'half drawn hurts less');
  a.ann.shot = performance.now() / 1000; a.life.hear(1, { t: 'shoot', n: a.next(), slot: 0, pull: 1, d: [1, 0, 0] }); assert.equal(has(a.ann.bag, 'arrow'), 18, 'drawing takes time');
  a.world.change([a.X + 2, a.Y + 1, a.Z, AIR, textToCell('stone')], 0); a.got.length = 0; shoot([1, 0, 0]); a.run(.4); const s = a.got.find(q => q.m.t === 'stuck')!.m as Extract<ToBrowser, { t: 'stuck' }>; assert.ok(s.block && Math.abs(s.at[0] - a.X - 2) < .3, 'stuck in the wall'); assert.equal(a.bob.me.hp, 20 - toPeople(8) - toPeople(3));
  const f = shootFrom(0, 0, 0, [1, 0, 0], 1), far = arrowAt(f, 1); assert.ok(far[0] > 30 && far[1] < -5); assert.equal(a.say(a.ann, { t: 'shoot', n: a.next(), slot: 0, pull: NaN, d: [1, 0, 0] }), false, 'nonsense is thrown out');
  const cow = a.life.animals.add(0, a.X - 6, a.Y, a.Z + .5); shoot([-1, -.02, 0]); a.run(.4); assert.ok(cow.hp < ANIMALS[0].hp && cow.flee > 0); assert.ok(DRAW > .5);
});

test('a bear warns, attacks who comes close, and gives up', () => {
  const a = arena(); a.at.set(2, [a.X + 29, a.Y, a.Z + 29, 0, 0, 0]); const bear = a.life.animals.add(BEAR, a.X + 11.5, a.Y, a.Z + .5);
  let growled = false; a.run(1, () => { growled ||= bear.voice > 0; bear.x = a.X + 11.5; bear.z = a.Z + .5; }); assert.ok(growled, 'a warning from further away'); assert.equal(bear.does, 'calm'); assert.equal(a.ann.me.hp, 20);
  bear.x = a.X + 6; bear.left = 0; bear.wait = 9; bear.walking = false; a.run(4); assert.ok(a.ann.me.hp <= 15, `${a.ann.me.hp}`); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'push'));
  a.ann.me.hp = 20; a.at.set(1, [a.X - 28, a.Y, a.Z - 28, 0, 0, 0]); a.run(1); assert.equal(bear.does, 'calm', 'too far away: it stops');
  hold(a.ann, ['nickel_steel_sword', 1]); for (let k = 0; k < 4; k++) { a.at.set(1, [bear.x + 1.5, a.Y, bear.z, 0, 0, 0]); a.say(a.ann, { t: 'hit', what: 'animal', id: bear.id, home: 0, slot: 0 }); } assert.ok(!a.life.animals.all.has(bear.id)); assert.ok([...a.life.ground.values()].some(t => t.s[0] === 'fur'));
  // A wall keeps it out.
  const b = arena(); b.at.set(2, [b.X + 29, b.Y, b.Z + 29, 0, 0, 0]); const e: number[] = []; for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 2) for (let u = 0; u < 3; u++) e.push(b.X + x, b.Y + u, b.Z + z, AIR, textToCell('stone')); b.world.change(e, 0);
  b.life.animals.add(BEAR, b.X + 5, b.Y, b.Z + .5); b.run(12); assert.equal(b.ann.me.hp, 20, 'behind walls you are safe');
});

test('a boar runs straight at you and throws you far', () => {
  const a = arena(); a.at.set(2, [a.X + 29, a.Y, a.Z + 29, 0, 0, 0]); const boar = a.life.animals.add(BOAR, a.X + 4.5, a.Y, a.Z + .5); boar.wait = 9; let charged = false; a.run(3, () => { charged ||= boar.does === 'charge'; }); assert.ok(charged); assert.ok(a.ann.me.hp <= 17 && a.ann.me.hp >= 11, `${a.ann.me.hp}`);
  const push = a.got.find(q => q.to === 1 && q.m.t === 'push')!.m as Extract<ToBrowser, { t: 'push' }>; assert.ok(Math.hypot(push.v[0], push.v[2]) > 9);
  const c = arena(); c.at.set(2, [c.X + 29, c.Y, c.Z + 29, 0, 0, 0]); const calm = c.life.animals.add(BOAR, c.X + 15, c.Y, c.Z); c.run(1); assert.equal(calm.does, 'calm', 'far away it does nothing');
});

test('wolves come as a pack at night, circle and bite, run when half are dead, and are gone in the morning', () => {
  const a = arena(), A = a.life.animals; a.night(); a.at.set(2, [a.X + 29, a.Y, a.Z + 29, 0, 0, 0]);
  const pack = (n: number): void => { const p = { size: n, all: [] as ReturnType<typeof A.add>[] }; for (let k = 0; k < n; k++) { const w = A.add(WOLF, a.X + 12, a.Y, a.Z - 3 + k * 2); w.pack = p; p.all.push(w); } }, wolves = (): number => [...A.all.values()].filter(w => w.kind === WOLF).length;
  pack(4); const seen = new Set<string>(); a.run(14, () => { for (const w of A.all.values()) seen.add(w.does); }); assert.ok(seen.has('circle') && seen.has('dash') && seen.has('back'), [...seen].join()); assert.ok(a.ann.me.hp < 20 || a.ann.me.dead, `${a.ann.me.hp}`);
  a.ann.me = { hp: 20, food: 20, air: 15, dead: null, asleep: false }; const two = [...A.all.values()].filter(w => w.kind === WOLF).slice(0, 2); for (const w of two) A.hit(w, a.X, a.Z, 99, 1); assert.ok([...A.all.values()].filter(w => w.pack).every(w => w.does === 'flee')); a.run(15); assert.equal(wolves(), 0, 'they ran away');
  pack(3); a.day(); a.run(15); assert.equal(wolves(), 0, 'gone in the morning'); a.life.write(true); assert.equal(a.store.all('SELECT * FROM animals WHERE kind = 3').length, 0, 'never stored');
});

test('wolves come only into woods and snow, away from villages and lamps; bears and boars live where they should', () => {
  const a = arena(), A = a.life.animals, m = a.world.maker, v = m.sites.spawn(); let came = 0, tried = 0;
  for (let k = 0; k < 500 && came < 5; k++) { const x = v.x + (k * 37 % 60 - 30) * 40, z = v.z + (k * 53 % 60 - 30) * 40; tried++; if (!A.prowl({ id: 1, x, y: m.ground(x, z) + 1, z, ok: true, sneaks: false })) continue; came++; for (const w of A.all.values()) { assert.equal(w.kind, WOLF); assert.equal(m.sites.closest('village', w.x, w.z, 100), null); } assert.ok(A.all.size >= 2 && A.all.size <= 5); A.all.clear(); }
  assert.ok(came >= 5, `${came} of ${tried}`); assert.equal(A.prowl({ id: 1, x: v.x, y: v.y + 1, z: v.z, ok: true, sneaks: false }), false, 'never in a village');
  const n = new Map<string, number>(); for (let k = 0; k < 400; k++) A.populate(v.x + (k % 20 - 10) * 60, v.z + (Math.floor(k / 20) - 10) * 60, 5); for (const q of A.all.values()) { n.set(ANIMALS[q.kind].name, (n.get(ANIMALS[q.kind].name) ?? 0) + 1); if (q.kind > 2) assert.equal(m.sites.closest('village', q.x, q.z, 95), null); }
  console.log('animals in 1.4 km2:', [...n].map(q => q.join(' ')).join(', ')); assert.ok(n.get('Cow') && n.get('Bear') && n.get('Boar') && !n.has('Wolf')); assert.ok(n.get('Boar')! < n.get('Cow')!);
});

test('villagers can be hurt and killed; their village asks more, then refuses, and forgets in time', () => {
  const a = arena({ village: true }), m = a.world.maker, v = m.sites.near('village', a.X - 5, a.Z - 5, a.X + 5, a.Z + 5).flatMap(s => villagersOf(s, m.buildings)).find(q => q.trader)!; a.at.set(1, [v.x + 1.5, v.y, v.z, 0, 0, 0]); a.at.set(2, [v.x - 1.5, v.y, v.z, 0, 0, 0]);
  const hit = (): void => { a.say(a.ann, { t: 'hit', what: 'folk', id: v.n, home: v.home, slot: 0 }); }, F = a.life.fight, buy = (b: Body): number => { hold(b, ['stone_sword', 1], ['coin', 100]); a.life.hear(b.id, { t: 'trade', n: a.next(), what: 'iron_ingot', sell: false, of: 1 }); return 100 - has(b.bag, 'coin'); };
  assert.equal(buy(a.ann), 6); hit(); assert.equal(F.mood(a.ann, v.home), 1); assert.equal(buy(a.ann), 9, 'dearer'); assert.equal(buy(a.bob), 6, 'only for who did it'); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'moods'));
  for (let k = 0; k < 3; k++) hit(); assert.ok(F.gone.includes(`${v.home}/${v.n}`)); assert.equal(F.mood(a.ann, v.home), 2); assert.ok(a.got.some(q => q.m.t === 'said' && /was killed by Ann/.test(q.m.text))); assert.equal(buy(a.bob), 0, 'nobody at the stall');
  a.ann.dirty = true; a.store.run('INSERT INTO players (id, name, key, pass, created) VALUES (1, \'Ann\', \'ann\', \'x\', 0)'); a.life.write(true); const b = arena({ village: true, dir: a.dir }); assert.ok(b.life.fight.gone.includes(`${v.home}/${v.n}`), 'remembered after a restart'); assert.equal(b.life.fight.mood(b.ann, v.home), 2);
  b.life.time += DAY_SECONDS * 3; for (let k = 0; k < 51; k++) b.life.fight.tick(.1, k); assert.equal(b.life.fight.gone.length, 0, 'somebody new came'); assert.equal(b.life.fight.mood(b.ann, v.home), 0, 'and it is forgotten');
});

test('prices when a village is angry, and the recipes for bow and arrows', () => {
  for (const id of Object.keys(PRICES)) for (const q of [0, 1] as const) { const p = priceOf(id, q); assert.ok(p.asks > p.gives && p.gives >= 1 && Number.isInteger(p.asks), id); if (q) assert.ok(p.asks > PRICES[id].asks && p.gives <= PRICES[id].gives); }
  assert.deepEqual([moodOf(0), moodOf(ANGER.hit), moodOf(ANGER.hit + ANGER.kill)], [0, 1, 2]); const b = new Bag(); b.add(['coin', 100]); assert.equal(trade(b, 'iron_ingot', false, 1, 2), 0);
  const s: Slot = ['stick', 1], _ = null; assert.deepEqual(crafted([s, _, _, ['leather', 1], s, _, s, _, _]), ['bow', 1]); assert.deepEqual(crafted([['cobblestone', 1], _, _, s, _, _, ['feather', 1], _, _]), ['arrow', 6]);
});
