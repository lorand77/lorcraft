// Makes one 16 x 16 column of the world. The same seed, place and designs always give the same blocks, in any order.
import { AIR, defOf, DX, DZ, OPAQUE, withProp } from '../world/blocks.ts';
import { fitsSite, type Design } from '../world/design.ts';
import { BEACH, BIRCH, DESERT, FOREST, Land, MAX_Y, MIN_Y, MOUNTAIN, OCEAN, PEAK, PLAINS, RIVER, SEA, SNOW, spot, TAIGA } from './land.ts';
import { chanceAt, hash, mix, noise2, noise3, Rng, smooth } from './noise.ts';
import { Sites, type Site } from './sites.ts';
import { cellNamed as c, drawFossil, drawGeode, drawMeteorite, drawMine, type Pen } from './structures.ts';
import { drawTree, LEAF, LOG } from './trees.ts';
import { BIG, CITY, CITY_DESIGNS, drawCity, inCity } from './city.ts';
import { drawVillage, FARM_DESIGNS, forgetTurned, inVillages, noBuildings, TRADE_STALLS, VILLAGE_DESIGNS, type Buildings } from './village.ts';
import { drawTomb, inTomb, planTombs, TOMBS, TOMB_DESIGNS, tombCell, type Tomb } from './tombs.ts';
import { drawGhost, forgetGhosts } from './ghost.ts';
import { CASTLE_DESIGNS, drawCastle, inCastle } from './castle.ts';
import { drawShip, drawTreasure, inWreck, SHIP, SHIP_DESIGNS, TREASURE_DESIGNS } from './wreck.ts';

const STONE = c('stone'), GRANITE = c('granite'), LIMESTONE = c('limestone'), BASALT = c('basalt'), DEEP = c('deep_rock');
const GRASS = c('grass'), DIRT = c('dirt'), SAND = c('sand'), SANDSTONE = c('sandstone'), GRAVEL = c('gravel'), CLAY = c('clay'), SNOWB = c('snow'), ICE = c('ice');
const WATER = c('water'), LAVA = c('lava'), SCORCHED = c('scorched_earth'), CACTUS = c('cactus'), BUSH = c('dry_bush'), TALL = c('tall_grass'), FERN = c('fern'), BERRIES = c('berry_bush');
const FLOWERS = [c('red_flower'), c('yellow_flower'), c('blue_flower'), c('white_flower'), c('orange_flower')], FOXGLOVE = c('pink_flower'), LAVENDER = c('purple_flower');
const BROWN_CAP = c('brown_mushroom'), RED_CAP = c('red_mushroom'), REEDS = c('reeds'), LILY = c('water_lily'), IVY = [0, 1, 2, 3].map(q => withProp(c('ivy'), 'wall', q));
const VAULT_STONE = c('vault_stone'), SEAGRASS = c('seagrass'), KELP = c('kelp'), CORAL = [c('pink_coral'), c('orange_coral')], PUMPKIN = c('pumpkin');
const HIVE = [0, 1, 2, 3].map(q => withProp(withProp(c('beehive'), 'facing', q), 'honey', 1));
const MOSS = [0, 1, 2, 3, 4, 5].map(on => withProp(c('glow_moss'), 'on', on)), WORMS = withProp(c('glow_worms'), 'on', 1);
const REED_BANK = new Set([GRASS, DIRT, SAND, GRAVEL, CLAY]);
const LAVA_TOP = -54, WEB = c('cobweb');

/** Ore: veins per column, blocks per vein, lowest and highest level (most in the middle between them), only in mountains?
 *  Judge changes with `npm run ores`: how much is there, and how much do you see in caves? */
const ORES: [cell: number, veins: number, min: number, max: number, lo: number, hi: number, high?: boolean][] = [
  [c('coal_ore'), 26, 7, 14, -25, 130], [c('coal_ore'), 4, 5, 10, -64, 0], [c('iron_ore'), 21, 4, 9, -64, 95], [c('iron_ore'), 9, 5, 10, -64, -10],
  [c('copper_ore'), 23, 5, 11, -40, 100], [c('aluminium_ore'), 9, 5, 10, 5, 110], [c('silver_ore'), 6.5, 4, 8, -64, 40], [c('gold_ore'), 5.5, 3, 7, -64, 25],
  [c('nickel_ore'), 2.8, 3, 6, -64, 5], [c('diamond_ore'), 3.7, 2, 6, -72, -14], [c('emerald_ore'), 8, 1, 4, -20, 190, true],
  [c('sulphur_ore'), 3, 3, 7, -64, 20]];                                      // the last one: whatever is added after the others leaves them where they are
const IS_ROCK = new Uint8Array(1024);
for (const r of [STONE, GRANITE, LIMESTONE, BASALT, SANDSTONE]) IS_ROCK[r] = 1;

/** Places per column where moss is tried; most of them are solid rock. Judge with pictures. */
const MOSS_TRIES = 100;
/** In how many columns spiders look for a cave to spin their webs in. */
const NESTS = 0.1;
/** Below this level nobody looks for loose pieces (loose()). */
const LOOSE = 48;
/** Caves stay under this level: away from water, and under the ground unless there is an entrance (door > 0). */
const roofOf = (t: number, door: number): number => t < 64 ? t - 9 : t < 70 ? Math.min(t - 5, 51) : door > 0 ? t + 1 : t - 5;
function isCave(a: number, b: number, hall: number, depth: number, y: number, door: number): boolean {
  const w = depth < 14 ? 0.115 * (door > 0 ? Math.max(door, smooth(4, 14, depth)) : smooth(3, 14, depth)) : 0.115 + 0.02 * smooth(20, 0, y) - 0.035 * smooth(-5, -35, y);                   // widest around y 0, tighter in the deep
  return a * a + b * b < w * w || hall > 0.6 + 0.25 * smooth(14, 40, y) + 0.12 * smooth(0, -35, y);
}

