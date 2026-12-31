// Nothing gets lost or doubled: what was found on 30 December 2026 with 330 rounds of random play and a full disk.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { Live } from '../server/live.ts';
import { startServer } from '../server/server.ts';
import { Store, type PlayerRow } from '../server/store.ts';
import type { Body } from '../server/survival.ts';
import { WHOLE } from '../server/traps.ts';
import { ServerWorld } from '../server/world.ts';
import { HAND } from '../src/sim/bag.ts';
import type { Slot } from '../src/sim/items.ts';
import { AIR, defOf, prop, textToCell } from '../src/world/blocks.ts';
import { breakEdits, bucketEdits } from '../src/world/placement.ts';
import { boxesOf } from '../src/world/shapes.ts';
import { arena, hold } from './arena.ts';

type A = ReturnType<typeof arena>;
const put = (a: A, ...l: [number, number, number, string][]): void => { assert.equal(a.world.change(l.flatMap(([x, y, z, t]) => { const X = a.X + x, Y = a.Y + y, Z = a.Z + z; return [X, Y, Z, a.world.get(X, Y, Z), textToCell(t)]; }), 0), null); };
const at = (a: A, x: number, y: number, z: number): number => a.world.get(a.X + x, a.Y + y, a.Z + z);
const stand = (a: A, id: number, x: number, z: number, y = 0): void => { a.at.set(id, [a.X + x + .5, a.Y + y, a.Z + z + .5, 0, 0, 0]); };
const act = (a: A, b: Body, what: 'dig' | 'put', x: number, y: number, z: number, slot = 0): void => {
  const h = { x: a.X + x, y: a.Y + y, z: a.Z + z, cell: at(a, x, y, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: .5, fz: .5, dist: 1 }, e = what === 'dig' ? breakEdits(a.world, h) : bucketEdits(a.world, h, b.bag.s[slot]![0]); assert.ok(e.length); b.dug = -999;
  a.say(b, { t: 'act', what, seq: a.next(), n: a.next(), slot, h: [h.x, h.y, h.z, 0, 1, 0], fy: .5, yaw: 0, e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]) });
};
const all = (a: A, id: string): number => [...[...a.life.bodies.values()].flatMap(b => b.bag.s), ...[...a.life.things.values()].flatMap(t => 's' in t ? t.s as Slot[] : []), ...[...a.life.ground.values()].map(t => t.s)].reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0) + a.life.fight.spears().reduce((n, q) => n + (q[3][0] === id ? q[3][1] : 0), 0);
const rows = (a: A): void => { for (const [i, n] of [[1, 'Ann'], [2, 'Bob']] as const) a.store.run('INSERT INTO players (id, name, key, pass, created) VALUES (?, ?, ?, ?, 0)', i, n, n, 'x'); };

