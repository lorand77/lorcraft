// Water and lava that run. Only places where something changed are looked at ("woken"), so lakes and seas nobody touches
// cost nothing. Every cell works out what it should be from the cells around it; no cell remembers where it came from,
// so everything dries up by itself when the spring is gone.
import { AIR, blockId, defOf, DX, DZ, idOf, makeCell, prop, withProp } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import type { Edit } from '../world/world.ts';

export const WATER = blockId('water'), LAVA = blockId('lava');
const OBSIDIAN = blockId('obsidian'), COBBLE = blockId('cobblestone'), STONE = blockId('stone'), FALL = 8;
/** How much lower each step is (lava 2: it runs 3 blocks, water 7), and how far it looks for a hole to run to. */
const STEP: Record<number, number> = { [WATER]: 1, [LAVA]: 2 }, LOOK: Record<number, number> = { [WATER]: 4, [LAVA]: 2 };
/** Water washes these away; reeds hold it back. */
const REEDS = blockId('reeds');
const washes = (c: number): boolean => { const k = defOf(c).kind; return (k === 'plant' && idOf(c) !== REEDS) || k === 'lily' || k === 'torch' || k === 'rail' || k === 'moss' || k === 'web' || k === 'lever' || k === 'button' || k === 'plate' || k === 'fire'; };
/** Can this liquid be here? (Empty, washed away, or already there.) */
const passes = (c: number, id: number): boolean => c === AIR || idOf(c) === id || washes(c);
const levelOf = (c: number): number => prop(c, 'level');

export class Flow {
  /** Places to look at, for each liquid. */
  private readonly todo = new Map<number, Map<string, [number, number, number]>>([[WATER, new Map()], [LAVA, new Map()]]);
  private readonly w: Cells;
  /** What grows in water is water to everything around it. */
  constructor(w: Cells) { this.w = { inside: (x, y, z) => w.inside(x, y, z), get: (x, y, z) => { const c = w.get(x, y, z); return defOf(c).kind === 'weed' ? WATER : c; } }; }
  get busy(): boolean { return this.todo.get(WATER)!.size + this.todo.get(LAVA)!.size > 0; }

  /** Something changed here. */
  wake(x: number, y: number, z: number): void {
    const add = (a: number, b: number, c: number): void => { if (!this.w.inside(a, b, c)) return; const k = `${a},${b},${c}`; for (const m of this.todo.values()) if (!m.has(k)) m.set(k, [a, b, c]); };
    add(x, y, z); add(x, y + 1, z); add(x, y - 1, z);
    for (let q = 0; q < 4; q++) { add(x + DX[q], y, z + DZ[q]); add(x + DX[q], y + 1, z + DZ[q]); }           // above beside: what stood on this may run down now
  }
  /** One step of one liquid: at most `most` places. Returns what changes; the caller changes it and wakes the places. */
  step(id: number, most = 500): Edit[] {
    const todo = this.todo.get(id)!, out: Edit[] = [], ways = new Map<string, number>(); let n = 0;
    for (const [k, [x, y, z]] of todo) {
      if (n++ >= most) break; todo.delete(k);
      const from = this.w.get(x, y, z), to = this.next(x, y, z, from, id, ways); if (to !== from) out.push({ x, y, z, from, to });
    }
    return out;
  }
  /** For saving. */
  list(): number[] { return [...new Map([...this.todo.values()].flatMap(m => [...m])).values()].flat(); }
  load(l: unknown): void { if (Array.isArray(l)) for (let i = 0; i + 2 < l.length; i += 3) if ([l[i], l[i + 1], l[i + 2]].every(Number.isInteger)) this.wake(l[i], l[i + 1], l[i + 2]); }

  private next(x: number, y: number, z: number, c: number, id: number, ways: Map<string, number>): number {
    const w = this.w, here = idOf(c), up = w.get(x, y + 1, z), beside = [0, 1, 2, 3].map(q => w.get(x + DX[q], y, z + DZ[q]));
    if (here === LAVA && (idOf(up) === WATER || beside.some(b => idOf(b) === WATER))) return levelOf(c) === 0 ? OBSIDIAN : COBBLE;
    if (here === WATER && idOf(up) === LAVA) return STONE;
    if (!passes(c, id) || (here === id && levelOf(c) === 0)) return c;
    if (idOf(up) === id) return withProp(makeCell(id), 'level', FALL);
    let best = 99, springs = 0;
    for (let q = 0; q < 4; q++) {
      const b = beside[q]; if (idOf(b) !== id) continue;
      const l = levelOf(b), a = x + DX[q], d = z + DZ[q]; if (l === 0) springs++;
      const v = (l === FALL ? 0 : l) + STEP[id]; if (v > 7 || v >= best) continue;
      if (l !== 0 && passes(w.get(a, y - 1, d), id)) continue;                 // that one runs down, not sideways
      if (this.ways(a, y, d, id, ways) >> ((q + 2) & 3) & 1) best = v;
    }
    if (id === WATER && springs > 1) { const u = w.get(x, y - 1, z); if (!passes(u, id) || u === WATER) return WATER; }      // between two springs a new one comes up
    return best < 99 ? withProp(makeCell(id), 'level', best) : here === id ? AIR : c;
  }
  /** Which sides (bits) a liquid runs to from here: towards the nearest hole if there is one close by, else everywhere. Springs need nothing. */
  private ways(x: number, y: number, z: number, id: number, known: Map<string, number>): number {
    const k = `${x},${z},${y}`, old = known.get(k); if (old !== undefined) return old;
    const w = this.w, seen = new Map<number, number>([[0, 15]]); let edge: number[] = [0], found = 0;                      // dx + dz * 32 → through which first sides
    for (let far = 1; far <= LOOK[id] && edge.length && !found; far++) {
      const next = new Map<number, number>();
      for (const e of edge) for (let q = 0; q < 4; q++) {
        const dx = ((e + 16) & 31) - 16 + DX[q], dz = Math.round((e - (((e + 16) & 31) - 16)) / 32) + DZ[q], j = dx + dz * 32; if (seen.has(j)) continue;
        const c = w.get(x + dx, y, z + dz); if (!next.has(j) && (!passes(c, id) || c === id)) { seen.set(j, 0); continue; }
        next.set(j, (next.get(j) ?? 0) | (far === 1 ? 1 << q : seen.get(e)!));
      }
      for (const [j, m] of next) { seen.set(j, m); const dx = ((j + 16) & 31) - 16, dz = Math.round((j - dx) / 32); if (passes(w.get(x + dx, y - 1, z + dz), id)) found |= m; }
      edge = [...next.keys()];
    }
    const r = found || 15; known.set(k, r); return r;
  }
}