/** The saved designs that structures are built from. Everything else in designs/ stays out of the world. */
export const inWorld = (name: string, site: string): boolean => inVillages(name, site) || inCity(name, site) || inWreck(name, site) || inTomb(name, site) || inCastle(name, site);
/** The names of all of them: a world without one never gets it. */
export const WORLD_DESIGNS = [...VILLAGE_DESIGNS, ...TRADE_STALLS, ...FARM_DESIGNS, ...CITY_DESIGNS, ...SHIP_DESIGNS, ...TREASURE_DESIGNS, ...TOMB_DESIGNS, ...CASTLE_DESIGNS];

export interface Column { cells: Uint16Array }
const H = MAX_Y - MIN_Y;
const all = new Uint16Array(256 * H), idx = (x: number, y: number, z: number): number => x | z << 4 | (y - MIN_Y) << 8;

export class WorldMaker {
  readonly seed: number; readonly land: Land; readonly sites: Sites;
  buildings: Buildings = noBuildings();
  private readonly o = spot();
  constructor(seed: number) { this.seed = seed; this.land = new Land(seed); this.sites = new Sites(this.land); }
  /** Saved designs for the villages (houses, churches, wells, stalls, fields), the lost cities (pyramids), wrecks, treasure, tombs and castles. */
  setHouses(d: Design[]): void {
    const fit = (site: string, n: number): Design[] => d.filter(q => q.site === site && q.w <= n && q.l <= n && q.h > 1);
    this.buildings = { house: fit('house', 9), church: d.filter(q => q.site === 'church' && q.h > 1 && fitsSite('church', q.w, q.h, q.l)), well: fit('well', 5), stall: fit('stall', 3), farm: d.filter(q => FARM_DESIGNS.includes(q.name) && q.w <= 9 && q.l <= 9 && q.h > 1), pyramid: fit('city', BIG), ship: d.filter(q => q.site === 'shipwreck' && q.h > 1 && fitsSite('shipwreck', q.w, q.h, q.l)), treasure: fit('treasure', 3), tomb: d.filter(q => q.site === 'tomb' && q.h > 1 && fitsSite('tomb', q.w, q.h, q.l)), castle: d.filter(q => q.site === 'castle' && q.h > 1 && q.w <= 30 && q.l <= 30) }; forgetTurned(); forgetGhosts(); this.valleys.clear();
  }

  /** Sites that change the ground or keep trees away, near a rectangle. */
  private shapers(x0: number, z0: number, x1: number, z1: number): Site[] {
    return (['village', 'ghost', 'castle', 'crater', 'city', 'spare_big', 'spare_small', 'spare_high'] as const).flatMap(k => this.sites.near(k, x0 - 90, z0 - 90, x1 + 90, z1 + 90));
  }
  /** The land with room made for towns and castles, and craters dug. Leaves the climate in this.o. */
  height(x: number, z: number, shapers: readonly Site[]): number {
    let h = this.land.at(x, z, this.o).h;
    for (const s of shapers) {
      const dx = x - s.x, dz = z - s.z, d = Math.sqrt(dx * dx + dz * dz);
      if (s.kind === 'crater') {
        if (d >= s.r * 2) continue;
        h = mix(h, s.y, smooth(s.r * 2, s.r, d) * 0.8);
        if (d < s.r) h -= s.r * 0.46 * (1 - (d / s.r) * (d / s.r));
        h += 2.6 * smooth(s.r * 0.55, s.r, d) * smooth(s.r * 1.5, s.r, d);
      } else if (s.kind.startsWith('spare')) { if (d < s.r + 16) h = mix(h, s.y + 0.5, smooth(s.r + 16, s.r - 3, d)); }
      else if (d < s.r + 34) h = mix(h, s.y + 0.5, smooth(s.r + 34, s.r - 8, d));
    }
    return h;
  }
  private readonly valleys = new Map<number, Tomb[]>();
  /** The tombs of a valley, in the cliffs as they are after everything else has shaped the land. */
  tombs(s: Site): Tomb[] {
    let l = this.valleys.get(s.seed); if (l) return l;
    const near = this.shapers(s.x - TOMBS, s.z - TOMBS, s.x + TOMBS, s.z + TOMBS);
    l = planTombs(s, this.buildings.tomb, (x, z) => Math.floor(this.height(x, z, near)), (x, z, far) => near.some(q => { const r = q.r + 34 + far; return (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) < r * r; }) || this.sites.openMine(x, z, far + 6) !== null, (x, z) => this.entrance(x, z) > 0.3);
    if (this.valleys.size > 200) this.valleys.clear(); this.valleys.set(s.seed, l); return l;
  }
  /** What a tomb has at this place: its own block, and how far below its floor. */
  tombAt(x: number, y: number, z: number): { cell: number; deep: number } | null {
    for (const s of this.sites.near('tombs', x - TOMBS, z - TOMBS, x + TOMBS, z + TOMBS)) for (const t of this.tombs(s)) { const c = tombCell(t, x, y, z); if (c) return c; }
    return null;
  }
  /** The highest ground block of a place (for standing on it). */
  ground(x: number, z: number): number { return Math.floor(this.height(x, z, this.shapers(x, z, x, z))); }
  private begin: [x: number, y: number, z: number][] | null = null;
  /** Where player number n starts: about 200 blocks from the first village, so that finding it is the first adventure. Everybody next to each other,
   *  on open, fairly flat, green land with trees close by, that is no cave entrance, and from where you can walk to the village without crossing a lot of water. */
  start(n: number): [x: number, y: number, z: number] {
    if (!this.begin) {
      const v = this.sites.spawn(), r = new Rng(hash(this.seed + 97, v.x, 0, v.z)); let found: [number, number, number][] | null = null;
      for (let k = 0; k < 9000 && !found; k++) {
        const wide = k < 3000 ? 15 : 60, x = v.x + r.range(-260, 260), z = v.z + r.range(-260, 260), d = Math.sqrt((x - v.x) * (x - v.x) + (z - v.z) * (z - v.z));
        if (Math.abs(d - 200) < wide) found = this.fit(x, z, v, k < 6000);
      }
      this.begin = found ?? [0, 1, -1, 2, -2].map(q => [v.x + q, this.ground(v.x + q, v.z + 10) + 1, v.z + 10]);
    }
    return this.begin[Math.abs(n) % this.begin.length];
  }
  /** Five places to stand next to each other, if this is a good spot to start. */
  private fit(x: number, z: number, v: Site, green: boolean): [number, number, number][] | null {
    const y = this.ground(x, z), b = this.land.biome(this.land.at(x, z, this.o), x, z, 0);
    if (y < SEA + 3 || y > 110 || b < PLAINS || b > DESERT || b === SNOW || this.entrance(x, z) > 0.25) return null;
    if (green) { if (b === DESERT) return null; const l = this.sites.mostly(x, z, 60); if (l.desert > 0.05 || l.woods < 0.3) return null; }
    for (const [a, d] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) if (Math.abs(this.ground(x + a, z + d) - y) > 3) return null;
    if (this.sites.openMine(x, z, 30) || this.sites.closest('village', x, z, 135) || this.sites.closest('city', x, z, 75) || this.sites.closest('castle', x, z, 60) || this.sites.closest('ghost', x, z, 80) || this.sites.closest('spare_big', x, z, 50) || this.sites.closest('spare_small', x, z, 35)) return null;
    let wet = 0; for (let k = 1; k < 40; k++) if (this.land.at(v.x + (x - v.x) * k / 40, v.z + (z - v.z) * k / 40, this.o).h < SEA + 1 && ++wet > 5) return null;
    const out: [number, number, number][] = [], made = new Map<string, Uint16Array>();
    for (const q of [0, 1, -1, 2, -2]) {
      const px = x + q, cx = px >> 4, cz = z >> 4, key = `${cx},${cz}`, g = this.ground(px, z); let cells = made.get(key); if (!cells) made.set(key, cells = this.column(cx, cz).cells);
      const at = (u: number): number => cells[(px & 15) | (z & 15) << 4 | (u - MIN_Y) << 8] ?? AIR;
      if (defOf(at(g)).kind !== 'cube') return null;
      for (let u = 1; u < 4; u++) { const c = at(g + u); if (c !== AIR && defOf(c).kind !== 'plant') return null; }
      out.push([px, g + 1, z]);
    }
    return out;
  }
  /** Places where caves break through to daylight. */
  private entrance(x: number, z: number): number { return noise2(this.seed + 31, x / 85, z / 85); }
  /** Is there a cave mouth, and how wide? None where something stands or will stand: houses hung over them in most villages (30 December). */
  private door(t: number, x: number, z: number, shapers: readonly Site[]): number {
    let d = t >= 70 ? smooth(0.36, 0.5, this.entrance(x, z)) : 0;
    if (d > 0) for (const s of shapers) if (s.kind !== 'crater') d *= smooth(s.r - 2, s.r + 8, Math.sqrt((x - s.x) * (x - s.x) + (z - s.z) * (z - s.z)));
    return d;
  }

