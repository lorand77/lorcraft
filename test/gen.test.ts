import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CITY_DESIGNS, filled, partOf } from '../src/gen/city.ts';
import { inWorld, WorldMaker } from '../src/gen/generate.ts';
import { MIN_Y, MAX_Y, SEA } from '../src/gen/land.ts';
import { layers2, noise2, noise3, seedOf } from '../src/gen/noise.ts';
import { RULES, type SiteKind } from '../src/gen/sites.ts';
import { FARM_DESIGNS, inVillages, plan, TRADE_STALLS, VILLAGE_DESIGNS, villagersOf } from '../src/gen/village.ts';
import { inTomb, TOMB_DESIGNS, tombPlace } from '../src/gen/tombs.ts';
import { CASTLE_DESIGNS, ruined } from '../src/gen/castle.ts';
import { decay } from '../src/gen/ghost.ts';
import { SHIP_DESIGNS, TREASURE_DESIGNS, wreck } from '../src/gen/wreck.ts';
import { AIR, BLOCKS, blockId, defOf, DX, DZ, OPAQUE, prop, textToCell } from '../src/world/blocks.ts';
import { fileToDesign, rotateDesign, type Design } from '../src/world/design.ts';

const sum = (cells: Uint16Array): number => { let h = 0; for (const c of cells) h = Math.imul(h ^ c, 16777619) + 1 | 0; return h >>> 0; };
const house = fileToDesign(JSON.parse(readFileSync(new URL('../designs/placeholder-house.json', import.meta.url), 'utf8')));

test('noise: right size, smooth, never repeating, no grid to see', () => {
  for (const f of [(x: number, y: number) => noise2(5, x, y), (x: number, y: number) => noise3(5, x, y, x * .3 - y * .7), (x: number, y: number) => layers2(5, x, y, 4)]) {
    let lo = 9, hi = -9, all = 0, step = 0; const n = 200000;
    for (let i = 0; i < n; i++) { const x = i * .137 - 9000, y = (i * 7919 % 10007) * .31, v = f(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v); all += v; step = Math.max(step, Math.abs(f(x + .001, y) - v)); }
    assert.ok(lo > -1.05 && hi < 1.05 && lo < -.6 && hi > .6, `${lo} ${hi}`); assert.ok(Math.abs(all / n) < .02); assert.ok(step < .02, `jump ${step}`);
  }
  // A grid would show as places on whole numbers behaving differently, or as one direction being smoother than another.
  const rough = (dx: number, dy: number): number => { let s = 0; for (let i = 0; i < 40000; i++) { const x = i * .731, y = (i * 131 % 997) * .57; s += Math.abs(noise2(9, x + dx, y + dy) - noise2(9, x, y)); } return s; };
  const r = [0, 1, 2, 3, 4, 5, 6, 7].map(k => rough(.2 * Math.cos(k * Math.PI / 8), .2 * Math.sin(k * Math.PI / 8)));
  assert.ok(Math.max(...r) / Math.min(...r) < 1.12, r.join(' '));
});

test('the same seed gives the same world, whatever is made first', () => {
  const a = new WorldMaker(seedOf('a')), b = new WorldMaker(seedOf('a')), other = new WorldMaker(seedOf('b')); a.setHouses([house]); b.setHouses([house]);
  const v = a.sites.spawn(), at: [number, number][] = []; for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) at.push([(v.x >> 4) + i, (v.z >> 4) + j]);
  const one = at.map(p => sum(a.column(...p).cells)), two = [...at].reverse().map(p => sum(b.column(...p).cells)).reverse();
  assert.deepEqual(one, two); assert.notDeepEqual(one, at.map(p => sum(other.column(...p).cells)));
});

test('this exact world must never change once it is real', () => {
  // Fingerprints. Until the real world begins (3 January 2027) they may change on purpose: put the new numbers here. After that: never.
  const m = new WorldMaker(seedOf('lorcraft')), got = [[0, 0], [-9, -43], [100, 7], [-300, 250], [18, 9]].map(([x, z]) => sum(m.column(x, z).cells));
  assert.deepEqual(got, FINGERPRINTS, got.join(', '));
});
const FINGERPRINTS = [2311945695, 3126953448, 2478745026, 1797929420, 3221986291];      // the last one has a nest of spiders

test('the sea has reefs, kelp and seagrass, all under water; pumpkins and beehives on land', () => {
  const n: Record<string, number> = {}, WATER = blockId('water'), KELP = blockId('kelp'), HIVE = blockId('beehive');
  for (const name of ['lorcraft', 'w4']) {
    const m = new WorldMaker(seedOf(name)), v = m.sites.spawn();
    for (let i = -66; i < 66; i += 6) for (let j = -66; j < 66; j += 6) {
      const cx = (v.x >> 4) + i, cz = (v.z >> 4) + j, { cells } = m.column(cx, cz), get = (x: number, y: number, z: number): number => cells[x | z << 4 | (y - MIN_Y) << 8] ?? 0;
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = SEA - 30; y < 120; y++) {
        const c = get(x, y, z), d = defOf(c), k = d.kind, at = `${d.name} at ${x} ${y} ${z} in ${cx} ${cz} of ${name}`; if (k !== 'weed' && d.name !== 'pumpkin' && k !== 'hive') continue; n[d.name] = (n[d.name] ?? 0) + 1;
        if (k === 'weed') { assert.ok(y < SEA && (get(x, y + 1, z) === WATER || get(x, y + 1, z) === KELP || (d.name === 'seagrass' && get(x, y + 1, z) === blockId('ice'))), at); const u = get(x, y - 1, z); assert.ok(OPAQUE[u] || (c === KELP && u === KELP), at); }
        else if (k === 'hive') { assert.equal(c >> 12 & 1, 1, at); assert.ok(/leaves$/.test(defOf(get(x, y + 1, z)).name), at); assert.equal(c & 1023, HIVE); } else assert.ok(y > SEA && OPAQUE[get(x, y - 1, z)] && get(x, y + 1, z) === 0, at);
      }
    }
  }
  console.log(JSON.stringify(n)); for (const k of ['seagrass', 'kelp', 'pink_coral', 'orange_coral', 'pumpkin', 'beehive']) assert.ok(n[k] > 0, `${k} ${n[k]}`);
});

