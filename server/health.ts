// GET /api/health, for the check from outside (docs/setup.md, "Monitoring"). pm2 brings a crashed server back; this sees what pm2 can't: a database that
// can't be read, a disk filling up, a world that is no longer saved, a game that fails at every step, no page to load after a failed build. Like the other games: the address is public, so it
// only says { ok }, and the reason goes to the log (health.failed).
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import type { Live } from './live.ts';
import type { Store } from './store.ts';

const MIN_FREE = .1;                              // less of the disk free than this: time to clean up, before SQLite can't write
const LASTS = 20e3;                               // longer than the 15 s between two saves when nothing changes, or a failure seen only there would never count

/** Something that is tried again and again. Failing once is nothing; failing again and again for 20 seconds is trouble. */
export class Trouble {
  private since = 0; private last = -Infinity;
  failed(now = performance.now()): void { if (now - this.last > LASTS) this.since = now; this.last = now; }
  lasts(now = performance.now()): boolean { return now - this.last <= LASTS && now - this.since >= LASTS; }
}

/** The built game in dist/: the page, and every script and style it names. A deploy empties the folder for a few seconds; gone for over a minute, the build failed. */
export class Build {
  private since: number | null = null; private readonly dist: string;
  constructor(dist: string) { this.dist = dist; }
  private whole(): boolean { try { return [...readFileSync(join(this.dist, 'index.html'), 'utf8').matchAll(/(?:src|href)="\.?\/(assets\/[^"]+)"/g)].every(m => existsSync(join(this.dist, m[1]))); } catch { return false; } }
  /** Looks only when asked, so it counts from the first check that found it gone. */
  gone(now = performance.now()): boolean { if (this.whole()) { this.since = null; return false; } return now - (this.since ??= now) > 60e3; }
}

/** What is wrong, for the log; null when all is well. */
export function unwell(store: Store, live: Live, build: Build, data: string, disk: (path: string) => { bavail: number; blocks: number } = statfsSync): string | null {
  try {
    store.one('SELECT 1 FROM players LIMIT 1');   // a real table, so that it reaches the file
    if (live.saving.lasts()) return 'reason=save_failing';
    if (live.ticking.lasts()) return 'reason=game_stalled';
    const { bavail, blocks } = disk(data); if (bavail / blocks < MIN_FREE) return `reason=disk_low free_pct=${Math.floor(bavail / blocks * 100)}`;
    return build.gone() ? 'reason=no_build' : null;
  } catch (e) { return `reason=error err=${JSON.stringify(String(e))}`; }
}
