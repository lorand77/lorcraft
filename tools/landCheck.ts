// How steep is the land, how wide are the rivers, how much of each biome? For judging land.ts: npm run land -- NAME
import { BIOMES, Land, OCEAN, RIVER, SEA, spot } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';

for (const name of process.argv.length > 2 ? process.argv.slice(2) : ['lorcraft', 'second', 'third']) {
  const l = new Land(seedOf(name)), o = spot(), R = 3000, bio = new Array(BIOMES.length).fill(0), steep = [0, 0, 0, 0, 0], high = [0, 0, 0, 0, 0, 0]; let n = 0, dry = 0;
  // Slope: how much the ground rises over 16 blocks.
  for (let x = -R; x < R; x += 24) for (let z = -R; z < R; z += 24) {
    const h = l.at(x, z, o).h, b = l.biome(o, x, z, 0); bio[b]++; n++; if (b === OCEAN || b === RIVER) continue;
    const a = l.at(x + 16, z, o).h - h, c = l.at(x, z + 16, o).h - h, s = Math.sqrt(a * a + c * c); dry++;
    steep[s < 1.5 ? 0 : s < 4 ? 1 : s < 8 ? 2 : s < 16 ? 3 : 4]++; high[h < 68 ? 0 : h < 76 ? 1 : h < 90 ? 2 : h < 110 ? 3 : h < 140 ? 4 : 5]++;
  }
  const wide: number[] = [];                                           // rivers: shortest way across, of 8 directions
  for (let k = 0; k < 9000; k++) {
    const x = (k * 7919) % (2 * R) - R, z = (k * 6101 + (k * k) % 977) % (2 * R) - R; l.at(x, z, o); if (o.h >= SEA || l.biome(o, x, z, 0) !== RIVER) continue;
    let best = 999; for (let d = 0; d < 8; d++) { const a = Math.cos(d * Math.PI / 8), b = Math.sin(d * Math.PI / 8); let w = 1; for (const q of [1, -1]) for (let i = 1; i < 60 && l.at(x + a * i * q, z + b * i * q, o).h < SEA; i++) w++; best = Math.min(best, w); } wide.push(best);
  }
  wide.sort((a, b) => a - b); const p = (v: number, all: number): string => `${(v / all * 100).toFixed(0)}%`;
  console.log(`${name}: ${BIOMES.map((b, i) => `${b} ${p(bio[i], n)}`).join(', ')}\n  slope over 16 blocks: flat ${p(steep[0], dry)}, gentle (1.5-4) ${p(steep[1], dry)}, hilly (4-8) ${p(steep[2], dry)}, steep (8-16) ${p(steep[3], dry)}, very steep ${p(steep[4], dry)}`);
  console.log(`  height: under 68 ${p(high[0], dry)}, 68-76 ${p(high[1], dry)}, 76-90 ${p(high[2], dry)}, 90-110 ${p(high[3], dry)}, 110-140 ${p(high[4], dry)}, above ${p(high[5], dry)}\n  rivers: typical width ${wide[wide.length >> 1]}, narrow 10%: ${wide[wide.length / 10 | 0]}, wide 10%: ${wide[wide.length * .9 | 0]}`);
}