test('reeds on banks, lilies on rivers, ivy on something solid, and maple groves', () => {
  const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(), n: Record<string, number> = {}, LILY = blockId('water_lily'), REEDS = blockId('reeds'), WATER = blockId('water');
  for (let i = -30; i < 30; i += 3) for (let j = -30; j < 30; j += 3) {
    const cx = (v.x >> 4) + i, cz = (v.z >> 4) + j, { cells } = m.column(cx, cz), get = (x: number, y: number, z: number): number => cells[x | z << 4 | (y - MIN_Y) << 8] ?? 0;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = SEA - 4; y < 130; y++) {
      const c = get(x, y, z), q = defOf(c).name, id = c & 1023; if (!c) continue; if (/flower|mushroom|reeds|lily|ivy|maple_log/.test(q)) n[q] = (n[q] ?? 0) + 1;
      if (id === LILY) assert.equal(get(x, y - 1, z), WATER);
      if (id === REEDS && get(x, y - 1, z) !== REEDS) { assert.ok(/^(grass|dirt|sand|gravel|clay)$/.test(defOf(get(x, y - 1, z)).name) && y === SEA + 1); if (x > 0 && z > 0 && x < 15 && z < 15) assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => get(x + a, y - 1, z + b) === WATER)); }
      if (q === 'ivy') { const k = c >> 10 & 3, a = x + [0, 1, 0, -1][k], b = z + [-1, 0, 1, 0][k]; if (a >= 0 && b >= 0 && a < 16 && b < 16) assert.ok(OPAQUE[get(a, y, b)], `ivy at ${x} ${y} ${z}`); }
    }
  }
  console.log(JSON.stringify(n)); for (const k of ['white_flower', 'orange_flower', 'pink_flower', 'purple_flower', 'red_mushroom', 'brown_mushroom', 'reeds', 'water_lily', 'ivy', 'maple_log']) assert.ok(n[k] > 5, `${k} ${n[k]}`);
});
test('no water hangs over caves, trees stand on ground, no holes in the bottom', () => {
  const WATER = blockId('water'), air = (c: number): boolean => c === 0; let water = 0, leaks = 0, logs = 0, floating = 0;
  for (const name of ['lorcraft', 'second']) {
    const m = new WorldMaker(seedOf(name)), v = m.sites.spawn();
    for (let i = 0; i < 90; i++) {
      const { cells } = m.column((v.x >> 4) + i * 5 % 61 - 30, (v.z >> 4) + i * 11 % 59 - 30), get = (x: number, y: number, z: number): number => cells[x | z << 4 | (y - MIN_Y) << 8] ?? 0;
      assert.equal(cells.length % 4096, 0); for (let k = cells.length - 4096; k < cells.length; k++) assert.equal(cells[k], 0);
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        assert.equal(defOf(get(x, MIN_Y, z)).name, 'deep_rock');
        for (let y = MIN_Y + 1; y < MAX_Y - 1; y++) {
          const c = get(x, y, z);
          if (c === WATER) { water++; assert.ok(y <= SEA); if (air(get(x, y - 1, z)) || (x > 0 && air(get(x - 1, y, z))) || (x < 15 && air(get(x + 1, y, z))) || (z > 0 && air(get(x, y, z - 1))) || (z < 15 && air(get(x, y, z + 1)))) leaks++; }
          if (/_log$/.test(defOf(c).name) && c < 1024 && y > 64) { logs++; let held = !air(get(x, y - 1, z)) || x < 1 || z < 1 || x > 14 || z > 14; for (let a = -1; a < 2 && !held; a++) for (let b = -1; b < 2; b++) for (const u of [-1, 0]) if ((a || b) && /_log$/.test(defOf(get(x + a, y + u, z + b)).name)) held = true; if (!held) floating++; }
        }
      }
    }
  }
  console.log(`water ${water}, open to air ${leaks}; logs ${logs}, floating ${floating}`);
  assert.ok(water > 1000 && leaks / water < .002); assert.ok(logs > 200 && floating < 4);
});

test('sites: everything is found, reserved rock is whole, and a good start in many worlds', () => {
  let ok = 0; const per: Partial<Record<SiteKind, number>> = {};
  for (let k = 0; k < 12; k++) {
    const m = new WorldMaker(seedOf(`w${k}`)), v = m.sites.spawn();
    if (v.r && (['mine', 'crater', 'vault'] as const).every(q => m.sites.closest(q, v.x, v.z, 1000))) ok++;
    for (const q of Object.keys(RULES) as SiteKind[]) per[q] = (per[q] ?? 0) + m.sites.near(q, v.x - 1500, v.z - 1500, v.x + 1500, v.z + 1500).length / 9 / 12;
  }
  console.log('per km2:', Object.entries(per).map(([a, b]) => `${a} ${b.toFixed(1)}`).join(', ')); assert.equal(ok, 12); for (const q of Object.keys(RULES)) assert.ok(per[q as SiteKind]! > 0, `no ${q}`);
  const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(), s = m.sites.closest('vault', v.x, v.z, 1500)!, b = s.box!;
  assert.deepEqual([b[3] - b[0] + 1, b[4] - b[1] + 1, b[5] - b[2] + 1], [100, 30, 100]);
  for (const [cx, cz] of [[s.x >> 4, s.z >> 4], [(b[0] >> 4) + 1, (b[2] >> 4) + 1], [(b[3] >> 4) - 1, s.z >> 4]]) {
    const { cells } = m.column(cx, cz); for (let y = b[1]; y <= b[4]; y++) for (let i = 0; i < 256; i++) assert.ok(defOf(cells[i | (y - MIN_Y) << 8]).opaque, 'a hole in reserved rock');
  }
});

