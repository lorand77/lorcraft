// GET /api/health, for the check from outside (docs/setup.md, "Monitoring"). pm2 brings a crashed server back; this sees what pm2 can't: a database that
// can't be read, a disk filling up, a world that is no longer saved, a game that fails at every step. Like the other games: the address is public, so it
// only says { ok }, and the reason goes to the log (health.failed).
import { statfsSync } from 'node:fs';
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

/** What is wrong, for the log; null when all is well. */
export function unwell(store: Store, live: Live, data: string, disk: (path: string) => { bavail: number; blocks: number } = statfsSync): string | null {
  try {
    store.one('SELECT 1 FROM players LIMIT 1');   // a real table, so that it reaches the file
    if (live.saving.lasts()) return 'reason=save_failing';
    if (live.ticking.lasts()) return 'reason=game_stalled';
    const { bavail, blocks } = disk(data);
    return bavail / blocks < MIN_FREE ? `reason=disk_low free_pct=${Math.floor(bavail / blocks * 100)}` : null;
  } catch (e) { return `reason=error err=${JSON.stringify(String(e))}`; }
}
