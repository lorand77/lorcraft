// Light. Every cell has two levels from 0 to 15: daylight (high 4 bits) and light from torches, lava... (low 4 bits).
// Daylight falls straight down without fading; everything else fades by 1 per block, by 2 through leaves and water.
import { BLOCKS, ID_MASK, OPAQUE, prop } from './blocks.ts';
import type { World } from './world.ts';

/** How much a cell takes away on top of the 1 per block; 15 = lets nothing through. */
export const STOPS = new Uint8Array(65536);
export const GLOW = new Uint8Array(65536);
{
  const glow: Record<string, number> = { torch: 14, lantern: 15, lava: 15, amethyst_crystal: 7, glow_moss: 9, glow_worms: 11, fire_bowl: 15, fire: 15, pumpkin_lamp: 15 };
  const stops = BLOCKS.map(b => b.kind === 'stairs' || b.kind === 'slab' ? 15 : b.name.endsWith('_leaves') || b.name === 'water' || b.kind === 'weed' || b.name === 'ice' ? 1 : 0);
  for (let c = 0; c < 65536; c++) { const b = BLOCKS[c & ID_MASK]; if (b) { STOPS[c] = OPAQUE[c] ? 15 : stops[b.id]; GLOW[c] = b.kind === 'furnace' ? prop(c, 'lit') * 12 : b.kind === 'camp' ? prop(c, 'lit') * 15 : b.kind === 'keg' ? prop(c, 'lit') * 10 : glow[b.name] ?? 0; } }
}
export const DAY = 0xF0;                                       // full daylight, no lamp

let queue = new Int32Array(1 << 16);
const grow = (): void => { const q = new Int32Array(queue.length * 2); q.set(queue); queue = q; };

/** Light of one 16 x 16 column by itself (cells: x | z << 4 | y << 8; the highest layer must be open air). What comes in
 *  from beside is added by joinColumn. */
export function lightColumn(cells: Uint16Array): Uint8Array {
  const n = cells.length, light = new Uint8Array(n);
  for (let ch = 0; ch < 2; ch++) {
    const shift = ch ? 0 : 4;
    let end = 0;
    const lift = (i: number, v: number): void => { light[i] = light[i] & (0xF0 >> shift) | v << shift; if (end === queue.length) grow(); queue[end++] = i; };
    if (ch === 0) {
      const top = new Int32Array(256);                         // the lowest cell the open sky reaches
      for (let c = 0; c < 256; c++) { let i = n - 256 + c; while (i >= 0 && STOPS[cells[i]] === 0) { light[i] = 0xF0; i -= 256; } top[c] = i + 256; }
      for (let c = 0; c < 256; c++) {                          // only the edges of the open sky can spread anything
        const x = c & 15, z = c >> 4;
        let high = top[c] + 256;
        for (const q of [x ? c - 1 : c, x < 15 ? c + 1 : c, z ? c - 16 : c, z < 15 ? c + 16 : c]) high = Math.max(high, top[q]);
        for (let i = top[c]; i < Math.min(n, high); i += 256) { if (end === queue.length) grow(); queue[end++] = i; }
      }
    } else for (let i = 0; i < n; i++) if (GLOW[cells[i]]) lift(i, GLOW[cells[i]]);
    for (let k = 0; k < end; k++) {
      const i = queue[k], v = light[i] >> shift & 15;
      if (v < 2) continue;
      const x = i & 15, z = i >> 4 & 15;
      for (let d = 0; d < 6; d++) {
        let j: number;
        if (d === 0) { if (x === 15) continue; j = i + 1; } else if (d === 1) { if (x === 0) continue; j = i - 1; }
        else if (d === 2) { if (z === 15) continue; j = i + 16; } else if (d === 3) { if (z === 0) continue; j = i - 16; }
        else if (d === 4) { j = i + 256; if (j >= n) continue; } else { j = i - 256; if (j < 0) continue; }
        const s = STOPS[cells[j]];
        if (s === 15) continue;
        const nv = d === 5 && ch === 0 && v === 15 && s === 0 ? 15 : v - 1 - s;
        if (nv > (light[j] >> shift & 15)) lift(j, nv);
      }
    }
  }
  return light;
}

const X = [1, -1, 0, 0, 0, 0], Y = [0, 0, 0, 0, 1, -1], Z = [0, 0, 1, -1, 0, 0];
type Cells = number[];                                          // x, y, z, x, y, z, ...