test('one church in every village, whole, at the end of the north road with its door to the square', () => {
  const w = 5, h = 9, l = 10, cells = new Uint16Array(w * h * l), wall = blockId('marble'), d: Design = { name: 'c', site: 'church', w, h, l, cells };        // the front row is empty, as for torches beside the door
  for (let y = 0; y < h; y++) for (let z = 1; z < l; z++) for (let x = 0; x < w; x++) if (!y || !x || x === w - 1 || z === 1 || z === l - 1) cells[x + z * w + y * w * l] = wall;
  cells[2 + w + w * l] = textToCell('oak_door[facing=south,part=lower]'); cells[2 + w + 2 * w * l] = textToCell('oak_door[facing=south,part=upper]');
  let villages = 0; const wide = rotateDesign(d, 1);
  for (const name of ['lorcraft', 'second']) for (const q of [d, wide]) {
    const m = new WorldMaker(seedOf(name)), plain = new WorldMaker(seedOf(name)); m.setHouses([house, q]); plain.setHouses([house]); const v = m.sites.spawn();
    for (const s of m.sites.near('village', v.x - 900, v.z - 900, v.x + 900, v.z + 900).slice(0, 3)) {
      villages++; const made = new Map<string, Uint16Array>(), get = (g: WorldMaker, x: number, y: number, z: number): number => { const k = `${g === m} ${x >> 4},${z >> 4}`; let c = made.get(k); if (!c) made.set(k, c = g.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
      let marble = 0, doors = 0; for (let x = s.x - 45; x <= s.x + 45; x++) for (let z = s.z - 45; z <= s.z + 45; z++) for (let y = s.y; y < s.y + h; y++) if (get(m, x, y, z) === wall) { marble++; assert.ok(Math.abs(x - s.x) <= 2 && z - s.z <= -28 && z - s.z >= -36, `${x - s.x} ${z - s.z}`); }
      for (const u of [1, 2]) if (defOf(get(m, s.x, s.y + u, s.z - 28)).kind === 'door') doors++;
      assert.equal(marble, cells.filter(c => c === wall).length, 'every block of it, once'); assert.equal(doors, 2, 'the door looks down the road');
      for (let x = s.x - 32; x <= s.x + 32; x++) for (let z = s.z - 25; z <= s.z + 32; z++) if ((x - s.x) ** 2 + (z - s.z) ** 2 < 34 * 34) for (let y = s.y; y < s.y + 10; y++) assert.equal(get(m, x, y, z), get(plain, x, y, z), 'the rest of the village stays as it was');
    }
  }
  assert.ok(villages >= 4, `${villages}`);
  const m = new WorldMaker(1); m.setHouses([{ ...d, w: 10, l: 5 }, { ...d, w: 48, l: 1 }]); assert.equal(m.buildings.church.length, 1, 'too big for its place: left out');
});

test('villages are built from the chosen designs only, and those fit', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = VILLAGE_DESIGNS.map(read);
  VILLAGE_DESIGNS.forEach((n, i) => assert.ok(inVillages(n, l[i].site), n)); assert.ok(!inVillages('placeholder-house', 'house') && !inVillages('long-house', 'other') && inVillages('stall-hunter', 'stall') && !inVillages('my-stall', 'stall') && !inVillages('long-house', 'stall'));
  const m = new WorldMaker(seedOf('lorcraft')); m.setHouses(l); assert.deepEqual([m.buildings.house.length, m.buildings.church.length, m.buildings.well.length], [2, 1, 1], 'none is too big for its place');
  const s = m.sites.spawn(), n = new Map<string, number>(); for (let a = (s.x - 48) >> 4; a <= (s.x + 48) >> 4; a++) for (let b = (s.z - 48) >> 4; b <= (s.z + 48) >> 4; b++) for (const c of m.column(a, b).cells) { const q = defOf(c).name; n.set(q, (n.get(q) ?? 0) + 1); }
  assert.equal(n.get('bell'), 2, 'one in the church, one over the well'); assert.ok(n.get('bed')! >= 8); assert.ok(!n.has('thatch') && !n.has('roof_tiles'), 'nothing of the placeholders');
});

test('farms stand on the plots without a house, whole, the gate to the road, and move nothing else', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), base = [...VILLAGE_DESIGNS, ...TRADE_STALLS].map(read), farms = FARM_DESIGNS.map(read), n: number[] = [], crops = new Map<string, number>(); for (const f of farms) assert.ok(inWorld(f.name, f.site), f.name);
  for (const name of ['lorcraft', 'second']) {
    const m = new WorldMaker(seedOf(name)), plain = new WorldMaker(seedOf(name)); m.setHouses([...base, ...farms]); plain.setHouses(base); assert.equal(m.buildings.farm.length, 3); const v = m.sites.spawn();
    for (const s of m.sites.near('village', v.x - 1500, v.z - 1500, v.x + 1500, v.z + 1500).slice(0, 6)) {
      const made = new Map<string, Uint16Array>(), get = (g: WorldMaker, x: number, y: number, z: number): number => { const k = `${g === m} ${x >> 4},${z >> 4}`; let c = made.get(k); if (!c) made.set(k, c = g.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
      const here = new Set<string>(); let gates = 0, ripe = 0, earth = 0, changed = 0; for (let x = s.x - 34; x <= s.x + 34; x++) for (let z = s.z - 41; z <= s.z + 34; z++) {
        const c = get(m, x, s.y + 1, z), d = defOf(c); if (/_crop$/.test(d.name)) { ripe++; here.add(d.name); assert.equal(prop(c, 'age'), 7); assert.match(defOf(get(m, x, s.y, z)).name, /farmland$/); } if (/farmland$/.test(defOf(get(m, x, s.y, z)).name)) earth++;
        if (d.kind === 'gate') { gates++; const [a, b] = Math.abs(z - s.z) < 13 ? [0, z < s.z ? 1 : -1] : [x < s.x ? 1 : -1, 0]; for (let k = 1; k <= 3; k++) { assert.equal(defOf(get(m, x + a * k, s.y, z + b * k)).name, 'path', `${x - s.x} ${z - s.z}`); for (const u of [1, 2]) assert.equal(defOf(get(m, x + a * k, s.y + u, z + b * k)).name, 'air', 'the way to the gate is free'); } assert.match(defOf(get(m, x - a, s.y + 1, z - b)).name, /_crop$|^air$/); }
        if ((x - s.x) ** 2 + (z - s.z) ** 2 < 41 * 41 && m.ground(x, z) === s.y) for (let u = 0; u < 4; u++) assert.notEqual(get(m, x, s.y - u, z), 0, `no cave mouth in a village: ${name} ${x} ${z}`);
        for (let y = s.y - 2; y < s.y + 12; y++) if (get(m, x, y, z) !== get(plain, x, y, z)) { changed++; assert.equal(defOf(get(plain, x, y, z)).kind === 'door' || /plaster|bed|lantern|bell/.test(defOf(get(plain, x, y, z)).name), false, 'nothing of a house is lost'); }
      }
      assert.equal(ripe, gates * 12); assert.equal(earth, gates * 30); assert.equal(here.size, Math.min(3, gates), 'one crop after the other'); assert.ok(changed <= gates * 160); n.push(gates); for (const h of here) crops.set(h, (crops.get(h) ?? 0) + 1);
    }
  }
  console.log(`farms in each village: ${n.join(' ')}`); assert.ok(n.length > 8 && n.reduce((a, b) => a + b, 0) > n.length, n.join()); assert.equal(crops.size, 3);
});

test('every village and every ghost town has a farm; where there was none one house gives way, and nothing else moves', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), base = [...VILLAGE_DESIGNS, ...TRADE_STALLS].map(read), m = new WorldMaker(seedOf('lorcraft')), plain = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(); m.setHouses([...base, ...FARM_DESIGNS.map(read)]); plain.setHouses(base); let gave = 0;
  for (const kind of ['village', 'ghost'] as const) for (const s of m.sites.near(kind, v.x - 4000, v.z - 4000, v.x + 4000, v.z + 4000)) {
    const a = plan(s, m.buildings), b = plan(s, plain.buildings); assert.ok(a.farms.length > 0 && a.farms.every(l => l.d)); assert.equal(a.houses.length + a.farms.length, 12); assert.deepEqual([a.stalls, a.well, a.church], [b.stalls, b.well, b.church]);
    if (b.farms.length) assert.equal(a.houses.length, b.houses.length); else { gave++; assert.equal(a.farms.length, 1); assert.equal(a.houses.length, 11); } for (const l of a.houses) assert.ok(b.houses.some(q => q.x === l.x && q.z === l.z && q.d === l.d && q.front === l.front));
  }
  console.log(`a house gave way in ${gave} towns`); assert.ok(gave > 3);
});

