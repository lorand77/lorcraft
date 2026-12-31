// The rules of the world, which whoever runs the server chooses in the settings: keeping things when you die, and /tp.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Body } from '../server/survival.ts';
import { AIR, prop, textToCell } from '../src/world/blocks.ts';
import type { ToServer } from '../src/net/protocol.ts';
import { arena, hold } from './arena.ts';

type A = ReturnType<typeof arena>;
const rule = (a: A, b: Body, what: string, to: string): boolean => a.life.hear(b.id, { t: 'rule', what, to } as ToServer);
/** Types something; what the server answers only them, and where they are now. */
const type = (a: A, b: Body, text: string): string => { a.got.length = 0; b.talk = 5; a.life.hear(b.id, { t: 'say', text }); return a.got.filter(q => q.to === b.id && q.m.t === 'tell').map(q => (q.m as { text: string }).text).join(' '); };
const spot = (a: A, id: number): number[] => a.at.get(id)!.slice(0, 3);

test('things stay with you or wait in a grave, as whoever runs the server chooses, also after a restart', () => {
  const a = arena(), die = (): number => { hold(a.bob, ['dirt', 9], ['iron_sword', 1]); a.bob.me.hp = 20; a.bob.safe = 0; a.life.hear(2, { t: 'fall', h: 60 }); assert.ok(a.bob.me.dead); const n = a.bob.bag.s.filter(s => s).length; a.life.hear(2, { t: 'respawn' }); return n; };
  assert.equal(die(), 2, 'this server starts with keeping'); assert.equal(rule(a, a.bob, 'death', 'grave'), true); assert.equal(a.life.rules.death, 'keep', 'Bob may not choose'); rule(a, a.ann, 'death', 'grave'); assert.equal(die(), 0); assert.ok([...a.life.things.values()].some(t => t.k === 'grave'));
  assert.ok(a.got.some(q => q.to === 0 && q.m.t === 'rules' && q.m.rules.death === 'grave')); assert.equal(arena({ dir: a.dir }).life.rules.death, 'grave'); rule(a, a.ann, 'death', 'keep'); assert.equal(die(), 2);
  for (const [what, to] of [['death', 'x'], ['test', 'true'], ['toString', 'grave'], ['tp', '']]) assert.equal(rule(a, a.ann, what, to), false); assert.equal(a.life.join(1, 'Ann', true, null).rules.death, 'keep');
});
test('/tp: off at first, then to players only, then anywhere', () => {
  const a = arena(), was = spot(a, 1); assert.match(type(a, a.ann, '/tp Bob'), /switched off/); assert.deepEqual(spot(a, 1), was); rule(a, a.ann, 'tp', 'players'); a.at.set(2, [a.X + 20.5, a.Y, a.Z + 9.5, 1, 0, 0]);
  assert.match(type(a, a.ann, '/tp'), /name \(Bob\)$/); assert.match(type(a, a.ann, '/tp Cy'), /nobody called Cy/); assert.match(type(a, a.ann, '/tp 5 5'), /nobody called 5 5/); assert.match(type(a, a.ann, '/tp bed'), /nobody/); assert.deepEqual(spot(a, 1), was);
  type(a, a.ann, '/tp bob'); assert.deepEqual(spot(a, 1), spot(a, 2)); assert.ok(a.got.some(q => q.m.t === 'said' && q.m.text === 'Ann teleported to Bob')); a.at.set(2, [a.X + .5, a.Y, a.Z + .5, 0, 0, 0]); assert.match(type(a, a.ann, '/tp bob'), /rest \d+ seconds/); assert.notDeepEqual(spot(a, 1), spot(a, 2));
  a.ann.went = -99; a.bob.me.dead = 'fell'; assert.match(type(a, a.ann, '/tp bob'), /dead/); assert.match(type(a, a.bob, '/tp ann'), /You are dead/); a.bob.me.dead = null; type(a, a.bob, '/tp Ann'); assert.deepEqual(spot(a, 2), spot(a, 1), 'not only whoever runs the server');
});
test('/tp to a place: on the floor, never into a wall, lava or out of the world', () => {
  const a = arena(), go = (text: string): string => { a.ann.went = -99; return type(a, a.ann, text); }; rule(a, a.ann, 'tp', 'anywhere'); const [X, Y, Z] = [a.X + 5, a.Y, a.Z + 5];
  go(`/tp ${X} ${Y + 6} ${Z}`); assert.deepEqual(spot(a, 1), [X + .5, Y, Z + .5], 'down to the floor, not a fall'); a.world.change([0, 1, 2].flatMap(u => [X, Y + u, Z, AIR, textToCell('stone')]), 0); go(`/tp ${X} ${Y} ${Z}`); assert.deepEqual(spot(a, 1), [X + .5, Y + 3, Z + .5], 'on top of the wall');
  a.world.change([X + 2, Y, Z, AIR, textToCell('lava')], 0); go(`/tp ${X + 2} ${Y} ${Z}`); assert.ok(spot(a, 1)[0] !== X + 2.5, 'not onto lava'); go(`/tp ${X + 9} ${Z}`); assert.equal(spot(a, 1)[0], X + 9.5); const y = spot(a, 1)[1]; assert.ok(y < Y && a.world.get(X + 9, y - 1, Z) !== AIR && a.world.get(X + 9, y, Z) !== textToCell('stone'));
  const was = spot(a, 1); for (const t of ['/tp 99999 0', '/tp 1e9 1e9', '/tp NaN 4', '/tp Infinity 4', '/tp 1 2 3 4', '/tp 5', '/tp bed']) { assert.ok(go(t), t); assert.deepEqual(spot(a, 1), was, t); }
  assert.match(type(a, a.bob, '/give diamond'), /only command here is \/tp/);
});
test('a grave: everybody opens it, or only its owner, if the rules say so', () => {
  const a = arena(), at = (): number[] => [...a.life.things].filter(q => q[1].k === 'grave').at(-1)![0].split(',').map(Number), die = (): void => { hold(a.bob, ['diamond', 3]); a.bob.me.hp = 20; a.bob.safe = 0; a.at.set(2, [a.X + 5.5, a.Y, a.Z + .5, 0, 0, 0]); a.life.hear(2, { t: 'fall', h: 60 }); a.life.hear(2, { t: 'respawn' }); };
  const take = (b: Body): number => { const [x, y, z] = at(); a.at.set(b.id, [x + 1.5, y, z + .5, 0, 0, 0]); a.say(b, { t: 'touch', n: a.next(), x, y, z, slot: 0 }); return b.bag.s.reduce((n, s) => n + (s?.[0] === 'diamond' ? s[1] : 0), 0); };
  const dig = (b: Body): void => { const [x, y, z] = at(), c = a.world.get(x, y, z); b.dug = -999; a.say(b, { t: 'act', what: 'dig', seq: a.next(), n: a.next(), slot: 0, h: [x, y, z, 0, 1, 0], fy: .5, yaw: 0, e: [x, y, z, c, AIR] }); };
  rule(a, a.ann, 'death', 'grave'); hold(a.ann); die(); assert.equal(take(a.ann), 3, 'at first everybody'); rule(a, a.ann, 'graves', 'owner'); assert.equal(a.life.rules.graves, 'owner'); hold(a.ann); die(); a.got.length = 0; assert.equal(take(a.ann), 0); assert.ok(a.got.some(q => q.to === 1 && q.m.t === 'tell' && /grave of Bob/.test(q.m.text)));
  dig(a.ann); a.run(1); assert.equal([...a.life.things.values()].filter(t => t.k === 'grave').length, 1, 'not with a shovel either'); assert.equal(arena({ dir: a.dir }).life.rules.graves, 'owner'); assert.equal(take(a.bob), 3); assert.equal([...a.life.things.values()].filter(t => t.k === 'grave').length, 0);
  const g = { k: 'grave' as const, name: 'Bob', s: [['diamond', 2] as [string, number]] }, [x, y, z] = [a.X + 2, a.Y, a.Z + 3]; hold(a.ann); hold(a.bob); a.world.change([x, y, z, a.world.get(x, y, z), textToCell('grave')], 0); a.life.setThing(x, y, z, g); assert.equal(take(a.ann), 0); assert.equal(take(a.bob), 2, 'an old one, without a number');
});
test('whoever wants no visitors has none: nobody teleports to them or close by, and it is remembered', () => {
  const a = arena(), was = spot(a, 1); a.store.run('INSERT INTO players (id, name, key, pass, created) VALUES (2, ?, ?, ?, 0)', 'Bob', 'bob', 'x'); rule(a, a.ann, 'tp', 'anywhere'); a.at.set(2, [a.X + 20.5, a.Y, a.Z + 9.5, 1, 0, 0]); a.life.hear(2, { t: 'visits', on: false }); assert.match(type(a, a.ann, '/tp bob'), /Bob doesn't want visitors/); assert.doesNotMatch(type(a, a.ann, '/tp'), /Bob/);
  assert.match(type(a, a.ann, `/tp ${a.X + 10} ${a.Y} ${a.Z}`), /want visitors/); assert.deepEqual(spot(a, 1), was); type(a, a.bob, '/tp ann'); assert.deepEqual(spot(a, 2), was, 'but Bob may visit others'); a.life.write(true); assert.equal(arena({ dir: a.dir }).bob.visits, false);
  a.at.set(2, [a.X + 20.5, a.Y, a.Z + 9.5, 1, 0, 0]); a.life.hear(2, { t: 'visits', on: true }); a.ann.went = -99; type(a, a.ann, '/tp bob'); assert.deepEqual(spot(a, 1), spot(a, 2));
});
test('signs: own words, cleaned, for everybody, kept over a restart, gone with the sign; or a picture', () => {
  const a = arena(), [x, y, z] = [a.X + 2, a.Y, a.Z], c = textToCell('sign[facing=south,stand=yes,shows=coin]'), write = (l: unknown, shows = 0): boolean => a.say(a.ann, { t: 'sign', x, y, z, shows, l } as ToServer), said = (l = a.life): unknown => { const t = l.things.get(`${x},${y},${z}`); return t?.k === 'sign' ? t.l : null; }; a.world.change([x, y, z, AIR, c], 0);
  a.got.length = 0; assert.ok(write([' Our house ', 'a\u0007b\u202e', 'x'.repeat(40), ''])); assert.deepEqual(said(), ['Our house', 'ab', 'x'.repeat(15)]); assert.equal(prop(a.world.get(x, y, z), 'shows'), 0, 'words instead of the coin'); assert.ok(a.got.some(q => q.to === 0 && q.m.t === 'signs'));
  a.life.write(true); a.world.save(null); const b = arena({ dir: a.dir }); assert.deepEqual(said(b.life), said()); assert.deepEqual(b.life.join(2, 'Bob', false, null).signs, [[x, y, z, said()]]);
  for (const [l, k] of [['no list', 0], [[], 9], [[], -1], [[], .5]] as const) assert.equal(write(l, k), false); write([], 4); assert.equal(said(), null); assert.equal(prop(a.world.get(x, y, z), 'shows'), 4); write(['again']);
  a.at.set(1, [x + 30, y, z, 0, 0, 0]); write(['from afar']); assert.deepEqual(said(), ['again']); a.life.commit(0, 0, [x, y, z, a.world.get(x, y, z), AIR]); assert.equal(said(), null, 'whatever took the sign away'); a.at.set(1, [x + 1, y, z, 0, 0, 0]); write(['nothing there']); assert.equal(said(), null);
});