/** Let light flow on from these cells, wherever it makes something brighter. */
function spread(w: World, from: Cells, shift: number): void {
  for (let k = 0; k < from.length; k += 3) {
    const x = from[k], y = from[k + 1], z = from[k + 2], v = w.light(x, y, z) >> shift & 15;
    if (v < 2) continue;
    for (let d = 0; d < 6; d++) {
      const a = x + X[d], b = y + Y[d], c = z + Z[d];
      if (!w.inside(a, b, c)) continue;
      const s = STOPS[w.get(a, b, c)];
      if (s === 15) continue;
      const nv = d === 5 && shift === 4 && v === 15 && s === 0 ? 15 : v - 1 - s, old = w.light(a, b, c);
      if (nv > (old >> shift & 15)) { w.setLight(a, b, c, old & (0xF0 >> shift) | nv << shift); from.push(a, b, c); }
    }
  }
}

/** After blocks changed: take away the light that is no longer right, then let the rest flow back in. */
export function relight(w: World, changed: readonly { x: number; y: number; z: number }[]): void {
  for (const shift of [4, 0]) {
    const gone: number[] = [], add: Cells = [];                 // gone: x, y, z, old level
    const clear = (x: number, y: number, z: number, old: number): void => {
      w.setLight(x, y, z, old & (0xF0 >> shift)); gone.push(x, y, z, old >> shift & 15);
    };
    for (const e of changed) if (w.inside(e.x, e.y, e.z)) clear(e.x, e.y, e.z, w.light(e.x, e.y, e.z));
    for (let k = 0; k < gone.length; k += 4) {
      const x = gone[k], y = gone[k + 1], z = gone[k + 2], old = gone[k + 3];
      for (let d = 0; d < 6; d++) {
        const a = x + X[d], b = y + Y[d], c = z + Z[d];
        if (!w.inside(a, b, c)) continue;
        const l = w.light(a, b, c), v = l >> shift & 15;
        if (!v) continue;
        if (v < old || (d === 5 && shift === 4 && old === 15 && v === 15)) clear(a, b, c, l); else add.push(a, b, c);
      }
    }
    for (let k = 0; k < gone.length; k += 4) {
      const x = gone[k], y = gone[k + 1], z = gone[k + 2], g = shift ? (y === w.maxY - 1 && STOPS[w.get(x, y, z)] < 15 ? 15 : 0) : GLOW[w.get(x, y, z)], l = w.light(x, y, z);
      if (g > (l >> shift & 15)) { w.setLight(x, y, z, l & (0xF0 >> shift) | g << shift); add.push(x, y, z); }
    }
    spread(w, add, shift);
  }
}

/** A column has just been put in: let light flow over its four borders, both ways. */
export function joinColumn(w: World, cx: number, cz: number): void {
  const x0 = cx * 16, z0 = cz * 16, add: [Cells, Cells] = [[], []];
  for (let d = 0; d < 4; d++) {
    if (!w.ready(x0 + X[d] * 16, z0 + Z[d] * 16)) continue;
    for (let sy = w.minY >> 4; sy < w.maxY >> 4; sy++) {
      const here = w.lightSection(cx, sy, cz), there = w.lightSection(cx + X[d], sy, cz + Z[d]);
      if (!here && !there) continue;                            // open sky on both sides
      for (let k = 0; k < 16; k++) for (let h = 0; h < 16; h++) {
        const x = d === 0 ? 15 : d === 1 ? 0 : k, z = d === 2 ? 15 : d === 3 ? 0 : k, ox = d < 2 ? 15 - x : x, oz = d < 2 ? z : 15 - z;
        const p = here ? here[x | z << 4 | h << 8] : DAY, q = there ? there[ox | oz << 4 | h << 8] : DAY;
        if (p === q) continue;
        for (let ch = 0; ch < 2; ch++) {
          const a = ch ? p & 15 : p >> 4, b = ch ? q & 15 : q >> 4;
          if (a > b + 1) add[ch].push(x0 + x, sy * 16 + h, z0 + z); else if (b > a + 1) add[ch].push(x0 + x + X[d], sy * 16 + h, z0 + z + Z[d]);
        }
      }
    }
  }
  spread(w, add[0], 4); spread(w, add[1], 0);
}
/** Light for a world that is there all at once (the building ground). */
export function lightAll(w: World, columns: readonly (readonly [number, number])[]): void {
  const base = w.minY >> 4, tops = columns.map(([cx, cz]) => { let sy = (w.maxY >> 4) - 1; while (sy > base && !w.section(cx, sy, cz)) sy--; return Math.min(sy + 2, w.maxY >> 4); });
  columns.forEach(([cx, cz], i) => {
    const cells = new Uint16Array((tops[i] - base) * 4096);
    for (let sy = base; sy < tops[i]; sy++) { const s = w.section(cx, sy, cz); if (s) cells.set(s, (sy - base) * 4096); }
    const light = lightColumn(cells);
    for (let sy = base; sy < tops[i]; sy++) w.setLightSection(cx, sy, cz, light.subarray((sy - base) * 4096, (sy - base + 1) * 4096));
  });
  for (const [cx, cz] of columns) joinColumn(w, cx, cz);
}