test('a lost city: five pyramids on flat ground, gold and silver only in the big one, away from villages, and near enough', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = CITY_DESIGNS.map(read), d = l[0];
  assert.ok(inWorld('maya-pyramid', d.site) && ['4thofmayapyramid', 'partofship', 'stones'].every(n => !inWorld(n, read(n).site)), 'the helpers stay out of the world');
  const count = (n: string): number => d.cells.filter(c => defOf(c).name === n).length, far: number[] = []; let cities = 0;
  // All five are solid but for the rooms with something in them; everything that is not air or a torch stays as designed.
  const f = filled(d), at = (q: Design, x: number, y: number, z: number): string => defOf(q.cells[y * d.w * d.l + z * d.w + x]).name, open = (q: Design, y: number): number => { let n = 0; for (let x = 4; x < 16; x++) for (let z = 4; z < 16; z++) if (at(q, x, y, z) === 'air') n++; return n; };
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(y => open(f, y)), [0, 12, 10, 0, 36 + 12, 44 + 15], 'only the treasure rooms, and the air around the narrow top'); assert.ok(open(d, 0) > 90, 'the design itself is not changed');
  d.cells.forEach((q, i) => { if (q !== f.cells[i]) { assert.ok(!q || defOf(q).kind === 'torch'); assert.equal(defOf(f.cells[i]).name, 'cobblestone'); } }); for (const q of ['crate', 'lava', 'water']) assert.equal([...f.cells].filter(e => defOf(e).name === q).length, count(q));
  for (const name of ['lorcraft', 'second', 'w4', 'w7']) {
    const m = new WorldMaker(seedOf(name)); m.setHouses(l); assert.equal(m.buildings.pyramid.length, 1); const v = m.sites.spawn(), s = m.sites.closest('city', v.x, v.z, 2600)!; assert.ok(s, name); cities++; far.push(Math.round(Math.hypot(s.x - v.x, s.z - v.z)));
    for (const k of ['village', 'ghost', 'castle', 'crater'] as const) assert.equal(m.sites.closest(k, s.x, s.z, 180), null, k);
    const at = new Map<string, Uint16Array>(), get = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = at.get(k); if (!c) at.set(k, c = m.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
    const n: Record<string, number> = {}, add = (k: string): void => { n[k] = (n[k] ?? 0) + 1; };
    for (let x = s.x - 48; x <= s.x + 48; x++) for (let z = s.z - 48; z <= s.z + 48; z++) {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 > 47 ** 2) continue; assert.equal(m.ground(x, z), s.y, 'flat'); assert.notEqual(defOf(get(x, s.y, z)).kind, 'stairs', 'no stairs sunk into the ground'); for (let u = -5; u <= 0; u++) assert.ok(get(x, s.y + u, z) !== 0, `a hole in the ground at ${x - s.x} ${u} ${z - s.z}`);
      for (let y = s.y; y < s.y + 20; y++) { const q = defOf(get(x, y, z)).name; if (/^(gold|silver)_block$/.test(q)) { add(q); assert.equal(partOf(s, x, z), 'big', `${q} at ${x - s.x} ${z - s.z}`); } else if (q === 'lava' || q === 'spruce_trapdoor') add(q); else if (q === 'crate') add(partOf(s, x, z)); }
    }
    assert.deepEqual([n.gold_block, n.silver_block, n.lava, n.spruce_trapdoor], [count('gold_block'), count('silver_block'), 5 * count('lava'), 5 * count('spruce_trapdoor')], 'five whole pyramids, one of them rich'); assert.equal(n.big, count('crate')); assert.ok(n.rest >= 4 * count('crate'));
    for (const [a, b] of [[0, -34], [34, 0], [0, 34], [-34, 0]]) for (let x = -9; x < 9; x++) for (let z = -9; z < 9; z++) assert.ok(/cobblestone$/.test(defOf(get(s.x + a + x, s.y + 1, s.z + b + z)).name), 'the bottom of a small one is solid');
    for (let y = 1; y <= 5; y++) for (let x = -9; x < 9; x++) for (let z = -9; z < 9; z++) assert.ok(/cobblestone$|^(gold|silver)_block$|^grass$/.test(defOf(get(s.x + x, s.y + y, s.z + z)).name), 'so is the big one, up to its treasure');
    for (let y = 0; y < 8; y++) for (let x = -10; x < 10; x++) for (let z = -10; z < 10; z++) { const want = f.cells[y * 400 + (z + 10) * 20 + x + 10], got = get(s.x + x, s.y + 5 + y, s.z + z); if (want) assert.equal(defOf(got).name.replace('mossy_', ''), defOf(want).name, 'the big one is the filled design'); }
    // A stair goes up the middle of all four sides of the big one, one block at a time, from the ground to the top.
    for (const [a, b] of [[0, -34], [34, 0], [0, 34], [-34, 0]]) for (const o of [9, -10]) for (const [x, z] of [[s.x + a + o, s.z + b], [s.x + a, s.z + b + o]]) assert.equal(defOf(get(x, s.y + 1, z)).name, 'cobblestone_stairs', 'the lowest step stands on the ground');
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < 12; k++) { const o = 13 - k, x = s.x + (dx > 0 ? o : dx < 0 ? -o - 1 : 0), z = s.z + (dz > 0 ? o : dz < 0 ? -o - 1 : 0), y = s.y + 1 + k; assert.equal(defOf(get(x, y, z)).name, 'cobblestone_stairs', `${name} ${dx} ${dz} step ${k}`); for (const u of [1, 2]) assert.ok([undefined, 'plant'].includes(get(x, y + u, z) ? defOf(get(x, y + u, z)).kind : undefined), 'room to walk'); }
  }
  console.log(`cities ${cities}, blocks from the first village: ${far.join(', ')}`);
});

test('shipwrecks: broken but with all their crates, full of water, on the sea floor and not far away', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = SHIP_DESIGNS.map(read), d = l[0], CRATE = blockId('crate'), CHEST = blockId('chest'), WATER = blockId('water');
  assert.ok(inWorld('ship', d.site) && !inWorld('castle', 'castle')); const count = (q: Design): number => q.cells.filter(c => c === CRATE || (c & 1023) === CHEST).length, wood = d.cells.filter(c => c && c !== CRATE).length, left: number[] = [], shapes = new Set<number>();
  for (let k = 0; k < 40; k++) { const q = wreck(d, k * 77 + 1); assert.equal(count(q), count(d)); assert.equal(q.cells.filter(c => (c & 1023) === CHEST).length, 2, 'two chests in the cabin'); left.push(q.cells.filter(c => c && c !== CRATE).length / wood); shapes.add(sum(q.cells)); for (const c of q.cells) if (defOf(c).kind === 'bed') { assert.equal([...q.cells].filter(e => defOf(e).kind === 'bed').length, 2); break; } }
  left.sort((a, b) => a - b); assert.equal(shapes.size, 40, 'no two alike'); assert.ok(left[0] > .55 && left[39] < .97, `${left[0]} ${left[39]}`);
  let seen = 0, masts = 0; const far: number[] = [];
  for (const name of ['lorcraft', 'second', 'w4', 'w7']) {
    const m = new WorldMaker(seedOf(name)); m.setHouses(l); assert.equal(m.buildings.ship.length, 1); const v = m.sites.spawn(), all = m.sites.near('ship', v.x - 1500, v.z - 1500, v.x + 1500, v.z + 1500).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z)); far.push(Math.round(Math.hypot(all[0].x - v.x, all[0].z - v.z)));
    for (const s of all.slice(0, 5)) {
      const at = new Map<string, Uint16Array>(), get = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = at.get(k); if (!c) at.set(k, c = m.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
      seen++; let crates = 0, high = 0; for (let x = s.x - 15; x <= s.x + 15; x++) for (let z = s.z - 15; z <= s.z + 15; z++) for (let y = s.y - 1; y < s.y + 12; y++) {
        const c = get(x, y, z), q = defOf(c).name; if (c === CRATE || (c & 1023) === CHEST) crates++; if (/^spruce/.test(q)) high = Math.max(high, y); if (c === 0) assert.ok(y > SEA, `air under water: ${name} ${x} ${y} ${z}`);
        if (/^spruce/.test(q) && y === s.y) assert.notEqual(get(x, y - 1, z), WATER, 'it lies on something');
      }
      assert.equal(crates, count(d), `${name} ${s.x} ${s.z}`); if (high > SEA) masts++;
    }
  }
  console.log(`wood left ${left[0].toFixed(2)} to ${left[39].toFixed(2)}; ${seen} ships, mast above the water: ${masts}; the nearest from the first village: ${far.join(', ')}`); assert.ok(seen >= 16 && masts > 0);
});

