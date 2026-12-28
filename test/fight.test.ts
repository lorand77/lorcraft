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
import type { Place, Pvp, ToBrowser, ToServer } from '../src/net/protocol.ts';
import { DAY_PART, DAY_SECONDS } from '../src/net/protocol.ts';
import { ANIMALS, BEAR, BOAR, WOLF } from '../src/sim/animals.ts';
import { arrowAt, DRAW, shootFrom, toPeople } from '../src/sim/arrow.ts';
import { stops, through, wornOf } from '../src/sim/armour.ts';
import { Bag, CRATE, HAND, OFF, SIZE, validOp, WORN } from '../src/sim/bag.ts';
import { crafted } from '../src/sim/craft.ts';
import { PIECES, SUITS, usesOf, type Slot } from '../src/sim/items.ts';
import { ANGER, has, moodOf, priceOf, PRICES, trade } from '../src/sim/trade.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';

const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true }); });
/** A world with a stone floor high in the air, 60 x 60, far from any village; Ann (1) and Bob (2) on it. */
function arena(o: { pvp?: Pvp; dir?: string; village?: boolean } = {}) {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'lorcraft-fight-')); if (!o.dir) dirs.push(dir);
  const store = new Store(dir), world = new ServerWorld(store, 'fightland', []), at = new Map<number, Place>(), got: { to: number; m: ToBrowser }[] = [];
  const host: Host = { send: (to, m) => { got.push({ to, m }); }, tell: m => { got.push({ to: 0, m }); }, commit: (by, _seq, e, log) => world.change(e, by, log ?? true), refuse: () => {}, place: id => at.get(id) ?? null, move: (id, p) => { at.set(id, p); } };
  const life = new Survival(world, store, host, { death: 'keep', test: true, pvp: o.pvp ?? 'on' }), v = world.maker.sites.spawn();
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

test('whoever runs the server chooses where players may fight, and it is remembered', () => {
  const a = arena({ village: true }), hit = (): void => { hold(a.ann, ['iron_sword', 1]); a.bob.me.hp = 20; a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); }; a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]);
  hit(); assert.equal(a.bob.me.hp, 16, 'also in a village, unless the rule says no'); a.say(a.bob, { t: 'rule', pvp: 'off' }); assert.equal(a.life.rules.pvp, 'on', 'Bob may not change it');
  a.say(a.ann, { t: 'rule', pvp: 'villages' }); hit(); assert.equal(a.bob.me.hp, 20); assert.ok(a.got.some(q => q.to === 0 && q.m.t === 'rules' && q.m.pvp === 'villages')); assert.equal(a.life.hear(1, { t: 'rule', pvp: 'maybe' as Pvp }), false);
  a.at.set(1, [a.X + 200.5, a.Y, a.Z + .5, 0, 0, 0]); a.at.set(2, [a.X + 202.5, a.Y, a.Z + .5, 0, 0, 0]); hit(); assert.equal(a.bob.me.hp, 16, 'away from the village they still can'); a.say(a.ann, { t: 'rule', pvp: 'off' }); hit(); assert.equal(a.bob.me.hp, 20);
  assert.equal(arena({ dir: a.dir, pvp: 'on' }).life.rules.pvp, 'off', 'after a restart, whatever the server was started with');
});

