// Rails that go up and down hills, and minecarts. Without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartPose, FASTEST, PUSH, stepCart, UPHILL, type Cart } from '../src/sim/cart.ts';
import { climbOf, defOf, prop, rotateCell, textToCell, validCell } from '../src/world/blocks.ts';
import { crafted } from '../src/sim/craft.ts';
import { ENDS, placeEdits } from '../src/world/placement.ts';
import type { World } from '../src/world/world.ts';
import { arena, hold } from './arena.ts';
import { blockId, flat, put } from './helpers.ts';

const Y = 64, RAIL = blockId('rail'), FAR = { x: 0, y: 90, z: 0, half: .3, tall: 1.8 };
/** Lays a rail by hand on whatever is below, looking north. */
const lay = (w: World, x: number, y: number, z: number, yaw = 0): void => { const e = placeEdits(w, { x, y: y - 1, z, cell: w.get(x, y - 1, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, RAIL, yaw, FAR); assert.ok(e.length, `a rail at ${x},${y},${z}`); w.apply(e); };
const cart = (x: number, y: number, z: number, more: Partial<Cart> = {}): Cart => ({ id: 1, x, y, z, s: .5, v: 0, rider: 0, go: 0, yaw: 0, ...more });
const roll = (w: World, c: Cart, seconds: number, each: () => void = () => {}): void => { for (let k = 0; k < seconds * 10; k++) { assert.ok(stepCart(w, c, .1)); each(); } };
/** A line to the east with a hill in the middle: level, up two, level, down two, level. */
const hill = (): { w: World; high: (x: number) => number } => { const w = flat(), high = (x: number): number => Y + Math.max(0, Math.min(2, 8 - Math.abs(x - 8) - 3)); for (let x = 0; x <= 16; x++) { for (let y = Y; y < high(x); y++) put(w, x, y, 0, 'stone'); } for (let x = 0; x <= 16; x++) lay(w, x, high(x), 0, Math.PI / 2); return { w, high }; };

test('rails go up and down by themselves, in whatever order they are laid', () => {
  const { w, high } = hill(), up = (x: number): number => climbOf(w.get(x, high(x), 0));
  for (let x = 0; x <= 16; x++) assert.equal(up(x), high(x + 1) > high(x) && x < 16 ? 2 : high(x - 1) > high(x) && x > 0 ? 4 : 0, `at ${x}`);
  const v = flat(); put(v, 0, Y, 1, 'stone'); lay(v, 0, Y + 1, 1); lay(v, 0, Y, 0); assert.equal(climbOf(v.get(0, Y, 0)), 3, 'the higher one first'); lay(v, 0, Y, -1); assert.equal(climbOf(v.get(0, Y, 0)), 3); assert.equal(climbOf(v.get(0, Y, -1)), 0);
  const u = flat(); lay(u, 0, Y, 0); lay(u, 1, Y, 0); lay(u, 0, Y, 1); assert.ok(prop(u.get(0, Y, 0), 'shape') > 1 && !climbOf(u.get(0, Y, 0)), 'curves stay level');
});
test('old rails keep their meaning; slopes turn with a design', () => {
  assert.equal(textToCell('rail[shape=se]'), textToCell('rail[shape=se,climb=no]')); for (const [a, b] of [['ns,climb=north', 'ew,climb=east'], ['ew,climb=west', 'ns,climb=north'], ['ne', 'se']]) assert.equal(rotateCell(textToCell(`rail[shape=${a}]`), 1), textToCell(`rail[shape=${b}]`));
  for (const s of ['n', 'e']) for (const c of ['no', 'north', 'east', 'south', 'west']) assert.ok(validCell(textToCell(`rail[shape=${s === 'n' ? 'ns' : 'ew'},climb=${c}]`))); assert.equal(climbOf(textToCell('rail[shape=ne,climb=north]')), 0);
});
test('a rider pushes to a good speed, over a hill, and stops at the end of the line', () => {
  const { w } = hill(), c = cart(0, Y, 0, { rider: 1, go: 1, yaw: Math.PI / 2 }); let fast = 0, slow = 9, last = cartPose(w, c).at;
  roll(w, c, 12, () => { const p = cartPose(w, c).at, d = Math.hypot(...p.map((v, i) => v - last[i])); assert.ok(d < FASTEST * .1 + .05, `a jump of ${d}`); last = p; if (climbOf(w.get(c.x, c.y, c.z)) === 2) slow = Math.min(slow, Math.abs(c.v)); fast = Math.max(fast, Math.abs(c.v)); });
  assert.deepEqual([c.x, c.v], [16, 0]); assert.ok(fast > PUSH - 1 && fast <= FASTEST, `${fast}`); assert.ok(slow >= UPHILL - .4, `${slow}`);
  c.go = 1; c.yaw = -Math.PI / 2; roll(w, c, 12); assert.equal(c.x, 0, 'and back again, looking the other way');
});
test('an empty cart rolls down a hill by itself, and comes to rest; a brake works', () => {
  const { w, high } = hill(), c = cart(12, high(12), 0); assert.ok(climbOf(w.get(12, high(12), 0))); roll(w, c, 20); assert.equal(c.y, Y); assert.ok(c.x > 12 && c.v === 0, `${c.x} ${c.v}`);
  const l = flat(); for (let x = -30; x < 31; x++) lay(l, x, Y, 0, Math.PI / 2); const r = cart(-28, Y, 0, { rider: 1, go: 1, yaw: Math.PI / 2 }); roll(l, r, 4); assert.ok(Math.abs(r.v) > 6); const at = r.x; r.go = -1; roll(l, r, 1.2); assert.ok(r.x - at < 5 && Math.abs(r.v) < .5, `${r.x - at} ${r.v}`);
});
test('round a square of curves it never leaves the rails', () => {
  const w = flat(); for (let k = 0; k < 6; k++) lay(w, k, Y, 0, Math.PI / 2); for (let k = 1; k < 6; k++) lay(w, 5, Y, k); for (let k = 4; k >= 0; k--) lay(w, k, Y, 5, Math.PI / 2); for (let k = 4; k > 0; k--) lay(w, 0, Y, k);
  for (const [x, z] of [[0, 0], [5, 0], [5, 5], [0, 5]]) assert.ok(prop(w.get(x, Y, z), 'shape') > 1, `${x},${z}`); const c = cart(2, Y, 0, { rider: 1, go: 1, yaw: Math.PI / 2 }), seen = new Set<string>(); let last = cartPose(w, c).at;
  roll(w, c, 10, () => { seen.add(`${c.x},${c.z}`); const p = cartPose(w, c).at; assert.ok(Math.hypot(p[0] - last[0], p[2] - last[2]) < .85); last = p; }); assert.equal(seen.size, 20); assert.ok(Math.abs(c.v) > 6); const way = cartPose(w, c).way, on = Math.sign(c.v); assert.ok((Math.sin(c.yaw) * way[0] - Math.cos(c.yaw) * way[2]) * on > .9, 'the look turned along');
  for (const [i, e] of ENDS.entries()) for (const s of [0, 1]) { const p = cartPose({ get: () => textToCell(`rail[shape=${['ns', 'ew', 'ne', 'se', 'sw', 'nw'][i]}]`) } as unknown as World, cart(0, 0, 0, { s })).at, q = e[s]; assert.ok(Math.hypot(p[0] - .5 - [0, .5, 0, -.5][q], p[2] - .5 - [-.5, 0, .5, 0][q]) < 1e-9); }
});
test('at the end of the line no part of it stands in the wall behind, and one that did comes out', () => {
  const w = flat(); for (let x = 0; x < 8; x++) lay(w, x, Y, 0, Math.PI / 2); const ends = (c: Cart): number => cartPose(w, c).at[0];
  for (const v of [6, -6]) for (const rider of [0, 1]) { const c = cart(4, Y, 0, { v, rider, go: rider, yaw: Math.sign(v) * Math.PI / 2 }); roll(w, c, 20); assert.equal(c.v, 0); if (rider) assert.equal(ends(c), v > 0 ? 7.5 : .5); assert.ok(ends(c) + .5 <= 8 && ends(c) - .5 >= 0, `${ends(c)}`); }
  const old = cart(7, Y, 0, { s: 0 }); stepCart(w, old, .1); assert.equal(ends(old), 7.5); const away = cart(7, Y, 0, { rider: 1, go: 1, yaw: -Math.PI / 2 }); roll(w, away, 1); assert.ok(ends(away) < 6, 'and it can leave again');
});

type A = ReturnType<typeof arena>;
/** A straight line of rails to the east of Ann, from 1 to n. */
const track = (a: A, n: number): void => { const e: number[] = []; for (let x = 1; x <= n; x++) e.push(a.X + x, a.Y, a.Z + 1, 0, textToCell('rail[shape=ew]')); assert.equal(a.world.change(e, 0), null); };
const lay2 = (a: A, x: number): void => { hold(a.ann, ['minecart', 1]); a.say(a.ann, { t: 'cart', n: a.next(), x: a.X + x, y: a.Y, z: a.Z + 1, slot: 0 }); };

test('putting one on the rails, riding, getting out; only one can sit in it', () => {
  assert.deepEqual(crafted([['iron_ingot', 1], null, ['iron_ingot', 1], ['iron_ingot', 1], ['iron_ingot', 1], ['iron_ingot', 1], null, null, null]), ['minecart', 1]);
  const a = arena(); track(a, 25); hold(a.ann, ['minecart', 1]); a.say(a.ann, { t: 'cart', n: a.next(), x: a.X, y: a.Y - 1, z: a.Z, slot: 0 }); assert.equal(a.life.carts.all.size, 0, 'only on rails'); assert.ok(a.ann.bag.s[0]);
  lay2(a, 2); assert.equal(a.life.carts.all.size, 1); assert.equal(a.ann.bag.s[0], null); lay2(a, 2); assert.equal(a.life.carts.all.size, 1, 'not two in one place'); assert.ok(a.ann.bag.s[0]); a.run(.2); assert.ok(a.got.some(q => q.to === 2 && q.m.t === 'carts' && q.m.l.length === 1));
  const c = [...a.life.carts.all.values()][0], sit = (): void => { const p = cartPose(a.world, c).at; a.at.set(1, [p[0], p[1], p[2], Math.PI / 2, 0, 0]); };
  a.say(a.ann, { t: 'ride', id: c.id }); assert.equal(c.rider, 1); a.say(a.bob, { t: 'ride', id: c.id }); assert.equal(c.rider, 1); a.say(a.ann, { t: 'steer', go: 1, yaw: Math.PI / 2 }); a.run(3, sit); assert.ok(c.x > a.X + 14, `${c.x - a.X}`); assert.equal(a.ann.me.hp, 20);
  a.say(a.ann, { t: 'ride', id: 0 }); assert.equal(c.rider, 0); a.say(a.ann, { t: 'steer', go: 1, yaw: 0 }); assert.equal(c.go, 0); a.at.set(1, [a.X - 25, a.Y, a.Z, 0, 0, 0]); a.say(a.ann, { t: 'ride', id: c.id }); assert.equal(c.rider, 0, 'too far away');
});
test('whoever is teleported away, dies or leaves does not take the cart along', () => {
  const a = arena(); track(a, 9); lay2(a, 2); const c = [...a.life.carts.all.values()][0], on = (): void => { a.at.set(1, [c.x + .5, a.Y, c.z + .5, 0, 0, 0]); a.say(a.ann, { t: 'ride', id: c.id }); assert.equal(c.rider, 1); };
  on(); a.at.set(1, [a.X - 29, a.Y, a.Z, 0, 0, 0]); a.run(.2); assert.equal(c.rider, 0); on(); a.ann.me.dead = 'test'; a.run(.2); assert.equal(c.rider, 0); a.ann.me.dead = null; on(); a.life.leave(1, () => {}); assert.equal(c.rider, 0);
});
test('hitting it takes it off; so does digging the rail, and a powder keg', () => {
  const a = arena(), lying = (): number => [...a.life.ground.values()].filter(q => q.s[0] === 'minecart').length + [a.ann, a.bob].reduce((n, b) => n + b.bag.s.filter(s => s?.[0] === 'minecart').length, 0); track(a, 9); a.at.set(2, [a.X - 20, a.Y, a.Z, 0, 0, 0]);
  lay2(a, 3); const id = (): number => [...a.life.carts.all.keys()][0], hit = (): void => { a.say(a.ann, { t: 'hit', what: 'cart', id: id(), home: 0, slot: 0 }); }; hold(a.ann); hit(); assert.equal(a.life.carts.all.size, 1, 'not by accident'); hit(); hit(); hit(); assert.equal(a.life.carts.all.size, 0); a.run(.2); assert.equal(lying(), 1);
  lay2(a, 3); hold(a.ann, ['iron_sword', 1]); hit(); assert.equal(a.life.carts.all.size, 0, 'a sword does it at once');
  const was = lying(); lay2(a, 3); a.life['commit'](0, 0, [a.X + 3, a.Y, a.Z + 1, a.world.get(a.X + 3, a.Y, a.Z + 1), 0], false); a.run(.2); assert.equal(a.life.carts.all.size, 0); assert.equal(lying(), was + 1);
  lay2(a, 5); a.life.carts.bang(a.X + 6, a.Y, a.Z, 4); assert.equal(a.life.carts.all.size, 0);
});
test('walking into an empty one pushes it, carts push each other, and all are saved', () => {
  const a = arena(); track(a, 25); a.at.set(2, [a.X - 20, a.Y, a.Z, 0, 0, 0]); lay2(a, 3); a.at.set(1, [a.X + 5.5, a.Y, a.Z + 2.5, 0, 0, 0]); lay2(a, 6); const [c, d] = [...a.life.carts.all.values()]; a.run(1); assert.deepEqual([c.x - a.X, d.x - a.X, c.v, d.v], [3, 6, 0, 0], 'nobody touches them');
  a.at.set(1, [a.X + 2.9, a.Y, a.Z + 1.5, 0, 0, 0]); a.run(.3); assert.ok(c.v !== 0); a.at.set(1, [a.X - 6, a.Y, a.Z, 0, 0, 0]); c.v = -6; a.run(3); assert.ok(d.x > a.X + 6, `${d.x - a.X}`); assert.ok(Math.abs(d.x - c.x) >= 0 && d.x >= c.x, 'never through each other');
  a.world.save(() => a.life.write(true)); const b = arena({ dir: a.dir }); assert.deepEqual([...b.life.carts.all.values()].map(q => [q.x, q.rider]), [[c.x, 0], [d.x, 0]]); assert.equal(defOf(b.world.get(c.x, c.y, c.z)).kind, 'rail');
});
test('getting out does not push the cart away, walking into it does', () => {
  const a = arena(); track(a, 4); lay2(a, 4); const c = [...a.life.carts.all.values()][0], at = (dx: number, dz = 0): void => { const p = cartPose(a.world, c).at; a.at.set(1, [p[0] + dx, a.Y, p[2] + dz, Math.PI / 2, 0, 0]); };
  at(0); a.say(a.ann, { t: 'ride', id: c.id }); assert.equal(c.rider, 1); a.run(.3); a.say(a.ann, { t: 'ride', id: 0 }); a.run(.3); at(0, -1.2); a.run(2); assert.deepEqual([c.x, c.s, c.v], [a.X + 4, .5, 0], 'it stays');
  at(.5); a.run(.5); assert.ok(cartPose(a.world, c).at[0] < a.X + 4.2, 'now it rolls');
});