test('castles: old but whole inside, on level ground, everything in them has its hold, and you can walk in', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = CASTLE_DESIGNS.map(read), d = l[0]; assert.ok(inWorld('biggercastle', d.site) && !inWorld('castle', 'castle') && !inWorld('partofcastle', 'other'));
  const kinds = (q: Design, k: RegExp): number => q.cells.filter(c => k.test(defOf(c).name)).length, stone = /stone_bricks/, left: number[] = [], shapes = new Set<number>();
  for (let k = 0; k < 40; k++) {
    const q = ruined(d, k * 77 + 1); for (const n of [/^crate$/, /^bed$/, /^workbench$/, /^bookshelf$/]) assert.equal(kinds(q, n), kinds(d, n), `${n}`); assert.ok(kinds(q, /^torch$/) < 25 && kinds(q, /^cobweb$/) > 1 && kinds(q, /^mossy/) > 200 && kinds(q, /^cracked/) > 50); left.push(kinds(q, stone) / kinds(d, stone)); shapes.add(sum(q.cells));
    const at = (x: number, y: number, z: number): number => x < 0 || z < 0 || x >= q.w || z >= q.l || y >= q.h ? 0 : q.cells[x + z * q.w + y * q.w * q.l];
    for (let y = 1; y < q.h; y++) for (let z = 0; z < q.l; z++) for (let x = 0; x < q.w; x++) { const c = at(x, y, z), n = defOf(c); if (n.kind === 'ladder') { const f = prop(c, 'wall'); assert.ok(OPAQUE[at(x + DX[f], y, z + DZ[f])], `a ladder without a wall at ${x} ${y} ${z}`); } if (n.kind === 'bed' || n.name === 'crate') assert.ok(at(x, y - 1, z), n.name); if (n.kind === 'door') assert.equal(defOf(at(x, y + (prop(c, 'part') ? -1 : 1), z)).kind, 'door', 'half a door'); }
  }
  left.sort((a, b) => a - b); console.log(`castle walls left ${left[0].toFixed(2)} to ${left[39].toFixed(2)}`); assert.equal(shapes.size, 40, 'no two alike'); assert.ok(left[0] > .75 && left[39] < .97, `${left[0]} ${left[39]}`);
  const far: number[] = []; for (const name of ['lorcraft', 'second', 'w4']) {
    const m = new WorldMaker(seedOf(name)); m.setHouses(l); const v = m.sites.spawn(), s = m.sites.closest('castle', v.x, v.z, 9000)!, get = (() => { const all = new Map<string, Uint16Array>(); return (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = all.get(k); if (!c) all.set(k, c = m.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; }; })();
    far.push(Math.round(Math.hypot(s.x - v.x, s.z - v.z))); let crates = 0; for (let x = s.x - 17; x < s.x + 17; x++) for (let z = s.z - 17; z < s.z + 17; z++) { if (Math.max(Math.abs(x + .5 - s.x), Math.abs(z + .5 - s.z)) < 15) assert.ok(OPAQUE[get(x, s.y, z)], `a hole in the ground: ${name} ${x - s.x} ${z - s.z}`); for (let y = s.y; y < s.y + 12; y++) { if (get(x, y, z) === blockId('crate')) crates++; const c = get(x, y, z); if (defOf(c).name === 'ivy') { const k = prop(c, 'wall'); assert.ok(OPAQUE[get(x + DX[k], y, z + DZ[k])], 'ivy without a wall'); } } } assert.equal(crates, kinds(d, /^crate$/), name);
    // from outside to every crate, through doors, up ladders, with jumps of one block
    const free = (x: number, y: number, z: number): boolean => { const k = defOf(get(x, y, z)).kind; return get(x, y, z) === 0 || ['plant', 'torch', 'door', 'ladder', 'web', 'gate'].includes(k); }, seen = new Set<string>(), todo: [number, number, number][] = [[s.x, s.y + 1, s.z + 19]], got = new Set<string>();
    while (todo.length) {
      const [x, y, z] = todo.pop()!, k = `${x},${y},${z}`; if (seen.has(k) || Math.abs(x - s.x) > 21 || Math.abs(z - s.z) > 21 || y < s.y - 6 || y > s.y + 16 || !free(x, y, z) || !free(x, y + 1, z)) continue; seen.add(k); const climb = defOf(get(x, y, z)).kind === 'ladder', stand = !free(x, y - 1, z) || climb;
      for (let q = 0; q < 4; q++) for (let u = 0; u < 3; u++) if (get(x + DX[q], y + u, z + DZ[q]) === blockId('crate')) got.add(`${x + DX[q]},${y + u},${z + DZ[q]}`);
      todo.push([x, y - 1, z]); if (climb) todo.push([x, y + 1, z]); if (stand) for (let q = 0; q < 4; q++) { todo.push([x + DX[q], y, z + DZ[q]]); if (free(x, y + 2, z)) todo.push([x + DX[q], y + 1, z + DZ[q]]); }
    }
    assert.equal(got.size, kinds(d, /^crate$/), `${name}: you get to every crate`);
  }
  console.log(`the nearest castle from the first village: ${far.join(', ')}`);
});

test('buried treasure: a chest two blocks under the sand, below a pile of stones', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = TREASURE_DESIGNS.map(read), far: number[] = []; assert.ok(inWorld('treasure', l[0].site)); let seen = 0;
  for (const name of ['lorcraft', 'second', 'w4', 'w7']) {
    const m = new WorldMaker(seedOf(name)); m.setHouses(l); const v = m.sites.spawn(), all = m.sites.near('treasure', v.x - 1500, v.z - 1500, v.x + 1500, v.z + 1500); far.push(Math.round(Math.min(...all.map(s => Math.hypot(s.x - v.x, s.z - v.z)))));
    for (const s of all.slice(0, 8)) {
      const g = m.ground(s.x, s.z), get = (y: number): string => defOf(m.column(s.x >> 4, s.z >> 4).cells[(s.x & 15) | (s.z & 15) << 4 | (y - MIN_Y) << 8] ?? 0).name; seen++;
      assert.deepEqual([get(g - 2), get(g - 1), get(g + 2), get(g + 3)], ['chest', 'sand', 'cobblestone', 'cobblestone_slab'], `${name} ${s.x} ${s.z}`); assert.match(get(g + 1), /cobblestone$/); assert.ok(g >= SEA);
    }
  }
  console.log(`${seen} treasures, the nearest from the first village: ${far.join(', ')}`); assert.ok(seen >= 16);
});

