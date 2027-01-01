// The real world, as the server knows it. Land nobody touched is made again from the seed whenever it is needed;
// only changed sections are stored.
import { WorldMaker } from '../src/gen/generate.ts';
import { MAX_Y, MIN_Y } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';
import type { ColumnData } from '../src/net/protocol.ts';
import { cellToText, defOf, validCell } from '../src/world/blocks.ts';
import { fileToDesign, pack, unpack, type DesignFile, type Packed } from '../src/world/design.ts';
import type { Store } from './store.ts';

export const HALF = 32000;
const key = (cx: number, cz: number): string => `${cx},${cz}`;
const at = (x: number, y: number, z: number): number => (x & 15) | (z & 15) << 4 | (y - MIN_Y) << 8;
interface Column { cx: number; cz: number; cells: Uint16Array; dirty: Set<number> }
/** What is fixed when a world begins: with another name or other houses, different land would grow. */
export interface WorldStart { name: string; houses: DesignFile[] }
export function makerOf(w: WorldStart): WorldMaker { const m = new WorldMaker(seedOf(w.name)); m.setHouses(w.houses.map(fileToDesign)); return m; }

export class ServerWorld {
  readonly maker: WorldMaker; readonly name: string; readonly houses: DesignFile[];
  /** Columns somebody changed. */
  readonly changed = new Set<string>();
  private readonly columns = new Map<string, Column>();
  private readonly store: Store;

  constructor(store: Store, name: string, houses: DesignFile[]) {
    this.store = store;
    const old = store.meta('world');
    if (old) ({ name, houses } = JSON.parse(old) as WorldStart);
    else store.setMeta('world', JSON.stringify({ name, houses }));
    this.name = name; this.houses = houses;
    this.maker = makerOf({ name, houses });
    for (const r of store.all<{ cx: number; cz: number }>('SELECT DISTINCT cx, cz FROM sections')) this.changed.add(key(r.cx, r.cz));
  }
  private column(cx: number, cz: number): Column {
    const k = key(cx, cz); let c = this.columns.get(k);
    if (c) { this.columns.delete(k); this.columns.set(k, c); return c; }                       // last used = last in line
    const { cells } = this.maker.column(cx, cz), all = new Uint16Array(256 * (MAX_Y - MIN_Y)); all.set(cells);
    if (this.changed.has(k)) for (const r of this.store.all<{ sy: number; data: string }>('SELECT sy, data FROM sections WHERE cx = ? AND cz = ?', cx, cz))
      all.set(unpack(JSON.parse(r.data) as Packed, 4096), (r.sy * 16 - MIN_Y) << 8);
    this.columns.set(k, c = { cx, cz, cells: all, dirty: new Set() });
    if (this.columns.size > 400) for (const [q, o] of this.columns) if (!o.dirty.size && q !== k) { this.columns.delete(q); if (this.last === o) this.last = null; break; }
    return c;
  }
  inside(x: number, y: number, z: number): boolean { return x >= -HALF && x < HALF && z >= -HALF && z < HALF && y > MIN_Y && y < MAX_Y; }
  get(x: number, y: number, z: number): number {
    const cx = x >> 4, cz = z >> 4, c = this.last; if (c && c.cx === cx && c.cz === cz) return c.cells[at(x, y, z)];
    return (this.last = this.column(cx, cz)).cells[at(x, y, z)];
  }

  private last: Column | null = null;
  /** All of these changes, or none. e: x, y, z, from, to, ... Returns why not, or null. */
  change(e: readonly number[], player: number, log = true): string | null {
    const seen = new Set<string>();
    for (let i = 0; i < e.length; i += 5) {
      const [x, y, z, from, to] = [e[i], e[i + 1], e[i + 2], e[i + 3], e[i + 4]], k = `${x},${y},${z}`;
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !this.inside(x, y, z) || !validCell(to) || seen.has(k)) return 'That is not possible';
      seen.add(k);
      if (this.get(x, y, z) !== from) return 'Somebody else was faster';
      if (!defOf(from).breakable || !defOf(to).breakable) return 'That block cannot be changed';
    }
    for (let i = 0; i < e.length; i += 5) {
      const c = this.column(e[i] >> 4, e[i + 2] >> 4); c.cells[at(e[i], e[i + 1], e[i + 2])] = e[i + 4];
      c.dirty.add(e[i + 1] >> 4); this.changed.add(key(c.cx, c.cz));
    }
    const n = e.length / 5, now = Date.now(), sql = 'INSERT INTO log VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
    if (!log) return null;
    if (n <= 4) for (let i = 0; i < e.length; i += 5) this.waiting.push([sql, now, player, e[i], e[i + 1], e[i + 2], cellToText(e[i + 3]), cellToText(e[i + 4]), 1]);
    else this.waiting.push([sql, now, player, e[0], e[1], e[2], '', '(design)', n]);
    return null;
  }
  private waiting: [string, ...(string | number)[]][] = [];
  /** Write everything that changed, all or nothing (`more`: the players' bags go with it). Called every second and when the server stops. */
  save(more: (() => void) | null = null): void {
    const dirty = [...this.columns.values()].filter(c => c.dirty.size);
    if (!dirty.length && !this.waiting.length && !more) return;
    this.store.together(() => {
      for (const c of dirty) for (const sy of c.dirty) this.store.run('INSERT INTO sections VALUES (?, ?, ?, ?) ON CONFLICT(cx, cz, sy) DO UPDATE SET data = excluded.data', c.cx, c.cz, sy, JSON.stringify(this.packed(c, sy)));
      for (const [q, ...v] of this.waiting) this.store.run(q, ...v);
      more?.();
    });
    for (const c of dirty) c.dirty.clear();                                                     // only after it is safely written
    this.waiting = [];
  }
  private packed(c: Column, sy: number): Packed { const a = (sy * 16 - MIN_Y) << 8; return pack(c.cells.subarray(a, a + 4096)); }
  /** The changed sections of a column, for a browser. */
  sections(cx: number, cz: number): ColumnData {
    if (!this.changed.has(key(cx, cz))) return [];
    const levels = new Set(this.store.all<{ sy: number }>('SELECT sy FROM sections WHERE cx = ? AND cz = ?', cx, cz).map(r => r.sy)), c = this.column(cx, cz);
    for (const sy of c.dirty) levels.add(sy);
    return [...levels].map(sy => [sy, this.packed(c, sy)]);
  }
  changedList(): number[] { return [...this.changed].flatMap(k => k.split(',').map(Number)); }
}
