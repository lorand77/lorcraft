// Where every structure goes, also the ones that are built later (the plan's "Reserved sites"). A site follows from the
// seed alone, so nothing has to be stored: a structure finished after the break finds its place waiting in every world.
// Each kind has its own invisible grid with at most one site per square. ONCE THE REAL WORLD EXISTS, DON'T CHANGE A RULE.
import { BEACH, BIRCH, DESERT, FOREST, MOUNTAIN, OCEAN, PEAK, PLAINS, RIVER, SEA, SNOW, spot, TAIGA, type Land } from './land.ts';
import { hash, Rng } from './noise.ts';

export type SiteKind = 'village' | 'ghost' | 'castle' | 'city' | 'vault' | 'tombs' | 'crater' | 'ship' | 'treasure' | 'mine' | 'geode' | 'fossil' | 'spare_big' | 'spare_small' | 'spare_high' | 'spare_deep' | 'spare_sea';
export interface Site {
  kind: SiteKind; x: number; y: number; z: number; seed: number;
  /** Size of a round thing: crater, geode, flattened ground. */
  r: number;
  /** Untouched rock kept free for it, both ends included. */
  box?: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
  /** Tomb doors in the cliffs: which way you walk in. */
  doors?: { x: number; y: number; z: number; facing: number }[];
}
interface Rule { grid: number; tries: number; label: string; built: boolean }
export const RULES: Record<SiteKind, Rule> = {
  village: { grid: 400, tries: 14, label: 'Village', built: true },
  mine: { grid: 175, tries: 2, label: 'Abandoned mine', built: true },
  crater: { grid: 640, tries: 5, label: 'Meteorite crater', built: true },
  geode: { grid: 150, tries: 1, label: 'Geode', built: true },
  fossil: { grid: 100, tries: 1, label: 'Fossil', built: true },
  vault: { grid: 600, tries: 4, label: 'Vault ruin (reserved)', built: false },
  tombs: { grid: 620, tries: 8, label: 'Tomb valley (reserved)', built: false },
  ship: { grid: 400, tries: 14, label: 'Shipwreck', built: true },
  treasure: { grid: 300, tries: 10, label: 'Buried treasure', built: true },
  ghost: { grid: 1100, tries: 24, label: 'Ghost town (reserved)', built: false },
  castle: { grid: 3300, tries: 24, label: 'Castle (reserved)', built: false },
  city: { grid: 2200, tries: 300, label: 'Lost city', built: true },
  // Room for ideas nobody has had yet (the owner, 2026-12-29). A new kind goes into one of these. Only add rules at the end: a rule's number is in its dice.
  spare_big: { grid: 800, tries: 24, label: 'Spare place, 36 x 36 (reserved)', built: false },
  spare_small: { grid: 480, tries: 16, label: 'Spare place, 16 x 16 (reserved)', built: false },
  spare_high: { grid: 600, tries: 60, label: 'Spare place on a mountain, 16 x 16 (reserved)', built: false },
  spare_deep: { grid: 560, tries: 6, label: 'Spare place in the rock, 48 x 20 x 48 (reserved)', built: false },
  spare_sea: { grid: 600, tries: 14, label: 'Spare place on the sea floor, 24 x 24 (reserved)', built: false },
};
const KINDS = Object.keys(RULES) as SiteKind[];
/** What later places keep away from. */
const TOWNS: SiteKind[] = ['village', 'ghost', 'castle', 'crater', 'city'];
const RING = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export class Sites {
  readonly land: Land;
  private readonly known = new Map<string, Site | null>();
  private readonly o = spot();
  constructor(land: Land) { this.land = land; }

  private h(x: number, z: number): number { return this.land.at(x, z, this.o).h; }
  private biome(x: number, z: number): number { return this.land.biome(this.land.at(x, z, this.o), x, z, 0); }
  /** Lowest, highest and average ground on rings around a place. */
  private around(x: number, z: number, radii: number[]): { lo: number; hi: number; mid: number } {
    let lo = this.h(x, z), hi = lo, sum = lo, n = 1;
    for (const r of radii) for (const [a, b] of RING) { const h = this.h(Math.round(x + a * r), Math.round(z + b * r)); lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; n++; }
    return { lo, hi, mid: sum / n };
  }
  /** Is a site of these kinds within `far` blocks? */
  private taken(kinds: SiteKind[], x: number, z: number, far: number): boolean {
    return kinds.some(k => this.near(k, x - far, z - far, x + far, z + far).some(s => (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) < far * far));
  }

  private find(kind: SiteKind, x: number, z: number, seed: number): Site | null {
    const r = new Rng(seed), site = (y: number, size: number, more: Partial<Site> = {}): Site => ({ kind, x, y, z, seed, r: size, ...more });
    switch (kind) {
      case 'village': case 'ghost': {
        const a = this.around(x, z, [24, 46]);
        if (a.lo < 65 || a.hi > 104 || a.hi - a.lo > 17) return null;
        const b = this.biome(x, z);
        if (b < PLAINS || b > DESERT) return null;
        if (kind === 'ghost' && this.taken(['village'], x, z, 200)) return null;
        return site(Math.round(a.mid), 44);
      }
      case 'castle': {
        const a = this.around(x, z, [14, 28]);
        if (a.lo < 72 || a.hi > 135 || a.hi - a.lo > 26 || this.taken(['village', 'ghost'], x, z, 130)) return null;
        return site(Math.round(a.mid), 29);
      }
      case 'crater': {
        const size = r.range(13, 21), a = this.around(x, z, [size, size * 1.6]);
        if (a.lo < 73 || a.hi > 128 || a.hi - a.lo > 24 || this.taken(['village', 'ghost', 'castle'], x, z, 120)) return null;
        return site(Math.round(a.mid), size);
      }
      case 'city': {                                                         // on the surface (the owner, 2026-12-28), in green country
        const a = this.around(x, z, [18, 36, 54, 70]), b = this.biome(x, z);
        if (a.lo < 65 || a.hi > 104 || a.hi - a.lo > 23 || b < PLAINS || b > TAIGA) return null;
        if (this.taken(['village', 'ghost', 'castle', 'crater'], x, z, 180) || this.openMine(x, z, 75)) return null;
        return site(Math.round(a.mid), 56);
      }
      case 'vault': {
        const a = this.around(x, z, [30, 50, 66]);
        if (a.lo < 64) return null;
        const top = Math.floor(a.lo) - r.range(20, 24);                    // 20 or more blocks of rock above it
        return site(top - 29, 50, { box: [x - 50, top - 29, z - 50, x + 49, top, z + 49] });
      }
      case 'tombs': {
        if (this.biome(x, z) !== DESERT) return null;
        const doors: NonNullable<Site['doors']> = [];
        for (let k = 0; k < 260 && doors.length < 6; k++) {
          const px = x + r.range(-75, 75), pz = z + r.range(-75, 75), way = r.int(4), [dx, dz] = WAYS[way];
          const y = Math.floor(this.h(px, pz));
          if (y < 65 || this.h(px - dx * 6, pz - dz * 6) > y + 3 || doors.some(d => Math.abs(d.x - px) < 20 && Math.abs(d.z - pz) < 20)) continue;
          if ([5, 14, 24].every(q => this.h(px + dx * q, pz + dz * q) > y + 10.5) && this.h(px + dx * 12 + dz * 7, pz + dz * 12 + dx * 7) > y + 10.5 && this.h(px + dx * 12 - dz * 7, pz + dz * 12 - dx * 7) > y + 10.5)
            doors.push({ x: px, y, z: pz, facing: way });
        }
        return doors.length >= 3 ? site(doors[0].y, 80, { doors }) : null;
      }
      case 'ship': {                                                         // on a fairly flat piece of the sea floor, not so deep that nobody gets there with one breath
        const h = this.h(x, z); if (h < 42 || h > 57 || this.o.land >= 0 || this.biome(x, z) !== OCEAN) return null;
        const a = this.around(x, z, [6, 13]); return a.hi - a.lo < 4.5 && a.hi < 59 && !this.taken(['village', 'ghost', 'castle'], x, z, 110) ? site(Math.floor(a.mid), 15) : null;
      }
      case 'treasure': return this.biome(x, z) === BEACH && !this.taken(['village', 'ghost'], x, z, 60) ? site(Math.floor(this.h(x, z)), 2) : null;
      case 'mine': {
        const h = this.h(x, z);
        if (h < 67 || h > 130 || this.o.river < 0.065 || this.biome(x, z) === RIVER) return null;
        const y = r.range(10, 36), open = r.chance(1 / 3) && !this.taken(['village', 'ghost', 'castle', 'crater'], x, z, 75);     // r: 1 = has a shaft up to daylight
        return site(y, open ? 1 : 0);
      }
      case 'geode': { const big = r.chance(1 / 7), size = big ? r.range(9, 12) : r.range(5, 7), y = r.range(-46, 26); return this.h(x, z) > y + size + 9 ? site(y, size) : null; }
      case 'spare_big': {
        const a = this.around(x, z, [18, 32]), b = this.biome(x, z);
        if (a.lo < 65 || a.hi > 110 || a.hi - a.lo > 12 || b < PLAINS || b > DESERT || this.taken(TOWNS, x, z, 160) || this.taken(['tombs'], x, z, 130) || this.openMine(x, z, 60)) return null;
        return site(Math.round(a.mid), 27);
      }
      case 'spare_small': {
        const a = this.around(x, z, [8, 16]), b = this.biome(x, z);
        if (a.lo < 65 || a.hi > 118 || a.hi - a.lo > 7 || b < PLAINS || b > DESERT || this.taken([...TOWNS, 'spare_big'], x, z, 110) || this.taken(['tombs'], x, z, 110) || this.openMine(x, z, 45)) return null;
        return site(Math.round(a.mid), 13);
      }
      case 'spare_high': {                                                   // higher than what is around it, so that you see it from far away
        const a = this.around(x, z, [7, 13]); if (a.lo < 100 || a.hi > 200 || a.hi - a.lo > 16 || !isHigh(this.biome(x, z))) return null;
        const far = this.around(x, z, [60]); return a.mid > far.mid + 6 && !this.taken(TOWNS, x, z, 110) && !this.openMine(x, z, 45) ? site(Math.round(a.mid), 13) : null;
      }
      case 'spare_deep': {
        const a = this.around(x, z, [20, 36]); if (a.lo < 64 || this.taken(['vault'], x, z, 130) || this.taken(['mine'], x, z, 80)) return null;
        const top = Math.floor(a.lo) - r.range(16, 40); return site(top - 19, 24, { box: [x - 24, top - 19, z - 24, x + 23, top, z + 23] });
      }
      case 'spare_sea': {
        const h = this.h(x, z); if (h < 38 || h > 56 || this.o.land >= 0 || this.biome(x, z) !== OCEAN) return null;
        const a = this.around(x, z, [8, 17]); return a.hi - a.lo < 6 && a.hi < 59 && !this.taken(TOWNS, x, z, 110) && !this.taken(['ship'], x, z, 70) ? site(Math.floor(a.mid), 17) : null;
      }
      case 'fossil': { const h = this.h(x, z), y = Math.floor(h) - r.range(9, 34); return h > 50 ? site(y, r.range(2, 4)) : null; }
    }
  }
  /** The site in one square of a kind's grid, if there is one. */
  private inSquare(kind: SiteKind, gx: number, gz: number): Site | null {
    const key = `${kind}${gx},${gz}`;
    let s = this.known.get(key);
    if (s === undefined) {
      const { grid, tries } = RULES[kind], base = hash(this.land.seed + KINDS.indexOf(kind) * 7919 + 99, gx, gz);
      s = null;
      for (let t = 0; t < tries && !s; t++) {
        const seed = hash(base, t), r = new Rng(seed);
        s = this.find(kind, Math.floor((gx + 0.12 + 0.76 * r.next()) * grid), Math.floor((gz + 0.12 + 0.76 * r.next()) * grid), hash(seed, 5));
      }
      if (this.known.size > 20000) this.known.clear();
      this.known.set(key, s);
    }
    return s;
  }
  /** All sites of a kind whose middle lies in a rectangle. */
  near(kind: SiteKind, x0: number, z0: number, x1: number, z1: number): Site[] {
    const g = RULES[kind].grid, out: Site[] = [];
    for (let gx = Math.floor(x0 / g); gx <= Math.floor(x1 / g); gx++) for (let gz = Math.floor(z0 / g); gz <= Math.floor(z1 / g); gz++) {
      const s = this.inSquare(kind, gx, gz);
      if (s && s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1) out.push(s);
    }
    return out;
  }
  closest(kind: SiteKind, x: number, z: number, far: number): Site | null {
    let best: Site | null = null, d = far * far;
    for (const s of this.near(kind, x - far, z - far, x + far, z + far)) { const q = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z); if (q < d) { d = q; best = s; } }
    return best;
  }
  /** The nearest mine you can walk into from the surface. */
  openMine(x: number, z: number, far: number): Site | null {
    const d = (s: Site): number => (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
    return this.near('mine', x - far, z - far, x + far, z + far).filter(s => s.r && d(s) < far * far).sort((a, b) => d(a) - d(b))[0] ?? null;
  }
  /** How much of the land around a place is desert, and how much is woods (0 to 1). */
  mostly(x: number, z: number, far: number): { desert: number; woods: number } {
    let n = 0, desert = 0, woods = 0; const step = far / 10;
    for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) if (a * a + b * b <= 100) { n++; const q = this.biome(Math.floor(x + a * step), Math.floor(z + b * step)); if (q === DESERT) desert++; else if (q === FOREST || q === BIRCH || q === TAIGA) woods++; }
    return { desert: desert / n, woods: woods / n };
  }
  /** The first village: the one nearest to the middle that has an open mine, a crater and a vault within 1 km, in green country with woods (the owner,
   *  2026-12-29: without trees there are no tools). Players start some way off: WorldMaker.start. */
  spawn(): Site { return this.first ??= this.findFirst(true) ?? this.findFirst(false)!; }
  private first: Site | null = null;
  private isGreen(x: number, z: number): boolean { if (this.biome(x, z) === DESERT) return false; const l = this.mostly(x, z, 250); return l.desert < 0.1 && l.woods > 0.2; }
  private findFirst(green: boolean): Site | null {
    let fallback: Site | null = null;
    for (const far of [700, 1500, 3000, 6000]) {
      const all = this.near('village', -far, -far, far, far).sort((a, b) => a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z);
      fallback ??= all[0] ?? null;
      for (const v of all) if (this.biome(v.x, v.z) !== SNOW && (!green || this.isGreen(v.x, v.z)) && (['crater', 'vault'] as const).every(k => this.closest(k, v.x, v.z, 1000)) && this.openMine(v.x, v.z, 1000)) return v;
    }
    return green ? null : fallback ?? { kind: 'village', x: 0, y: Math.max(SEA + 1, Math.floor(this.h(0, 0))), z: 0, seed: 1, r: 0 };
  }
}
export const isHigh = (b: number): boolean => b === MOUNTAIN || b === PEAK;