test('egyptian tombs: whole, inside the cliff, and you can walk from the valley to the sarcophagus', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = TOMB_DESIGNS.map(read), SAND = blockId('sand'), far: number[] = [], many: number[] = [], lost: string[] = []; let seen = 0, box = 0;
  assert.ok(inTomb('egyptian-tomb-2', l[0].site) && inWorld('egyptian-tomb-2', 'tomb') && !inWorld('egyptian-tomb', 'tomb'), 'the first try stays out of the world');
  for (const name of ['lorcraft', 'second', 'w5', 'w7']) {
    const m = new WorldMaker(seedOf(name)); assert.deepEqual(m.sites.near('tombs', -3000, -3000, 3000, 3000).flatMap(s => m.tombs(s)), [], 'none without the design'); m.setHouses(l);
    const v = m.sites.spawn(), all = m.sites.near('tombs', v.x - 3000, v.z - 3000, v.x + 3000, v.z + 3000).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z)).filter(s => m.tombs(s).length); far.push(Math.round(Math.hypot(all[0].x - v.x, all[0].z - v.z)));
    const made = new Map<string, Uint16Array>(), get = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = made.get(k); if (!c) made.set(k, c = m.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
    many.push(...all.map(s => m.tombs(s).length)); for (const t of all.slice(0, 3).flatMap(s => m.tombs(s))) {
      const { d } = t, where = `${name} ${t.x} ${t.y} ${t.z} way ${t.way}`; seen++; let i = 0;
      for (let y = 0; y < d.h; y++) for (let k = 0; k < d.l; k++) for (let a = 0; a < d.w; a++, i++) {
        const [x, z] = tombPlace(t, a, k), u = t.y - t.floor + y, c = get(x, u, z), own = m.tombAt(x, u, z)!; assert.equal(own.deep, t.floor - y);
        if (d.cells[i] === SAND) { if (u < m.ground(x, z)) assert.equal(defOf(c).kind, 'cube', `a hole beside it: ${where}`); continue; }
        assert.equal(c, own.cell, where); assert.equal(defOf(c).name, defOf(d.cells[i]).name); if (/^(crate|chest|barrel)$/.test(defOf(c).name)) box++; if (k) assert.ok(m.ground(x, z) >= u + 2, `it shows: ${where}`);
      }
      // On foot: up or down one block at a time, two blocks of air, from ten blocks before the door.
      const free = (x: number, y: number, z: number): boolean => { const q = defOf(get(x, y, z)); return get(x, y, z) === 0 || ['plant', 'torch', 'log'].includes(q.kind) && q.name !== 'chain'; }, stand = (x: number, y: number, z: number): boolean => free(x, y, z) && free(x, y + 1, z) && !free(x, y - 1, z);
      const goal = [...Array(d.w * d.l).keys()].find(q => defOf(d.cells[q + (t.floor + 1) * d.w * d.l]).name === 'sarcophagus')!, [gx, gz] = tombPlace(t, goal % d.w, Math.floor(goal / d.w)), [x0, z0] = tombPlace(t, t.door, -t.court - 5), y0 = m.ground(x0, z0) + 1;
      const been = new Set<string>([`${x0},${y0},${z0}`]), todo = [[x0, y0, z0]]; let there = false; if (!stand(x0, y0, z0)) { lost.push(`nowhere to stand: ${where} ${defOf(get(x0, y0, z0)).name} on ${defOf(get(x0, y0 - 1, z0)).name}`); continue; }
      while (todo.length && !there) { const [x, y, z] = todo.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const u of [y, y + 1, y - 1]) { const X = x + a, Z = z + b, k = `${X},${u},${Z}`; if (X === gx && Z === gz) there = true; if (been.has(k) || Math.abs(X - t.x) > 45 || Math.abs(Z - t.z) > 45 || !stand(X, u, Z) || (u > y && !free(x, y + 2, z))) continue; been.add(k); todo.push([X, u, Z]); } }
      if (!there) lost.push(where);
    }
  }
  assert.deepEqual(lost, [], 'no way in'); many.sort((a, b) => a - b); assert.equal(box, seen * l[0].cells.filter(c => /^(crate|chest|barrel)$/.test(defOf(c).name)).length);
  console.log(`${seen} tombs looked at; tombs in a valley: ${many.join(' ')}; the nearest valley from the first village: ${far.join(', ')}`); assert.ok(seen >= 25 && many[many.length >> 1] >= 3);
});

test('ores: all ten, the common ones common, the rare ones deep', () => {
  const n = new Map<string, number>(), deep = new Map<string, number>(); const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(); const K = 220;
  for (let i = 0; i < K; i++) { const { cells } = m.column((v.x >> 4) + i * 37 % 211 - 105, (v.z >> 4) + i * 53 % 199 - 99); for (let k = 0; k < cells.length; k++) { const q = defOf(cells[k]).name; if (q.endsWith('_ore')) { n.set(q, (n.get(q) ?? 0) + 1); deep.set(q, (deep.get(q) ?? 0) + (k >> 8) + MIN_Y); } } }
  console.log([...n].sort((a, b) => b[1] - a[1]).map(([q, c]) => `${q} ${(c / K).toFixed(1)} per column, about y ${Math.round(deep.get(q)! / c)}`).join('\n'));
  assert.equal(n.size, 10); const c = (q: string): number => n.get(`${q}_ore`)!; assert.ok(c('coal') > c('iron') && c('iron') > c('silver') && c('gold') > c('sulphur') && c('sulphur') > c('diamond') && deep.get('diamond_ore')! / c('diamond') < -30);
});

test('no pieces of land hang in the air where caves open', () => {
  // Some were found on 25 Dec. Looks at 7 x 7 columns around cave entrances, from y 55 up: everything must hang on to something bigger.
  const N = 7, W = N * 16, LOW = 55, T = 130; let places = 0; const loose: string[] = [];
  for (const name of ['lorcraft', 'second', 'third']) {
    const m = new WorldMaker(seedOf(name));
    for (let k = 0, n = 0; k < 4000 && n < 3; k++) {
      const cx = k * 37 % 401 - 200, cz = k * 91 % 397 - 198; if (noise2(m.seed + 31, cx * 16 / 85, cz * 16 / 85) < 0.5 || m.ground(cx * 16, cz * 16) < 74) continue;
      n++; places++; const w = new Uint8Array(W * W * T);
      for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const { cells } = m.column(cx - 3 + a, cz - 3 + b); for (let i = (LOW - MIN_Y) << 8; i < cells.length && (i >> 8) + MIN_Y < LOW + T; i++) if (/^(grass|dirt|stone|granite|limestone|basalt|gravel|sand|sandstone|snow|clay|fossil|quartz|amethyst|.*_ore)$/.test(NAMES[cells[i] & 1023])) w[a * 16 + (i & 15) + (b * 16 + (i >> 4 & 15)) * W + ((i >> 8) + MIN_Y - LOW) * W * W] = 1; }
      for (let i = 0; i < w.length; i++) if (w[i] === 1) {
        const p = [i]; w[i] = 2; let edge = false;
        for (let q = 0; q < p.length; q++) { const j = p[q], x = j % W, z = Math.floor(j / W) % W, y = Math.floor(j / W / W); if (!x || !z || !y || x === W - 1 || z === W - 1) edge = true; for (const [d, ok] of [[1, x < W - 1], [-1, x > 0], [W, z < W - 1], [-W, z > 0], [W * W, y < T - 1], [-W * W, y > 0]] as const) if (ok && w[j + d] === 1) { w[j + d] = 2; p.push(j + d); } }
        if (!edge && p.length < 40) loose.push(`${name} ${(cx - 3) * 16 + i % W} ${Math.floor(i / W / W) + LOW} ${(cz - 3) * 16 + Math.floor(i / W) % W}: ${p.length}`);
      }
    }
  }
  assert.equal(places, 9); assert.deepEqual(loose, []);
});
const NAMES = BLOCKS.map(b => b.name);

