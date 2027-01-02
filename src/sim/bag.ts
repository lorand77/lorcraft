// What a player carries, and every move they can make with it. The browser does a move at once and tells the server,
// which does the same move on the real bag: same file, same result.
import { crafted, groupOf, is, layout, RECIPES } from './craft.ts';
import { cleanStack, FIRE, FUEL, itemOf, lasts, MELT, MIX, OVEN_SIZE, ovenTakes, READY, wornStack, type Slot, type Stack } from './items.ts';

/** Places: 0-8 hotbar, 9-35 bag, 36-44 crafting grid, 45 in the hand (on the mouse), 46-49 what you wear (head, body, legs, feet), 50 the second hand (anything), 51-77 the open crate (51-104 a double chest), or 51-54 the open furnace. */
export const PLACES = 36, GRID = 36, HAND = 45, WORN = 46, WEAR = 4, OFF = 50, SIZE = 51, CRATE = 51, CRATE_SIZE = 27;
export type Op =
  | ['click', place: number, right: boolean]                               // pick up, put down, swap; right: half, or just one
  | ['quick', place: number]                                               // straight to the other side
  | ['wear', place: number]                                                // puts armour on, and what you wore there back into its place
  | ['swap', place: number]                                                // into the second hand, and what was there back into its place
  | ['spread', places: number[]]                                           // what is in the hand, evenly over these places
  | ['gather', place: number]                                              // everything of the kind in the hand, into the hand
  | ['bring', from: number, to: number]                                    // a place of the bag changes with one of the hotbar
  | ['make', how: boolean | 'bag']                                          // false: one time, into the hand if it fits there; 'bag': one time, into the bag; true: as often as it goes, into the bag
  | ['lay', recipe: number]                                                // puts the things for a recipe into the grid; once more: for one more
  | ['throw', place: number, all: boolean]
  | ['close'];                                                             // everything in the grid and the hand goes back
const same = (a: Slot, b: Slot): boolean => !!a && !!b && a[0] === b[0] && itemOf(a[0])!.max > 1;
const shield = (s: Slot): boolean => !!s && itemOf(s[0])?.tool?.kind === 'shield';
/** May this go there? Where you wear armour only the piece that belongs there. */
const fits = (i: number, s: Slot): boolean => i < WORN || i >= OFF || !s || itemOf(s[0])?.armour?.on === i - WORN;
const maxOf = (s: Stack): number => itemOf(s[0])!.max;

export class Bag {
  s: Slot[] = Array.from({ length: SIZE }, () => null);
  crate: Slot[] | null = null;
  /** On the server: the right half of a double chest. The browser gets both halves as one `crate`. */
  second: Slot[] | null = null;
  /** How many places the open crate has. */
  get room(): number { return (this.crate?.length ?? 0) + (this.second?.length ?? 0); }
  /** Is it a furnace that is open? */
  get oven(): boolean { return this.crate?.length === OVEN_SIZE; }
  /** At a workbench: all 9 places of the grid. */
  wide = false;
  /** What the last move made in the grid, and whether that was mending two worn ones (for counting, server/deeds.ts). */
  made: { id: string; n: number; mended: boolean }[] = [];

  static from(v: unknown): Bag { const b = new Bag(); if (Array.isArray(v)) for (let i = 0; i < SIZE; i++) b.s[i] = cleanStack(v[i]); return b; }
  get(i: number): Slot { const k = i - CRATE, n = this.crate?.length ?? 0; return k < 0 ? this.s[i] : (k < n ? this.crate?.[k] : this.second?.[k - n]) ?? null; }
  set(i: number, v: Slot): void { const s = v && v[1] > 0 ? v : null; const k = i - CRATE, n = this.crate?.length ?? 0; if (k < 0) this.s[i] = s; else if (k < n) this.crate![k] = s; else if (this.second) this.second[k - n] = s; }
  private usable(i: number): boolean {
    if (!Number.isInteger(i) || i < 0) return false;
    if (i >= CRATE) return i < CRATE + this.room;
    return i < GRID || i >= WORN || (i < HAND && (this.wide || [0, 1, 3, 4].includes(i - GRID)));
  }
  get result(): Stack | null { return crafted(this.s.slice(GRID, HAND)); }

