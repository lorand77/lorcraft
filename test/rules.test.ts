// The rules of the world, which whoever runs the server chooses in the settings: keeping things when you die, and /tp.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Body } from '../server/survival.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';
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
