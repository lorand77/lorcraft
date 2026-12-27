// The endless world: asks the workers for the columns around the player, nearest first, and forgets the far ones.
import type { WorldView } from './render/renderer.ts';
import type { ColumnData } from './net/protocol.ts';
import { unpack, type DesignFile } from './world/design.ts';
import { joinColumn } from './world/light.ts';
import { VOL, type Edit, type World } from './world/world.ts';
import type { Done, Job } from './worker.ts';

const AHEAD = 3;                                                // jobs waiting per worker: enough to stay busy, few enough to stay up to date
export class Pool {
  private readonly workers: { w: Worker; busy: number }[] = [];
  readonly done: Done[] = [];
  constructor(n: number, seed: number, houses: DesignFile[], fail: (e: unknown) => void) {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), me = { w, busy: 0 };
      w.onmessage = (e: MessageEvent<Done>) => { me.busy--; this.done.push(e.data); };
      w.onerror = e => fail(new Error(`world maker: ${e.message}`));
      w.postMessage({ kind: 'start', seed, houses } satisfies Job);
      this.workers.push(me);
    }
  }
  get free(): boolean { return this.workers.some(w => w.busy < AHEAD); }
  give(j: Job, move: ArrayBufferLike[] = []): void { const w = this.workers.reduce((a, b) => b.busy < a.busy ? b : a); w.busy++; w.w.postMessage(j, move as ArrayBuffer[]); }
}

export class Stream {
  /** How many columns you can see in every direction. */
  far: number;
  private readonly asked = new Set<string>();
  private readonly world: World; private readonly view: WorldView; private readonly pool: Pool;
  private order: [number, number][] = []; private orderFar = 0; private at = ''; private next = 0;
  constructor(world: World, view: WorldView, pool: Pool, far: number) { this.world = world; this.view = view; this.pool = pool; this.far = far; }

  /** Playing online: asks the server what people changed in a column (null: nothing). */
  changes: ((cx: number, cz: number) => Promise<ColumnData> | null) | null = null;
  private asking = 0; private askedAt = 0;
  /** Changes that arrived while their column was still being made. */
  private readonly late = new Map<string, number[]>();
  /** Blocks changed by somebody else: x, y, z, cell, ... */
  apply(e: number[]): void {
    const now: Edit[] = [], w = this.world;
    for (let i = 0; i < e.length; i += 4) {
      const [x, y, z, to] = [e[i], e[i + 1], e[i + 2], e[i + 3]], k = `${x >> 4},${z >> 4}`;
      if (w.ready(x, z)) { const from = w.get(x, y, z); if (from !== to) now.push({ x, y, z, from, to }); }
      else if (this.asked.has(k)) { let l = this.late.get(k); if (!l) this.late.set(k, l = []); l.push(x, y, z, to); }
    }
    if (now.length) w.apply(now);
  }

  /** Call once per picture. */
  update(x: number, y: number, z: number, ms: number): void {
    const cx = Math.floor(x) >> 4, cz = Math.floor(z) >> 4, w = this.world, end = performance.now() + ms;
    const done = this.pool.done;
    for (let n = 0; done.length && (n === 0 || performance.now() < end); n++) {
      const d = done.shift()!;
      if (d.kind === 'mesh') { this.view.put(d.key, d.stamp, d.at, d.mesh); continue; }
      const k = `${d.cx},${d.cz}`, late = this.late.get(k); this.asked.delete(k); this.late.delete(k);
      if (Math.max(Math.abs(d.cx - cx), Math.abs(d.cz - cz)) > this.far + 3) continue;          // you went another way
      w.addColumn(d.cx, d.cz, d.cells, d.light); joinColumn(w, d.cx, d.cz);
      if (late) this.apply(late);
    }
    if (this.orderFar !== this.far) {
      this.orderFar = this.far; this.order = []; this.at = '';
      const r = this.far + 1;                                    // one further than drawn: faces and light need their neighbours
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= (r + 0.5) * (r + 0.5) + 2 * r) this.order.push([a, b]);
      this.order.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]);
    }
    if (this.at !== `${cx},${cz}`) {
      this.at = `${cx},${cz}`; this.next = 0;
      for (const k of [...w.columns!]) { const [a, b] = w.columnAt(k); if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) > this.far + 3) { w.dropColumn(a, b); this.view.drop(a, b); } }
    }
    // Faces of what is here come before new land.
    this.view.order(this.pool, x, y, z, this.far * 16);
    for (; this.next < this.order.length && this.pool.free; this.next++) {
      const a = cx + this.order[this.next][0], b = cz + this.order[this.next][1], k = `${a},${b}`;
      if (w.ready(a * 16, b * 16) || this.asked.has(k)) continue;
      if (this.changes && (this.asking >= 8 || performance.now() - this.askedAt < 10)) break;    // not too many questions at once
      const answer = this.changes?.(a, b);
      this.asked.add(k);
      if (!answer) { this.pool.give({ kind: 'column', cx: a, cz: b, stored: w.storedIn(a, b) }); continue; }
      this.asking++; this.askedAt = performance.now();
      void answer.then(s => { this.asking--; this.pool.give({ kind: 'column', cx: a, cz: b, stored: s.map(([sy, c]) => [sy, unpack(c, VOL)]) }); });
    }
  }
  /** Is everything within r columns here? */
  around(x: number, z: number, r: number): boolean {
    const cx = Math.floor(x) >> 4, cz = Math.floor(z) >> 4;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (!this.world.ready((cx + a) * 16, (cz + b) * 16)) return false;
    return true;
  }
}
