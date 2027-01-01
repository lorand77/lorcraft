// The land must come out the same with every later version: see server/sameLand.ts. Here a practice world is compared, with its own copies of the designs, so
// that changing a design in designs/ doesn't matter. What is right is in land.json. The real world has a secret name: the server compares that one itself.
// Until the real world begins (3 January 2027) the land may change on purpose: npm run freeze:land. AFTER THAT NEVER, except where a new structure
// takes one of the places kept free for it: then look at what this test names, and freeze again only if nothing else is in the list.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { changes, print, takePrints, type Change, type Prints } from '../server/sameLand.ts';
import { makerOf } from '../server/world.ts';
import { CASTLE_DESIGNS } from '../src/gen/castle.ts';
import { CITY_DESIGNS } from '../src/gen/city.ts';
import { WORLD_DESIGNS } from '../src/gen/generate.ts';
import { MIN_Y } from '../src/gen/land.ts';
import { TOMB_DESIGNS } from '../src/gen/tombs.ts';
import { villagersOf } from '../src/gen/village.ts';
import { SHIP_DESIGNS, TREASURE_DESIGNS } from '../src/gen/wreck.ts';
import { defOf } from '../src/world/blocks.ts';
import type { DesignFile } from '../src/world/design.ts';
import { arena } from './arena.ts';

interface Frozen { world: string; houses: DesignFile[]; prints: Prints; villagers: number; crates: Record<string, number> }
const FILE = new URL('land.json', import.meta.url), WORLD = 'lorcraft', write = process.argv.includes('write');
const places = (l: Change[]): string => l.map(c => `\n  ${c.what}: ${c.at.length ? `${c.n} of ${c.of} pieces, at ${c.at.slice(0, 5).map(([x, z]) => `${x * 16} ${z * 16}`).join(', ')}` : 'changed'}`).join('');

const people = (f: Pick<Frozen, 'world' | 'houses'>): number => { const m = makerOf({ name: f.world, houses: f.houses }), v = m.sites.spawn(); return print([...JSON.stringify(m.sites.near('village', v.x - 1500, v.z - 1500, v.x + 1500, v.z + 1500).flatMap(s => villagersOf(s, m.buildings)).map(q => [q.name, q.x, q.y, q.z, q.yaw, q.sitting, q.trade]))].map(c => c.charCodeAt(0))); };
/** What is in the crates, chests and jars of the compared pieces, for each kind of structure. */
function crates(f: Pick<Frozen, 'world' | 'houses' | 'prints'>): Record<string, number> {
  const a = arena({ world: f.world, houses: f.houses }), out: Record<string, number> = {};
  for (const [what, cx, cz] of f.prints.land) a.world.maker.column(cx, cz).cells.forEach((c, i) => {
    if (!c || !/^(crate|chest|barrel|clay_jar|arrow_slit)$/.test(defOf(c).name)) return;
    const s = JSON.stringify(a.life.stock(cx * 16 + (i & 15), MIN_Y + (i >> 8), cz * 16 + (i >> 4 & 15))); out[what] = print([out[what] ?? 0, ...[...s].map(q => q.charCodeAt(0))]);
  });
  return out;
}

if (write) {
  const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Frozen : null, houses = WORLD_DESIGNS.map(n => { const { format, name, site, size, palette, runs } = JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8')) as DesignFile; return { format, name, site, size, palette, runs }; });
  const prints = takePrints(makerOf({ name: WORLD, houses })), f = { world: WORLD, houses, prints };
  if (old) console.log(`Different from before:${places(changes(makerOf({ name: WORLD, houses }), old.prints)) || ' nothing in the land'}`);
  writeFileSync(FILE, `${JSON.stringify({ ...f, villagers: people(f), crates: crates(f) } satisfies Frozen).replace(/(\],|\{"format")/g, (_, q: string) => q === '],' ? '],' : `\n${q}`)}\n`); console.log(`test/land.json written: ${prints.land.length} pieces`);
}
const frozen = JSON.parse(readFileSync(FILE, 'utf8')) as Frozen;

test('the land, and where every structure is, is still the same', { skip: write }, () => {
  const l = changes(makerOf({ name: frozen.world, houses: frozen.houses }), frozen.prints);
  assert.equal(l.length, 0, `THE LAND HAS CHANGED. In a world people play in, what they built would stand in the middle of other hills. Undo what did this:${places(l)}`);
});
test('the compared pieces have some of everything', { skip: write }, () => {
  const n = new Map<string, number>(); for (const [what] of frozen.prints.land) n.set(what, (n.get(what) ?? 0) + 1); console.log(frozen.prints.land.length, JSON.stringify(Object.fromEntries(n)));
  for (const k of Object.keys(frozen.prints.sites)) assert.ok(n.get(k)! > 0, k);
  // Every design counts: without one of its rarest blocks (sand missing in sand is no change) it must be noticed. Only the pieces where it can be are made again.
  for (const d of frozen.houses) {
    const site = (Object.entries({ city: CITY_DESIGNS, tombs: TOMB_DESIGNS, ship: SHIP_DESIGNS, treasure: TREASURE_DESIGNS, castle: CASTLE_DESIGNS }).find(q => q[1].includes(d.name)) ?? ['village'])[0], palette = [...d.palette, 'air'], runs = [...d.runs], count = d.palette.map((p, k) => p === 'air' ? Infinity : runs.reduce((n, q, i) => i % 2 && q === k ? n + runs[i - 1] : n, 0)), rare = count.indexOf(Math.min(...count));
    runs[runs.findIndex((q, i) => i % 2 === 1 && q === rare)] = d.palette.length;
    const m = makerOf({ name: frozen.world, houses: frozen.houses.map(q => q === d ? { ...d, palette, runs } : q) });
    assert.ok(frozen.prints.land.some(([what, cx, cz, p]) => what === site && print(m.column(cx, cz).cells) !== p), `nobody would notice a change in ${d.name} (${site})`);
  }
});
// These two may still change on purpose after the 3rd (new goods, more people): then npm run freeze:land. They are here so that it never happens by accident.
test('villagers stand and sit where they did', { skip: write }, () => assert.equal(people(frozen), frozen.villagers, 'the villagers have changed'));
test('crates that nobody has opened hold what they held', { skip: write }, () => { assert.ok(Object.keys(frozen.crates).length > 4, JSON.stringify(frozen.crates)); assert.deepEqual(crates(frozen), frozen.crates); });
