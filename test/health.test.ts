// /api/health on the real server, with real failures. Only the clock is moved ahead, so that nobody waits 20 seconds.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Build, Trouble, unwell } from '../server/health.ts';
import { startServer, type Running } from '../server/server.ts';

const dir = mkdtempSync(join(tmpdir(), 'lorcraft-health-')), real = performance.now, shout = console.error;
const build = (): void => { mkdirSync(join(dir, 'dist', 'assets'), { recursive: true }); writeFileSync(join(dir, 'dist', 'index.html'), '<script type="module" src="./assets/index-a1.js"></script>'); writeFileSync(join(dir, 'dist', 'assets', 'index-a1.js'), '1'); };
let s: Running, ahead = 0, log: string[] = [];
before(async () => {
  build();
  performance.now = () => real.call(performance) + ahead; console.error = (...a: unknown[]) => { log.push(a.map(String).join(' ')); };
  s = await startServer({ data: join(dir, 'data'), designs: join(dir, 'designs'), dist: join(dir, 'dist'), port: 0, host: '127.0.0.1', quiet: true, world: 'testland', mode: 'survival' });
});
after(async () => { try { await s.stop(); } finally { performance.now = real; console.error = shout; rmSync(dir, { recursive: true }); } });
const ask = async (): Promise<[number, unknown]> => { const r = await fetch(`http://127.0.0.1:${s.port}/api/health`); return [r.status, await r.json()]; };
const good = [200, { ok: true }], bad = [503, { ok: false }], until = async (what: () => boolean): Promise<void> => { for (const end = Date.now() + 15000; !what();) { assert.ok(Date.now() < end, 'waited too long'); await new Promise(ok => setTimeout(ok, 20)); } };

test('failing once is nothing, failing again and again is trouble, and it ends by itself', () => {
  const t = new Trouble(); assert.ok(!t.lasts(0)); t.failed(1000); assert.ok(!t.lasts(1000)); assert.ok(!t.lasts(20999)); assert.ok(!t.lasts(90e3), 'only once');
  for (let now = 100e3; now <= 130e3; now += 15e3) t.failed(now); assert.ok(t.lasts(130e3), 'every 15 seconds, as when nothing changes'); assert.ok(!t.lasts(151e3), 'over');
  t.failed(200e3); assert.ok(!t.lasts(201e3), 'a new one begins at the beginning');
});
test('all well: only ok, nothing about who plays, nothing in the log', async () => { log = []; assert.deepEqual(await ask(), good); assert.deepEqual(log, []); });
/** 24 seconds in which it keeps failing: steps well under the 20 seconds after which a failure counts as a new one. */
const goesOn = async (failed: () => number): Promise<void> => { for (let i = 0; i < 3; i++) { ahead += 8e3; const n = failed(); await until(() => failed() > n); } };
test('a world that can be read but not saved', async () => {
  const [x, , z] = s.world.maker.start(1), failed = (): number => log.filter(l => l.startsWith('Saving failed')).length; log = []; s.store.db.exec('PRAGMA query_only = ON');
  try {
    assert.equal(s.world.change([x, 100, z, s.world.get(x, 100, z), 1], 1), null); await until(() => failed() > 0); assert.deepEqual(await ask(), good, 'not at the first failure');
    await goesOn(failed); assert.deepEqual(await ask(), bad); assert.match(log.at(-1)!, /^\d{4}-\S+Z ERROR health\.failed reason=save_failing$/);
  } finally { s.store.db.exec('PRAGMA query_only = OFF'); }
  await until(() => s.store.one('SELECT 1 FROM sections') !== undefined); ahead += 21e3; assert.deepEqual(await ask(), good, 'saved after all');
});
test('a game that fails at every step', async () => {
  const life = s.live.life!, tick = life.tick; let n = 0; life.tick = () => { n++; throw new Error('a bug'); };
  try { await until(() => n > 0); assert.deepEqual(await ask(), good); await goesOn(() => n); assert.deepEqual(await ask(), bad); assert.match(log.at(-1)!, /reason=game_stalled$/); } finally { life.tick = tick; }
  ahead += 21e3; assert.deepEqual(await ask(), good);
});
test('a disk that fills up, and a database that cannot be read', async () => {
  const at = (bavail: number): string | null => unwell(s.store, s.live, new Build(join(dir, 'dist')), dir, () => ({ bavail, blocks: 1000 })); assert.equal(at(100), null); assert.equal(at(99), 'reason=disk_low free_pct=9');
  const one = s.store.one; s.store.one = () => { throw new Error('disk I/O "error"\nx'); };
  try { log = []; assert.deepEqual(await ask(), bad); assert.equal(log.length, 1); assert.match(log[0], /reason=error err="Error: disk I\/O \\"error\\"\\nx"$/); } finally { s.store.one = one; }
  assert.deepEqual(await ask(), good);
});
test('a build that failed: not during a deploy, but when the page or its script stays away', async () => {
  for (const gone of [join(dir, 'dist'), join(dir, 'dist', 'assets', 'index-a1.js')]) {
    rmSync(gone, { recursive: true }); assert.deepEqual(await ask(), good, 'just gone: a deploy'); ahead += 30e3; assert.deepEqual(await ask(), good);
    build(); assert.deepEqual(await ask(), good); rmSync(gone, { recursive: true }); ahead += 40e3; assert.deepEqual(await ask(), good, 'it was back in between');
    ahead += 61e3; assert.deepEqual(await ask(), bad); assert.match(log.at(-1)!, /reason=no_build$/); build(); assert.deepEqual(await ask(), good);
  }
});
