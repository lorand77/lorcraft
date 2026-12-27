// The shape of the land and its climate, for any place, before structures: sea, hills, mountains, rivers, desert tables.
import { clamp01, layers2, mix, noise2, smooth } from './noise.ts';

export const SEA = 62;                      // the highest water
export const MIN_Y = -64, MAX_Y = 256;

export const BIOMES = ['ocean', 'river', 'beach', 'plains', 'forest', 'birch forest', 'spruce forest', 'snowfield', 'desert', 'mountains', 'snowy peaks'] as const;
export const [OCEAN, RIVER, BEACH, PLAINS, FOREST, BIRCH, TAIGA, SNOW, DESERT, MOUNTAIN, PEAK] = BIOMES.map((_, i) => i);

export interface Spot { h: number; land: number; river: number; mountain: number; desert: number; temp: number; humid: number }

/** Heights of the coast profile: how far inland (negative = out at sea) -> level. */
const COAST = [[-0.6, 24], [-0.3, 34], [-0.1, 50], [0, 62.3], [0.03, 64.5], [0.15, 70], [0.6, 84]];
function coast(v: number): number {
  if (v <= COAST[0][0]) return COAST[0][1];
  for (let i = 1; i < COAST.length; i++) if (v < COAST[i][0]) { const [a, p] = COAST[i - 1], [b, q] = COAST[i]; return mix(p, q, (v - a) / (b - a)); }
  return COAST[COAST.length - 1][1];
}

/** Half of a river's width, in steps of the river noise: 0.01 is about 5 blocks. */
export const RIVER_HALF = 0.036;

export class Land {
  readonly seed: number;
  constructor(seed: number) { this.seed = seed; }

  at(x: number, z: number, o: Spot): Spot {
    const s = this.seed;
    const wx = x + 45 * layers2(s + 1, x / 190, z / 190, 2), wz = z + 45 * layers2(s + 2, x / 190, z / 190, 2);   // bent coasts and rivers
    const land = o.land = layers2(s + 3, wx / 1500, wz / 1500, 5) + 0.17;
    let h = coast(land);
    // Three kinds of country, so a steep valley is something special: flat plains, wide rolling hills, rugged land.
    const inland = smooth(0.01, 0.13, land), kind = layers2(s + 4, x / 1000, z / 1000, 2), rolling = smooth(-0.2, 0.2, kind), rugged = smooth(0.3, 0.6, kind);
    h += (noise2(s + 5, x / 330, z / 330) * mix(3, 15, rolling) + noise2(s + 14, x / 130, z / 130) * mix(1, 4.5, rolling) + layers2(s + 15, x / 200, z / 200, 4) * 22 * rugged) * mix(0.3, 1, inland)
      + noise2(s + 6, x / 45, z / 45) * mix(0.6, 1.3, rolling);

    // mountains: sharp ridges where a slow noise is high
    const m = o.mountain = smooth(0.31, 0.62, layers2(s + 7, wx / 1300, wz / 1300, 2)) * smooth(0.03, 0.2, land);
    if (m > 0) {
      let ridge = 0, size = 0.5, u = wx / 480, v = wz / 480;
      for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(noise2(s + 20 + i, u, v)); ridge += n * n * size; size *= 0.5; u = u * 2.03 + 5; v = v * 2.03 - 3; }
      h += m * (20 + 150 * ridge * ridge * mix(0.45, 1, m));                 // foothills first, then the peaks
    }
    // climate, before the cold of the heights
    const warm = layers2(s + 8, wx / 1700, wz / 1700, 3) * 1.5, humid = o.humid = layers2(s + 9, wx / 1300, wz / 1300, 3) * 1.5;
    const d = o.desert = smooth(0.12, 0.26, warm) * smooth(0.12, -0.06, humid) * smooth(0.4, 0.1, m);

    // rivers: where a slow noise crosses zero, inside a wide valley
    const r = o.river = Math.abs(layers2(s + 10, wx / 1150, wz / 1150, 2)), half = RIVER_HALF * (1 + 0.45 * noise2(s + 16, x / 700, z / 700)), valley = smooth(half * 0.8, 0.27, r);
    if (d > 0) {                                                          // desert: flat-topped tables with cliffs
      const q = layers2(s + 11, x / 210, z / 210, 3);
      h += d * valley * inland * (17 * smooth(0.24, 0.29, q) + 13 * smooth(0.44, 0.49, q));
    }
    if (h > 64) h = 64 + (h - 64) * mix(0.08, 1, valley);
    const bed = clamp01(1.6 * (1 - r / half));
    if (bed > 0 && h > 56) h = mix(h, 56, bed * bed * (3 - 2 * bed));

    o.temp = warm - Math.max(0, h - 78) * 0.009;
    o.h = h;
    return o;
  }
  /** Which biome a place is. `grain` (-1..1, random per block) makes the borders ragged. */
  biome(o: Spot, x: number, z: number, grain: number): number {
    if (o.h < SEA + 0.5) return o.land < 0.02 ? OCEAN : RIVER;
    if (o.land < 0.05 && o.h < 66 + grain * 0.6) return BEACH;
    if (o.h > 134 + grain * 5 || (o.h > 108 + grain * 5 && o.temp < -0.45)) return PEAK;
    if (o.h > 104 + grain * 4) return MOUNTAIN;
    if (o.desert > 0.5 + grain * 0.12) return DESERT;
    const t = o.temp + grain * 0.03, w = o.humid + grain * 0.03;
    if (t < -0.5) return SNOW;
    if (t < -0.2) return TAIGA;
    const wood = w + 0.45 * layers2(this.seed + 12, x / 170, z / 170, 2);   // clearings in forests, groves in plains
    if (wood < 0.08) return PLAINS;
    return layers2(this.seed + 13, x / 420, z / 420, 2) > 0.16 ? BIRCH : FOREST;
  }
}
export const spot = (): Spot => ({ h: 0, land: 0, river: 0, mountain: 0, desert: 0, temp: 0, humid: 0 });