  column(cx: number, cz: number): Column {
    const x0 = cx * 16, z0 = cz * 16, seed = this.seed, o = this.o;
    all.fill(AIR);
    const shapers = this.shapers(x0, z0, x0 + 15, z0 + 15);
    const top = new Int32Array(18 * 18), biome = new Uint8Array(256), wet = new Uint8Array(256), hill = new Uint8Array(256);
    let highest = SEA;
    for (let z = -1; z < 17; z++) for (let x = -1; x < 17; x++) {
      const t = Math.min(MAX_Y - 24, Math.floor(this.height(x0 + x, z0 + z, shapers)));
      top[(x + 1) + (z + 1) * 18] = t;
      if (x < 0 || z < 0 || x > 15 || z > 15) continue;
      const i = x | z << 4;
      if (t > highest) highest = t;
      biome[i] = this.land.biome(o, x0 + x, z0 + z, chanceAt(seed + 50, x0 + x, 0, z0 + z) * 2 - 1);
      wet[i] = o.h < SEA + 1 ? 1 : 0; hill[i] = o.mountain > 0.12 ? 1 : 0;
    }
    const T = (x: number, z: number): number => top[(x + 1) + (z + 1) * 18];

    // rock that must stay whole, for structures built later
    const keep = (['vault', 'spare_deep'] as const).flatMap(k => this.sites.near(k, x0 - 70, z0 - 70, x0 + 85, z0 + 85)).map(s => s.box!);
    const kept = (x: number, y: number, z: number): boolean => keep.some(b => x >= b[0] - 2 && x <= b[3] + 2 && y >= b[1] - 2 && y <= b[4] + 2 && z >= b[2] - 2 && z <= b[5] + 2);

    this.rock(x0, z0, highest, T, shapers, (x, y, z) => keep.length > 0 && kept(x, y, z));
    this.loose(x0, z0, shapers, (x, y, z) => keep.length > 0 && kept(x, y, z));
    this.cover(x0, z0, T, biome, wet, hill, shapers);
    this.ores(cx, cz, hill);

    const inside = (x: number, z: number): boolean => x >= x0 && x < x0 + 16 && z >= z0 && z < z0 + 16;
    const pen: Pen = {
      x0, z0,
      get: (x, y, z) => inside(x, z) && y >= MIN_Y && y < MAX_Y ? all[idx(x - x0, y, z - z0)] : AIR,
      put: (x, y, z, cell) => { if (inside(x, z) && y > MIN_Y + 3 && y < MAX_Y - 1) all[idx(x - x0, y, z - z0)] = cell; },
      rock: (x, y, z) => inside(x, z) && y > MIN_Y + 3 && y < MAX_Y && IS_ROCK[all[idx(x - x0, y, z - z0)] & 1023] === 1 && !kept(x, y, z),
      covered: (x, y, z, n) => inside(x, z) && y > MIN_Y + 3 && y < T(x - x0, z - z0) - n && !kept(x, y, z),
    };
    const near = (k: Site['kind'], r: number): Site[] => this.sites.near(k, x0 - r, z0 - r, x0 + 15 + r, z0 + 15 + r);
    for (const s of near('fossil', 24)) drawFossil(pen, s);
    for (const s of near('geode', 13)) drawGeode(pen, s);
    for (const s of near('mine', 58)) drawMine(pen, s, Math.floor(this.height(s.x, s.z, this.shapers(s.x, s.z, s.x, s.z))));
    this.moss(cx, cz, T); this.nest(cx, cz, T);
    for (const s of shapers) if (s.kind === 'crater') drawMeteorite(pen, s, Math.floor(this.height(s.x, s.z, [s])));
    for (const s of near('ship', SHIP)) drawShip(pen, s, this.buildings.ship);
    for (const s of near('treasure', 3)) drawTreasure(pen, s, this.buildings.treasure, this.ground(s.x, s.z));
    this.trees(pen, shapers);
    this.plants(x0, z0, T, biome, shapers);
    for (const s of near('tombs', TOMBS)) for (const t of this.tombs(s)) drawTomb(pen, t, (x, z) => T(x - x0, z - z0));
    for (const s of shapers) if (s.kind === 'village') drawVillage(pen, s, this.buildings); else if (s.kind === 'city') drawCity(pen, s, this.buildings.pyramid); else if (s.kind === 'castle') drawCastle(pen, s, this.buildings.castle);
      else if (s.kind === 'ghost') { const b = this.land.biome(this.land.at(s.x, s.z, o), s.x, s.z, 0); drawGhost(pen, s, this.buildings, b === DESERT ? null : b === TAIGA || b === SNOW ? 'spruce' : b === BIRCH ? 'birch' : 'oak'); }
    // A shell of vault stone around the places kept for vault ruins: nobody gets in before the ruin is there, for in survival nobody can break it.
    for (const { box: q } of this.sites.near('vault', x0 - 70, z0 - 70, x0 + 85, z0 + 85)) for (let x = Math.max(x0, q![0] - 1); x <= Math.min(x0 + 15, q![3] + 1); x++) for (let z = Math.max(z0, q![2] - 1); z <= Math.min(z0 + 15, q![5] + 1); z++) {
      const wall = x < q![0] || x > q![3] || z < q![2] || z > q![5]; for (let y = q![1] - 1; y <= q![4] + 1; y += wall ? 1 : q![4] - q![1] + 2) pen.put(x, y, z, VAULT_STONE);
    }

    let end = all.length;
    while (end > 256 && all[end - 1] === AIR) end--;
    const sections = Math.min(H >> 4, (end >> 12) + 2);                     // always one empty section on top
    return { cells: all.slice(0, sections * 4096) };
  }

