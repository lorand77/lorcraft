// Sand and gravel that fall, and leaves that go when their tree is cut. Only survival, only on the server, and only next to
// something that changed: loose sand the world was made with stays until somebody touches it.
import { AIR, BARE_LOG, blockId, defOf, idOf, prop, WOOD_IDS } from '../world/blocks.ts';
import { breakEdits, type Cells } from '../world/placement.ts';
import { solidBoxesOf } from '../world/shapes.ts';
import type { Edit } from '../world/world.ts';

const REEDS = blockId('reeds');
const LOOSE = new Set([blockId('sand'), blockId('gravel')]);
export const isLoose = (c: number): boolean => LOOSE.has(idOf(c));
/** Loose blocks begin to fall through these, and can lie down in them: plants break, water makes room. Anything else holds up what lies on it. */
const opens = (c: number): boolean => { const k = defOf(c).kind; return c === AIR || k === 'liquid' || (k === 'plant' && idOf(c) !== REEDS) || k === 'moss' || k === 'lily' || k === 'weed' || k === 'fire'; };
const LEAF_OF = new Map(WOOD_IDS.map(w => [blockId(`${w}_log`), blockId(`${w}_leaves`)])), LOG_OF = new Map([...LEAF_OF].map(([a, b]) => [b, a]));
for (const [log, bare] of BARE_LOG) LEAF_OF.set(bare, LEAF_OF.get(log)!);          // without its bark it still holds them
/** How many steps through leaves (also across corners) a log holds them. */
export const HOLDS = 4;
const wild = (c: number, leaf: number): boolean => idOf(c) === leaf && !prop(c, 'placed');

/** The world with changes that are not made yet. */
export class Draft implements Cells {
  private readonly now = new Map<string, [x: number, y: number, z: number, cell: number]>(); private readonly w: Cells;
  constructor(w: Cells) { this.w = w; }
  inside(x: number, y: number, z: number): boolean { return this.w.inside(x, y, z); }
  get(x: number, y: number, z: number): number { return this.now.get(`${x},${y},${z}`)?.[3] ?? this.w.get(x, y, z); }
  set(x: number, y: number, z: number, c: number): void { this.now.set(`${x},${y},${z}`, [x, y, z, c]); }
  /** Takes away what stood on this block or hung on it. */
  loosen(x: number, y: number, z: number): void { for (const e of breakEdits(this, { x, y, z, cell: this.get(x, y, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 })) if (e.x !== x || e.y !== y || e.z !== z) this.set(e.x, e.y, e.z, AIR); }
  edits(): Edit[] { return [...this.now.values()].map(([x, y, z, to]) => ({ x, y, z, from: this.w.get(x, y, z), to })).filter(e => e.from !== e.to); }
}

/** A block in the air. y: its underside where it began; t: seconds since then. */
export interface Grain { id: number; x: number; y: number; z: number; t: number; cell: number }
/** How deep something has fallen after t seconds: faster and faster, up to 40 blocks a second. */
export const fallen = (t: number): number => t < 2.5 ? 8 * t * t : 50 + 40 * (t - 2.5);
/** What stops a falling block in this cell: the height of it, or null. Torches, plants, rails, webs and water don't. */
export function stopsAt(w: Pick<Cells, 'get'>, x: number, y: number, z: number): number | null {
  const c = w.get(x, y, z), l = c ? solidBoxesOf(c, (a, b, d) => w.get(x + a, y + b, z + d)) : []; return l.length ? y + Math.max(...l.map(b => b[4])) / 16 : null;
}
/** What happened in a step: changed blocks, blocks that began to fall and that are down, and where one broke. */
export interface Fall { edits: Edit[]; began: Grain[]; ended: number[]; broke: [x: number, y: number, z: number, cell: number][] }

export class Falling {
  readonly air = new Map<number, Grain>(); private next = 1;
  private readonly loose = new Map<string, [number, number, number]>(); private readonly leaves = new Map<string, [x: number, y: number, z: number, when: number]>();
  private readonly w: Cells;
  constructor(w: Cells) { this.w = w; }
  get busy(): boolean { return this.loose.size + this.leaves.size + this.air.size > 0; }

  /** This block was `from` until now. */
  wake(x: number, y: number, z: number, from: number, now: number): void {
    for (const u of [y, y + 1]) if (this.w.inside(x, u, z) && isLoose(this.w.get(x, u, z))) this.loose.set(`${x},${u},${z}`, [x, u, z]);
    const leaf = LEAF_OF.get(idOf(from)); if (leaf !== undefined && LEAF_OF.get(idOf(this.w.get(x, y, z))) !== leaf) this.cut(x, y, z, leaf, now);
  }
  /** A log is gone: which leaves around it does no other log hold? */
  private cut(x: number, y: number, z: number, leaf: number, now: number): void {
    const w = this.w, R = HOLDS * 2, S = R * 2 + 1, far = new Int8Array(S * S * S).fill(-1), is = new Uint16Array(S * S * S), log = LOG_OF.get(leaf)!, bare = BARE_LOG.get(log); let edge: number[] = [];
    for (let b = 0, i = 0; b < S; b++) for (let d = 0; d < S; d++) for (let a = 0; a < S; a++, i++) { if (!w.inside(x + a - R, y + b - R, z + d - R)) continue; const c = is[i] = w.get(x + a - R, y + b - R, z + d - R); if (idOf(c) === log || idOf(c) === bare) { far[i] = 0; edge.push(i); } }
    for (let n = 1; n <= HOLDS; n++) {
      const next: number[] = [];
      for (const i of edge) {
        const a = i % S, d = Math.floor(i / S) % S, b = Math.floor(i / S / S);
        for (let p = Math.max(0, b - 1); p <= Math.min(S - 1, b + 1); p++) for (let q = Math.max(0, d - 1); q <= Math.min(S - 1, d + 1); q++) for (let r = Math.max(0, a - 1); r <= Math.min(S - 1, a + 1); r++) { const j = (p * S + q) * S + r; if (far[j] < 0 && idOf(is[j]) === leaf) { far[j] = n; next.push(j); } }
      }
      edge = next;
    }
    for (let b = -HOLDS; b <= HOLDS; b++) for (let d = -HOLDS; d <= HOLDS; d++) for (let a = -HOLDS; a <= HOLDS; a++) {
      const i = ((b + R) * S + d + R) * S + a + R, k = `${x + a},${y + b},${z + d}`; if (far[i] < 0 && wild(is[i], leaf) && !this.leaves.has(k)) this.leaves.set(k, [x + a, y + b, z + d, now + 1 + Math.random() * 9]);
    }
  }

