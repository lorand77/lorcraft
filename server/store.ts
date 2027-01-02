// Everything the server must never lose, in one SQLite file (Node's own SQLite, no package): players, sessions, every
// changed 16 x 16 x 16 section, and a log of who changed what. Plus automatic backups of that file.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';

export interface PlayerRow { id: number; name: string; key: string; pass: string; admin: number; at: string | null; life: string | null; /** The clothes they chose (src/sim/clothes.ts), or null. */ look: string | null; /** 1: may not come back until whoever runs the server lets them (since 1 January 2027). */ banned: number }

/** The game had another name until 27 December 2026: a world saved before that gets the new file name, once. Its land stays the
    same (the seed is in the file). This can go when no such world is left. */
function newName(dir: string): void {
  const old = readdirSync(dir).filter(f => f.endsWith('.db')); if (old.length !== 1 || old[0] === 'lorcraft.db') return;
  const from = join(dir, old[0]), db = new DatabaseSync(from);
  try { db.exec('PRAGMA journal_mode = DELETE'); }              // puts everything into the one file; refused while a server has it open
  catch (e) { throw new Error(`${from} is in use. Stop the old server first (Ctrl+C in its terminal).`, { cause: e }); }
  finally { db.close(); }
  if (existsSync(`${from}-wal`)) throw new Error(`${from} could not be closed properly, so it was not renamed.`);
  const copies = join(dir, 'backups');
  if (existsSync(copies)) for (const f of readdirSync(copies)) { const m = /^[a-z]+-(\d{4}-\d\d-\d\dT[\d-]+\.db)$/.exec(f); if (m && !existsSync(join(copies, `lorcraft-${m[1]}`))) renameSync(join(copies, f), join(copies, `lorcraft-${m[1]}`)); }
  renameSync(from, join(dir, 'lorcraft.db'));
}

export class Store {
  readonly db: DatabaseSync;
  private readonly dir: string;
  private readonly cache = new Map<string, StatementSync>();
  private changed = false;

  constructor(dir: string) {
    this.dir = dir; mkdirSync(dir, { recursive: true }); newName(dir);
    this.db = new DatabaseSync(join(dir, 'lorcraft.db'));
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL,
        admin INTEGER NOT NULL DEFAULT 0, at TEXT, created INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS sections (cx INTEGER, cz INTEGER, sy INTEGER, data TEXT NOT NULL, PRIMARY KEY (cx, cz, sy)) STRICT;
      CREATE TABLE IF NOT EXISTS log (time INTEGER NOT NULL, player INTEGER NOT NULL, x INTEGER, y INTEGER, z INTEGER, was TEXT, now TEXT, count INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS things (x INTEGER, y INTEGER, z INTEGER, data TEXT NOT NULL, PRIMARY KEY (x, y, z)) STRICT;
      CREATE TABLE IF NOT EXISTS animals (id INTEGER PRIMARY KEY, kind INTEGER NOT NULL, x REAL NOT NULL, y REAL NOT NULL, z REAL NOT NULL, hp INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS herds (gx INTEGER, gz INTEGER, time REAL NOT NULL, PRIMARY KEY (gx, gz)) STRICT;
      CREATE TABLE IF NOT EXISTS chat (time INTEGER NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS deeds (player INTEGER, what TEXT, n REAL NOT NULL, first INTEGER NOT NULL, PRIMARY KEY (player, what)) STRICT;`);      // since 2 January 2027 (server/deeds.ts)
    if (!this.all<{ name: string }>('PRAGMA table_info(players)').some(c => c.name === 'life')) this.db.exec('ALTER TABLE players ADD COLUMN life TEXT');
    if (!this.all<{ name: string }>('PRAGMA table_info(players)').some(c => c.name === 'look')) this.db.exec('ALTER TABLE players ADD COLUMN look TEXT');      // since 30 December 2026
    if (!this.all<{ name: string }>('PRAGMA table_info(players)').some(c => c.name === 'banned')) this.db.exec('ALTER TABLE players ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');      // since 1 January 2027
    for (const c of ['young', 'rest', 'bare']) if (!this.all<{ name: string }>('PRAGMA table_info(animals)').some(q => q.name === c)) this.db.exec(`ALTER TABLE animals ADD COLUMN ${c} REAL NOT NULL DEFAULT 0`);      // since 29 December 2026: breeding, and since the 30th shearing
    if (!this.all<{ name: string }>('PRAGMA table_info(animals)').some(q => q.name === 'more')) this.db.exec('ALTER TABLE animals ADD COLUMN more TEXT');      // since 31 December 2026: horses and ropes
  }
  private sql(text: string): StatementSync { let s = this.cache.get(text); if (!s) this.cache.set(text, s = this.db.prepare(text)); return s; }
  all<T>(text: string, ...v: (string | number | null)[]): T[] { return this.sql(text).all(...v) as T[]; }
  one<T>(text: string, ...v: (string | number | null)[]): T | undefined { return this.sql(text).get(...v) as T | undefined; }
  run(text: string, ...v: (string | number | null)[]): number { this.changed = true; return Number(this.sql(text).run(...v).lastInsertRowid); }
  /** All of it, or nothing. */
  together(f: () => void): void { this.db.exec('BEGIN IMMEDIATE'); try { f(); this.db.exec('COMMIT'); } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* a full disk already ended it */ } throw e; } }
  meta(key: string): string | undefined { return this.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)?.value; }
  setMeta(key: string, value: string): void { this.run('INSERT INTO meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value); }

  /** A complete copy, if anything changed since the last one. Keeps the newest 48 and one a day for 60 days. */
  backup(now = new Date()): string | null {
    if (!this.changed) return null;
    const dir = join(this.dir, 'backups'), name = `lorcraft-${now.toISOString().slice(0, 23).replace(/[:.]/g, '-')}.db`;
    mkdirSync(dir, { recursive: true });
    this.sql('VACUUM INTO ?').run(join(dir, name)); this.changed = false;
    const all = readdirSync(dir).filter(f => /^lorcraft-\d{4}-\d\d-\d\dT[\d-]+\.db$/.test(f)).sort().reverse(), days = new Set<string>();
    all.forEach((f, i) => { const day = f.slice(9, 19), first = !days.has(day); days.add(day); if (i >= 48 && !(first && days.size <= 60)) rmSync(join(dir, f)); });
    return name;
  }
  close(): void { this.cache.clear(); this.db.close(); }
}
