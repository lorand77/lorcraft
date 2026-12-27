// The blocks, in sections of 16 x 16 x 16. x = east, y = up, z = south.
import { AIR, blockId, defOf, makeCell } from './blocks.ts';
import { DAY, lightAll, relight } from './light.ts';

export const S = 16, VOL = S * S * S;
export type Edit = { x: number; y: number; z: number; from: number; to: number };
export type SectionPos = [sx: number, sy: number, sz: number];

const key = (sx: number, sy: number, sz: number): number => (sx + 2048) + (sz + 2048) * 4096 + (sy + 64) * 16777216;
const colKey = (cx: number, cz: number): number => (cx + 2048) + (cz + 2048) * 4096;
export const cellIndex = (x: number, y: number, z: number): number => (x & 15) | (z & 15) << 4 | (y & 15) << 8;

export class World {
  readonly sections = new Map<number, { pos: SectionPos; cells: Uint16Array }>();
  /** Sections whose picture is out of date. */
  readonly dirty = new Map<number, SectionPos>();
  /** Of those, the ones to redraw at once: somebody changed a block there. */
  readonly urgent = new Set<number>();
  private readonly lights = new Map<number, Uint8Array>();
  /** Which 16 x 16 columns are here. null: all of them, always (the building ground). */
  readonly columns: Set<number> | null;
  /** Remember changes in columns that are far away? Not online: the server does. */
  keeps = true;
  /** Changed sections of columns that are far away now. */
  readonly stored = new Map<number, Uint16Array>();
  /** Sections changed by hand (what the autosave stores). */
  readonly edited = new Map<number, SectionPos>();
  /** Half the width of the square world, and its lowest and highest level. */
  readonly half: number;
  readonly minY: number;
  readonly maxY: number;
  constructor(half = 96, minY = 32, maxY = 192, streamed = false) { this.columns = streamed ? new Set() : null; this.half = half; this.minY = minY; this.maxY = maxY; }

  /** Is this column of the world here (loaded)? */
  ready(x: number, z: number): boolean { return !this.columns || this.columns.has(colKey(x >> 4, z >> 4)); }
  /** The column a key in `columns` stands for. */
  columnAt(k: number): [number, number] { return [k % 4096 - 2048, Math.floor(k / 4096) - 2048]; }
  inside(x: number, y: number, z: number): boolean {
    return this.ready(x, z) && x >= -this.half && x < this.half && z >= -this.half && z < this.half && y >= this.minY && y < this.maxY;
  }
  section(sx: number, sy: number, sz: number): Uint16Array | undefined { return this.sections.get(key(sx, sy, sz))?.cells; }
  get(x: number, y: number, z: number): number {
    const s = this.sections.get(key(x >> 4, y >> 4, z >> 4));
    return s ? s.cells[cellIndex(x, y, z)] : AIR;
  }
  /** Daylight << 4 | lamp light. */
  light(x: number, y: number, z: number): number { const l = this.lights.get(key(x >> 4, y >> 4, z >> 4)); return l ? l[cellIndex(x, y, z)] : DAY; }
  lightSection(sx: number, sy: number, sz: number): Uint8Array | undefined { return this.lights.get(key(sx, sy, sz)); }
  setLightSection(sx: number, sy: number, sz: number, l: Uint8Array): void { this.lights.set(key(sx, sy, sz), l); }
  setLight(x: number, y: number, z: number, v: number): void {
    const k = key(x >> 4, y >> 4, z >> 4);
    let l = this.lights.get(k);
    if (!l) { if (v === DAY) return; this.lights.set(k, l = new Uint8Array(VOL).fill(DAY)); }
    const i = cellIndex(x, y, z);
    if (l[i] === v) return;
    l[i] = v; this.touch(x, y, z);
  }
  /** The section of this cell, and every section that touches it, must be drawn again (shared faces, soft corners). */
  private touch(x: number, y: number, z: number): void {
    const a = x & 15, b = y & 15, c = z & 15, sx = x >> 4, sy = y >> 4, sz = z >> 4;
    if (a > 0 && a < 15 && b > 0 && b < 15 && c > 0 && c < 15) { this.markDirty(sx, sy, sz); return; }
    for (let ax = (x - 1) >> 4; ax <= (x + 1) >> 4; ax++) for (let ay = (y - 1) >> 4; ay <= (y + 1) >> 4; ay++)
      for (let az = (z - 1) >> 4; az <= (z + 1) >> 4; az++) this.markDirty(ax, ay, az);
  }
  /** Change one cell. Returns false outside the world. */
  set(x: number, y: number, z: number, cell: number): boolean {
    if (!this.inside(x, y, z)) return false;
    const sx = x >> 4, sy = y >> 4, sz = z >> 4, k = key(sx, sy, sz);
    let s = this.sections.get(k);
    if (!s) { if (cell === AIR) return true; this.sections.set(k, s = { pos: [sx, sy, sz], cells: new Uint16Array(VOL) }); }
    s.cells[cellIndex(x, y, z)] = cell;
    this.edited.set(k, s.pos);
    this.touch(x, y, z);
    return true;
  }
  /** Put in a whole section (world generation, loading). */
  setSection(sx: number, sy: number, sz: number, cells: Uint16Array): void {
    this.sections.set(key(sx, sy, sz), { pos: [sx, sy, sz], cells });
    for (let ax = sx - 1; ax <= sx + 1; ax++) for (let ay = sy - 1; ay <= sy + 1; ay++)
      for (let az = sz - 1; az <= sz + 1; az++) this.markDirty(ax, ay, az);
  }
  private hurry = false;
  private markDirty(sx: number, sy: number, sz: number): void {
    const k = key(sx, sy, sz), s = this.sections.get(k);
    if (s) { this.dirty.set(k, s.pos); if (this.hurry) this.urgent.add(k); }
  }
  /** A finished column from a worker: all its cells and light, from minY up. */
  addColumn(cx: number, cz: number, cells: Uint16Array, light: Uint8Array): void {
    this.columns?.add(colKey(cx, cz));
    for (let i = 0; i * VOL < cells.length; i++) {
      const sy = (this.minY >> 4) + i, k = key(cx, sy, cz), part = cells.subarray(i * VOL, (i + 1) * VOL);
      this.lights.set(k, light.subarray(i * VOL, (i + 1) * VOL));
      if (this.stored.delete(k) || part.some(c => c !== 0)) this.setSection(cx, sy, cz, part);
    }
  }
  /** Forget a column that is far away, except what was changed in it. */
  dropColumn(cx: number, cz: number): void {
    this.columns?.delete(colKey(cx, cz));
    for (let sy = this.minY >> 4; sy < this.maxY >> 4; sy++) {
      const k = key(cx, sy, cz), s = this.sections.get(k);
      if (s && this.keeps && this.edited.has(k)) this.stored.set(k, s.cells.slice());
      if (!this.keeps) this.edited.delete(k);
      this.sections.delete(k); this.lights.delete(k); this.dirty.delete(k); this.urgent.delete(k);
    }
  }
  /** The changed sections of a column that isn't here: [level, cells]. */
  storedIn(cx: number, cz: number): [number, Uint16Array][] {
    const out: [number, Uint16Array][] = [];
    if (this.stored.size) for (let sy = this.minY >> 4; sy < this.maxY >> 4; sy++) { const s = this.stored.get(key(cx, sy, cz)); if (s) out.push([sy, s]); }
    return out;
  }
  store(at: SectionPos, cells: Uint16Array): void { const k = key(...at); this.stored.set(k, cells); this.edited.set(k, at); }
  changedCells(at: SectionPos): Uint16Array { const k = key(...at); return this.sections.get(k)?.cells ?? this.stored.get(k)!; }
  /** Change blocks and their light, and redraw them at once. */
  apply(edits: readonly Edit[], back = false): void {
    this.hurry = true;
    if (back) for (let i = edits.length - 1; i >= 0; i--) this.set(edits[i].x, edits[i].y, edits[i].z, edits[i].from);
    else for (const e of edits) this.set(e.x, e.y, e.z, e.to);
    if (this.lights.size) relight(this, edits);
    this.hurry = false;
  }
}

