// What the server and `npm run sameland` do with the fingerprints of a world (server/sameLand.ts). What is compared: land.test.ts.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { compare, type Prints } from '../server/sameLand.ts';
import { LandChanged, startServer, type Options } from '../server/server.ts';
import { Store } from '../server/store.ts';

const dir = mkdtempSync(join(tmpdir(), 'lorcraft-land-')); after(() => rmSync(dir, { recursive: true }));
test('the server keeps the fingerprints of its world, and will not start on other land', async () => {
  const data = join(dir, 'data'), opt: Options = { data, designs: join(dir, 'none'), dist: join(dir, 'dist'), port: 0, host: '127.0.0.1', quiet: true, land: true }, said: string[] = [], ask = (accept = false): boolean => { said.length = 0; return compare(data, accept, s => said.push(s)); };
  const meta = (f: (s: Store) => void): void => { const s = new Store(data); f(s); s.close(); };
  assert.ok(ask()); assert.match(said[0], /no world/); assert.ok(!existsSync(data), 'looking makes nothing');
  let s = await startServer(opt); const name = s.world.name, v = s.world.maker.sites.spawn(), x = v.x, z = v.z, y = s.world.maker.ground(x, z) - 2;
  assert.equal(s.world.change([x, y, z, s.world.get(x, y, z), 0], 1), null);                                                             // somebody digs in the village
  // The whole list takes seven seconds (land.test.ts compares one); fewer pieces are enough here.
  let right = '{}'; await s.stop(); meta(q => { right = q.meta('prints')!; const all = JSON.parse(right) as Prints, { village, castle } = all.sites; q.setMeta('prints', JSON.stringify({ ...all, sites: { village, castle }, land: all.land.filter((l, i) => i % 2 === 0 && (l[0] === 'village' || i % 20 === 0)) })); });
  s = await startServer(opt); assert.ok(ask(), 'while the server runs, and digging is no change of the land'); assert.match(said[0], /the same \(\d+ pieces/); await s.stop();
  meta(q => { const p = JSON.parse(q.meta('prints')!) as Prints; for (const l of p.land) if (l[0] === 'village') l[3] ^= 1; p.sites.castle[1] ^= 1; q.setMeta('prints', JSON.stringify(p)); });   // as if other code had made them
  assert.ok(!ask()); assert.match(said.join('\n'), /NO LONGER THE SAME[^]*where each castle is[^]*village: (\d+) of \1 pieces\. Somebody changed blocks in or beside [1-9]/); assert.ok(!said.join().includes(name), 'the name stays secret');
  await assert.rejects(startServer(opt), e => e instanceof LandChanged && /castle.*village/.test(e.message) && !e.message.includes(name));
  assert.ok(!ask(), 'asking twice changes nothing');
  assert.ok(ask(true)); meta(q => assert.equal(q.meta('prints'), right, 'accepted: the land as it is now'));
});