  /** Put something into places a to b: first onto the same things, then into empty places. Returns what didn't fit. */
  private fill(v: Stack, a: number, b: number): Slot {
    let n = v[1];
    for (let i = a; i < b && n; i++) { const q = this.get(i); if (same(q, v)) { const k = Math.min(n, maxOf(v) - q![1]); if (k > 0) { this.set(i, [q![0], q![1] + k]); n -= k; } } }
    for (let i = a; i < b && n; i++) if (!this.get(i)) { const k = Math.min(n, maxOf(v)); this.set(i, [v[0], k, ...v.slice(2)] as Stack); n -= k; }
    return n ? [v[0], n, ...v.slice(2)] as Stack : null;
  }
  /** Into the bag; onto the same things in the second hand first. */
  add(v: Stack): Slot { const left = same(this.s[OFF], v) ? this.fill(v, OFF, OFF + 1) : v; return left && this.fill(left, 0, PLACES); }
  /** Where the first of these is that a hand would use, the second hand first. -1: nowhere. */
  find(id: string): number { return this.s[OFF]?.[0] === id ? OFF : this.s.findIndex((s, i) => i < PLACES && s?.[0] === id); }
  /** Could this go onto that place, or into it, from the hand? */
  takes(i: number, s: Stack): boolean { const q = this.get(i); return this.usable(i) && fits(i, s) && (!this.oven || i < CRATE || ovenTakes(i - CRATE, s[0])) && (!q || (same(q, s) && q[1] < maxOf(s))); }
  /** Is there more of what the hand holds? */
  more(): boolean { const h = this.s[HAND]; for (let i = 0; h && i < CRATE + this.room; i++) if (this.usable(i) && same(this.get(i), h)) return true; return false; }
  /** Take n away from a place (building, eating). */
  take(i: number, n = 1): void { const q = this.get(i); if (q) this.set(i, q[1] > n ? [q[0], q[1] - n, ...q.slice(2)] as Stack : null); }
  /** One of a place becomes something else (a bucket is filled or emptied). Returns what didn't fit. */
  turn(i: number, id: string): Slot { this.take(i); if (!this.get(i)) { this.set(i, [id, 1]); return null; } return this.add([id, 1]); }
  /** The recipe book: lay things for a recipe into the grid. Nothing changes if something is missing. */
  private lay(i: number): boolean {
    const r = RECIPES[i], want = r && layout(r, this.wide); if (!want) return false;
    const before = this.s.slice(), grid = this.s.slice(GRID, HAND), there = want.every((q, k) => q ? is(grid[k]?.[0], q) : !grid[k]);
    let n = there ? Math.min(...grid.flatMap(s => s ? [s[1]] : [])) + 1 : 1;
    for (let k = GRID; k < HAND; k++) { const q = this.s[k]; this.s[k] = null; if (q && this.add(q)) { this.s = before; return false; } }
    for (const free = this.s.slice(); n > 0; n--) { if (this.layOut(want, n)) return true; this.s = free.slice(); }
    this.s = before; return false;
  }
  private layOut(want: (string | null)[], n: number): boolean {
    for (let k = 0; k < 9; k++) {
      const q = want[k]; if (!q) continue;
      const has = (id: string): number => this.s.slice(0, PLACES).reduce((m, s) => m + (s?.[0] === id ? s[1] : 0), 0), id = groupOf(q).reduce((a, b) => has(b) > has(a) ? b : a);
      if (has(id) < n || n > itemOf(id)!.max) return false;
      let left = n, more: Slot = null; for (let p = PLACES - 1; p >= 0 && left; p--) if (this.s[p]?.[0] === id) { const m = Math.min(left, this.s[p]![1]); more = this.s[p]; this.take(p, m); left -= m; }
      this.s[GRID + k] = more?.[2] || more?.[3] ? [id, n, ...more.slice(2)] as Stack : [id, n];
    }
    return true;
  }
  /** Could the grid be filled for this recipe now? */
  can(i: number): boolean { const b = new Bag(); b.s = this.s.slice(); b.wide = this.wide; return b.lay(i); }

  /** One more use of a tool, or one more blow on armour. Returns true when it breaks. */
  wear(i: number): boolean {
    const q = this.get(i), uses = q ? lasts(q) : 0; if (!q || !uses) return false;
    const w = (q[2] ?? 0) + 1; this.set(i, w >= uses ? null : wornStack(q[0], w, q[3])); return w >= uses;
  }