test('piles in a stream are not doubled when the water goes', () => {
  const a = arena(); a.life.animals.populate = () => {}; for (let z = 0; z >= -8; z--) put(a, [1, 0, z, 'stone'], [-1, 0, z, 'stone']); put(a, [0, 0, 1, 'stone'], [0, 0, -5, 'stone']); stand(a, 1, 0, 1, 1); stand(a, 2, -20, -20);
  hold(a.ann, ['diamond', 40], ['water_bucket', 1]); act(a, a.ann, 'put', 0, -1, 0, 1); a.run(4); for (let k = 0; k < 4; k++) { for (let i = 0; i < 5; i++) a.say(a.ann, { t: 'op', n: a.next(), op: ['throw', 0, false] }); a.run(1.5); }
  a.run(8); assert.ok(a.life.ground.size > 1); act(a, a.ann, 'put', 0, 0, 0, 1); a.run(8); assert.equal(all(a, 'diamond'), 40);
});
test('a grave in lava gives its things to whoever digs it, and nothing gets old while nobody plays', () => {
  const a = arena(); a.life.rules.death = 'grave'; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) put(a, [x, -1, z, 'lava']); put(a, [0, 0, 0, 'lava']); hold(a.ann, ['diamond', 3]); stand(a, 1, 0, 0); a.ann.me.hp = 1; a.run(.3); assert.ok(a.ann.me.dead); a.life.hear(1, { t: 'respawn' });
  const k = [...a.life.things].find(q => q[1].k === 'grave')![0].split(',').map(Number); stand(a, 1, 3, 0, 1); a.ann.me.hp = 20; act(a, a.ann, 'dig', k[0] - a.X, k[1] - a.Y, k[2] - a.Z); assert.equal(all(a, 'diamond'), 3); assert.ok(a.ann.bag.s.some(s => s?.[0] === 'diamond'));
  const b = arena(), real = performance.now; b.life.drop(b.X + 10, b.Y + 1, b.Z + 10, ['diamond', 5], 0, 0); b.run(.3); b.life.leave(1, () => {}); b.life.leave(2, () => {});
  try { performance.now = () => real.call(performance) + 8 * 3600e3; b.life.join(1, 'Ann', true, null); b.run(.3); assert.equal(all(b, 'diamond'), 5); } finally { performance.now = real; }
});
test('after a crash bags and what lies on the ground belong together, also a spear on its way', () => {
  const a = arena(); rows(a); stand(a, 1, 0, 0); stand(a, 2, -20, -20); hold(a.ann, ['diamond_sword', 1], ['iron_spear', 1]); a.world.save(() => a.life.write(true)); const save = (): void => a.world.save(a.life.due() ? () => a.life.write() : null);
  a.say(a.ann, { t: 'op', n: a.next(), op: ['throw', 0, true] }); a.say(a.ann, { t: 'shoot', n: a.next(), slot: 1, pull: 1, d: [0, 0, -1] }); a.run(1); save(); const b = arena({ dir: a.dir }); assert.deepEqual([all(b, 'diamond_sword'), all(b, 'iron_spear')], [1, 1]);
  for (const t of a.life.ground.values()) t.not = t.free = 0; const t = [...a.life.ground.values()].find(q => q.s[0] === 'diamond_sword')!; stand(a, 1, -15, 0); a.at.set(2, [t.x, t.y, t.z, 0, 0, 0]); a.run(.4); assert.ok(a.bob.bag.s.some(s => s?.[0] === 'diamond_sword')); save(); assert.equal(all(arena({ dir: a.dir }), 'diamond_sword'), 1);
});
test('coming back: never into a pit, a block or a wall', () => {
  const a = arena(), s = a.world.maker.start(1), again = (): number[] => { a.ann.me.dead = 'x'; a.life.hear(1, { t: 'respawn' }); return a.at.get(1)!.slice(0, 3).map(Math.floor); }, free = (p: number[]): void => { for (const u of [0, 1]) assert.equal(boxesOf(a.world.get(p[0], p[1] + u, p[2]), () => AIR).length, 0); assert.ok(Math.abs(p[1] - s[1]) <= 2, `${p[1] - s[1]}`); };
  for (let y = 1; y <= 28; y++) a.world.change([s[0], s[1] - y, s[2], a.world.get(s[0], s[1] - y, s[2]), AIR], 1); free(again()); for (let y = -1; y < 3; y++) a.world.change([s[0], s[1] + y, s[2], a.world.get(s[0], s[1] + y, s[2]), textToCell('stone')], 1); free(again());
  put(a, [2, 0, 0, 'bed[facing=north,part=foot]'], [2, 0, -1, 'bed[facing=north,part=head]']); stand(a, 1, 2, 2); a.say(a.ann, { t: 'touch', n: a.next(), x: a.X + 2, y: a.Y, z: a.Z, slot: 0 }); assert.deepEqual(again(), [a.X + 2, a.Y, a.Z - 1], 'on the bed'); put(a, [2, 1, -1, 'stone'], [2, 2, -1, 'stone']);
  const p = again(); assert.equal(p[1], a.Y); assert.ok(Math.hypot(p[0] - a.X - 2, p[2] - a.Z + 1) < 3 && a.world.get(p[0], p[1], p[2]) === AIR && a.world.get(p[0], p[1] + 1, p[2]) === AIR, 'beside it');
});
test('a lever keeps its door open when a plate lets go, a plate that is dug away lets go, and a floor mends under a grave', () => {
  const door = (a: A): void => put(a, [3, 0, 0, 'oak_door[facing=south,part=lower]'], [3, 1, 0, 'oak_door[facing=south,part=upper]']), open = (a: A): boolean => prop(at(a, 3, 0, 0), 'open') === 1;
  const a = arena(); stand(a, 2, -20, -20); put(a, [2, 0, 0, 'pressure_plate'], [4, 0, 1, 'lever[wall=none,on=yes]']); door(a); stand(a, 1, 2, 0); a.run(.5); assert.ok(open(a)); stand(a, 1, 0, 0); a.run(3); assert.ok(open(a), 'the lever is still on');
  const b = arena(); stand(b, 2, -20, -20); put(b, [2, 0, 0, 'pressure_plate']); door(b); stand(b, 1, 2, 0); b.run(.5); assert.ok(open(b)); hold(b.ann, null); act(b, b.ann, 'dig', 2, 0, 0); assert.ok(!open(b));
  const c = arena(); c.life.rules.death = 'grave'; put(c, [2, -1, 0, 'crumbling_stone'], [2, -2, 0, 'stone']); stand(c, 2, -20, -20); stand(c, 1, 2, 0); c.run(.8); assert.equal(at(c, 2, -1, 0), AIR); stand(c, 1, 2, 0, -1); c.ann.safe = 0; hold(c.ann, ['apple', 1]); c.life.hurt(c.ann, 99, 'x'); assert.equal(all(c, 'apple'), 1); c.life.hear(1, { t: 'respawn' }); stand(c, 1, -9, 5); c.run(WHOLE + 5); assert.equal(defOf(at(c, 2, -1, 0)).name, 'crumbling_stone');
});