  /** Stone, its other kinds, caves, lava at the bottom. */
  private rock(x0: number, z0: number, highest: number, T: (x: number, z: number) => number, shapers: readonly Site[], kept: (x: number, y: number, z: number) => boolean): void {
    const seed = this.seed, ny = ((highest - MIN_Y) >> 2) + 2, F = 4, g = new Float64Array(5 * 5 * ny * F), at = (i: number, j: number, k: number): number => (i + k * 5 + j * 25) * F;
    // The noise is worked out for every 4th block and blended in between: 40 times less work, and you can't see it.
    for (let j = 0; j < ny; j++) for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++) {
      const x = x0 + i * 4, y = MIN_Y + j * 4, z = z0 + k * 4, q = at(i, j, k);
      g[q] = noise3(seed + 40, x / 62, y / 40, z / 62); g[q + 1] = noise3(seed + 41, x / 62, y / 40, z / 62);
      g[q + 2] = y < 44 ? noise3(seed + 42, x / 88, y / 46, z / 88) : -1; g[q + 3] = noise3(seed + 43, x / 58, y / 36, z / 58);
    }
    const v = [0, 0, 0, 0];
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const t = T(x, z), i = x >> 2, k = z >> 2, fx = (x & 3) / 4, fz = (z & 3) / 4, wx = x0 + x, wz = z0 + z;
      const door = this.door(t, wx, wz, shapers), roof = roofOf(t, door);
      for (let y = MIN_Y; y <= t; y++) {
        if (y < MIN_Y + 4 && (y === MIN_Y || chanceAt(seed + 60, wx, y, wz) < 0.75 - (y - MIN_Y) * 0.2)) { all[idx(x, y, z)] = DEEP; continue; }
        const j = (y - MIN_Y) >> 2, fy = ((y - MIN_Y) & 3) / 4;
        for (let f = 0; f < F; f++) {
          const p = at(i, j, k) + f, a = mix(mix(g[p], g[p + F], fx), mix(g[p + 5 * F], g[p + 6 * F], fx), fz), u = p + 25 * F;
          v[f] = mix(a, mix(mix(g[u], g[u + F], fx), mix(g[u + 5 * F], g[u + 6 * F], fx), fz), fy);
        }
        let cell = y < -30 + v[3] * 9 ? (v[3] > 0.42 || v[3] < -0.42 ? STONE : BASALT) : v[3] > 0.46 ? GRANITE : v[3] < -0.5 ? LIMESTONE : STONE;
        if (y < roof && isCave(v[0], v[1], v[2], t - y, y, door) && !kept(wx, y, wz)) cell = y <= LAVA_TOP ? LAVA : AIR;
        all[idx(x, y, z)] = cell;
      }
    }
  }

  /** Where a cave opens to the surface it can cut a few blocks free: take away pieces that hang in the air.
   *  A piece counts as loose if it is less than 8 blocks wide, long and high. So looking 8 blocks past the edge of
   *  the column is enough, and the columns beside it decide the same. */
  private loose(x0: number, z0: number, shapers: readonly Site[], kept: (x: number, y: number, z: number) => boolean): void {
    const N = 32, seed = this.seed, xa = x0 - 8, za = z0 - 8;
    let any = false; for (let z = 0; z <= N && !any; z += 4) for (let x = 0; x <= N; x += 4) if (this.entrance(xa + x, za + z) > 0.33) { any = true; break; }
    if (!any) return;
    const top = new Int32Array(N * N); let highest = 0;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const t = Math.min(MAX_Y - 24, Math.floor(this.height(xa + x, za + z, shapers))); top[x + z * N] = t; if (t > highest) highest = t; }
    if (highest < 70) return;
    const L = 9, F = 3, tall = highest - LOOSE + 1, ny = (tall >> 2) + 2, g = new Float64Array(L * L * ny * F), v = [0, 0, 0];
    for (let j = 0; j < ny; j++) for (let k = 0; k < L; k++) for (let i = 0; i < L; i++) {
      const x = xa + i * 4, y = LOOSE + j * 4, z = za + k * 4, q = (i + k * L + j * L * L) * F;
      g[q] = noise3(seed + 40, x / 62, y / 40, z / 62); g[q + 1] = noise3(seed + 41, x / 62, y / 40, z / 62); g[q + 2] = y < 44 ? noise3(seed + 42, x / 88, y / 46, z / 88) : -1;
    }
    // 1: rock, 2: rock that was looked at already
    const m = new Uint8Array(N * N * tall), stack: number[] = [], piece: number[] = [];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const t = top[x + z * N], wx = xa + x, wz = za + z, door = this.door(t, wx, wz, shapers), roof = roofOf(t, door), i = x >> 2, k = z >> 2, fx = (x & 3) / 4, fz = (z & 3) / 4;
      for (let y = LOOSE; y <= t; y++) {
        const j = (y - LOOSE) >> 2, fy = ((y - LOOSE) & 3) / 4;
        if (y < roof) for (let f = 0; f < F; f++) {
          const p = (i + k * L + j * L * L) * F + f, u = p + L * L * F;
          v[f] = mix(mix(mix(g[p], g[p + F], fx), mix(g[p + L * F], g[p + (L + 1) * F], fx), fz), mix(mix(g[u], g[u + F], fx), mix(g[u + L * F], g[u + (L + 1) * F], fx), fz), fy);
        }
        if (!(y < roof && isCave(v[0], v[1], v[2], t - y, y, door) && !kept(wx, y, wz))) m[x + z * N + (y - LOOSE) * N * N] = 1;
      }
    }
    for (let i0 = m.length - 1; i0 >= 0; i0--) if (m[i0] === 1) {
      let x1 = N, x2 = 0, y1 = tall, y2 = 0, z1 = N, z2 = 0; piece.length = 0; stack.push(i0); m[i0] = 2;
      while (stack.length) {
        const i = stack.pop()!, x = i % N, z = (i >> 5) % N, y = i >> 10; piece.push(i);
        x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); z1 = Math.min(z1, z); z2 = Math.max(z2, z);
        const go = (j: number): void => { if (m[j] === 1) { m[j] = 2; stack.push(j); } };
        if (x > 0) go(i - 1); if (x < N - 1) go(i + 1); if (z > 0) go(i - N); if (z < N - 1) go(i + N); if (y > 0) go(i - N * N); if (y < tall - 1) go(i + N * N);
      }
      if (y1 === 0 || x2 - x1 > 7 || y2 - y1 > 7 || z2 - z1 > 7) continue;
      for (const i of piece) { const x = i % N - 8, z = (i >> 5) % N - 8; if (x >= 0 && x < 16 && z >= 0 && z < 16) all[idx(x, (i >> 10) + LOOSE, z)] = AIR; }
    }
  }

  /** Grass, sand, snow... on the rock, and water. */
  private cover(x0: number, z0: number, T: (x: number, z: number) => number, biome: Uint8Array, wet: Uint8Array, hill: Uint8Array, shapers: readonly Site[]): void {
    const seed = this.seed;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x | z << 4, t = T(x, z), b = biome[i], wx = x0 + x, wz = z0 + z, r = chanceAt(seed + 61, wx, 1, wz);
      const drop = Math.max(t - T(x - 1, z), t - T(x + 1, z), t - T(x, z - 1), t - T(x, z + 1));
      let first = GRASS, below = DIRT, n = r < 0.5 ? 3 : 4, deep = STONE, m = 0;
      if (b === OCEAN || b === RIVER) {
        const q = noise2(seed + 62, wx / 26, wz / 26) + r * 0.3;
        first = below = q > 0.62 ? CLAY : t < 46 || (b === RIVER && q > -0.1) ? GRAVEL : SAND; n = 3;
      } else if (b === BEACH) { first = below = SAND; deep = SANDSTONE; m = 3; }
      else if (b === DESERT) { first = below = SAND; n = drop > 2 ? 0 : 3; deep = SANDSTONE; m = 14; }
      else if (b === PEAK) { first = below = drop > 3 ? STONE : SNOWB; n = 2; }
      else if (b === MOUNTAIN) {
        const q = noise2(seed + 63, wx / 34, wz / 34) + r * 0.5 - drop * 0.3;
        first = q > 0.3 ? GRASS : q < -0.75 ? GRAVEL : STONE; below = first === GRASS ? DIRT : first; n = 2;
      } else {
        if (b === SNOW) first = SNOWB;
        if (hill[i] && drop > 2) { first = below = STONE; n = 0; }           // steep: bare rock
      }
      for (const s of shapers) if (s.kind === 'crater') {
        const d = Math.sqrt((wx - s.x) * (wx - s.x) + (wz - s.z) * (wz - s.z)) / s.r;
        if (d < 1.25 && r > smooth(0.75, 1.25, d)) { first = SCORCHED; below = r < 0.4 ? SCORCHED : STONE; n = 2; }
      }
      const put = (y: number, cell: number): void => { const k = idx(x, y, z); if (all[k] !== AIR && all[k] !== LAVA) all[k] = cell; };
      put(t, first);
      for (let y = t - 1; y >= t - n; y--) put(y, below);
      for (let y = t - n - 1; y >= t - n - m; y--) put(y, deep);
      if (wet[i]) for (let y = t + 1; y <= SEA; y++) all[idx(x, y, z)] = WATER;
      if (wet[i] && t < SEA && this.land.at(wx, wz, this.o).temp < -0.5 + r * 0.05) all[idx(x, SEA, z)] = ICE;
    }
  }

  private readonly vein = [new Int32Array(16), new Int32Array(16), new Int32Array(16)];
  private ores(cx: number, cz: number, hill: Uint8Array): void {
    const [vx, vy, vz] = this.vein, high = hill[136] === 1 || hill[0] === 1 || hill[255] === 1;
    for (let ax = cx - 1; ax <= cx + 1; ax++) for (let az = cz - 1; az <= cz + 1; az++) {
      const r = new Rng(hash(this.seed + 70, ax, 0, az));
      for (const [cell, veins, min, max, lo, hi, mountains] of ORES) for (let n = Math.floor(veins) + (r.chance(veins % 1) ? 1 : 0); n > 0; n--) {
        // A vein is a lump: every new block sits against one that is already there.
        vx[0] = ax * 16 + r.int(16) - cx * 16; vy[0] = lo + Math.floor((r.next() + r.next()) / 2 * (hi - lo)); vz[0] = az * 16 + r.int(16) - cz * 16;
        const size = r.range(min, max); let count = 1;
        for (let k = 1, tries = 0; k < size && tries < 60; tries++) {
          const f = r.int(k), d = r.int(6), x = vx[f] + (d === 0 ? 1 : d === 1 ? -1 : 0), y = vy[f] + (d === 2 ? 1 : d === 3 ? -1 : 0), z = vz[f] + (d === 4 ? 1 : d === 5 ? -1 : 0);
          let there = false; for (let q = 0; q < k; q++) if (vx[q] === x && vy[q] === y && vz[q] === z) there = true;
          if (!there) { vx[k] = x; vy[k] = y; vz[k++] = z; count = k; }
        }
        if (mountains && !high) continue;
        for (let k = 0; k < count; k++) { const x = vx[k], y = vy[k], z = vz[k]; if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > MIN_Y && y < MAX_Y && IS_ROCK[all[idx(x, y, z)] & 1023]) all[idx(x, y, z)] = cell; }
      }
    }
  }

  /** Light in caves and mines: patches of golden moss on floors and walls, and glow-worms on the ceilings. */
  private moss(cx: number, cz: number, T: (x: number, z: number) => number): void {
    const r = new Rng(hash(this.seed + 95, cx, 0, cz));
    for (let n = 0; n < MOSS_TRIES; n++) {
      const x = r.int(16), z = r.int(16), worms = n % 2 === 0, wide = worms ? 2 + r.next() * 2.2 : 1.6 + r.next() * 1.6; let y = MIN_Y + 8 + r.int(118);
      if (y > T(x, z) - 7 || all[idx(x, y, z)] !== AIR) continue;
      if (worms) { const y0 = y; while (y < y0 + 16 && all[idx(x, y + 1, z)] === AIR) y++; if (y > T(x, z) - 7 || !IS_ROCK[all[idx(x, y + 1, z)] & 1023]) continue; }       // up to the ceiling
      const s = hash(this.seed + 96, cx * 16 + x, y, cz * 16 + z), tall = worms ? 2 : wide;
      for (let b = Math.floor(y - tall); b <= y + tall; b++) for (let d = Math.max(0, Math.floor(z - wide)); d <= Math.min(15, z + wide); d++) for (let a = Math.max(0, Math.floor(x - wide)); a <= Math.min(15, x + wide); a++) {
        const far = (a - x) * (a - x) + (d - z) * (d - z) + (worms ? 0 : (b - y) * (b - y)); if (far > wide * wide || all[idx(a, b, d)] !== AIR || b > T(a, d) - 7 || b < MIN_Y + 5) continue;
        const luck = chanceAt(s, a, b, d); if (luck > (worms ? 0.7 : 0.62)) continue;
        if (worms) { if (IS_ROCK[all[idx(a, b + 1, d)] & 1023]) all[idx(a, b, d)] = WORMS; continue; }
        const rock = [all[idx(a, b - 1, d)], AIR, d > 0 ? all[idx(a, b, d - 1)] : AIR, a < 15 ? all[idx(a + 1, b, d)] : AIR, d < 15 ? all[idx(a, b, d + 1)] : AIR, a > 0 ? all[idx(a - 1, b, d)] : AIR];
        const first = Math.floor(luck * 100) % 6; for (let q = 0; q < 6; q++) { const on = (first + q) % 6; if (OPAQUE[rock[on]]) { all[idx(a, b, d)] = MOSS[on]; break; } }
      }
    }
  }

  /** May there be a spiders' nest in this column? Only if it has a cave or a mine; where the cobwebs are, there it is (server/animals.ts). */
  nestIn(cx: number, cz: number): boolean { return chanceAt(this.seed + 117, cx, 0, cz) < NESTS; }
  /** A nest: cobwebs along the floor, the walls and above all in the corners of a cave, with a way through. */
  private nest(cx: number, cz: number, T: (x: number, z: number) => number): void {
    if (!this.nestIn(cx, cz)) return; const r = new Rng(hash(this.seed + 118, cx, 0, cz)), webs: number[] = [];
    for (let n = 0; n < 300; n++) {
      const x = 4 + r.int(8), z = 4 + r.int(8), y = MIN_Y + 14 + r.int(110); if (y > T(x, z) - 10 || all[idx(x, y, z)] !== AIR || all[idx(x, y + 1, z)] !== AIR || !IS_ROCK[all[idx(x, y - 1, z)] & 1023]) continue;
      webs.length = 0; const s = hash(this.seed + 119, cx * 16 + x, y, cz * 16 + z);
      for (let b = y - 1; b <= y + 3; b++) for (let d = z - 4; d <= z + 4; d++) for (let a = x - 4; a <= x + 4; a++) {
        if (a < 0 || d < 0 || a > 15 || d > 15 || (a - x) * (a - x) + (d - z) * (d - z) > 17 || b > T(a, d) - 8 || all[idx(a, b, d)] !== AIR) continue;
        const walls = (a > 0 ? OPAQUE[all[idx(a - 1, b, d)]] : 0) + (a < 15 ? OPAQUE[all[idx(a + 1, b, d)]] : 0) + (d > 0 ? OPAQUE[all[idx(a, b, d - 1)]] : 0) + (d < 15 ? OPAQUE[all[idx(a, b, d + 1)]] : 0), on = OPAQUE[all[idx(a, b - 1, d)]] + OPAQUE[all[idx(a, b + 1, d)]];
        if (walls && chanceAt(s, a, b, d) < (walls + on > 1 ? 0.5 : 0.14)) webs.push(idx(a, b, d));
      }
      if (webs.length < 5) continue;
      for (const i of webs) all[i] = WEB; return;
    }
  }

  /** Near a town, castle or crater nothing grows wild. A village with a church reaches further north. */
  private built(x: number, z: number, shapers: readonly Site[], extra: number): boolean {
    return shapers.some(s => { const dx = x - s.x, dz = z - s.z, r = (s.kind === 'city' ? CITY : s.kind !== 'village' ? s.r : dz < 0 && this.buildings.church.length ? 41 : 34) + extra; return dx * dx + dz * dz < r * r; });
  }

  /** At most one tree per 5 x 5 square; every column draws the parts of all trees that reach into it. */
  private trees(p: Pen, shapers: readonly Site[]): void {
    const G = 5, R = 6, seed = this.seed;
    for (let gz = Math.floor((p.z0 - R) / G); gz <= Math.floor((p.z0 + 15 + R) / G); gz++) for (let gx = Math.floor((p.x0 - R) / G); gx <= Math.floor((p.x0 + 15 + R) / G); gx++) {
      const s = hash(seed + 80, gx, 0, gz), r = new Rng(s), luck = r.next();
      if (luck > 0.8) continue;
      const x = gx * G + r.int(G), z = gz * G + r.int(G);
      if (x < p.x0 - R || x > p.x0 + 15 + R || z < p.z0 - R || z > p.z0 + 15 + R) continue;
      const t = Math.floor(this.height(x, z, shapers)), o = this.o, b = this.land.biome(o, x, z, chanceAt(seed + 50, x, 0, z) * 2 - 1);
      const dense = b === FOREST ? 0.62 : b === BIRCH ? 0.6 : b === TAIGA ? 0.66 : b === PLAINS ? 0.022 : b === SNOW ? 0.07 : b === MOUNTAIN && t < 118 ? 0.12 : 0;
      if (luck >= dense || t < SEA + 1 || o.h < SEA + 1 || this.built(x, z, shapers, 5) || (t >= 70 && this.entrance(x, z) > 0.33)) continue;
      if (this.sites.near('mine', x - 8, z - 8, x + 8, z + 8).some(m => m.r)) continue;
      if (o.mountain > 0.12 && Math.abs(this.height(x + 1, z, shapers) - this.height(x - 1, z, shapers)) + Math.abs(this.height(x, z + 1, shapers) - this.height(x, z - 1, shapers)) > 4.4) continue;
      const maple = (b === FOREST || b === PLAINS || b === BIRCH) && noise2(seed + 97, x / 75, z / 75) > 0.36 && chanceAt(seed + 98, x, 0, z) < 0.85;      // groves in autumn colours
      const kind = maple ? 'maple' : b === BIRCH ? (r.chance(0.12) ? 'oak' : 'birch') : b === TAIGA || b === SNOW || b === MOUNTAIN ? 'spruce' : r.chance(b === FOREST ? 0.16 : 0.08) ? 'birch' : 'oak';
      const green = LEAF[kind], log = LOG[kind];
      const tall = drawTree(kind, b === PLAINS ? 0.45 : 0.14, r, s, x, t, z, (a, y, d) => { const w = p.get(a, y, d); if (w === AIR || defOf(w).kind === 'plant') p.put(a, y, d, green); }, (a, y, d) => p.put(a, y, d, log));
      if (kind === 'oak' && chanceAt(seed + 99, x, 0, z) < 0.2) for (let q = 0; q < 4; q++) {                             // ivy on some old trunks
        const up = Math.floor(chanceAt(seed + 99, x, 1 + q, z) * (tall + 1)); for (let y = 1; y <= up; y++) if (p.get(x + DX[q], t + y, z + DZ[q]) === AIR) p.put(x + DX[q], t + y, z + DZ[q], IVY[(q + 2) & 3]);
      }
      if ((kind === 'oak' || kind === 'birch') && chanceAt(seed + 111, x, 0, z) < 0.05) {                                       // a beehive, where the crown begins; only the column it is in knows where that is
        const q = Math.floor(chanceAt(seed + 112, x, 0, z) * 4), a = x + DX[q], d = z + DZ[q]; for (let y = t + tall; y > t + 1; y--) if (p.get(a, y, d) === AIR && p.get(a, y + 1, d) === green) { p.put(a, y, d, HIVE[q]); break; }
      }
      if (p.get(x, t, z) === GRASS) p.put(x, t, z, DIRT);
    }
  }

  /** Is there open water, not ice, right beside this place on the bank? */
  private shore(x: number, z: number, x0: number, z0: number, T: (x: number, z: number) => number): boolean {
    for (let q = 0; q < 4; q++) { const a = x + DX[q], d = z + DZ[q]; if (T(a, d) < SEA && this.land.at(x0 + a, z0 + d, this.o).h < SEA + 1 && this.o.temp > -0.44) return true; }
    return false;
  }
  /** What grows in the sea and in rivers: seagrass, forests of kelp where it is cool and deep, and reefs in warm water: lumps of limestone with corals on them. */
  private weeds(x: number, z: number, t: number, wx: number, wz: number, sea: boolean, luck: number, ships: boolean): void {
    const seed = this.seed, deep = SEA - t, put = (y: number, cell: number): void => { all[idx(x, y, z)] = cell; }, r = chanceAt(seed + 113, wx, 0, wz); if (deep < 2 || ships || all[idx(x, t + 1, z)] !== WATER || !REED_BANK.has(all[idx(x, t, z)])) return;
    if (sea) {
      const warm = this.land.at(wx, wz, this.o).temp, reef = noise2(seed + 108, wx / 34, wz / 34);
      if (warm > 0.02 && deep > 3 && deep < 24 && reef > 0.18) {
        const high = Math.min(deep - 3, Math.floor((reef - 0.18) * 9 * (0.35 + noise2(seed + 114, wx / 5, wz / 5)) + r * 0.6)); let y = t; for (let k = 0; k < high; k++) put(++y, LIMESTONE);
        if (luck < (high > 0 ? 0.55 : 0.2)) put(y + 1, CORAL[noise2(seed + 115, wx / 9, wz / 9) + (r - 0.5) * 0.5 > 0 ? 0 : 1]); else if (luck > 0.88) put(y + 1, SEAGRASS);
        return;
      }
      if (warm < 0.3 && deep > 5 && luck < 0.34 && noise2(seed + 107, wx / 26, wz / 26) > 0.22) { const high = 2 + Math.floor(r * Math.min(15, deep - 3)); for (let k = 1; k <= high; k++) put(t + k, KELP); return; }
    }
    if (deep < 22 && r < 0.34 && noise2(seed + 109, wx / 17, wz / 17) > (sea ? 0 : 0.15)) put(t + 1, SEAGRASS);
  }
  private plants(x0: number, z0: number, T: (x: number, z: number) => number, biome: Uint8Array, shapers: readonly Site[]): void {
    const seed = this.seed, ships = this.sites.near('ship', x0 - SHIP, z0 - SHIP, x0 + 15 + SHIP, z0 + 15 + SHIP).length > 0;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const t = T(x, z), wx = x0 + x, wz = z0 + z, on = all[idx(x, t, z)], b = biome[x | z << 4], r = chanceAt(seed + 90, wx, 0, wz);
      if (t + 4 >= MAX_Y) continue;
      const luck = chanceAt(seed + 100, wx, 0, wz);
      if (t < SEA && (b === OCEAN || b === RIVER)) this.weeds(x, z, t, wx, wz, b === OCEAN, luck, ships);
      if (t < SEA && b === RIVER && all[idx(x, SEA, z)] === WATER) {                      // lilies on rivers and ponds, never at sea
        if (all[idx(x, SEA + 1, z)] === AIR && luck < 0.16 && noise2(seed + 101, wx / 15, wz / 15) > 0.3) all[idx(x, SEA + 1, z)] = LILY;
        continue;
      }
      if (all[idx(x, t + 1, z)] !== AIR) continue;
      if (t === SEA && REED_BANK.has(on) && luck < 0.55 && noise2(seed + 102, wx / 17, wz / 17) > 0.05 && this.shore(x, z, x0, z0, T)) {
        const high = 1 + Math.floor(chanceAt(seed + 103, wx, 0, wz) * 2.7); for (let y = 1; y <= high; y++) if (all[idx(x, t + y, z)] === AIR) all[idx(x, t + y, z)] = REEDS; else break;
        continue;
      }
      let cell = AIR;
      if (on === GRASS) {
        const lush = noise2(seed + 91, wx / 30, wz / 30), bloom = noise2(seed + 92, wx / 21, wz / 21);
        if (bloom > 0.5 && r < 0.14) cell = FLOWERS[Math.floor((noise2(seed + 93, wx / 55, wz / 55) + 1) * 5 + r * 11) % FLOWERS.length];
        else if ((b === PLAINS || b === MOUNTAIN) && luck < 0.42 && noise2(seed + 104, wx / 26, wz / 26) > 0.66) cell = LAVENDER;            // whole fields of it
        else if ((b === FOREST || b === BIRCH) && luck < 0.12 && noise2(seed + 105, wx / 14, wz / 14) > 0.56) cell = FOXGLOVE;
        else if ((b === FOREST || b === BIRCH || b === TAIGA) && luck > 0.93 && noise2(seed + 106, wx / 10, wz / 10) > 0.5) cell = luck > 0.978 ? RED_CAP : BROWN_CAP;
        else if (r > 0.9 && r < 0.965 && (b === PLAINS || b === FOREST || b === BIRCH) && noise2(seed + 110, wx / 16, wz / 16) > 0.55 && noise2(seed + 116, wx / 120, wz / 120) > 0.72 && !this.built(wx, wz, shapers, 0)) cell = PUMPKIN;      // a few together
        else if (r > (b === PLAINS ? 0.9993 : b === SNOW ? 1 : 0.996)) cell = BERRIES;
        else if (r < (b === PLAINS ? 0.16 : 0.09) * (1 + lush)) cell = b === TAIGA && r < 0.05 ? FERN : TALL;
      } else if (on === SAND && b === DESERT && !this.built(wx, wz, shapers, 0)) {
        if (r < 0.006) cell = BUSH;
        else if (r > 0.9965) { for (let y = 1; y <= 1 + Math.floor(chanceAt(seed + 94, wx, 0, wz) * 3); y++) all[idx(x, t + y, z)] = CACTUS; }
      }
      if (cell !== AIR) all[idx(x, t + 1, z)] = cell;
    }
  }
}
