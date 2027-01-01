// Is the land still the same? Only changed blocks are saved; all other land is made again from the seed, also where players have been. So once a world has
// begun, its land must come out the same with every later version, or what they built stands in the middle of other hills.
// When a world begins, the server makes some hundred pieces of it, turns each into a number (its fingerprint) and keeps them in the world's own file.
// They are made and compared again before every new version goes live (npm run sameland), and some of them whenever the server starts.
// Only freshly made land is compared, so what players dig and build doesn't matter. Nothing here tells the world's name or where anything is.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { WorldMaker } from '../src/gen/generate.ts';
import { BIOMES, spot } from '../src/gen/land.ts';
import { RULES, type Site, type SiteKind } from '../src/gen/sites.ts';
import { plan } from '../src/gen/village.ts';
import type { Store } from './store.ts';
import { makerOf, type WorldStart } from './world.ts';

/** What a piece belongs to (a kind of structure, or a biome), which 16 x 16 column it is, and its fingerprint. */
export type Piece = [what: string, cx: number, cz: number, print: number];
export interface Prints { /** Where players begin. */ start: number; /** Where the structures of each kind are, also the reserved places. */ sites: Record<string, [far: number, print: number]>; land: Piece[] }
/** What is not as it was: how many pieces of how many. `at`: which ones (empty: it is about places, not blocks). */
export interface Change { what: string; n: number; of: number; at: [cx: number, cz: number][] }

/** How far around the first village the places of a kind are compared: further for what is rare. Kept with the fingerprint, so this may change. */
const farOf = (kind: SiteKind): number => Math.max(1500, RULES[kind].grid * 3);
/** Kinds made from the saved designs and by a lot of code: one of them is compared whole. Of villages as many as it takes to see every house, stall and field. */
const WHOLE: Partial<Record<SiteKind, number>> = { village: 5, ghost: 1, castle: 1, city: 1, ship: 1, treasure: 1 };
/** Every cell counts, and its place: one other block always gives another number. */
export const print = (v: Iterable<number>): number => { let h = 0; for (const c of v) h = Math.imul(h ^ c, 16777619) + 1 | 0; return h >>> 0; };
const text = (s: string): number => print([...s].map(c => c.charCodeAt(0)));

const placesOf = (m: WorldMaker, kind: SiteKind, far: number): number => { const v = m.sites.spawn(); return text(JSON.stringify(m.sites.near(kind, v.x - far, v.z - far, v.x + far, v.z + far).map(s => [s.x, s.y, s.z, s.r, s.seed, s.box ?? 0, s.doors?.map(d => [d.x, d.y, d.z, d.facing]) ?? 0]))); };
const startOf = (m: WorldMaker): number => print([0, 1, 2, 3, 4].flatMap(n => m.start(n)));

/** The nearest village, and then those that have something the ones before had not. */
function towns(m: WorldMaker, all: Site[]): Site[] {
  const seen = new Set<unknown>();
  return all.filter((s, i) => { const p = plan(s, m.buildings), d = [...p.houses, ...p.farms, ...p.stalls, p.church].map(l => l?.d).filter(q => q && !seen.has(q)); for (const q of d) seen.add(q); return d.length || !i; }).slice(0, WHOLE.village);
}
/** Which pieces to compare: some of every biome, and some of every kind of structure, the nearest ones. */
function choose(m: WorldMaker): Piece[] {
  const v = m.sites.spawn(), seen = new Set<string>(), out: Piece[] = [], o = spot();
  const add = (what: string, x: number, z: number): void => { const cx = Math.floor(x / 16), cz = Math.floor(z / 16), k = `${cx},${cz}`; if (!seen.has(k)) { seen.add(k); out.push([what, cx, cz, print(m.column(cx, cz).cells)]); } };
  for (const kind of Object.keys(RULES) as SiteKind[]) {
    const far = (s: Site): number => (s.x - v.x) * (s.x - v.x) + (s.z - v.z) * (s.z - v.z);
    let all: Site[] = []; for (const r of [1500, 3000, 6000]) if (all.length < 2) all = m.sites.near(kind, v.x - r, v.z - r, v.x + r, v.z + r);
    all = all.filter(s => !seen.has(`${s.x >> 4},${s.z >> 4}`)).sort((a, b) => far(a) - far(b) || a.x - b.x || a.z - b.z);
    (kind === 'village' ? towns(m, all) : all.slice(0, 2)).forEach((s, i) => {
      if (kind === 'tombs') { for (const t of m.tombs(s)) for (const a of [-8, 8]) for (const b of [-8, 8]) add(kind, t.x + a, t.z + b); return; }
      if (i < (WHOLE[kind] ?? 0)) { for (let x = s.x - s.r; x < s.x + s.r + 16; x += 16) for (let z = s.z - s.r; z < s.z + s.r + 16; z += 16) add(kind, x, z); return; }
      const r = kind === 'mine' ? 24 : Math.ceil(s.r * .6); add(kind, s.x, s.z); for (const a of [-r, r]) for (const b of [-r, r]) add(kind, s.x + a, s.z + b);
    });
  }
  const n = BIOMES.map(() => 0);
  for (let i = 0; i < 4000 && n.some(q => q < 6); i++) {                                          // ever wider rings of places that never line up
    const x = v.x + (i * 7919 % 1009 / 1009 * 2 - 1) * (400 + i), z = v.z + (i * 6101 % 1013 / 1013 * 2 - 1) * (400 + i), b = m.land.biome(m.land.at(Math.floor(x), Math.floor(z), o), Math.floor(x), Math.floor(z), 0);
    if (n[b] < 6) { n[b]++; add(BIOMES[b], x, z); }
  }
  return out;
}

