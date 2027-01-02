// The game server, talked to like a browser would. Everything in a temporary folder.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { startServer, type Running } from '../server/server.ts';
import type { ToBrowser } from '../src/net/protocol.ts';
import { AIR, blockId } from '../src/world/blocks.ts';
import { unpack } from '../src/world/design.ts';

const dir = mkdtempSync(join(tmpdir(), 'lorcraft-server-')), opt = { data: join(dir, 'data'), designs: join(dir, 'designs'), dist: join(dir, 'dist'), port: 0, host: '127.0.0.1', quiet: true, world: 'testland', mode: 'build' as const };
mkdirSync(opt.dist); writeFileSync(join(opt.dist, 'index.html'), '<p>game</p>'); writeFileSync(join(dir, 'secret.html'), 'secret');
let s: Running, base = '';
const boot = async (): Promise<void> => { s = await startServer(opt); base = `http://127.0.0.1:${s.port}`; };
before(boot); after(async () => { await s.stop(); rmSync(dir, { recursive: true }); });

const call = async (path: string, data?: unknown, cookie = '', origin = base, method = 'POST'): Promise<{ status: number; v: any; cookie: string }> => {
  const r = await fetch(base + path, data === undefined ? { headers: { cookie } } : { method, body: JSON.stringify(data), headers: { 'content-type': 'application/json', origin, cookie } });
  return { status: r.status, v: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
};
class Client {
  readonly got: ToBrowser[] = []; closed = 0; private waiting: (() => void)[] = []; readonly ws: WebSocket;
  constructor(cookie: string, query = '', origin = base) {
    this.ws = new WebSocket(`${base.replace('http', 'ws')}/live${query}`, { headers: { cookie, origin } });
    const wake = (): void => { for (const f of this.waiting.splice(0)) f(); };
    this.ws.on('message', d => { this.got.push(JSON.parse(d.toString()) as ToBrowser); wake(); }); this.ws.on('close', c => { this.closed = c; wake(); }); this.ws.on('error', () => {});
  }
  /** The next message of this kind (taken out of the line). */
  async next<T extends ToBrowser['t']>(t: T): Promise<Extract<ToBrowser, { t: T }>> {
    for (const end = Date.now() + 3000; Date.now() < end;) {
      const i = this.got.findIndex(m => m.t === t); if (i >= 0) return this.got.splice(i, 1)[0] as Extract<ToBrowser, { t: T }>;
      if (this.closed) break;
      await new Promise<void>(ok => { this.waiting.push(ok); setTimeout(ok, 200); });
    }
    throw new Error(`no "${t}"; closed: ${this.closed}`);
  }
  async end(): Promise<number> { while (!this.closed) await new Promise<void>(ok => { this.waiting.push(ok); setTimeout(ok, 200); }); return this.closed; }
  say(m: unknown): void { this.ws.send(JSON.stringify(m)); }
}
let ann = '', bob = '', X = 0, Y = 0, Z = 0;
const plank = blockId('oak_planks'), stone = blockId('stone');

test('accounts: invite code, names, passwords, sessions', async () => {
  assert.deepEqual((await call('/api/hello')).v, { online: true, me: null });
  assert.match((await call('/api/join', { name: 'Ann', password: 'secret1', invite: 'WRONG' })).v.error, /invite/);
  assert.match((await call('/api/join', { name: 'A b', password: 'secret1', invite: s.invite })).v.error, /name/);
  assert.match((await call('/api/join', { name: 'Ann', password: '123', invite: s.invite })).v.error, /password/);
  const a = await call('/api/join', { name: 'Ann', password: 'secret1', invite: s.invite.toLowerCase() }); assert.deepEqual(a.v.me, { name: 'Ann', admin: true }); ann = a.cookie;
  assert.match((await call('/api/join', { name: 'ANN', password: 'secret1', invite: s.invite })).v.error, /taken/);
  const b = await call('/api/join', { name: 'Zoë', password: 'secret2', invite: s.invite }); assert.equal(b.v.me.admin, false); bob = b.cookie;
  assert.match((await call('/api/login', { name: 'Ann', password: 'nope' })).v.error, /Wrong/); assert.match((await call('/api/login', { name: 'nobody', password: 'nope' })).v.error, /Wrong/);
  const again = await call('/api/login', { name: 'ann', password: 'secret1' }); assert.equal(again.v.me.name, 'Ann');
  await call('/api/logout', {}, again.cookie); assert.equal((await call('/api/hello', undefined, again.cookie)).v.me, null);
  assert.equal((await call('/api/hello', undefined, ann)).v.me.name, 'Ann');
  assert.equal((await call('/api/login', { name: 'Ann', password: 'secret1' }, '', 'http://evil.example')).status, 403);
  assert.doesNotMatch(readFileSync(join(opt.data, 'lorcraft.db'), 'latin1') + readFileSync(join(opt.data, 'lorcraft.db-wal'), 'latin1'), /secret1/);
});

test('a world without a name gets a long secret one, and keeps it', async () => {
  const names: string[] = []; for (const k of [0, 0, 1]) { const q = await startServer({ ...opt, data: join(dir, `nameless${k}`), world: undefined }); names.push(q.world.name); await q.stop(); }
  assert.match(names[0], /^[A-Z2-9]{24}$/); assert.equal(names[1], names[0], 'the same after a restart'); assert.notEqual(names[2], names[0]);
});
test('pages: only files of the game', async () => {
  assert.equal(await (await fetch(base)).text(), '<p>game</p>');
  for (const path of ['/../secret.html', '/..%2fsecret.html', '/%2e%2e/secret.html', '/assets/../../secret.html', '/../data/lorcraft.db', '/%00', '/%zz']) {
    const text = await new Promise<string>(ok => request({ host: '127.0.0.1', port: s.port, path }, r => { let t = ''; r.on('data', c => { t += c; }); r.on('end', () => ok(t)); }).end());
    assert.doesNotMatch(text, /secret/, path);
  }
});

test('designs: saving, and not over somebody else\'s', async () => {
  const d = { format: 1, name: 'hut', site: 'house', size: [1, 1, 1], palette: ['stone'], runs: [1, 0] }, put = (n: string, c: string, v: unknown = d): ReturnType<typeof call> => call(`/api/designs/${n}`, v, c, base, 'PUT');
  assert.equal((await put('hut', '')).status, 401); assert.equal((await call('/api/designs')).status, 401);
  const r = await put('hut', bob); assert.equal(r.status, 200, JSON.stringify(r.v));
  assert.match((await put('hut', bob, { format: 1 })).v.error, /not a design/); assert.equal((await put('..%2fx', bob)).status, 404);
  assert.deepEqual((await call('/api/designs', undefined, ann)).v, [{ name: 'hut', site: 'house', size: [1, 1, 1], by: 'Zoë' }]);
  await put('mine', ann); assert.match((await put('mine', bob)).v.error, /belongs to Ann/); assert.equal((await put('hut', ann)).status, 200);        // Ann runs the server
});

test('two players: joining, seeing each other, building, being refused', async () => {
  assert.equal(await new Client('').end() > 0, true); assert.equal(await new Client(ann, '', 'http://evil.example').end() > 0, true);
  const a = new Client(ann), wa = await a.next('welcome'); assert.equal(wa.name, 'Ann'); assert.equal(wa.world, 'testland'); assert.equal(wa.at, null); assert.deepEqual(wa.columns, []);
  const b = new Client(bob), wb = await b.next('welcome'); assert.equal((await a.next('in')).name, 'Zoë'); assert.equal(wb.players.length, 2);
  const sp = s.world.maker.sites.spawn(); X = sp.x; Z = sp.z; Y = s.world.maker.ground(X, Z) + 20;
  a.say({ t: 'edit', seq: 1, e: [X, Y, Z, AIR, plank] }); assert.match((await a.next('no')).why, /Where/);
  a.say({ t: 'at', p: [X, Y, Z, 1, 0, 1] }); b.say({ t: 'at', p: [X + 3, Y, Z, 0, 0, 0] });
  for (;;) { const m = await b.next('at'); const l = m.l.find(p => p[0] === wa.you); if (l) { assert.deepEqual(l.slice(1), [X, Y, Z, 1, 0, 1]); break; } }

  a.say({ t: 'edit', seq: 2, e: [X, Y, Z, AIR, plank, X, Y + 1, Z, AIR, plank] });
  const ea = await a.next('edit'), eb = await b.next('edit'); assert.deepEqual(ea, eb); assert.deepEqual(eb.e, [X, Y, Z, plank, X, Y + 1, Z, plank]); assert.equal(eb.by, wa.you); assert.equal(eb.seq, 2);
  b.say({ t: 'edit', seq: 7, e: [X, Y + 2, Z, AIR, stone, X, Y, Z, AIR, stone] });                 // one of the two is no longer true: neither happens
  const no = await b.next('no'); assert.match(no.why, /faster/); assert.deepEqual(no.e, [X, Y + 2, Z, AIR, X, Y, Z, plank]); assert.equal(no.seq, 7);
  for (const e of [[X, Y, Z, plank, 1023], [X, -64, Z, blockId('deep_rock'), AIR], [X + 5000, Y, Z, AIR, stone], [X, 400, Z, AIR, stone], [X, Y + 5, Z, AIR, stone, X, Y + 5, Z, AIR, plank]]) { b.say({ t: 'edit', seq: 8, e }); await b.next('no'); }
  b.say({ t: 'col', cx: X >> 4, cz: Z >> 4 });
  const col = await b.next('col'), part = col.s.find(p => p[0] === Y >> 4)!; assert.equal(unpack(part[1], 4096)[(X & 15) | (Z & 15) << 4 | (Y & 15) << 8], plank);

  b.say({ t: 'at', p: [X + 4000, Y, Z, 0, 0, 0] }); assert.equal((await b.next('go')).p[0], X + 3);        // nobody jumps 4 km
  // a lost connection: only what was missed comes
  b.ws.terminate(); await a.next('out');
  a.say({ t: 'edit', seq: 3, e: [X, Y + 3, Z, AIR, stone] }); await a.next('edit');
  const b2 = new Client(bob, `?epoch=${wb.epoch}&rev=${eb.rev}`), re = await b2.next('resume'); assert.deepEqual(re.missed.map(m => m.seq), [3]);
  // a second window of the same player replaces the first
  const a2 = new Client(ann); assert.equal(await a.end(), 4001); await a2.next('welcome');
  b2.say({ t: 'at', p: ['x'] }); assert.equal(await b2.end(), 4002);
  a2.ws.close();
});

test('after a restart everything is still there', async () => {
  const names = s.world.houses.length; await s.stop();
  assert.equal(readdirSync(join(opt.data, 'backups')).length >= 1, true);
  await boot();
  assert.equal(s.world.houses.length, names, 'houses are fixed when the world begins'); assert.equal(s.world.get(X, Y, Z), plank); assert.equal(s.world.get(X, Y + 3, Z), stone);
  const c = new Client(bob, '?epoch=old&rev=3'), w = await c.next('welcome'); assert.equal(w.at![0], X + 3); assert.deepEqual(w.columns, [X >> 4, Z >> 4]);
  const talk = Array.from({ length: 900 }, () => c.say({ t: 'at', p: [X, Y, Z, 0, 0, 0] })); assert.equal(talk.length, 900); assert.equal(await c.end(), 4003);
});
test('banning: out at once, not back in, nothing lost; and a new code for joining', async () => {
  const list = async (cookie: string): Promise<{ status: number; v: any }> => call('/api/players', undefined, cookie), ban = (id: unknown, on: unknown, cookie = ann): ReturnType<typeof call> => call('/api/ban', { id, on }, cookie);
  for (const c of ['', bob]) { const status = c ? 403 : 401; assert.equal((await list(c)).status, status); assert.equal((await ban(1, true, c)).status, status); assert.equal((await call('/api/invite', {}, c)).status, status); }
  assert.equal((await call('/api/ban', { id: 2, on: true }, ann, 'http://evil.example')).status, 403);
  const old = s.invite, l = (await list(ann)).v, [me, zoe] = l.players; assert.equal(l.invite, old); assert.deepEqual(l.players.map((p: any) => [p.name, p.admin, p.banned]), [['Ann', true, false], ['Zoë', false, false]]); assert.ok(!JSON.stringify(l).includes('pass'));
  assert.match((await ban(me.id, true)).v.error, /can't be banned/); for (const [id, on] of [[99, true], ['2', true], [zoe.id, 1]]) assert.match((await ban(id, on)).v.error, /no such player/); assert.equal(s.invite, old);

  // the test before this one had Zoë thrown out: on a busy machine the server may still be at it, and who is not gone yet doesn't come "in" again
  for (const end = Date.now() + 5000; s.live.here(zoe.id);) { assert.ok(Date.now() < end, 'Zoë is still there'); await new Promise(ok => setTimeout(ok, 20)); }
  const a = new Client(ann); await a.next('welcome'); const b = new Client(bob), at = (await b.next('welcome')).at; assert.equal((await list(ann)).v.players[1].here, true); while (!(await a.next('in')).name.startsWith('Zo')) { /* somebody from before */ }
  const after = (await ban(zoe.id, true)).v; b.say({ t: 'edit', seq: 5, e: [X, Y, Z, plank, stone] }); assert.deepEqual([after.players[1].banned, after.players[1].here], [true, false]); assert.equal((await a.next('out')).id, zoe.id); assert.equal(await b.end(), 4004);
  assert.equal(s.world.get(X, Y, Z), plank, 'what they still send no longer counts');
  assert.equal(await new Client(bob).end() > 0, true); assert.equal((await call('/api/hello', undefined, bob)).v.me, null); assert.equal((await call('/api/designs', undefined, bob)).status, 401);
  assert.match((await call('/api/login', { name: 'zoë', password: 'secret2' })).v.error, /banned/); assert.match((await call('/api/login', { name: 'zoë', password: 'nope' })).v.error, /Wrong/, 'strangers don\'t hear of it');
  assert.notEqual(after.invite, old); assert.equal(after.invite, s.invite); assert.match((await call('/api/join', { name: 'Zoe2', password: 'secret2', invite: old })).v.error, /invite/, 'they know the old code');

  await s.stop(); await boot(); assert.equal(s.invite, after.invite); assert.match((await call('/api/login', { name: 'zoë', password: 'secret2' })).v.error, /banned/, 'also after a restart');
  assert.equal((await ban(zoe.id, false)).v.players[1].banned, false); assert.equal(s.invite, after.invite, 'letting somebody back in needs no new code');
  assert.equal((await call('/api/hello', undefined, bob)).v.me, null, 'the old login is gone'); bob = (await call('/api/login', { name: 'zoë', password: 'secret2' })).cookie;
  const c = new Client(bob); assert.deepEqual((await c.next('welcome')).at, at, 'where they were'); c.ws.close();
  const fresh = (await call('/api/invite', {}, ann)).v.invite; assert.match(fresh, /^[A-HJ-NP-Z2-9]{8}$/); assert.notEqual(fresh, after.invite); assert.match((await call('/api/join', { name: 'Cleo', password: 'secret3', invite: after.invite })).v.error, /invite/);
  assert.equal((await call('/api/join', { name: 'Cleo', password: 'secret3', invite: fresh })).v.me.name, 'Cleo'); assert.equal((await call('/api/hello', undefined, ann)).v.me.name, 'Ann');
});
test('a world from before there was banning opens, and nobody in it is banned', async () => {
  const data = join(dir, 'older'), one = await startServer({ ...opt, data }), b = `http://127.0.0.1:${one.port}`, join1 = await fetch(`${b}/api/join`, { method: 'POST', body: JSON.stringify({ name: 'Old', password: 'secret1', invite: one.invite }), headers: { 'content-type': 'application/json', origin: b } }); assert.equal(join1.status, 200);
  one.store.db.exec('ALTER TABLE players DROP COLUMN banned'); await one.stop(); const two = await startServer({ ...opt, data });
  assert.deepEqual(two.store.all('SELECT name, banned FROM players').map(p => ({ ...p as object })), [{ name: 'Old', banned: 0 }]); await two.stop();
});