test('players start about 200 blocks from the first village, together, on open ground, in green country with trees, in 12 worlds', () => {
  const far: number[] = [], woods: number[] = [];
  for (let k = 0; k < 12; k++) {
    const m = new WorldMaker(seedOf(k ? `w${k}` : 'lorcraft')), v = m.sites.spawn(), all = [0, 1, 2, 3, 4].map(n => m.start(n)), [x, y, z] = all[0]; far.push(Math.round(Math.hypot(x - v.x, z - v.z)));
    assert.ok(far[k] >= 140 && far[k] <= 260, `${k}: ${far[k]}`); assert.equal(new Set(all.join(';').split(';')).size, 5); assert.deepEqual(new WorldMaker(m.seed).start(0), all[0], 'the server and the browser agree');
    const land = m.sites.mostly(v.x, v.z, 250); assert.ok(land.desert < .1 && land.woods > .2, `${k}: the village is in green country`); assert.equal(m.sites.mostly(x, z, 10).desert, 0, `${k}: nobody starts in a desert`);
    let trees = 0; for (let a = (x - 50) >> 4; a <= (x + 50) >> 4; a++) for (let c = (z - 50) >> 4; c <= (z + 50) >> 4; c++) { const { cells } = m.column(a, c); for (let i = 256; i < cells.length; i++) if (defOf(cells[i]).name.endsWith('_log') && /^(grass|dirt)$/.test(defOf(cells[i - 256]).name) && Math.hypot(a * 16 + (i & 15) - x, c * 16 + (i >> 4 & 15) - z) <= 50) trees++; }
    woods.push(trees); assert.ok(trees >= 30, `${k}: only ${trees} trees near the start`);
    for (const [a, b, c] of all) {
      const { cells } = m.column(a >> 4, c >> 4), at = (u: number): number => cells[(a & 15) | (c & 15) << 4 | (u - MIN_Y) << 8] ?? 0;
      assert.ok(Math.abs(a - x) < 3 && Math.abs(b - y) < 4 && c === z); assert.ok(b > SEA + 2); assert.equal(defOf(at(b - 1)).kind, 'cube'); for (const u of [0, 1]) assert.ok(at(b + u) === 0 || defOf(at(b + u)).kind === 'plant');
    }
  }
  console.log(`from the village: ${far.join(' ')}; trees within 50 blocks: ${woods.join(' ')}`);
});
test('the owner\'s stalls: each at its trader, on the ground, open towards the square', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), m = new WorldMaker(seedOf('stalls')); m.setHouses(TRADE_STALLS.map(read)); assert.equal(m.buildings.stall.length, 4);
  for (const t of TRADE_STALLS) assert.ok(inWorld(t, 'stall') && !inWorld(t, 'house')); let seen = 0;
  for (const s of m.sites.near('village', 0, 0, 3000, 2000).slice(0, 8)) for (const v of villagersOf(s, m.buildings).filter(q => q.trade)) {
    const X = Math.floor(v.x), Z = Math.floor(v.z), out = Z < s.z ? 1 : -1, get = (x: number, y: number, z: number): string => defOf(m.column(x >> 4, z >> 4).cells[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0).name; seen++;
    const roof = new Set<string>(); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) roof.add(get(X + a, s.y + 3, Z + b)); assert.deepEqual([...roof].sort(), { smith: ['blue_cloth', 'white_cloth'], farmer: ['green_cloth', 'white_cloth'], hunter: ['red_cloth', 'white_cloth'], builder: ['red_cloth', 'yellow_cloth'] }[v.trade!], v.trade!);
    for (const y of [1, 2]) for (const z of [Z, Z + out, Z + out * 2]) assert.equal(get(X, s.y + y, z), 'air', `the way to the ${v.trade}`); assert.notEqual(get(X, s.y, Z), 'air'); assert.match(get(X, s.y + 1, Z - out), /^(crate|barrel)$/); assert.equal(get(X, s.y + 2, Z - out), 'lantern');
  }
  assert.ok(seen > 12, `${seen}`);
});
test('one mine in three has a way in: a single hole over a ladder that goes all the way down', () => {
  let open = 0, all = 0, looked = 0, floor = 0, rough = 0;
  for (const name of ['lorcraft', 'second', 'third']) {
    const m = new WorldMaker(seedOf(name)), l = m.sites.near('mine', -1500, -1500, 1500, 1500), v = m.sites.spawn(); all += l.length; open += l.filter(s => s.r).length; assert.ok(m.sites.openMine(v.x, v.z, 1000));
    for (const s of l.filter(q => q.r).slice(0, 12)) {
      const made = new Map<string, Uint16Array>(), get = (x: number, y: number, z: number): number => { const k = `${x >> 4},${z >> 4}`; let c = made.get(k); if (!c) made.set(k, c = m.column(x >> 4, z >> 4).cells); return c[(x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8] ?? 0; };
      const g = m.ground(s.x, s.z); looked++; for (let x = s.x - 2; x <= s.x + 3; x++) for (let z = s.z - 2; z <= s.z + 3; z++) { floor++; if (defOf(get(x, g, z)).name === 'cobblestone') rough++; }
      for (let y = s.y; y <= g; y++) { assert.equal(defOf(get(s.x, y, s.z)).name, 'ladder', `${name} ${s.x} ${y} ${s.z}`); assert.equal(OPAQUE[get(s.x, y, s.z - 1)], 1, 'something behind the ladder'); }
      assert.equal(get(s.x, g + 1, s.z), 0); for (let x = s.x - 2; x <= s.x + 3; x++) for (let z = s.z - 2; z <= s.z + 3; z++) if (x !== s.x || z !== s.z) assert.equal(OPAQUE[get(x, g, z)], 1, `no other hole: ${name} ${x} ${g} ${z}`);
    }
  }
  console.log(`${all} mines, ${open} open (${Math.round(open / all * 100)} %), looked at ${looked}`); assert.ok(open / all > .2 && open / all < .36); assert.ok(rough / floor < .25, `mostly the ground that was there, not ${Math.round(rough / floor * 100)} % cobblestone`);
});
test('spare places: level, open and dry, whole rock deep down, and never on top of anything else', () => {
  const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(), R = 4000, all = (k: SiteKind) => m.sites.near(k, v.x - R, v.z - R, v.x + R, v.z + R).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
  const towns = (['village', 'ghost', 'castle', 'city', 'crater'] as const).flatMap(all), dug = all('mine');
  for (const [k, half] of [['spare_big', 18], ['spare_small', 8], ['spare_high', 7]] as const) {
    const l = all(k); assert.ok(l.length > 4, `${k} ${l.length}`);
    for (const s of l) assert.ok(towns.every(t => Math.hypot(t.x - s.x, t.z - s.z) > t.r + half * 1.5), `${k} beside something`);
    for (const s of l.slice(0, 4)) {
      let lo = 999, hi = 0, off = 0, n = 0; for (let x = s.x - half; x < s.x + half; x += 2) for (let z = s.z - half; z < s.z + half; z += 2) { const g = m.ground(x, z); lo = Math.min(lo, g); hi = Math.max(hi, g); if (g !== s.y) off++; n++; }
      assert.ok(hi - lo <= 2 && off < n / 3, `${k} at ${s.x} ${s.z}: ${lo} to ${hi}, ${off} of ${n} not level`); assert.ok(lo > SEA, k);
      const { cells } = m.column(s.x >> 4, s.z >> 4); for (let i = 0; i < 256; i++) { const x = (s.x >> 4 << 4) + (i & 15), z = (s.z >> 4 << 4) + (i >> 4); if (Math.hypot(x - s.x, z - s.z) < half) for (let y = s.y + 3; y < s.y + 14; y++) assert.ok(!defOf(cells[i | (y - MIN_Y) << 8]).name.endsWith('_log'), `a tree on ${k}`); }
    }
  }
  const deep = all('spare_deep'), vaults = all('vault'); assert.ok(deep.length > 20);
  for (const s of deep) { const b = s.box!; assert.deepEqual([b[3] - b[0], b[4] - b[1], b[5] - b[2]], [47, 19, 47]); assert.ok(vaults.every(q => Math.hypot(q.x - s.x, q.z - s.z) > 100)); }
  for (const s of deep.slice(0, 5)) { const b = s.box!; for (const [cx, cz] of [[s.x >> 4, s.z >> 4], [b[0] + 15 >> 4, b[2] + 15 >> 4]]) { const { cells } = m.column(cx, cz); for (let y = b[1]; y <= b[4]; y++) for (let i = 0; i < 256; i++) { const x = (cx << 4) + (i & 15), z = (cz << 4) + (i >> 4); if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5]) assert.ok(defOf(cells[i | (y - MIN_Y) << 8]).opaque, `a hole in the rock at ${x} ${y} ${z}`); } } }
  const sea = all('spare_sea'); assert.ok(sea.length > 4); for (const s of sea.slice(0, 5)) for (const [a, b] of [[0, 0], [11, 11], [-11, 11], [11, -11], [-11, -11]]) assert.ok(Math.abs(m.ground(s.x + a, s.z + b) - s.y) <= 4 && m.ground(s.x + a, s.z + b) < SEA - 3, 'level and under water');
  assert.ok(dug.length > 20);
});
test('a stall design named after a trade is used for that trade, "stall" for the others', () => {
  const m = new WorldMaker(seedOf('stalls')), box = (name: string, cell: string): Design => { const cells = new Uint16Array(27).fill(0); cells[13] = textToCell(cell); return { name, site: 'stall', w: 3, h: 3, l: 3, cells }; };
  const s = [...Array(9).keys()].map(k => m.sites.near('village', k * 2000, 0, k * 2000 + 2000, 2000)).flat().find(q => villagersOf(q, m.buildings).filter(v => v.trade).length === 4)!; m.setHouses([box('stall-smith', 'gold_block'), box('stall', 'silver_block')]);
  const l = villagersOf(s, m.buildings).filter(v => v.trade), found: Record<string, number> = {}; assert.deepEqual(l.map(v => v.trade).sort(), ['builder', 'farmer', 'hunter', 'smith']); assert.equal(l[0].trade, 'smith');
  for (let cx = (s.x >> 4) - 1; cx <= (s.x >> 4) + 1; cx++) for (let cz = (s.z >> 4) - 1; cz <= (s.z >> 4) + 1; cz++) for (const c of m.column(cx, cz).cells) { const n = defOf(c).name; if (n === 'gold_block' || n === 'silver_block') found[n] = (found[n] ?? 0) + 1; }
  assert.deepEqual(found, { gold_block: 1, silver_block: 3 });
});

