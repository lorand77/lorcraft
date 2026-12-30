// Structure designs (blueprints): a box of blocks saved as a file, plus the same packing for the autosaved world.
import { AIR, cellToText, rotateCell, textToCell } from './blocks.ts';
import { cellIndex, VOL, type Edit, type SectionPos, type World } from './world.ts';

/** Structure sites and their size limits, from the plan ("Reserved sites"): width, length, height. */
export const SITES: { id: string; label: string; size: [number, number, number] | null }[] = [
  { id: 'house', label: 'Village house or shop', size: [9, 9, 10] },
  { id: 'church', label: 'Village church', size: [9, 13, 20] },
  { id: 'well', label: 'Village well', size: [5, 5, 8] },
  { id: 'stall', label: 'Market stall', size: [3, 3, 5] },
  { id: 'vault', label: 'Vault ruin (or a room of it)', size: [100, 100, 30] },
  { id: 'tomb', label: 'Egyptian tomb', size: [15, 25, 10] },
  { id: 'shipwreck', label: 'Merchant shipwreck', size: [10, 30, 12] },
  { id: 'treasure', label: 'Buried treasure', size: [3, 3, 4] },
  { id: 'castle', label: 'Abandoned castle', size: [40, 40, 30] },
  { id: 'city', label: 'Pyramid for the lost city', size: [30, 30, 40] },
  { id: 'other', label: 'Something else (no limit)', size: null },
];
/** Does a box fit the site, turned either way? */
export function fitsSite(siteId: string, w: number, h: number, l: number): boolean {
  const s = SITES.find(q => q.id === siteId)?.size;
  return !s || (h <= s[2] && ((w <= s[0] && l <= s[1]) || (l <= s[0] && w <= s[1])));
}

export interface Packed { palette: string[]; runs: number[] }            // runs: count, palette number, count, ...
export interface DesignFile extends Packed { format: 1; name: string; site: string; size: [w: number, h: number, l: number] }
/** A design in memory. Cell order: x fastest, then z, then y. */
export interface Design { name: string; site: string; w: number; h: number; l: number; cells: Uint16Array }
export const MAX_DESIGN_CELLS = 128 * 128 * 128;

export function pack(cells: Uint16Array): Packed {
  const palette: string[] = [], index = new Map<number, number>(), runs: number[] = [];
  for (let i = 0; i < cells.length;) {
    let j = i + 1;
    while (j < cells.length && cells[j] === cells[i]) j++;
    let p = index.get(cells[i]);
    if (p === undefined) { index.set(cells[i], p = palette.length); palette.push(cellToText(cells[i])); }
    runs.push(j - i, p);
    i = j;
  }
  return { palette, runs };
}
export function unpack(p: Packed, length: number): Uint16Array {
  const out = new Uint16Array(length), pal = p.palette.map(textToCell);
  let at = 0;
  for (let i = 0; i < p.runs.length; i += 2) {
    const n = p.runs[i], c = pal[p.runs[i + 1]];
    if (!(n > 0) || c === undefined || at + n > length) throw new Error('Damaged block data');
    out.fill(c, at, at += n);
  }
  if (at !== length) throw new Error('Damaged block data');
  return out;
}