export const takePrints = (m: WorldMaker): Prints => ({ start: startOf(m), sites: Object.fromEntries((Object.keys(RULES) as SiteKind[]).map(k => [k, [farOf(k), placesOf(m, k, farOf(k))]])), land: choose(m) });

/** What has changed since these were taken. A kind of structure that didn't exist then is no change, as long as it leaves the rest alone. `each`: compare only every so many pieces. */
export function changes(m: WorldMaker, old: Prints, each = 1): Change[] {
  const out: Change[] = [], by = new Map<string, Change>();
  for (const [k, [far, p]] of Object.entries(old.sites)) if (!(k in RULES) || placesOf(m, k as SiteKind, far) !== p) out.push({ what: `where each ${k} is`, n: 1, of: 1, at: [] });
  for (const [what, cx, cz, p] of old.land.filter((_, i) => i % each === 0)) { let c = by.get(what); if (!c) by.set(what, c = { what, n: 0, of: 0, at: [] }); c.of++; if (print(m.column(cx, cz).cells) !== p) { c.n++; c.at.push([cx, cz]); } }
  if (startOf(m) !== old.start) out.push({ what: 'where players begin', n: 1, of: 1, at: [] });
  return [...out, ...[...by.values()].filter(c => c.n)];
}
export const inWords = (l: Change[]): string => l.map(c => c.at.length ? `${c.what}: ${c.n} of ${c.of} pieces` : c.what).join('; ');

const KEY = 'prints';
/** At a start only one piece in five, or nobody could play for seven seconds (two, so); before new code goes live `compare` looks at all of them. */
const QUICK = 5;
/** When the server starts: a new world gets its fingerprints, an older one is compared. Returns what has changed, in words, or null. */
export function checkLand(store: Store, m: WorldMaker): string | null {
  const old = store.meta(KEY); if (!old) { store.setMeta(KEY, JSON.stringify(takePrints(m))); return null; }
  const l = changes(m, JSON.parse(old) as Prints, QUICK); return l.length ? inWords(l) : null;
}

/** npm run sameland: returns whether the new version may go live. It only reads, unless `accept`: then the land as it is now becomes the right one. */
export function compare(data: string, accept: boolean, say: (s: string) => void): boolean {
  const file = join(data, 'lorcraft.db'); if (!existsSync(file)) { say(`There is no world in ${data} yet, so there is nothing to compare.`); return true; }      // opening it would make an empty one
  const db = new DatabaseSync(file, { readOnly: !accept });
  try {
    db.exec('PRAGMA busy_timeout = 3000');
    const meta = (k: string): string | undefined => (db.prepare('SELECT value FROM meta WHERE key = ?').get(k) as { value: string } | undefined)?.value, world = meta('world'), old = meta(KEY);
    if (!world || !old) { say('This world has no fingerprints yet. The server takes them when it starts.'); return true; }
    const m = makerOf(JSON.parse(world) as WorldStart), was = JSON.parse(old) as Prints, l = changes(m, was);
    if (!l.length) { say(`The land is the same (${was.land.length} pieces compared).`); return true; }
    const touched = db.prepare('SELECT 1 FROM sections WHERE cx BETWEEN ? AND ? AND cz BETWEEN ? AND ? LIMIT 1');
    say('THE LAND OF THIS WORLD IS NO LONGER THE SAME:'); for (const c of l) { const n = c.at.filter(([x, z]) => touched.get(x - 1, x + 1, z - 1, z + 1)).length; say(`  ${inWords([c])}${n ? `. Somebody changed blocks in or beside ${n} of them` : ''}`); }
    if (!accept) { say('This version must not go live. Go back to the last good one: docs/operations.md, "When the land has changed".'); return false; }
    db.prepare('UPDATE meta SET value = ? WHERE key = ?').run(JSON.stringify(takePrints(m)), KEY); say('Accepted: from now on this is the right land.'); return true;
  } finally { db.close(); }
}

if (import.meta.filename === process.argv[1]) process.exitCode = compare(process.env.LORCRAFT_DATA ?? fileURLToPath(new URL('../data/online', import.meta.url)), process.argv.includes('--accept'), s => console.log(s)) ? 0 : 1;