const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true }); });
class Wire extends EventEmitter { readyState = 1; got: { t: string }[] = []; send(s: string): void { this.got.push(JSON.parse(s) as { t: string }); } close(): void { if (this.readyState === 1) { this.readyState = 3; this.emit('close'); } } terminate(): void { this.close(); } ping(): void {} say(m: unknown): void { this.emit('message', Buffer.from(JSON.stringify(m)), false); } }
function real() {
  const dir = mkdtempSync(join(tmpdir(), 'lorcraft-keep-')); dirs.push(dir); const store = new Store(dir), world = new ServerWorld(store, 'fightland', []), live = new Live(world, store, 'survival', { death: 'grave', test: true }); store.run("INSERT INTO players (id, name, key, pass, admin, created) VALUES (1, 'Ann', 'ann', 'x', 1, 0)");
  const come = (free = false): Wire => { const w = new Wire(); live.join(w as unknown as WebSocket, store.one<PlayerRow>('SELECT * FROM players WHERE id = 1')!, '', -1, free); return w; }; const [x, y, z] = world.maker.start(1), ws = come(); ws.say({ t: 'at', p: [x + .5, y, z + .5, 0, 0, 0] });
  const fail = (f: () => void): void => { const run = store.run.bind(store), quiet = console.error; store.run = () => { throw new Error('database or disk is full'); }; console.error = () => {}; try { f(); } finally { store.run = run; console.error = quiet; } }; return { store, world, live, life: live.life!, come, ws, x, y, z, fail, bag: () => live.life!.bodies.get(1)!.bag.s };
}
test('a save that fails is made up for, and somebody who leaves just then does not end the server', () => {
  const r = real(), Z = r.z - 2, k: [number, number, number] = [r.x, r.y, Z]; try {
    r.world.change([...k, r.world.get(...k), textToCell('crate')], 1); r.life.setThing(...k, { k: 'crate', s: Array.from({ length: 27 }, () => null) }); r.live.save(true); r.life.stock(...k)[0] = ['diamond', 5]; r.life.touched(k.join()); r.bag()[3] = ['apple', 2]; r.life.bodies.get(1)!.dirty = true; r.life.animals.remove(r.life.animals.add(0, r.x, r.y, r.z));
    r.fail(() => assert.throws(() => r.live.save())); r.live.save(); assert.match(r.store.one<{ data: string }>('SELECT data FROM things WHERE x = ? AND y = ? AND z = ?', ...k)!.data, /"diamond",5/); assert.match(r.store.one<{ life: string }>('SELECT life FROM players WHERE id = 1')!.life, /"apple",2/);
    r.ws.say({ t: 'at', p: [r.x + 1.5, r.y, r.z + .5, 0, 0, 0] }); r.fail(() => r.ws.close()); r.come(); assert.ok(r.bag().some(s => s?.[0] === 'apple'));
  } finally { r.live.stop(); r.store.close(); }
});
test('an old message does not wake whoever just lay down; free building: a refused change empties no crate, and the hand is not lost', () => {
  const r = real(), b = r.life.bodies.get(1)!; try {
    r.ws.say({ t: 'say', text: '/time night' }); assert.equal(r.world.change([['foot', -2], ['head', -3]].flatMap(([p, d]) => [r.x, r.y, r.z + Number(d), r.world.get(r.x, r.y, r.z + Number(d)), textToCell(`bed[facing=north,part=${p}]`)]), 1), null); r.ws.say({ t: 'touch', n: 1, x: r.x, y: r.y, z: r.z - 2, slot: 0 }); assert.ok(b.me.asleep); r.ws.say({ t: 'at', p: [r.x + .5, r.y, r.z + .5, .05, 0, 0] }); assert.ok(b.me.asleep);
    b.bag.s.fill(null); for (let i = 0; i < 36; i++) b.bag.s[i] = ['stone', 64]; b.bag.s[HAND] = ['diamond', 7]; const f = r.come(true); assert.ok([...r.life.ground.values()].some(t => t.s[0] === 'diamond' && t.s[1] === 7));
    const k: [number, number, number] = [r.x + 2, r.y, r.z]; r.world.change([...k, r.world.get(...k), textToCell('crate')], 1); r.life.setThing(...k, { k: 'crate', s: [['diamond', 9]] }); const from = r.world.get(...k); f.say({ t: 'edit', seq: 2, e: [...k, from, AIR, r.x + 3, r.y, r.z, 5, AIR] }); assert.equal(f.got.at(-1)!.t, 'no'); assert.ok(r.life.things.has(k.join())); f.say({ t: 'edit', seq: 3, e: [...k, from, AIR] }); assert.ok(!r.life.things.has(k.join()));
  } finally { r.live.stop(); r.store.close(); }
});
test('stopping while bags or animals cannot be saved: the blocks are kept, and everybody is told', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lorcraft-stop-')), data = join(dir, 'data'), shout = console.error, log: string[] = [];
  const s = await startServer({ data, designs: join(dir, 'designs'), dist: join(dir, 'dist'), port: 0, host: '127.0.0.1', quiet: true, world: 'testland', mode: 'survival' }), base = `http://127.0.0.1:${s.port}`;
  try {
    const r = await fetch(`${base}/api/join`, { method: 'POST', body: JSON.stringify({ name: 'Ann', password: 'secret1', invite: s.invite }), headers: { 'content-type': 'application/json', origin: base } });
    const ws = new WebSocket(`${base.replace('http', 'ws')}/live`, { headers: { cookie: r.headers.get('set-cookie')!.split(';')[0], origin: base } }), closed = new Promise<number>(ok => ws.on('close', ok)); await new Promise(ok => ws.on('message', ok));
    console.error = (...a: unknown[]) => { log.push(a.map(String).join(' ')); }; s.live.life!.write = () => { throw new Error('a bug'); };
    const [x, , z] = s.world.maker.start(1); assert.equal(s.world.change([x, 100, z, s.world.get(x, 100, z), textToCell('stone')], 1), null);
    await s.stop(); assert.equal(await closed, 1012, 'the page knows that it should come back'); assert.ok(log.some(l => /^Saving failed.*a bug/.test(l)));
    assert.equal(readdirSync(join(data, 'backups')).length, 1, 'and copied');
    const again = new Store(data); try { assert.equal(again.one<{ n: number }>('SELECT count(*) AS n FROM sections')!.n, 1); assert.equal(again.one<{ n: number }>('SELECT count(*) AS n FROM log')!.n, 1); } finally { again.close(); }
  } finally { console.error = shout; rmSync(dir, { recursive: true, force: true }); }
});