export type Corner = readonly [number, number, number];
export function boxOf(a: Corner, b: Corner): { min: Corner; w: number; h: number; l: number } {
  const min: Corner = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
  return { min, w: Math.abs(a[0] - b[0]) + 1, h: Math.abs(a[1] - b[1]) + 1, l: Math.abs(a[2] - b[2]) + 1 };
}
/** One side of a box: across which axis (0 x, 1 y, 2 z), and is it the far one (the bigger number)? */
export interface Side { axis: number; far: boolean }
/** The side of the box you look at. From outside the one in front of you, from inside the one behind which the world goes on. */
export function sideAt(a: Corner, b: Corner, eye: readonly number[], dir: readonly number[]): Side | null {
  const { min, w, h, l } = boxOf(a, b), size = [w, h, l];
  let t0 = -Infinity, t1 = Infinity, a0 = 0, a1 = 0;
  for (let k = 0; k < 3; k++) {
    const lo = min[k] - eye[k], hi = lo + size[k];
    if (Math.abs(dir[k]) < 1e-9) { if (lo > 0 || hi < 0) return null; continue; }
    const n = Math.min(lo / dir[k], hi / dir[k]), f = Math.max(lo / dir[k], hi / dir[k]);
    if (n > t0) { t0 = n; a0 = k; }
    if (f < t1) { t1 = f; a1 = k; }
  }
  if (t0 > t1 || t1 < 0) return null;
  return t0 >= 0 ? { axis: a0, far: dir[a0] < 0 } : { axis: a1, far: dir[a1] > 0 };
}
/** Moves one side of the box out (by > 0) or in. Never thinner than one block: then null. */
export function pushSide(a: Corner, b: Corner, s: Side, by: number): [Corner, Corner] | null {
  const { min, w, h, l } = boxOf(a, b), lo = [...min], hi = [min[0] + w - 1, min[1] + h - 1, min[2] + l - 1];
  if (s.far) hi[s.axis] += by; else lo[s.axis] -= by;
  return hi[s.axis] < lo[s.axis] ? null : [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]]];
}
export function copyDesign(world: World, a: Corner, b: Corner, name: string, site: string): Design {
  const { min, w, h, l } = boxOf(a, b);
  if (w * h * l > MAX_DESIGN_CELLS) throw new Error('That box is too big to save');
  const cells = new Uint16Array(w * h * l);
  let i = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) cells[i++] = world.get(min[0] + x, min[1] + y, min[2] + z);
  return { name, site, w, h, l, cells };
}
export const designToFile = (d: Design): DesignFile => ({ format: 1, name: d.name, site: d.site, size: [d.w, d.h, d.l], ...pack(d.cells) });
export function fileToDesign(f: DesignFile): Design {
  const [w, h, l] = f.size;
  if (f.format !== 1 || !(w > 0 && h > 0 && l > 0 && w * h * l <= MAX_DESIGN_CELLS)) throw new Error('Not a design file');
  return { name: f.name, site: f.site, w, h, l, cells: unpack(f, w * h * l) };
}
/** Turned clockwise, seen from above. */
export function rotateDesign(d: Design, q: number): Design {
  let r = d;
  for (let i = 0; i < (q & 3); i++) {
    const cells = new Uint16Array(r.cells.length), w = r.l, l = r.w;
    for (let y = 0; y < r.h; y++) for (let z = 0; z < r.l; z++) for (let x = 0; x < r.w; x++)
      cells[(r.l - 1 - z) + x * w + y * w * l] = rotateCell(r.cells[x + z * r.w + y * r.w * r.l], 1);
    r = { ...r, w, l, cells };
  }
  return r;
}
/** The edits that put a design into the world. clear: its empty cells also empty the world, except in the lowest
 *  layer: that is the floor, and clearing beside it would dig a trench around the building. */
export function pasteEdits(world: Pick<World, 'get'>, d: Design, at: Corner, clear: boolean): Edit[] {
  const out: Edit[] = [];
  let i = 0;
  for (let y = 0; y < d.h; y++) for (let z = 0; z < d.l; z++) for (let x = 0; x < d.w; x++) {
    const to = d.cells[i++];
    if (to === AIR && (!clear || y === 0)) continue;
    const wx = at[0] + x, wy = at[1] + y, wz = at[2] + z, from = world.get(wx, wy, wz);
    if (from !== to) out.push({ x: wx, y: wy, z: wz, from, to });
  }
  return out;
}

export interface WorldFile { format: 1; sections: ({ at: SectionPos } & Packed)[] }
export function worldToFile(world: World): WorldFile {
  return { format: 1, sections: [...world.edited.values()].map(at => ({ at, ...pack(world.changedCells(at)) })) };
}
/** Building ground: put the saved sections in. A generated world: keep them until their column is made. */
export function loadWorldFile(world: World, f: WorldFile): void {
  if (f.format !== 1) throw new Error('Not a world file');
  const ready = f.sections.map(s => ({ at: s.at, cells: unpack(s, VOL) }));   // read everything before changing anything
  for (const { at, cells } of ready) {
    if (world.columns) { world.store(at, cells); continue; }
    world.setSection(...at, cells);
    world.set(at[0] * 16, at[1] * 16, at[2] * 16, cells[cellIndex(0, 0, 0)]);  // counts as edited, so it is saved again
  }
}
