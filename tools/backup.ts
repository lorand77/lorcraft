// A copy of the world (and of the saved designs) in one folder, taken while the server runs. Prints the folder, for scripts/backup.sh to send away,
// and removes older ones.   node tools/backup.ts [folder] [--keep-days N]   folder: ~/backups. Restoring: docs/operations.md
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export function backup(data: string, designs: string, folder: string, keepDays = 7, today = new Date()): string {
  const world = join(data, 'lorcraft.db'); if (!existsSync(world)) throw new Error(`There is no world in ${data}`);        // opening it would make an empty one
  const to = join(folder, `lorcraft-backup-${today.toISOString().slice(0, 10)}`), half = `${to}.part`;
  rmSync(half, { recursive: true, force: true }); mkdirSync(half, { recursive: true });
  const db = new DatabaseSync(world, { readOnly: true });
  try { db.prepare('VACUUM INTO ?').run(join(half, 'lorcraft.db')); } finally { db.close(); }
  if (existsSync(designs)) cpSync(designs, join(half, 'designs'), { recursive: true });
  const copy = new DatabaseSync(join(half, 'lorcraft.db'), { readOnly: true });                                           // is it whole?
  try { const r = copy.prepare('PRAGMA integrity_check').get() as { integrity_check: string }; if (r.integrity_check !== 'ok') throw new Error(`The copy is damaged: ${r.integrity_check}`); } finally { copy.close(); }
  rmSync(to, { recursive: true, force: true }); cpSync(half, to, { recursive: true }); rmSync(half, { recursive: true });
  for (const f of readdirSync(folder)) if (/^lorcraft-backup-\d{4}-\d\d-\d\d$/.test(f) && today.getTime() - statSync(join(folder, f)).mtimeMs > keepDays * 86400e3) rmSync(join(folder, f), { recursive: true });
  return to;
}

if (import.meta.filename === process.argv[1]) {
  const args = process.argv.slice(2), i = args.indexOf('--keep-days'), keep = i >= 0 ? Number(args.splice(i, 2)[1]) : 7, here = (p: string): string => fileURLToPath(new URL(`../${p}`, import.meta.url));
  if (!(keep >= 1)) throw new Error('--keep-days needs a number of days');
  console.log(backup(process.env.LORCRAFT_DATA ?? here('data/online'), process.env.LORCRAFT_DESIGNS ?? here('designs'), args[0] ?? join(homedir(), 'backups'), keep));
}
