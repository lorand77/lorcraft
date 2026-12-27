// How many ores are there, and how many do you see on cave walls? For judging the generator: npm run ores -- NAME
import { WorldMaker } from '../src/gen/generate.ts';
import { MIN_Y } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';
import { defOf } from '../src/world/blocks.ts';

const m = new WorldMaker(seedOf(process.argv[2] ?? 'lorcraft')), v = m.sites.spawn(), K = 260, all = new Map<string, number>(), seen = new Map<string, number>();
const BANDS = [[-54, -20], [-20, 20], [20, 45], [45, 75]], wall = [0, 0, 0, 0], ore = [0, 0, 0, 0]; let views = 0, some = 0, kinds = 0;
for (let i = 0; i < K; i++) {
  const { cells } = m.column((v.x >> 4) + i * 37 % 211 - 105, (v.z >> 4) + i * 53 % 199 - 99), top = cells.length >> 8;
  // Everything on cave walls within 16 x 16 x 16 blocks counts as one look around.
  const looks = new Map<number, [walls: number, kinds: Set<string>]>();
  for (let k = 0; k < cells.length; k++) {
    const d = defOf(cells[k]); if (!d.opaque) continue;
    const x = k & 15, z = k >> 4 & 15, y = k >> 8, isOre = d.name.endsWith('_ore'); if (isOre) all.set(d.name, (all.get(d.name) ?? 0) + 1);
    let roof = 0; for (let u = y + 1; u < top && u < y + 40; u++) if (defOf(cells[x | z << 4 | u << 8]).opaque) roof++;
    if (roof < 5) continue;                                               // open ground, not a cave
    const air = (a: number, b: number, c: number): boolean => a >= 0 && a < 16 && c >= 0 && c < 16 && b > 0 && b < top && (cells[a | c << 4 | b << 8] === 0 || defOf(cells[a | c << 4 | b << 8]).kind === 'moss');
    if (!(air(x - 1, y, z) || air(x + 1, y, z) || air(x, y - 1, z) || air(x, y + 1, z) || air(x, y, z - 1) || air(x, y, z + 1))) continue;
    const wy = y + MIN_Y, b = BANDS.findIndex(q => wy >= q[0] && wy < q[1]); if (b < 0) continue;
    let l = looks.get(y >> 4); if (!l) looks.set(y >> 4, l = [0, new Set()]);
    wall[b]++; l[0]++; if (isOre) { ore[b]++; l[1].add(d.name); seen.set(d.name, (seen.get(d.name) ?? 0) + 1); }
  }
  for (const [n, s] of looks.values()) if (n > 120) { views++; if (s.size) some++; kinds += s.size; }
}
console.log([...all].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n.padEnd(14)} ${(c / K).toFixed(1).padStart(6)} per column, ${((seen.get(n) ?? 0) / K).toFixed(2).padStart(5)} of them on cave walls`).join('\n'));
BANDS.forEach((b, i) => console.log(`cave walls from y ${b[0]} to ${b[1]}: ${(ore[i] / wall[i] * 100).toFixed(1)} % ore`));
console.log(`looking around in a cave (16 blocks): ore in sight ${Math.round(some / views * 100)} % of the time, ${(kinds / views).toFixed(1)} kinds`);