  /** What has lost its hold begins to fall (at most `most` heaps at once), and what falls goes on, also onto people. */
  step(dt: number, most = 300): Fall {
    const out: Fall = { edits: [], began: [], ended: [], broke: [] }; if (!this.loose.size && !this.air.size) return out;
    const w = new Draft(this.w); let n = 0;
    for (const g of [...this.air.values()].sort((a, b) => a.y - fallen(a.t) - b.y + fallen(b.t))) {
      const from = Math.floor(g.y - fallen(g.t) + 1e-6), to = g.y - fallen(g.t += dt); let at: number | null = null;
      if (stopsAt(w, g.x, from, g.z) !== null) for (at = from; at < from + 9 && stopsAt(w, g.x, at, g.z) !== null;) at++;                 // something came in its way: on top of it
      else for (let y = from - 1; y >= Math.floor(to); y--) { if (!w.inside(g.x, y, g.z)) { at = y + 1; break; } const s = stopsAt(w, g.x, y, g.z); if (s !== null) { at = s >= y + 1 ? y + 1 : y; break; } }
      if (at === null) continue;
      this.air.delete(g.id); out.ended.push(g.id); const c = w.inside(g.x, at, g.z) ? w.get(g.x, at, g.z) : -1;
      if (c >= 0 && opens(c)) { if (c !== AIR) w.loosen(g.x, at, g.z); w.set(g.x, at, g.z, g.cell); } else out.broke.push([g.x, at, g.z, g.cell]);            // on a torch, a slab, a rail: it breaks
    }
    for (const [k, [x, y, z]] of [...this.loose].sort((a, b) => a[1][1] - b[1][1])) {
      if (n++ >= most) break; this.loose.delete(k);
      if (!isLoose(w.get(x, y, z)) || !w.inside(x, y - 1, z) || !opens(w.get(x, y - 1, z))) continue;
      for (let u = y; isLoose(w.get(x, u, z)); u++) {                                                                                      // all that lies on it comes along
        const g: Grain = { id: this.next++, x, y: u, z, t: 0, cell: w.get(x, u, z) }; w.loosen(x, u, z); w.set(x, u, z, AIR); this.air.set(g.id, g); out.began.push({ ...g });
      }
    }
    out.edits = w.edits(); return out;
  }
  /** The leaves whose time has come. */
  rot(now: number): Edit[] {
    if (!this.leaves.size) return [];
    const w = new Draft(this.w);
    for (const [k, [x, y, z, when]] of this.leaves) if (now >= when) { this.leaves.delete(k); const c = w.get(x, y, z), id = idOf(c); if (LOG_OF.has(id) && wild(c, id)) { w.loosen(x, y, z); w.set(x, y, z, AIR); } }
    return w.edits();
  }

  /** Whatever falls or waits to fall in there is forgotten. Gives the numbers of what was in the air. */
  forget(within: (x: number, y: number, z: number) => boolean): number[] {
    const gone: number[] = []; for (const l of [this.loose, this.leaves]) for (const [k, [x, y, z]] of l) if (within(x, y, z)) l.delete(k);
    for (const g of this.air.values()) if (within(g.x, Math.floor(g.y - fallen(g.t)), g.z)) { this.air.delete(g.id); gone.push(g.id); } return gone;
  }

  /** For saving. */
  list(): { loose: number[]; leaves: number[]; air: number[] } { return { air: [...this.air.values()].flatMap(g => [g.x, Math.floor(g.y - fallen(g.t) + 1e-6), g.z, g.cell]), loose: [...this.loose.values()].flat(), leaves: [...this.leaves.values()].flatMap(l => l.slice(0, 3)) }; }
  load(v: unknown, now: number): void {
    const l = v as { loose?: unknown; leaves?: unknown; air?: unknown } | null, each = (a: unknown, f: (x: number, y: number, z: number) => void): void => { if (Array.isArray(a)) for (let i = 0; i + 2 < a.length; i += 3) if ([a[i], a[i + 1], a[i + 2]].every(Number.isInteger)) f(a[i], a[i + 1], a[i + 2]); };
    each(l?.loose, (x, y, z) => this.loose.set(`${x},${y},${z}`, [x, y, z])); each(l?.leaves, (x, y, z) => this.leaves.set(`${x},${y},${z}`, [x, y, z, now + 1 + Math.random() * 9]));
    if (Array.isArray(l?.air)) for (let i = 0; i + 3 < l.air.length; i += 4) { const [x, y, z, cell] = l.air.slice(i, i + 4) as number[]; if ([x, y, z, cell].every(Number.isInteger) && isLoose(cell)) this.air.set(this.next, { id: this.next++, x, y, z, t: 0, cell }); }
  }
}