test('armour: only where it belongs, back and forth without losing anything', () => {
  const b = new Bag(); b.s[0] = ['iron_helmet', 1, 7]; b.s[1] = ['iron_boots', 1]; b.s[2] = ['dirt', 9]; b.s[3] = ['steel_helmet', 1];
  b.do(['click', 2, false]); b.do(['click', WORN, false]); assert.deepEqual([b.s[WORN], b.s[HAND]], [null, ['dirt', 9]], 'no dirt on the head'); b.do(['click', 2, false]);
  b.do(['click', 1, false]); b.do(['click', WORN, false]); assert.equal(b.s[WORN], null); b.do(['click', WORN + 3, false]); assert.deepEqual(b.s[WORN + 3], ['iron_boots', 1]);
  b.do(['quick', 0]); assert.deepEqual([b.s[WORN], b.s[0]], [['iron_helmet', 1, 7], null]); b.do(['wear', 3]); assert.deepEqual([b.s[WORN], b.s[3]], [['steel_helmet', 1], ['iron_helmet', 1, 7]], 'changed over'); b.do(['wear', 2]); b.do(['wear', WORN]); b.do(['wear', 99]); b.do(['wear', -1]);
  b.do(['quick', WORN]); assert.equal(b.s[WORN], null); assert.equal(b.s.filter(q => q).length, 4); assert.ok(validOp(['wear', 3]) && !validOp(['wear', 'x']) && CRATE === SIZE);
  const again = Bag.from(JSON.parse(JSON.stringify(b.s))); assert.deepEqual([again.s[0]?.[0], again.s[3], again.s[WORN + 3]?.[0]], [b.s[0]?.[0], ['iron_helmet', 1, 7], 'iron_boots'], 'stored and read again'); assert.equal(Bag.from(b.s.slice(0, 46)).s.length, SIZE, 'a bag from before there was armour');
  const kinds = PIECES.map(p => p.id), names = SUITS.map(s => s.id), whole = (id: string): Slot[] => kinds.map(k => [`${id}_${k}`, 1]); let was = 0; for (const s of names) { const p = stops(whole(s)); assert.ok(p > was && p < .6, `${s} ${p}`); was = p; }
});

test('armour takes its part of blows, arrows and bites, wears out, and does nothing against a fall', () => {
  const a = arena(), dress = (b: Body, id: string): void => PIECES.forEach((p, k) => { b.bag.s[WORN + k] = [`${id}_${p.id}`, 1]; }), hit = (): void => { a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); }; a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]);
  const blows = (id: string): number => { a.bob.bag.s.fill(null); if (id) dress(a.bob, id); a.bob.me = { hp: 20, food: 20, air: 15, dead: null, asleep: false }; a.bob.rest = 0; a.bob.safe = 0; hold(a.ann, ['iron_sword', 1]); let n = 0; while (!a.bob.me.dead && n < 50) { hit(); n++; } return n; };
  const all = ['', ...SUITS.map(s => s.id)].map(blows); console.log('blows of an iron sword until somebody is dead, without armour and in each suit:', all.join(', ')); assert.equal(all[0], 5); assert.ok(all.every((n, i) => !i || n >= all[i - 1]) && all[5] >= 9 && all[5] <= 12);
  a.bob.me.dead = null; a.bob.me.hp = 20; dress(a.bob, 'iron'); hit(); assert.ok(wornOf(a.bob.bag).every(s => s![2] === 1), 'every piece wears'); a.bob.bag.s[WORN] = ['iron_helmet', 1, usesOf('iron_helmet') - 1]; hit(); assert.equal(a.bob.bag.s[WORN], null); assert.ok(a.got.some(q => q.to === 2 && q.m.t === 'tell' && q.m.text === 'Your iron helmet broke'));
  a.bob.me.hp = 20; dress(a.bob, 'nickel_steel'); a.life.hear(2, { t: 'fall', h: 10 }); assert.equal(a.bob.me.hp, 13, 'a fall is a fall'); const b = new Bag(); assert.deepEqual(through(b, 5, 0), { hurt: 5, rest: 0 });
  a.bob.me.hp = 20; a.bob.rest = 0; a.bob.safe = 0; a.at.set(1, [a.X - 28, a.Y, a.Z - 28, 0, 0, 0]); const bear = a.life.animals.add(BEAR, a.X + 4.5, a.Y, a.Z + .5); bear.wait = 9; a.run(1.6); assert.ok(a.bob.me.hp >= 16 && a.bob.me.hp < 20, `${a.bob.me.hp}`);
});

