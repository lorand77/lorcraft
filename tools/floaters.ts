// Finds pieces of land that hang in the air, not connected to the ground: npm run floaters -- NAME
import { WorldMaker } from '../src/gen/generate.ts';
import { MIN_Y } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';
import { defOf } from '../src/world/blocks.ts';

const N = 20, W = N * 16, H = 320, m = new WorldMaker(seedOf(process.argv[2] ?? 'lorcraft')), v = m.sites.spawn(); let pieces = 0, blocks = 0, high = 0; const list: string[] = [], kinds = new Map<string, number>(), sizes: number[] = [];
for (const [ox, oz] of [[-10, -10], [40, -60], [-25, 0]]) {
  const cx0 = (v.x >> 4) + ox, cz0 = (v.z >> 4) + oz, w = new Uint16Array(W * W * H), seen = new Uint8Array(W * W * H), at = (x: number, y: number, z: number): number => x + z * W + y * W * W;
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const { cells } = m.column(cx0 + a, cz0 + b); for (let k = 0; k < cells.length; k++) if (cells[k]) w[at(a * 16 + (k & 15), k >> 8, b * 16 + (k >> 4 & 15))] = cells[k]; }
  const solid = (c: number): boolean => c !== 0 && defOf(c).kind !== 'liquid' && defOf(c).kind !== 'plant', stack = new Int32Array(W * W * H);
  const fill = (from: number): number[] => {                                 // every solid block that hangs together with this one
    let n = 1, done = 0; stack[0] = from; seen[from] = 1; const out: number[] = [];
    while (n > done) { const i = stack[--n]; if (out.length < 4000) out.push(i); const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / W / W);
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const p = x + a, q = y + b, r = z + c; if (p < 0 || r < 0 || q < 0 || p >= W || r >= W || q >= H) continue; const j = at(p, q, r); if (!seen[j] && solid(w[j])) { seen[j] = 1; stack[n++] = j; } } }
    return out;
  };
  fill(at(8, 0, 8));
  for (let i = 0; i < w.length; i++) if (!seen[i] && solid(w[i])) {
    const p = fill(i), x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / W / W); if (p.some(j => { const a = j % W, b = Math.floor(j / W) % W; return !a || !b || a === W - 1 || b === W - 1; })) continue;      // may hang on to land outside
    const names = [...new Set(p.map(j => defOf(w[j]).name))]; if (names.every(n => /leaves|log|^ice$|^deep_rock$/.test(n))) continue;                     // trees meeting at corners, ice on water, the lava floor
    for (const n of names) kinds.set(n, (kinds.get(n) ?? 0) + 1); sizes.push(p.length);
    pieces++; blocks += p.length; const g = m.ground(cx0 * 16 + x, cz0 * 16 + z), up = y + MIN_Y > g - 12; if (up) high++;
    if (up && list.length < 25) list.push(`${cx0 * 16 + x} ${y + MIN_Y} ${cz0 * 16 + z} (ground ${g}): ${p.length} blocks, ${names.join(' ')}`);
  }
}
sizes.sort((a, b) => b - a);
console.log(`biggest: ${sizes.slice(0, 12).join(' ')}; made of: ${[...kinds].sort((a, b) => b[1] - a[1]).map(q => q.join(' ')).join(', ')}`);
console.log(`${pieces} hanging pieces, ${blocks} blocks, in ${3 * N * N} columns; ${high} of them near the surface\n${list.join('\n')}`);