export const GROUND = 64;       // the first empty level above the grass

/** Milestone 1's ground for designing: flat grass, dirt, stone, and a floor that can't be broken. */
export function makeFlatWorld(world: World): World {
  const grass = makeCell(blockId('grass')), dirt = makeCell(blockId('dirt')), stone = makeCell(blockId('stone')), deep = makeCell(blockId('deep_rock'));
  const n = world.half >> 4;
  for (let sx = -n; sx < n; sx++) for (let sz = -n; sz < n; sz++) for (let sy = world.minY >> 4; sy < GROUND >> 4; sy++) {
    const c = new Uint16Array(VOL);
    for (let y = 0; y < S; y++) {
      const wy = sy * S + y, b = wy === world.minY ? deep : wy === GROUND - 1 ? grass : wy >= GROUND - 4 ? dirt : stone;
      c.fill(b, y << 8, (y + 1) << 8);
    }
    world.setSection(sx, sy, sz, c);
  }
  return world;
}
export function lightFlatWorld(world: World): void {
  const n = world.half >> 4, all: [number, number][] = [];
  for (let x = -n; x < n; x++) for (let z = -n; z < n; z++) all.push([x, z]);
  lightAll(world, all);
}

/** Undo and redo. One step is everything one action changed. */
export class History {
  private past: Edit[][] = [];
  private future: Edit[][] = [];
  private readonly world: World;
  constructor(world: World) { this.world = world; }
  /** Do the edits and remember them. Leaves out cells that don't change, can't change, or can't be broken. */
  do(edits: readonly Edit[]): number {
    const real = edits.filter(e => e.from !== e.to && this.world.inside(e.x, e.y, e.z) && defOf(e.from).breakable);
    if (!real.length) return 0;
    this.world.apply(real); this.sent?.(real);
    this.past.push(real);
    if (this.past.length > 500) this.past.shift();
    this.future = [];
    return real.length;
  }
  /** Can these places be changed now? Not when you have walked far away from them. */
  private here(e: readonly Edit[]): boolean { return e.every(q => this.world.ready(q.x, q.z)); }
  /** -1: it happened too far from here. */
  undo(): number { return this.again(this.past, this.future, true); }
  redo(): number { return this.again(this.future, this.past, false); }
  /** Called with everything that was really changed, in the order it happened (for the server). */
  sent: ((edits: Edit[]) => void) | null = null;
  private again(from: Edit[][], to: Edit[][], back: boolean): number {
    const step = from.pop();
    if (!step) return 0;
    if (!this.here(step)) { from.push(step); return -1; }
    // Somebody else may have changed a block since: leave theirs alone.
    const edits = (back ? step.map(e => ({ ...e, from: e.to, to: e.from })).reverse() : step).filter(e => this.world.get(e.x, e.y, e.z) === e.from);
    to.push(step);
    if (edits.length) { this.world.apply(edits); this.sent?.(edits); }
    return edits.length;
  }
}
