import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Store } from '../server/store.ts';
import { backup } from '../tools/backup.ts';

test('the nightly backup copies a world that is in use, with its designs, and removes old copies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lorcraft-backup-')), designs = join(dir, 'designs'), out = join(dir, 'out'), old = join(out, 'lorcraft-backup-2020-01-01'); mkdirSync(designs); mkdirSync(old, { recursive: true }); mkdirSync(join(out, 'mine')); utimesSync(join(out, 'mine'), 1, 1); utimesSync(old, 1, 1); writeFileSync(join(designs, 'hut.json'), '{}');
  const s = new Store(join(dir, 'data'));
  try {
    s.setMeta('world', 'one'); let to = backup(join(dir, 'data'), designs, out); s.setMeta('world', 'two'); to = backup(join(dir, 'data'), designs, out);         // twice on one day: the newer one stays
    const d = new DatabaseSync(join(to, 'lorcraft.db')); assert.equal((d.prepare("SELECT value FROM meta WHERE key = 'world'").get() as { value: string }).value, 'two'); d.close();
    assert.ok(existsSync(join(to, 'designs', 'hut.json'))); assert.deepEqual(readdirSync(out).length, 2, 'the old copy is gone, what is not ours stays');
    assert.throws(() => backup(join(dir, 'nowhere'), designs, out), /no world/); assert.ok(!existsSync(join(dir, 'nowhere')));
  } finally { s.close(); rmSync(dir, { recursive: true }); }
});

test('a world from before the new name is kept: same players, new file name, never while a server has it open', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lorcraft-name-')), was = join(dir, 'oldname.db');
  try {
    const a = new Store(dir); a.setMeta('world', 'my hill'); a.close(); renameSync(join(dir, 'lorcraft.db'), was);
    mkdirSync(join(dir, 'backups')); writeFileSync(join(dir, 'backups', 'oldname-2026-12-26T08-47-19-927.db'), 'x');
    const busy = new DatabaseSync(was); busy.exec('PRAGMA journal_mode = WAL'); busy.exec("UPDATE meta SET value = 'my big hill' WHERE key = 'world'");
    assert.throws(() => new Store(dir), /in use/); assert.ok(existsSync(was)); busy.close();
    const b = new Store(dir); assert.equal(b.meta('world'), 'my big hill'); b.close();
    assert.ok(!existsSync(was)); assert.deepEqual(readdirSync(join(dir, 'backups')), ['lorcraft-2026-12-26T08-47-19-927.db']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
