// What each player has done, counted since the world began: for the page and the achievements that come later (docs/design.md, "Counting").
// Nobody sees any of it yet. What isn't counted is lost for good, so whoever builds something countable calls `add` here.
import type { WorldMaker } from '../src/gen/generate.ts';
import { BIOMES, spot } from '../src/gen/land.ts';
import type { SiteKind } from '../src/gen/sites.ts';
import { inMine } from '../src/gen/structures.ts';
import { tombCell } from '../src/gen/tombs.ts';
import { ANIMALS } from '../src/sim/animals.ts';
import type { Store } from './store.ts';

/** What can be counted, as `kind:which`. THE WORDS ARE STORED: never change one, only add. Totals are the sum of a kind and are not stored. */
export type Kind =
  | 'time'                          // seconds of play (without `:which`)
  | 'went'                          // blocks: foot, swim, horse, boat, cart
  | 'dug' | 'placed' | 'harvested'  // blocks by name; harvested: a ripe crop, which also counts as dug
  | 'mined'                         // ores that gave something, by the name of the block
  | 'made' | 'mended' | 'melted' | 'roasted' | 'ate'  // things by name
  | 'had'                           // things by name: always 1, only the date matters
  | 'killed'                        // animals by name, player, villager
  | 'died'                          // see CAUSES, and `player`
  | 'tamed' | 'bred' | 'sheared'    // animals by name
  | 'coins'                         // earned, spent
  | 'sold' | 'bought' | 'improved'  // things by name; what the smith improved, by its kind (src/sim/items.ts, BETTER)
  | 'found'                         // kind of structure, then its place: a row for each one, so the number of rows is how many
  | 'been'                          // climates: always 1
  | 'opened' | 'slept';             // vault chests, by their key; nights slept through (without `:which`)

/** What somebody died of, by what everybody reads then. */
export const CAUSES: Readonly<Record<string, string>> = {
  'fell from a high place': 'fall', 'fell from a high place with a horse': 'fall', 'fell out of the world': 'void', 'burned in lava': 'lava', 'burned to death': 'fire', 'stood in a campfire': 'campfire',
  'was pricked by a cactus': 'cactus', 'stepped on spikes': 'spikes', 'was shot by a trap': 'trap', 'drowned': 'drowned', 'was stung by bees': 'bees', 'was blown up': 'tnt', 'tested the pain': 'test',
  ...Object.fromEntries(ANIMALS.flatMap(a => a.fierce ? [[a.fierce.did, a.name.toLowerCase()]] : [])),
};
export const causeOf = (why: string): string => CAUSES[why] ?? (why.startsWith('was smothered by ') ? 'smothered' : 'other');

/** n: how much; first: when for the first time (ms). */
export interface Deed { n: number; first: number }

export class Deeds {
  private readonly store: Store; private readonly all = new Map<number, Map<string, Deed>>();
  private changed = new Map<number, Set<string>>(); private taken = new Map<number, Set<string>>();

  constructor(store: Store) {
    this.store = store;
    for (const r of store.all<{ player: number; what: string; n: number; first: number }>('SELECT player, what, n, first FROM deeds')) this.of(r.player).set(r.what, { n: r.n, first: r.first });
  }
  /** Everything one player did. */
  of(who: number): Map<string, Deed> { let l = this.all.get(who); if (!l) this.all.set(who, l = new Map()); return l; }
  /** who: 0 is nobody (a trap, a fire). The player may have left: an arrow still flies. */
  add(who: number, kind: Kind, which = '', n = 1): void {
    if (!who || !(n > 0)) return; const l = this.of(who), what = which ? `${kind}:${which}` : kind, d = l.get(what);
    if (d) d.n += n; else l.set(what, { n, first: Date.now() }); this.mark(this.changed, who, what);
  }
  /** Only the first time counts. */
  once(who: number, kind: Kind, which: string): void { if (!this.all.get(who)?.has(`${kind}:${which}`)) this.add(who, kind, which); }
  private mark(to: Map<number, Set<string>>, who: number, what: string): void { let s = to.get(who); if (!s) to.set(who, s = new Set()); s.add(what); }

  /** Inside the server's save, together with the bags: a crash can neither lose nor double anything. */
  write(): void {
    this.taken = this.changed; this.changed = new Map();
    for (const [who, l] of this.taken) for (const what of l) { const d = this.of(who).get(what)!; this.store.run('INSERT INTO deeds VALUES (?, ?, ?, ?) ON CONFLICT(player, what) DO UPDATE SET n = excluded.n', who, what, Math.round(d.n * 100) / 100, d.first); }
  }
  /** The save failed: all of it again next time. */
  unwrite(): void { for (const [who, l] of this.taken) for (const what of l) this.mark(this.changed, who, what); this.taken = new Map(); }
}

const o = spot();
/** In which climate is this? Null deep below the ground, where nobody sees it. */
export function climateAt(m: WorldMaker, x: number, y: number, z: number): string | null {
  x = Math.floor(x); z = Math.floor(z); return y < m.ground(x, z) - 6 ? null : BIOMES[m.land.biome(m.land.at(x, z, o), x, z, 0)].replaceAll(' ', '_');
}
/** So near to the middle of these somebody has found one (blocks), and how far below and above its floor. */
const NEAR: [kind: SiteKind, far: number, below: number, above: number][] = [['village', 45, 12, 40], ['ghost', 45, 12, 40], ['castle', 24, 6, 50], ['city', 60, 12, 60], ['ship', 12, 3, 14], ['crater', 0, 30, 25], ['geode', 0, 12, 12]];
/** Every structure somebody stands in, as the kind and its place. Treasures count when their chest is opened (`treasureAt`), fossils when one is dug. */
export function foundAt(m: WorldMaker, x: number, y: number, z: number): string[] {
  const l: string[] = [], b = m.buildings, there: Partial<Record<SiteKind, boolean>> = { castle: b.castle.length > 0, ship: b.ship.length > 0, ghost: b.house.length > 0 };
  for (const [kind, far, below, above] of NEAR) {
    if (there[kind] === false) continue; const s = m.sites.closest(kind, x, z, far || 24); if (!s || y < s.y - below || y > s.y + above) continue;
    if (!far && Math.hypot(x - s.x, kind === 'geode' ? y - s.y : 0, z - s.z) > s.r) continue; l.push(`${kind}:${s.x},${s.z}`);
  }
  for (const s of m.sites.near('mine', x - 58, z - 58, x + 58, z + 58)) if (inMine(s, x, y, z)) l.push(`mine:${s.x},${s.z}`);
  for (const s of m.sites.near('tombs', x - 125, z - 125, x + 125, z + 125)) for (const t of m.tombs(s)) if (tombCell(t, Math.floor(x), Math.floor(y + .1), Math.floor(z))) l.push(`tomb:${t.x},${t.z}`);
  return l;
}
/** Is this the chest of a buried treasure? */
export function treasureAt(m: WorldMaker, x: number, y: number, z: number): string | null {
  const s = m.buildings.treasure.length ? m.sites.closest('treasure', x, z, 3) : null, top = s && m.ground(s.x, s.z); return s && y <= top! && y > top! - 12 ? `treasure:${s.x},${s.z}` : null;
}