  /** Does a move. Returns what falls on the ground. */
  do(o: Op): Stack[] {
    const out: Stack[] = [], hand = this.s[HAND]; this.made = [];
    if (o[0] === 'click') {
      const i = o[1], q = this.get(i); if (!this.usable(i) || !fits(i, hand)) return out;
      if (hand && this.oven && i >= CRATE && !ovenTakes(i - CRATE, hand[0])) {            // only to take more of what is ready
        if (i === CRATE + READY && same(q, hand)) { const n = Math.min(o[2] ? 1 : q![1], maxOf(hand) - hand[1]); if (n > 0) { this.set(HAND, [hand[0], hand[1] + n]); this.take(i, n); } }
      } else if (!hand) { if (q) { const n = o[2] ? Math.ceil(q[1] / 2) : q[1]; this.set(HAND, [q[0], n, ...q.slice(2)] as Stack); this.take(i, n); } }
      else if (!q || same(q, hand)) { const n = Math.min(o[2] ? 1 : hand[1], maxOf(hand) - (q?.[1] ?? 0)); if (n > 0) { this.set(i, [hand[0], (q?.[1] ?? 0) + n, ...hand.slice(2)] as Stack); this.take(HAND, n); } }
      else { this.set(i, hand); this.set(HAND, q); }
    } else if (o[0] === 'quick') {
      const i = o[1], q = this.get(i); if (!this.usable(i) || !q) return out;
      if (this.oven && i < GRID) {
        const to = [...FUEL[q[0]] ? [FIRE] : [], MELT, MIX].filter(k => ovenTakes(k, q[0])); let left: Slot = q; this.set(i, null);
        for (const k of to) if (left) left = this.fill(left, CRATE + k, CRATE + k + 1);
        this.set(i, left); if (to.length) return out;
      }
      const on = i < GRID && !this.crate ? itemOf(q[0])?.armour?.on : undefined; if (on !== undefined && !this.s[WORN + on]) { this.s[WORN + on] = q; this.set(i, null); return out; }
      if (i < GRID && !this.crate && shield(q) && !this.s[OFF]) { this.s[OFF] = q; this.set(i, null); return out; }
      const [a, b] = i >= GRID ? [0, PLACES] : this.crate && !this.oven ? [CRATE, CRATE + this.room] : i < 9 ? [9, PLACES] : [0, 9];
      this.set(i, null); const left = this.fill(q, a, b); this.set(i, left);
    } else if (o[0] === 'wear') {
      const i = o[1], q = this.get(i), on = q && itemOf(q[0])?.armour?.on; if (!q || on === null || on === undefined || i >= PLACES || !this.usable(i)) return out;
      const was = this.s[WORN + on]; this.s[WORN + on] = q; this.set(i, was);
    } else if (o[0] === 'swap') {
      const i = o[1], q = this.get(i); if (!Number.isInteger(i) || i < 0 || i >= PLACES || !fits(OFF, q)) return out;
      const was = this.s[OFF]; this.s[OFF] = q; this.set(i, was);
    } else if (o[0] === 'bring') {
      const [, a, b] = o; if (a < 0 || a >= PLACES || b < 0 || b > 8) return out;
      [this.s[a], this.s[b]] = [this.s[b], this.s[a]];
    } else if (o[0] === 'spread') {
      if (!hand) return out;
      const l = o[1].filter((i, k, all) => all.indexOf(i) === k && this.takes(i, hand)).slice(0, hand[1]), each = Math.floor(hand[1] / l.length); let left = hand[1];
      for (const i of l) { const was = this.get(i)?.[1] ?? 0, n = Math.min(each, maxOf(hand) - was); this.set(i, [hand[0], was + n, ...hand.slice(2)] as Stack); left -= n; }
      this.take(HAND, hand[1] - left);
    } else if (o[0] === 'gather') {
      if (!hand) return out;
      for (const full of [false, true]) for (let i = 0; i < CRATE + this.room; i++) {                              // the small piles first
        const q = this.get(i), n = maxOf(hand) - this.s[HAND]![1]; if (!n || !this.usable(i) || !same(q, hand) || (q![1] === maxOf(hand)) !== full) continue;
        const k = Math.min(n, q![1]); this.set(HAND, [hand[0], this.s[HAND]![1] + k]); this.take(i, k);
      }
    } else if (o[0] === 'make') {
      for (let n = 0; n < (o[1] === true ? 64 : 1); n++) {
        const r = this.result, h = this.s[HAND]; if (!r) break;
        if (o[1] || (h && (!same(h, r) || h[1] + r[1] > maxOf(r)))) { const before = this.s.map(q => q && [...q] as Stack); if (this.add(r)) { this.s = before; break; } }
        else this.set(HAND, h ? [h[0], h[1] + r[1]] : r);
        this.made.push({ id: r[0], n: r[1], mended: this.s.some((q, i) => i >= GRID && i < HAND && q?.[0] === r[0]) }); for (let i = GRID; i < HAND; i++) this.take(i);
      }
    } else if (o[0] === 'lay') this.lay(o[1]);
    else if (o[0] === 'throw') {
      const i = o[1], q = i === HAND ? hand : this.get(i); if (!q || (i !== HAND && !this.usable(i))) return out;
      const n = o[2] ? q[1] : 1; out.push([q[0], n, ...q.slice(2)] as Stack); this.take(i, n);
    } else {
      for (let i = GRID; i <= HAND; i++) { const q = this.s[i]; if (!q) continue; this.s[i] = null; const left = this.add(q); if (left) out.push(left); }
      this.wide = false; this.crate = this.second = null;
    }
    return out;
  }
}
export function validOp(o: unknown): o is Op {
  if (!Array.isArray(o)) return false;
  const [k, a, b] = o as unknown[];
  return k === 'close' || (k === 'make' && (typeof a === 'boolean' || a === 'bag')) || ((k === 'quick' || k === 'lay' || k === 'wear' || k === 'swap' || k === 'gather') && Number.isInteger(a)) || ((k === 'click' || k === 'throw') && Number.isInteger(a) && typeof b === 'boolean')
    || (k === 'bring' && Number.isInteger(a) && Number.isInteger(b)) || (k === 'spread' && Array.isArray(a) && a.length > 0 && a.length <= 90 && a.every(Number.isInteger));
}