test('the places of the vault ruins are closed on every side by vault stone, and only there', () => {
  const m = new WorldMaker(seedOf('lorcraft')), v = m.sites.spawn(), s = m.sites.closest('vault', v.x, v.z, 1500)!, b = s.box!, FIRM = blockId('vault_stone'); let n = 0, stones = 0;
  for (let cx = (b[0] - 3) >> 4; cx <= (b[3] + 3) >> 4; cx++) for (let cz = (b[2] - 3) >> 4; cz <= (b[5] + 3) >> 4; cz++) {
    const { cells } = m.column(cx, cz);
    for (let i = 0; i < 256; i++) for (let y = b[1] - 3; y <= b[4] + 3; y++) {
      const x = cx * 16 + (i & 15), z = cz * 16 + (i >> 4), out = Math.max(b[0] - x, x - b[3], b[1] - y, y - b[4], b[2] - z, z - b[5]), firm = (cells[i | (y - MIN_Y) << 8] & 1023) === FIRM;
      if (out === 1) n++; if (firm) stones++; assert.equal(firm, out === 1, `${x} ${y} ${z}`);
    }
  }
  assert.equal(n, 102 * 102 * 32 - 100 * 100 * 30); assert.equal(stones, n);
});

test('ghost towns: the houses of a village, broken: no light, no people, crates still there, a chest in the church, nothing hangs in the air', () => {
  const read = (n: string): Design => fileToDesign(JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8'))), l = ['long-house', 'square-house', 'churchwithbell', 'well', 'smith', 'farmer', 'hunter', 'builder', 'wheatfarm', 'carrotfarm', 'potatofarm'].map(read);
  const count = (d: Design, f: (name: string, kind: string) => boolean): number => d.cells.reduce((n, c) => n + (c !== AIR && f(defOf(c).name, defOf(c).kind) ? 1 : 0), 0); let fallen = 0;
  for (const what of ['house', 'church'] as const) for (const d of l.filter(q => q.site === what)) for (let k = 0; k < 40; k++) {
    const q = decay(d, 1000 + k * 77, what), solid = (n: string, kind: string): boolean => ['cube', 'log', 'stairs', 'slab'].includes(kind) && n !== 'grass'; assert.deepEqual(q, decay(d, 1000 + k * 77, what));
    assert.equal(count(q, (_, kind) => kind === 'torch'), 0); assert.equal(count(q, n => n === 'crate'), count(d, n => n === 'crate')); const left = count(q, solid) / count(d, solid); assert.ok(left > .3 && left < 1, `${d.name} ${left}`); if (left < .75) fallen++;
    if (what === 'church') { assert.equal(count(q, n => n === 'chest'), 1); assert.equal(count(q, n => n === 'bell'), 1); }
    const layer = q.w * q.l, held = new Set<number>(), todo = Array.from({ length: layer }, (_, i) => i); for (let i; (i = todo.pop()) !== undefined;) { if (held.has(i) || (q.cells[i] === AIR && i >= layer)) continue; held.add(i); const x = i % q.w, z = Math.floor(i / q.w) % q.l; todo.push(...[x ? i - 1 : i, x < q.w - 1 ? i + 1 : i, z ? i - q.w : i, z < q.l - 1 ? i + q.w : i, i + layer < q.cells.length ? i + layer : i, i >= layer ? i - layer : i]); }
    q.cells.forEach((c, i) => assert.ok(c === AIR || defOf(c).kind === 'web' || held.has(i), 'hangs in the air'));
    for (let i = 0; i < q.cells.length; i++) if (defOf(q.cells[i]).kind === 'door') { const up = defOf(q.cells[i + layer] ?? 0).kind === 'door', down = defOf(q.cells[i - layer] ?? 0).kind === 'door'; assert.ok(up || down, 'half a door'); }
  }
  assert.ok(fallen > 15, `only ${fallen} fallen`);
  let towns = 0;
  for (const name of ['lorcraft', 'second', 'third']) {
    const m = new WorldMaker(seedOf(name)); m.setHouses(l); const v = m.sites.spawn(), s = m.sites.closest('ghost', v.x, v.z, 5000); if (!s) continue; towns++;
    const seen = new Map<string, number>(); for (let cx = (s.x - 46) >> 4; cx <= (s.x + 46) >> 4; cx++) for (let cz = (s.z - 46) >> 4; cz <= (s.z + 46) >> 4; cz++) for (const c of m.column(cx, cz).cells.subarray((s.y - MIN_Y) << 8, (s.y + 14 - MIN_Y) << 8)) if (c) { const n = defOf(c).name; seen.set(n, (seen.get(n) ?? 0) + 1); }
    assert.equal(seen.get('chest'), 1, name); assert.equal(seen.get('torch'), undefined); assert.ok(seen.get('crate')! > 1 && seen.get('bell')! >= 1 && seen.get('ivy')! > 10, [...seen].join(' ')); assert.ok(m.sites.near('village', s.x - 190, s.z - 190, s.x + 190, s.z + 190).every(q => Math.hypot(q.x - s.x, q.z - s.z) >= 200));
  }
  assert.ok(towns >= 2);
});