test('a raised shield stops what comes from the front, and wears; not from behind, not when it hangs down', () => {
  const a = arena(); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2, 0, 0]); hold(a.ann, ['iron_sword', 1], ['bow', 1], ['arrow', 9]); hold(a.bob, ['wooden_shield', 1], ['dirt', 1]);
  const hit = (): number => { a.bob.me.hp = 20; a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); return 20 - a.bob.me.hp; }, up = (slot: number, does: 0 | 3): void => { a.life.hear(2, { t: 'hold', slot, does }); a.bob.up -= 1; };
  assert.equal(hit(), 4); up(0, 3); a.bob.up += 1; assert.equal(hit(), 4, 'it takes a moment to go up'); a.bob.up -= 1; assert.equal(hit(), 0); assert.equal(a.bob.bag.s[0]![2], 4, 'it wears as much as it stops'); assert.ok(a.got.some(q => q.m.t === 'blocked' && q.m.id === 2));
  up(1, 3); assert.equal(hit(), 4, 'dirt is no shield'); up(0, 3); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, Math.PI / 2, 0, 0]); assert.equal(hit(), 4, 'from behind'); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2 + .9, 0, 0]); assert.equal(hit(), 0, 'a little from the side'); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2 + 1.5, 0, 0]); assert.equal(hit(), 0, 'all of the front half'); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2 + 1.7, 0, 0]); assert.equal(hit(), 4);
  a.at.set(2, [a.X + 5.5, a.Y, a.Z + .5, -Math.PI / 2, 0, 0]); a.bob.me.hp = 20; a.say(a.ann, { t: 'shoot', n: a.next(), slot: 1, pull: 1, d: [1, 0, 0] }); a.run(.5); assert.equal(a.bob.me.hp, 20, 'arrows too');
  a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2, 0, 0]); let n = 0; while (a.bob.bag.s[0] && n < 60) { hit(); n++; } assert.ok(n > 15 && n < 25, `${n}`); assert.equal(hit(), 4, 'broken'); a.run(.2); assert.ok(a.got.some(q => q.m.t === 'looks' && q.m.l.some(l => l[0] === 2 && l[1] === '' && l[2] === 0)));
});

test('the second hand: only a shield, back and forth without losing anything, and into the grave with the rest', () => {
  const b = new Bag(); b.s[0] = ['iron_sword', 1, 3]; b.s[1] = ['iron_shield', 1, 7]; b.s[12] = ['steel_shield', 1];
  b.do(['swap', 0]); assert.deepEqual([b.s[0], b.s[OFF]], [['iron_sword', 1, 3], null], 'no sword'); b.do(['swap', 1]); assert.deepEqual([b.s[1], b.s[OFF]], [null, ['iron_shield', 1, 7]]);
  b.do(['swap', 12]); assert.deepEqual([b.s[12], b.s[OFF]], [['iron_shield', 1, 7], ['steel_shield', 1]], 'changed over'); b.do(['swap', 5]); assert.deepEqual([b.s[5], b.s[OFF]], [['steel_shield', 1], null], 'back into an empty place');
  b.do(['quick', 12]); assert.deepEqual(b.s[OFF], ['iron_shield', 1, 7]); b.do(['quick', 5]); assert.equal(b.s[OFF]![0], 'iron_shield', 'there is one already'); b.do(['quick', OFF]); assert.equal(b.s[OFF], null); assert.equal(b.s.filter(q => q).length, 3);
  b.do(['click', 0, false]); b.do(['click', OFF, false]); assert.deepEqual([b.s[OFF], b.s[HAND]], [null, ['iron_sword', 1, 3]]); for (const i of [-1, 40, WORN, OFF, HAND, CRATE, 99, 1.5]) { const was = JSON.stringify(b.s); b.do(['swap', i]); assert.equal(JSON.stringify(b.s), was, `${i}`); }
  assert.ok(validOp(['swap', 1]) && !validOp(['swap', 'x'])); assert.equal(Bag.from(b.s.slice(0, 50)).s[OFF], null, 'a bag from before there was a second hand');
  const a = arena(); hold(a.bob, ['iron_sword', 1]); a.bob.bag.s[OFF] = ['iron_shield', 1]; a.life.hurt(a.bob, 99, 'fell'); assert.ok(a.bob.me.dead); assert.equal(a.bob.bag.s[OFF]?.[0], 'iron_shield', 'this world lets you keep your things');
});

