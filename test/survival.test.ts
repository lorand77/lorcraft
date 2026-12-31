// Survival on the real server: bags, digging, crates, furnace, dying, sleeping, chat. Time runs by hand where it can.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { startServer, type Running } from '../server/server.ts';
import { DAY_SECONDS, isNight, type ToBrowser } from '../src/net/protocol.ts';
import { CRATE, GRID, HAND } from '../src/sim/bag.ts';
import { RECIPES } from '../src/sim/craft.ts';
import { FIRE, itemOf, MELT, MIX, OVEN_SIZE, READY, usesOf, type Slot } from '../src/sim/items.ts';
import { tombPlace } from '../src/gen/tombs.ts';
import { villagersOf } from '../src/gen/village.ts';
import { buyable, sum } from '../src/sim/trade.ts';
import { AIR, defOf, idOf, prop, textToCell } from '../src/world/blocks.ts';
import { bucketEdits, placeEdits, useEdits, breakEdits } from '../src/world/placement.ts';
import type { Hit } from '../src/world/raycast.ts';
import type { World } from '../src/world/world.ts';

const dir = mkdtempSync(join(tmpdir(), 'lorcraft-life-')), opt = { data: join(dir, 'data'), designs: join(dir, 'designs'), dist: join(dir, 'dist'), port: 0, host: '127.0.0.1', quiet: true, world: 'testland', mode: 'survival' as const, test: true };
mkdirSync(opt.dist); writeFileSync(join(opt.dist, 'index.html'), 'x'); mkdirSync(opt.designs); for (const n of ['egyptian-tomb-2', 'biggercastle', 'ship', 'churchwithbell', 'long-house', 'square-house', 'well']) copyFileSync(new URL(`../designs/${n}.json`, import.meta.url), join(opt.designs, `${n}.json`));
let s: Running, base = '', ann = '', bob = '', A: Client, B: Client, X = 0, Y = 0, Z = 0;
const join1 = async (name: string): Promise<string> => { const r = await fetch(`${base}/api/join`, { method: 'POST', body: JSON.stringify({ name, password: 'secret1', invite: s.invite }), headers: { 'content-type': 'application/json', origin: base } }); assert.equal(r.status, 200); return r.headers.get('set-cookie')!.split(';')[0]; };
class Client {
  got: ToBrowser[] = []; n = 0; seq = 0; bag: Slot[] = []; crate: Slot[] | null = null; readonly ws: WebSocket; closed = false;
  constructor(cookie: string) { this.ws = new WebSocket(`${base.replace('http', 'ws')}/live`, { headers: { cookie, origin: base } }); this.ws.on('message', d => { const m = JSON.parse(d.toString()) as ToBrowser; this.got.push(m); if (m.t === 'bag') { this.bag = m.s; this.crate = m.crate; } if (m.t === 'welcome') this.bag = m.life!.s; }); this.ws.on('close', () => { this.closed = true; }); }
  async next<T extends ToBrowser['t']>(t: T, ok: (m: Extract<ToBrowser, { t: T }>) => boolean = () => true, ms = 3000): Promise<Extract<ToBrowser, { t: T }>> {
    for (const end = Date.now() + ms; Date.now() < end;) { const i = this.got.findIndex(m => m.t === t && ok(m as Extract<ToBrowser, { t: T }>)); if (i >= 0) return this.got.splice(i, 1)[0] as Extract<ToBrowser, { t: T }>; await new Promise(r => setTimeout(r, 15)); }
    throw new Error(`no ${t}; got ${this.got.map(m => m.t).join()}`);
  }
  say(m: unknown): void { this.ws.send(JSON.stringify(m)); }
  /** Something that changes the bag; waits for the answer. */
  async move(m: object): Promise<void> { this.n++; this.say({ ...m, n: this.n }); await this.next('bag', b => b.n === this.n); }
  op = (...op: unknown[]): Promise<void> => this.move({ t: 'op', op });
  async give(id: string, n = 1): Promise<void> { this.got = this.got.filter(m => m.t !== 'bag'); this.say({ t: 'say', text: `/give ${id} ${n}` }); await this.next('bag'); }
  count = (id: string): number => this.bag.reduce((k, q) => k + (q?.[0] === id ? q[1] : 0), 0);
  slot = (id: string): number => this.bag.findIndex(q => q?.[0] === id);
  /** Walks to a place and back, and picks up what lies there. */
  async fetch(x: number, z: number, y = Y): Promise<void> {
    const id = this === A ? 1 : 2, at = life()['host'].place(id)!; await new Promise(r => setTimeout(r, 400)); this.say({ t: 'at', p: [x + .5, y, z + .5, 0, 0, 0] }); await new Promise(r => setTimeout(r, 450)); this.say({ t: 'at', p: at }); await new Promise(r => setTimeout(r, 60));
  }
  async act(what: 'dig' | 'put' | 'use', x: number, y: number, z: number, id = '', more: object = {}): Promise<void> {
    const w = world(), h: Hit = { x, y, z, cell: w.get(x, y, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, far = { x: 0, y: -999, z: 0, half: .3, tall: 1.8 };
    const e = what === 'dig' ? breakEdits(w, h) : what === 'use' ? useEdits(w, h) : placeEdits(w, h, textToCell(id), 0, far);
    await this.move({ t: 'act', seq: ++this.seq, what, h: [x, y, z, 0, 1, 0], fy: 1, yaw: 0, slot: Math.max(0, this.slot(id)), e: e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]), ...more });
  }
}
const world = (): World => s.world as unknown as World, life = (): NonNullable<Running['live']['life']> => s.live.life!;
const boot = async (): Promise<void> => { s = await startServer(opt); base = `http://127.0.0.1:${s.port}`; };
const enter = async (c: string, dx: number): Promise<Client> => { const q = new Client(c); await q.next('welcome'); q.say({ t: 'at', p: [X + dx + .5, Y, Z + .5, 0, 0, 0] }); return q; };
before(async () => {
  await boot(); ann = await join1('Ann'); bob = await join1('Bob'); const p = s.world.maker.sites.spawn(); X = p.x; Z = p.z + 60; Y = 200;       // a stone floor in the air
  const e: number[] = []; for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) e.push(X + x, Y - 1, Z + z, AIR, textToCell('stone')); assert.equal(s.world.change(e, 0), null);
  A = await enter(ann, 0); B = await enter(bob, 1); await new Promise(r => setTimeout(r, 100));
});
after(async () => { await s.stop(); rmSync(dir, { recursive: true }); });