test('sword and shield together: a blow puts the shield down, and an axe knocks it away for five seconds', () => {
  const a = arena(); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, -Math.PI / 2, 0, 0]); hold(a.ann, ['iron_sword', 1], ['iron_axe', 1]); hold(a.bob, ['iron_sword', 1]); a.bob.bag.s[OFF] = ['steel_shield', 1];
  const hit = (slot = 0): number => { a.bob.me.hp = a.ann.me.hp = 20; a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot }); return 20 - a.bob.me.hp; }, up = (): void => { a.life.hear(2, { t: 'hold', slot: 0, does: 0 }); a.life.hear(2, { t: 'hold', slot: 0, does: 3 }); a.bob.up -= 1; };
  const seen = (): unknown => { a.run(.2); return a.got.flatMap(q => q.m.t === 'looks' ? q.m.l : []).filter(l => l[0] === 2).pop(); };
  assert.equal(hit(), 4); up(); assert.equal(hit(), 0); assert.equal(a.bob.bag.s[OFF]![2], 4); assert.equal(a.bob.bag.s[0]![2], undefined, 'the shield wears, not the sword'); assert.deepEqual(seen(), [2, 'iron_sword', 3, ['', '', '', ''], 'steel_shield']);
  a.say(a.bob, { t: 'hit', what: 'player', id: 1, home: 0, slot: 0 }); assert.equal(a.ann.me.hp, 16); assert.equal(hit(), 4, 'who hits is open'); up(); assert.equal(hit(), 0);
  assert.equal(hit(1), 0, 'the axe itself is stopped'); assert.ok(a.got.some(q => q.m.t === 'blocked' && q.m.id === 2 && q.m.down === 5)); assert.equal(hit(), 4, 'but then the way is open'); up(); assert.equal(hit(), 4, 'also when he tries again'); assert.equal((seen() as unknown[])[2], 0);
  a.bob.down -= 5.1; up(); assert.equal(hit(), 0, 'after five seconds it works again');
  a.life.hear(2, { t: 'hold', slot: 3, does: 3 }); a.bob.up -= 1; assert.equal(hit(), 0, 'with an empty hand too'); a.bob.bag.s[OFF] = ['wooden_shield', 1, 89]; hit(); assert.equal(a.bob.bag.s[OFF], null); assert.ok(a.got.some(q => q.to === 2 && q.m.t === 'tell' && q.m.text === 'Your wooden shield broke')); assert.equal(hit(), 4);
});

test('everybody sees what the others hold and wear, and nobody can pretend', () => {
  const a = arena(), seen = (id: number): unknown => a.got.flatMap(q => q.m.t === 'looks' ? q.m.l : []).filter(l => l[0] === id).pop(); a.run(.2); assert.deepEqual(seen(1), [1, '', 0, ['', '', '', ''], '']);
  hold(a.ann, ['dirt', 3], ['iron_sword', 1], ['bow', 1]); a.ann.bag.s[WORN] = ['copper_helmet', 1]; a.life.hear(1, { t: 'hold', slot: 1, does: 1 }); a.run(.2); assert.deepEqual(seen(1), [1, 'iron_sword', 1, ['copper_helmet', '', '', ''], '']);
  a.life.hear(1, { t: 'hold', slot: 1, does: 2 }); a.run(.2); assert.deepEqual((seen(1) as unknown[])[2], 0, 'a sword is not drawn'); a.life.hear(1, { t: 'hold', slot: 2, does: 2 }); a.run(.2); assert.deepEqual((seen(1) as unknown[]).slice(1, 3), ['bow', 2]);
  a.life.hear(1, { t: 'hold', slot: 40, does: 0 }); a.run(.2); assert.equal((seen(1) as unknown[])[1], 'dirt', 'only the hotbar'); assert.equal(a.life.hear(1, { t: 'hold', slot: 0, does: 7 as 1 }), false);
  a.got.length = 0; a.run(1); assert.ok(!a.got.some(q => q.m.t === 'looks'), 'only when something changes'); a.life.join(2, 'Bob', false, null); a.run(.1); assert.ok(seen(1) && seen(2), 'who comes later hears it too');
});

test('no fighting between players in a village, or anywhere when it is switched off', () => {
  for (const o of [{ village: true, pvp: 'villages' }, { pvp: 'off' }] as const) { const a = arena(o); hold(a.ann, ['steel_sword', 1], ['bow', 1], ['arrow', 9]); a.at.set(2, [a.X + 2.5, a.Y, a.Z + .5, 0, 0, 0]); a.say(a.ann, { t: 'hit', what: 'player', id: 2, home: 0, slot: 0 }); a.say(a.ann, { t: 'shoot', n: 1, slot: 1, pull: 1, d: [1, 0, 0] }); a.run(.5); assert.equal(a.bob.me.hp, 20); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'tell')); assert.equal(has(a.ann.bag, 'arrow'), 8); }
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