test('you start with nothing; blocks come out of your bag and go back into it', async () => {
  assert.ok(A.bag.every(q => !q)); await A.give('dirt', 2); await A.act('put', X - 3, Y - 1, Z, 'dirt'); assert.equal(idOf(world().get(X - 3, Y, Z)), textToCell('dirt')); assert.equal(A.count('dirt'), 1);
  await B.next('edit', m => m.e[1] === Y); await A.act('dig', X - 3, Y, Z); assert.equal(world().get(X - 3, Y, Z), AIR);
  assert.equal(A.count('dirt'), 1, 'it lies on the ground first'); assert.equal(life().ground.size, 1); await A.fetch(X - 3, Z); assert.equal(A.count('dirt'), 2); assert.equal(life().ground.size, 0);
});
test('a bell rings for everybody, a sign says what somebody wrote or shows a picture, and what holds a lantern gives the lantern back', async () => {
  await A.give('bell'); await A.act('put', X + 4, Y - 1, Z + 4, 'bell'); const at = [X + 4, Y, Z + 4] as const, was = world().get(...at); assert.equal(defOf(was).kind, 'bell'); B.got = [];
  await A.act('use', ...at); const m = await B.next('edit', q => q.e[1] === Y); assert.equal(defOf(m.e[3]).kind, 'bell'); assert.notEqual(m.e[3], was); assert.equal(world().get(...at), m.e[3]);
  await A.give('sign'); await A.act('put', X + 5, Y - 1, Z + 4, 'sign'); B.got = []; A.say({ t: 'sign', x: X + 5, y: Y, z: Z + 4, shows: 0, l: ['Hello', 'you'] }); assert.deepEqual((await B.next('signs')).l, [[X + 5, Y, Z + 4, ['Hello', 'you']]]); A.say({ t: 'sign', x: X + 5, y: Y, z: Z + 4, shows: 1, l: [] }); await B.next('edit', q => q.e[0] === X + 5); assert.equal(prop(world().get(X + 5, Y, Z + 4), 'shows'), 1);
  assert.equal(s.world.change([X - 5, Y, Z + 4, AIR, textToCell('oak_leaves'), X - 5, Y + 1, Z + 4, AIR, textToCell('lantern'), ...[at, [X + 5, Y, Z + 4]].flatMap(([x, y, z]) => [x, y, z, world().get(x, y, z), AIR])], 0), null);
  await A.act('dig', X - 5, Y, Z + 4); if (world().get(X - 5, Y, Z + 4) !== AIR) { await new Promise(r => setTimeout(r, 700)); await A.act('dig', X - 5, Y, Z + 4); }
  assert.equal(world().get(X - 5, Y + 1, Z + 4), AIR); assert.ok([...life().ground.values()].some(q => q.s[0] === 'lantern')); life().ground.clear();
});
test('a full bag says so, once for each thing, and takes it when there is room', async () => {
  const b = life().bodies.get(1)!, had = b.bag.s.slice(), at = life()['host'].place(1)!, told = (): number => A.got.filter(m => m.t === 'tell' && m.text.startsWith('Your bag is full')).length;
  const bob = life()['host'].place(2)!; B.say({ t: 'at', p: [X + 5.5, Y, Z + 5.5, 0, 0, 0] }); await new Promise(r => setTimeout(r, 450));      // Bob is out of reach
  for (let i = 0; i < GRID; i++) b.bag.s[i] = ['cobblestone', 64]; A.got = []; life().drop(at[0], at[1] + .2, at[2], ['emerald', 1], 0, 0);
  await new Promise(r => setTimeout(r, 700)); assert.equal(told(), 1); assert.equal(life().ground.size, 1); assert.ok(!b.bag.s.some(q => q?.[0] === 'emerald'));
  b.bag.s[5] = null; await new Promise(r => setTimeout(r, 300)); assert.equal(life().ground.size, 0); assert.equal(b.bag.s[5]?.[0], 'emerald'); assert.equal(told(), 1);
  b.bag.s = had; B.say({ t: 'at', p: bob }); await new Promise(r => setTimeout(r, 100));
});
test('cheating doesn\'t work: things you don\'t have, too far, too fast, other blocks, commands', async () => {
  await A.act('put', X + 2, Y - 1, Z + 1, 'diamond_block', { slot: 5 }); assert.equal(world().get(X + 2, Y, Z + 1), AIR);
  await B.act('put', X + 2, Y - 1, Z + 1, 'dirt'); assert.equal(world().get(X + 2, Y, Z + 1), AIR); await A.next('no'); A.got = []; A.say({ t: 'edit', seq: 99, e: [X, Y, Z + 3, 0, 5] }); await A.next('no');
  await A.act('put', X, Y - 1, Z - 7 - 0, 'dirt', { h: [X + 40, Y, Z, 0, 1, 0] }); await A.next('no');
  await A.act('put', X + 3, Y - 1, Z, 'dirt', { e: [X + 3, Y, Z, 0, textToCell('gold_block')] }); assert.equal(world().get(X + 3, Y, Z), AIR);
  let gone = 0; for (let i = 0; i < 6; i++) { await A.act('dig', X - 6 + i, Y - 1, Z + 5); if (world().get(X - 6 + i, Y - 1, Z + 5) === AIR) gone++; } assert.ok(gone <= 1, `stone by hand takes seconds, ${gone} dug at once`);
  B.say({ t: 'say', text: '/give diamond 64' }); await B.next('tell', m => /no commands/.test(m.text)); assert.equal(B.count('diamond'), 0);
  const c = new Client(bob); await c.next('welcome'); c.say({ t: 'op', n: 1, op: ['give', 5] }); for (let i = 0; i < 100 && !c.closed; i++) await new Promise(r => setTimeout(r, 20)); assert.ok(c.closed, 'nonsense closes the connection'); B = await enter(bob, 1);
});
test('from a log to a pickaxe at the workbench', async () => {
  await A.op('close'); await A.give('oak_log', 3); await A.op('click', A.slot('oak_log'), false); await A.op('click', GRID, false); await A.op('make', true); assert.equal(A.count('oak_planks'), 12);
  await A.op('click', A.slot('oak_planks'), false); for (const g of [0, 1, 3, 4]) await A.op('click', GRID + g, true); await A.op('close'); assert.equal(A.count('oak_planks'), 12);
  await A.op('click', A.slot('oak_planks'), false); for (const g of [0, 1, 3, 4]) await A.op('click', GRID + g, true); await A.op('click', 20, false); await A.op('make', false); await A.op('click', 0 + 8, false); await A.op('close'); assert.equal(A.count('workbench'), 1);
  await A.act('put', X - 2, Y - 1, Z, 'workbench'); await A.op('click', A.slot('oak_planks'), false); await A.op('click', GRID + 2, true); assert.equal(A.bag[GRID + 2], null, 'the third column only at a workbench'); await A.op('close');
  await A.move({ t: 'touch', x: X - 2, y: Y, z: Z, slot: 0 }); await A.next('open', m => m.what === 'bench'); await A.give('stick', 2);
  await A.op('click', A.slot('oak_planks'), false); for (const g of [0, 1, 2]) await A.op('click', GRID + g, true); await A.op('click', 21, false); await A.op('click', A.slot('stick'), false); for (const g of [4, 7]) await A.op('click', GRID + g, true); await A.op('make', true); assert.equal(A.count('wooden_pickaxe'), 1); await A.op('close');
});
test('a crate is shared, and gives everything back when it is broken', async () => {
  await A.give('crate'); await A.act('put', X + 4, Y - 1, Z - 3, 'crate'); await A.move({ t: 'touch', x: X + 4, y: Y, z: Z - 3, slot: 0 }); assert.ok(A.crate?.every(q => !q)); await B.move({ t: 'touch', x: X + 4, y: Y, z: Z - 3, slot: 0 });
  await A.give('emerald', 9); B.got = []; await A.op('quick', A.slot('emerald')); assert.deepEqual(A.crate![0], ['emerald', 9]); await B.next('bag'); assert.deepEqual(B.crate![0], ['emerald', 9]);
  await B.op('click', CRATE, true); await B.op('close'); assert.equal(B.count('emerald'), 5); await A.op('close'); await new Promise(r => setTimeout(r, 900));
  await B.act('dig', X + 4, Y, Z - 3); await new Promise(r => setTimeout(r, 1200)); if (world().get(X + 4, Y, Z - 3) !== AIR) await B.act('dig', X + 4, Y, Z - 3); await B.fetch(X + 4, Z - 3); assert.equal(B.count('emerald'), 9); assert.equal(B.count('crate'), 1);
});
test('a barrel stores like a crate, and a flower goes into a pot and out again', async () => {
  const P = [X + 4, Y, Z - 3] as const, gone = async (): Promise<void> => { await A.act('dig', ...P); if (world().get(...P) !== AIR) { await new Promise(r => setTimeout(r, 1200)); await A.act('dig', ...P); } assert.equal(world().get(...P), AIR); await A.fetch(P[0], P[2]); };
  await A.give('barrel'); await A.act('put', P[0], Y - 1, P[2], 'barrel'); await A.move({ t: 'touch', x: P[0], y: Y, z: P[2], slot: 0 }); assert.equal(A.crate?.length, 27); assert.ok(A.crate!.every(q => !q), 'one put down by hand is empty');
  await A.give('coin', 7); await A.op('quick', A.slot('coin')); assert.deepEqual(A.crate![0], ['coin', 7]); assert.equal(A.count('coin'), 0); await A.op('close'); await gone(); assert.equal(A.count('coin'), 7); assert.equal(A.count('barrel'), 1);
  await A.give('chest'); await A.act('put', P[0], Y - 1, P[2], 'chest'); await A.move({ t: 'touch', x: P[0], y: Y, z: P[2], slot: 0 }); assert.equal(A.crate?.length, 27, 'a chest too'); await A.give('coin', 5); await A.op('quick', A.slot('coin')); await A.op('close'); await gone(); assert.equal(A.count('coin'), 12); assert.equal(A.count('chest'), 1);
  await A.give('flower_pot'); await A.give('red_flower'); await A.act('put', P[0], Y - 1, P[2], 'flower_pot'); await A.act('put', ...P, 'red_flower'); assert.equal(prop(world().get(...P), 'holds'), 1); assert.equal(A.count('red_flower'), 0);
  await A.act('use', ...P); assert.equal(prop(world().get(...P), 'holds'), 0); assert.equal(A.count('red_flower'), 1); await A.act('put', ...P, 'red_flower'); assert.equal(A.count('red_flower'), 0); await gone(); assert.equal(A.count('red_flower'), 1); assert.equal(A.count('flower_pot'), 1);
  const S = life().bodies.get(1)!.bag.s; for (let i = 0; i < S.length; i++) if (['coin', 'barrel', 'chest', 'flower_pot', 'red_flower'].includes(S[i]?.[0] ?? '')) S[i] = null; life().bodies.get(1)!.dug = 0;       // the next tests want room in the hand's row, and the two seconds of room for digging
});
test('a double chest has 54 places; each half keeps its own things when the other is broken, and everybody sees the same', async () => {
  const x = X + 4, z = Z - 3, open = (c: Client, dx: number): Promise<void> => c.move({ t: 'touch', x: x + dx, y: Y, z, slot: 0 }), S = life().bodies.get(1)!.bag.s, was = S.slice(); S.fill(null);
  await A.give('chest', 2); await A.act('put', x, Y - 1, z, 'chest'); await open(A, 0); assert.equal(A.crate?.length, 27); await A.give('coin', 3); await A.op('quick', A.slot('coin'));      // Ann has the single one open when it grows
  life().bodies.get(2)!.bag.add(['chest', 1]); await B.op('close'); A.got = []; await B.act('put', x + 1, Y - 1, z, 'chest'); assert.equal(prop(world().get(x, Y, z), 'joins'), 2); assert.equal(prop(world().get(x + 1, Y, z), 'joins'), 1);
  await open(B, 1); assert.equal((await B.next('open')).name, 'Double chest'); assert.equal(B.crate?.length, 54); assert.deepEqual(B.crate![0], ['coin', 3], 'the left half first, whichever half one opens');
  A.got = []; await B.op('click', CRATE, false); await B.op('click', CRATE + 53, false); await A.next('bag'); assert.equal(A.crate?.length, 27); assert.equal(A.crate![0], null, 'who still has the small one open sees it too');
  await A.op('close'); await open(A, 0); assert.deepEqual(A.crate![53], ['coin', 3]); await A.give('emerald', 2); await A.op('quick', A.slot('emerald')); await new Promise(r => setTimeout(r, 30)); assert.deepEqual(B.crate![0], ['emerald', 2]); await A.op('click', CRATE + 54, false); assert.equal(A.bag[45], null, 'there is no 55th place');
  A.got = []; B.got = []; life().bodies.get(1)!.dug = 0; await new Promise(r => setTimeout(r, 1200)); await A.act('dig', x, Y, z); if (world().get(x, Y, z) !== AIR) { await new Promise(r => setTimeout(r, 1200)); await A.act('dig', x, Y, z); }
  assert.equal(world().get(x, Y, z), AIR); assert.equal(defOf(world().get(x + 1, Y, z)).name, 'chest'); assert.equal(prop(world().get(x + 1, Y, z), 'joins'), 0); await B.next('open', m => m.what === 'none');
  await A.fetch(x, z); assert.deepEqual([A.count('emerald'), A.count('coin'), A.count('chest')], [2, 0, 2], 'only what was in this half, and one chest'); await open(B, 1); assert.equal(B.crate?.length, 27); assert.deepEqual(B.crate![26], ['coin', 3]); await B.op('close');
  life().setThing(x + 1, Y, z, null); assert.equal(s.world.change([x + 1, Y, z, world().get(x + 1, Y, z), AIR], 0), null); life().bodies.get(1)!.bag.s.splice(0, was.length, ...was); life().bodies.get(1)!.dug = 0; await A.op('close');
});
test('the furnace: ore and coal in, metal out; iron and coal make steel; two people see the same', async () => {
  const into = async (c: Client, id: string, place: number): Promise<void> => { await c.op('click', c.slot(id), false); await c.op('click', CRATE + place, false); await c.op('close'); };
  await A.give('furnace'); await A.act('put', X, Y - 1, Z + 2, 'furnace'); await A.give('iron_ore', 3); await A.give('coal', 8); const f = { t: 'touch', x: X, y: Y, z: Z + 2, slot: 0 }, k = `${X},${Y},${Z + 2}`;
  await A.move(f); assert.equal((await A.next('open', q => q.what === 'furnace')).at, k); assert.equal(A.crate!.length, OVEN_SIZE); await into(A, 'iron_ore', MELT); assert.equal(A.count('iron_ore'), 0); assert.equal(prop(world().get(X, Y, Z + 2), 'lit'), 0, 'no fuel, no fire');
  await A.move(f); await B.move(f); A.got = []; await A.op('click', A.slot('coal'), false); await A.op('click', CRATE + FIRE, true); assert.deepEqual(A.crate, [['iron_ore', 3], null, null, null], 'the first piece burns at once'); assert.equal(prop(world().get(X, Y, Z + 2), 'lit'), 1);
  const m = await A.next('fire', q => q.fuel === 8); assert.ok(m.left > 3 && m.left <= 4); assert.deepEqual(B.crate, A.crate); await A.op('close'); assert.equal(A.count('coal'), 7);
  life().time += 13; await B.next('bag', q => q.crate?.[READY]?.[1] === 3); await new Promise(r => setTimeout(r, 50)); assert.equal(prop(world().get(X, Y, Z + 2), 'lit'), 0, 'nothing left to melt'); await B.op('quick', CRATE + READY); assert.equal(B.count('iron_ingot'), 3); await B.op('close');
  life()['give'](life().bodies.get(2)!, ['coal', 5]); await B.move(f); await B.op('click', B.slot('iron_ingot'), false); await B.op('click', CRATE + MELT, false); await B.op('click', B.slot('coal'), false); await B.op('click', CRATE + MIX, false); B.got = [];
  life().time += 5; await B.next('bag', q => q.crate?.[READY]?.[0] === 'steel_ingot'); life().time += 60; await B.next('bag', q => q.crate?.[READY]?.[1] === 3); assert.deepEqual(B.crate, [null, ['coal', 2], null, ['steel_ingot', 3]]);
  B.got = []; await A.give('stone_pickaxe'); await A.act('dig', X, Y, Z + 2); if (world().get(X, Y, Z + 2) !== AIR) { await new Promise(r => setTimeout(r, 900)); await A.act('dig', X, Y, Z + 2); }
  await B.next('open', q => q.what === 'none'); assert.equal(B.crate, null); const lies = [...life().ground.values()].map(q => q.s.join()); assert.ok(lies.includes('steel_ingot,3') && lies.includes('coal,2'), lies.join(' ')); life().ground.clear(); assert.ok(!life()['things'].has(k));
  await A.give('furnace'); await A.act('put', X, Y - 1, Z + 2, 'furnace'); await A.move(f); await into(A, 'coal', FIRE); assert.deepEqual((life()['things'].get(k) as { s: Slot[] }).s, [null, null, ['coal', 7], null]);      // still there after the restart below
});
test('a furnace saved before it had places keeps what was in it', () => {
  const old = { k: 'furnace', in: ['iron_ore', 3], out: ['iron_ingot', 2], fuel: 21, t: 0 } as unknown as Parameters<ReturnType<typeof life>['write']>[0]; life()['renew'](old as never);
  assert.deepEqual(old, { k: 'furnace', s: [['iron_ore', 3], null, ['coal', 2], ['iron_ingot', 2]], fuel: 5, t: 0 });
});
test('a sapling grows into a tree, but not on stone, not under a roof and not into somebody', async () => {
  const at = [X + 5, Y, Z - 4] as const, soon = (): void => { for (const t of life()['things'].values()) if (t.k === 'sapling') t.t = 0; }, wait = (): Promise<unknown> => new Promise(r => setTimeout(r, 700)), set = (dy: number, id: string): void => { assert.equal(s.world.change([at[0], Y + dy, at[2], world().get(at[0], Y + dy, at[2]), textToCell(id)], 0), null); };
  await A.give('birch_sapling', 2); await A.act('put', at[0], Y - 1, at[2], 'birch_sapling'); assert.equal(world().get(...at), AIR); set(-1, 'grass'); await A.act('put', at[0], Y - 1, at[2], 'birch_sapling'); assert.equal(world().get(...at), textToCell('birch_sapling')); assert.equal(A.count('birch_sapling'), 1);
  const t = [...life()['things'].values()].find(q => q.k === 'sapling') as { t: number }; assert.ok(t.t > life().time + 590 && t.t < life().time + 1210);
  set(3, 'stone'); soon(); await wait(); assert.equal(world().get(...at), textToCell('birch_sapling'), 'no room'); set(3, 'air'); const was = life()['host'].place(2)!; B.say({ t: 'at', p: [at[0] + .5, Y, at[2] + .5, 0, 0, 0] }); await new Promise(r => setTimeout(r, 150)); soon(); await wait(); assert.equal(world().get(...at), textToCell('birch_sapling'), 'Bob stands there');
  B.say({ t: 'at', p: was }); await new Promise(r => setTimeout(r, 150)); soon(); await wait(); for (let u = 0; u < 6; u++) assert.equal(world().get(at[0], Y + u, at[2]), textToCell('birch_log')); assert.equal(world().get(at[0], Y - 1, at[2]), textToCell('dirt')); assert.ok(![...life()['things'].values()].some(q => q.k === 'sapling'));
  const e: number[] = []; for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) for (let u = 0; u < 14; u++) { const c = world().get(at[0] + x, Y + u, at[2] + z); if (/^birch_(log|leaves)$/.test(defOf(c).name)) e.push(at[0] + x, Y + u, at[2] + z, c, AIR); } assert.equal(s.world.change(e, 0), null);
});
test('reeds: cut ones grow again, up to three high, and all that falls can be picked up', async () => {
  const x = X + 5, z = Z - 4, R = textToCell('reeds'), W = world(), set = (dx: number, dy: number, id: string): void => { assert.equal(s.world.change([x + dx, Y + dy, z, W.get(x + dx, Y + dy, z), textToCell(id)], 0), null); }, wait = (): Promise<unknown> => new Promise(r => setTimeout(r, 700));
  const soon = (): void => { for (const t of life()['things'].values()) if (t.k === 'reeds') t.t = 0; }, high = (): number => { let n = 0; while (W.get(x, Y + n, z) === R) n++; return n; }, was = [W.get(x, Y - 1, z), W.get(x + 1, Y - 1, z)], n0 = A.count('reeds');
  set(0, -1, 'sand'); await A.give('reeds', 2); await A.act('put', x, Y - 1, z, 'reeds'); assert.equal(high(), 0, 'no water'); set(1, -1, 'water'); await A.act('put', x, Y - 1, z, 'reeds'); assert.equal(high(), 1);
  soon(); await wait(); assert.equal(high(), 2); soon(); await wait(); assert.equal(high(), 3); soon(); await wait(); assert.equal(high(), 3); assert.ok(![...life()['things'].values()].some(q => q.k === 'reeds'), 'done');
  await A.act('dig', x, Y + 1, z); assert.equal(high(), 1); await A.fetch(x, z); assert.equal(A.count('reeds'), n0 + 3); assert.ok([...life()['things'].values()].some(q => q.k === 'reeds'), 'the stump grows on');
  soon(); await wait(); assert.equal(high(), 2); await A.act('dig', x, Y, z); assert.equal(high(), 0); soon(); await wait(); assert.equal(high(), 0);
  assert.equal(s.world.change([x, Y - 1, z, W.get(x, Y - 1, z), was[0], x + 1, Y - 1, z, W.get(x + 1, Y - 1, z), was[1]], 0), null);
});
test('sand falls on the server for everybody, also on people; a cut tree loses its leaves; both go on after a restart', async () => {
  const wait = (ms: number): Promise<unknown> => new Promise(r => setTimeout(r, ms)), W = world(), x = X - 5, z = Z - 5, set = (...l: [number, number, number, string][]): void => { assert.equal(life()['commit'](0, 0, l.flatMap(([a, b, c, t]) => [a, b, c, W.get(a, b, c), textToCell(t)])), null); };
  set([x, Y + 6, z, 'stone'], [x, Y + 7, z, 'sand'], [x, Y, z, 'red_flower']); await wait(250); assert.equal(W.get(x, Y + 7, z), textToCell('sand')); B.got = []; set([x, Y + 6, z, 'air']); await wait(1300);
  assert.equal(W.get(x, Y, z), textToCell('sand')); assert.equal(W.get(x, Y + 7, z), AIR); assert.equal(B.got.filter(m => m.t === 'sand').flatMap(m => m.t === 'sand' ? m.l : []).length, 1); assert.equal(B.got.filter(m => m.t === 'sand').flatMap(m => m.t === 'sand' ? m.gone : []).length, 1); assert.ok([...life().ground.values()].some(q => q.s[0] === 'red_flower')); life().ground.clear();
  const was = life()['host'].place(2)!; B.say({ t: 'at', p: [x + .5, Y, z + 2.5, 0, 0, 0] }); await wait(120); set([x, Y + 6, z + 2, 'gravel']); await wait(1300); assert.equal(W.get(x, Y, z + 2), textToCell('gravel'), 'it lands on Bob'); B.say({ t: 'at', p: was }); await wait(120);
  set([x, Y, z, 'air'], [x, Y, z + 2, 'air'], [x, Y + 9, z, 'oak_log'], [x + 1, Y + 9, z, 'oak_leaves'], [x - 1, Y + 9, z, 'oak_leaves[placed=yes]']); set([x, Y + 9, z, 'air']); assert.equal(life().falling.list().leaves.length, 3); life().time += 11; await wait(800);
  assert.equal(W.get(x + 1, Y + 9, z), AIR); assert.equal(W.get(x - 1, Y + 9, z), textToCell('oak_leaves[placed=yes]')); set([x - 1, Y + 9, z, 'air']); life().ground.clear(); assert.equal(life().falling.busy, false);
});
test('what falls out of a high tree comes down to the ground, also when the leaves below it go later', async () => {
  const wait = (ms: number): Promise<unknown> => new Promise(r => setTimeout(r, ms)), x = X - 5, z = Z - 5, set = (y: number, t: string): void => { assert.equal(life()['commit'](0, 0, [x, y, z, world().get(x, y, z), textToCell(t)]), null); };
  const lies = (n: string): number[] => [...life().ground.values()].filter(q => q.s[0] === n).map(q => Math.round((q.y - Y) * 10) / 10); life().ground.clear();
  life().drop(x + .5, Y + 25.3, z + .5, ['apple', 1], 0, 99); assert.deepEqual(lies('apple'), [0], 'nothing in between: straight down');
  set(Y + 20, 'oak_leaves[placed=yes]'); life().drop(x + .5, Y + 21.3, z + .5, ['stick', 2], 0, 99); assert.deepEqual(lies('stick'), [21], 'on the leaves');
  set(Y + 20, 'air'); await wait(1400); assert.deepEqual(lies('stick'), [0], 'and down when they are gone'); life().ground.clear();
});
test('a trader buys and sells beside the stall, and nowhere else', async () => {
  await A.give('copper_ingot', 10); await A.move({ t: 'trade', what: 'copper_ingot', sell: true, of: 10, who: 0 }); assert.equal(A.count('coin'), 0, 'no trader up here');
  const m = s.world.maker, v = m.sites.near('village', X - 60, Z - 120, X + 60, Z + 60).flatMap(q => villagersOf(q, m.buildings)).find(q => q.trade === 'smith')!, was = life()['host'].place(1)!; life()['host'].move(1, [v.x + 2, v.y, v.z, 0, 0, 0], '');
  await A.move({ t: 'trade', what: 'copper_ingot', sell: true, of: 10, who: v.n + 9 }); assert.equal(A.count('coin'), 0, 'nobody of that number'); await A.move({ t: 'trade', what: 'copper_ingot', sell: true, of: 10, who: 0 }); assert.deepEqual([A.count('coin'), A.count('copper_ingot')], [20, 0]); life().bodies.get(1)!.known.delete('steel_ingot'); life().bodies.get(1)!.bag.s.forEach((q, i, l) => { if (q && /steel/.test(q[0])) l[i] = null; }); await A.move({ t: 'trade', what: 'steel_ingot', sell: false, of: 9, who: 0 }); assert.equal(A.count('coin'), 20, 'never had steel'); life().bodies.get(1)!.known.add('steel_ingot'); const market = life().market(v.home), can = buyable(20, 'steel_ingot', 9, 0, market), left = 20 - sum('steel_ingot', false, can, 0, market).coins; assert.ok(can > 0); await A.move({ t: 'trade', what: 'steel_ingot', sell: false, of: 9, who: 0 }); assert.deepEqual([A.count('coin'), A.count('steel_ingot')], [left, can]);
  for (const bad of [{ what: 'coin', sell: true, of: 1, who: 0 }, { what: 'steel_ingot', sell: true, of: -3 }, { what: 'steel_ingot', sell: true, of: 1.5 }, { what: 7, sell: true, of: 1 }]) await A.move({ t: 'trade', who: 0, ...bad }); assert.deepEqual([A.count('coin'), A.count('steel_ingot')], [left, can]);
  life()['host'].move(1, was, ''); await new Promise(r => setTimeout(r, 50));
});
test('the recipe book lays things out; buckets fill and pour, water runs and lava turns to stone', async () => {
  await A.op('close'); const w = world(), wait = async (ok: () => boolean, ms = 6000): Promise<void> => { for (const end = Date.now() + ms; !ok() && Date.now() < end;) await new Promise(r => setTimeout(r, 30)); };
  await A.give('iron_ingot', 4); const i = RECIPES.findIndex(r => r.out[0] === 'bucket'); await A.op('lay', i); assert.equal(A.count('bucket'), 0); assert.ok(A.bag.slice(GRID, HAND).every(q => !q), 'not without a workbench');
  await A.move({ t: 'touch', x: X - 2, y: Y, z: Z, slot: 0 }); const iron = A.count('iron_ingot'); await A.op('lay', i); await A.op('make', true); await A.op('close'); assert.equal(A.count('bucket'), 1); assert.equal(A.count('iron_ingot'), iron - 3);
  const hold = async (id: string): Promise<void> => { const k = A.slot(id); if (k > 8) { await A.op('click', k, false); await A.op('click', 6, false); await A.op('click', k, false); await A.op('close'); } };
  s.world.change([X + 3, Y - 1, Z - 3, w.get(X + 3, Y - 1, Z - 3), textToCell('water')], 0); await hold('bucket'); const put = async (id: string, x: number, y: number, z: number): Promise<void> => { const h: Hit = { x, y, z, cell: w.get(x, y, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }; await A.move({ t: 'act', seq: ++A.seq, what: 'put', h: [x, y, z, 0, 1, 0], fy: 1, yaw: 0, slot: A.slot(id), e: bucketEdits(w, h, id).flatMap(q => [q.x, q.y, q.z, q.from, q.to]) }); };
  await put('bucket', X + 3, Y - 1, Z - 3); assert.equal(w.get(X + 3, Y - 1, Z - 3), AIR); assert.equal(A.count('water_bucket'), 1); assert.equal(A.count('bucket'), 0);
  s.world.change([X - 3, Y - 1, Z - 4, textToCell('stone'), textToCell('lava')], 0); await hold('water_bucket'); await put('water_bucket', X - 3, Y - 1, Z - 4); assert.equal(A.count('bucket'), 1); assert.equal(A.count('water_bucket'), 0);
  await wait(() => idOf(w.get(X - 3, Y - 1, Z - 4)) === textToCell('obsidian')); assert.equal(w.get(X - 3, Y - 1, Z - 4), textToCell('obsidian')); await wait(() => idOf(w.get(X - 3, Y, Z - 6)) === textToCell('water')); assert.equal(idOf(w.get(X - 3, Y, Z - 6)), textToCell('water')); assert.equal((await B.next('edit', m => m.by === 0 && idOf(m.e[3]) === textToCell('water'))).by, 0);
  await put('bucket', X - 3, Y, Z - 4); const wet = (): boolean => { for (let x = -7; x < 8; x++) for (let z = -7; z < 8; z++) if (idOf(w.get(X + x, Y, Z + z)) === textToCell('water')) return true; return false; }; await wait(() => !wet()); assert.ok(!wet(), 'it dries up'); assert.equal(A.count('water_bucket'), 1);
});
test('hurt, hungry, eating, dying: a grave keeps your things', async () => {
  A.got = []; A.say({ t: 'fall', h: 8.5 }); assert.equal((await A.next('me')).me.hp, 15); await A.give('apple', 2); let i = A.slot('apple'); if (i > 8) { await A.op('click', i, false); await A.op('click', 0, false); await A.op('close'); i = 0; } life().bodies.get(1)!.me.food = 10; await A.move({ t: 'eat', slot: i }); assert.equal(life().bodies.get(1)!.me.food, 14); assert.equal(A.count('apple'), 1);
  A.got = []; A.say({ t: 'fall', h: 90 }); const d = await A.next('me', q => !!q.me.dead); assert.equal(d.me.hp, 0); assert.ok(A.bag.every(q => !q)); await B.next('said', q => /Ann fell/.test(q.text)); const g = /X (-?\d+), Y (-?\d+), Z (-?\d+)/.exec((await A.next('tell', q => /grave/.test(q.text))).text)!.slice(1).map(Number); assert.equal(idOf(world().get(g[0], g[1], g[2])), textToCell('grave'));
  await A.act('dig', X, Y - 1, Z + 1); assert.equal(idOf(world().get(X, Y - 1, Z + 1)), textToCell('stone'), 'the dead don\'t dig');
  A.say({ t: 'respawn' }); const p = await A.next('go'); assert.equal((await A.next('me', q => !q.me.dead)).me.hp, 20); assert.deepEqual([p.p[0] - .5, p.p[1], p.p[2] - .5], s.world.maker.start(1), 'without a bed: where everybody starts'); await B.move({ t: 'touch', x: g[0], y: g[1], z: g[2], slot: 0 }); assert.equal(B.count('apple'), 1); assert.equal(world().get(g[0], g[1], g[2]), AIR);
});
test('two of two asleep: morning; and you come back at your bed', async () => {
  life().time = DAY_SECONDS * 3 + DAY_SECONDS * .8; assert.ok(isNight(life().time)); await B.op('close'); A.say({ t: 'at', p: [...(A.got.find(m => m.t === 'go') as { p: number[] } | undefined)?.p ?? life()['host'].place(1)!] });
  await B.give('bed').catch(() => {}); s.live['life']!.bodies.get(2)!.bag.add(['bed', 1]); await B.op('close'); let i = B.slot('bed'); if (i > 8) { await B.op('click', i, false); await B.op('click', 0, false); await B.op('close'); } assert.ok(B.slot('bed') < 9);
  await B.act('put', X + 4, Y - 1, Z + 1, 'bed'); assert.equal(idOf(world().get(X + 4, Y, Z + 1)), textToCell('bed')); await B.move({ t: 'touch', x: X + 4, y: Y, z: Z + 1, slot: 0 }); assert.ok((await B.next('me', q => q.me.asleep)).me.asleep);
  const c = await B.next('clock', () => true, 6000); assert.ok(!isNight(c.at) && c.at > DAY_SECONDS * 4 - 1); await B.next('me', q => !q.me.asleep);
  B.say({ t: 'fall', h: 99 }); await B.next('me', q => !!q.me.dead); B.say({ t: 'respawn' }); const p = await B.next('go', q => q.p[1] > Y - 1 && q.why === ''); assert.ok(Math.hypot(p.p[0] - X - 4.5, p.p[2] - Z) < 2.5, String(p.p));
});
test('chat reaches everybody, animals can be hit, a restart keeps everything', async () => {
  B.got = []; A.say({ t: 'say', text: ' Hello <b>\n you ' }); assert.equal((await B.next('said')).text, 'Hello <b>  you');
  A.say({ t: 'at', p: life()['host'].place(1)! }); A.say({ t: 'say', text: '/animal chicken' }); const at = life()['host'].place(1)!, here = (l: [number, number, number, number, number, ...unknown[]]): boolean => l[1] === 2 && Math.hypot(l[2] - at[0], l[4] - at[2]) < 4.5, m = await A.next('mobs', q => q.l.some(here)), id = m.l.find(here)![0];
  life().bodies.get(1)!.bag.s[0] = ['iron_sword', 1]; A.say({ t: 'hit', what: 'animal', id, home: 0, slot: 0 }); await new Promise(r => setTimeout(r, 150)); assert.ok(!life().animals.all.has(id)); 
  await A.give('gold_ingot', 7); const time = life().time, animals = life().animals.all.size; await s.stop(); await boot(); A = await enter(ann, 0); assert.equal(A.count('gold_ingot'), 7); assert.ok(Math.abs(life().time - time) < 5); assert.ok(life().animals.all.size >= animals - 1); assert.equal(idOf(world().get(X, Y, Z + 2)), textToCell('furnace')); assert.deepEqual((life()['things'].get(`${X},${Y},${Z + 2}`) as { s: Slot[] }).s, [null, null, ['coal', 7], null]);
});

test('the crates of a lost city: gold and silver only in the big pyramid', () => {
  const v = s.world.maker.sites.spawn(), c = s.world.maker.sites.closest('city', v.x, v.z, 6000)!, loot = (x: number, z: number): string[] => (life() as unknown as { loot(x: number, y: number, z: number): Slot[] }).loot(x, c.y + 8, z).flatMap(q => q ? [q[0]] : []);
  const big: string[] = [], rest: string[] = []; for (let k = -10; k < 10; k++) { big.push(...loot(c.x + k, c.z + 1)); rest.push(...loot(c.x + k, c.z + 34), ...loot(c.x + 30, c.z + k + 20)); }
  for (const m of ['gold_ingot', 'silver_ingot']) { assert.ok(big.includes(m)); assert.ok(!rest.includes(m)); } assert.ok(rest.includes('copper_ingot')); assert.ok(!loot(v.x, v.z).includes('gold_ingot'), 'houses stay as they were');
});

test('coins in the crates of ships and in buried treasure, gold and silver above all in the treasure', () => {
  const m = s.world.maker, v = m.sites.spawn(), a = m.sites.closest('ship', v.x, v.z, 6000)!, b = m.sites.closest('treasure', v.x, v.z, 6000)!, loot = (x: number, y: number, z: number): Slot[] => (life() as unknown as { loot(x: number, y: number, z: number): Slot[] }).loot(x, y, z).filter(q => q);
  let coins = 0, full = 0; for (let k = 0; k < 40; k++) { const l = loot(a.x + k % 7 - 3, a.y + 1, a.z + Math.floor(k / 7)); if (l.length) full++; coins += l.reduce((n, q) => n + (q![0] === 'coin' ? q![1] : 0), 0); assert.ok(!l.some(q => q![0].endsWith('pickaxe'))); } assert.ok(full > 34 && coins > 60 && coins < 260, `${full} ${coins}`);
  const t = loot(b.x, m.ground(b.x, b.z) - 2, b.z); assert.ok(t.some(q => q![0] === 'coin' && q![1] >= 12)); assert.ok(!loot(a.x, 20, a.z).some(q => q![0] === 'white_cloth'), 'a mine under a ship is still a mine');
});

test('castles have iron, arrows and now and then a worn weapon; the best of a ship is in the chests of its cabin', () => {
  const m = s.world.maker, v = m.sites.spawn(), a = m.sites.closest('castle', v.x, v.z, 9000)!, loot = (x: number, y: number, z: number): Slot[] => (life() as unknown as { loot(x: number, y: number, z: number): Slot[] }).loot(x, y, z).filter(q => q), all: Slot[] = []; for (let k = 0; k < 60; k++) all.push(...loot(a.x + k % 9 - 4, a.y + 1, a.z + Math.floor(k / 9)));
  for (const n of ['iron_ingot', 'arrow', 'coin', 'iron_sword']) assert.ok(all.some(q => q![0] === n), n); assert.ok(all.filter(q => itemOf(q![0])!.tool || itemOf(q![0])!.armour).every(q => q![2]! > 0 && q![2]! < usesOf(q![0])), 'worn, not broken'); assert.ok(!all.some(q => q![0] === 'apple'));
  const b = m.sites.closest('ship', v.x, v.z, 6000)!; let chests = 0; for (let x = b.x - 15; x <= b.x + 15; x++) for (let z = b.z - 15; z <= b.z + 15; z++) if (defOf(s.world.get(x, b.y + 1, z)).kind === 'chest') { chests++; assert.ok(loot(x, b.y + 1, z).some(q => q![0] === 'coin' && q![1] >= 8)); } assert.equal(chests, 2);
});

test('ghost towns: small things in the crates that stayed, the best in the one chest of the church', () => {
  const m = s.world.maker, v = m.sites.spawn(), a = m.sites.closest('ghost', v.x, v.z, 6000)!, loot = (x: number, y: number, z: number): Slot[] => (life() as unknown as { loot(x: number, y: number, z: number): Slot[] }).loot(x, y, z).filter(q => q), found: Record<string, Slot[][]> = { crate: [], chest: [] };
  for (let x = a.x - 34; x <= a.x + 34; x++) for (let z = a.z - 38; z <= a.z + 34; z++) for (let y = a.y; y < a.y + 12; y++) { const n = defOf(s.world.get(x, y, z)).name; found[n]?.push(loot(x, y, z)); }
  assert.equal(found.chest.length, 1); assert.ok(found.chest[0].some(q => q![0] === 'coin' && q![1] >= 6)); assert.ok(found.crate.length > 3); assert.ok(new Set(found.crate.flat().map(q => q![0])).size > 4); assert.ok(!found.crate.flat().some(q => ['diamond', 'saddle', 'gold_ingot', 'torch'].includes(q![0])));
});

test('tombs: gold only in the chest and in what is hidden under the floor', () => {
  const m = s.world.maker, v = m.sites.spawn(), t = m.sites.near('tombs', v.x - 3000, v.z - 3000, v.x + 3000, v.z + 3000).flatMap(q => m.tombs(q))[0]; assert.ok(t, 'the design is in this world');
  const loot = (x: number, y: number, z: number): Slot[] => (life() as unknown as { loot(x: number, y: number, z: number): Slot[] }).loot(x, y, z).filter(q => q), n = { chest: 0, hidden: 0, plain: 0 }; let i = 0;
  for (let y = 0; y < t.d.h; y++) for (let k = 0; k < t.d.l; k++) for (let a = 0; a < t.d.w; a++) {
    const name = defOf(t.d.cells[i++]).name; if (!/^(crate|chest|barrel)$/.test(name)) continue; const [x, z] = tombPlace(t, a, k), l = loot(x, t.y - t.floor + y, z), gold = l.some(q => q![0] === 'gold_ingot'), kind = name === 'chest' ? 'chest' : y < t.floor ? 'hidden' : 'plain'; n[kind]++;
    if (kind === 'chest') assert.ok(gold); if (kind === 'plain') assert.ok(!l.some(q => /^(gold_ingot|silver_ingot|coin|emerald|diamond)$/.test(q![0])), 'supplies'); if (kind !== 'plain') assert.ok(!l.some(q => q![0].endsWith('pickaxe')));
  }
  assert.deepEqual(n, { chest: 1, hidden: 2, plain: 9 });
});
