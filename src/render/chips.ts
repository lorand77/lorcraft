// What you see when a block breaks: cracks that grow over it pixel by pixel, and small pieces in its own colours that fly off. Only a picture: the server knows
// nothing of it, and nothing here touches the graphics card (renderer.ts draws it), so the tests can run it.
import { Rng } from '../gen/noise.ts';
import { solidAt } from '../sim/arrow.ts';
import { defOf, prop } from '../world/blocks.ts';
import { drawnBoxes } from '../world/shapes.ts';
import type { World } from '../world/world.ts';
import { textureImage, TS } from './textures.ts';

/** Every side of a block has its own cracks, 16 x 16 points each, beside each other. A point is cracked once more of the digging is done than its number says; 255: never. */
export function crackPixels(seed = 4): Uint8Array {
  const W = TS * 6, out = new Uint8Array(W * TS).fill(255), r = new Rng(seed);
  for (let f = 0; f < 6; f++) {
    const put = (x: number, y: number, when: number): boolean => { if (x < 0 || y < 0 || x >= TS || y >= TS) return false; const i = f * TS + x + y * W; out[i] = Math.min(out[i], Math.round(Math.min(.97, when) * 254)); return true; };
    // A crack runs on in about one direction; now and then a thinner one leaves it. from: when it begins, slow: how much of the digging one step takes.
    const run = (x: number, y: number, way: number, from: number, slow: number, long: number, twigs: number): void => {
      for (let k = 0, at = from; k < long; k++, at += slow) {
        if (!put(Math.floor(x), Math.floor(y), at)) return;
        way += (r.next() - .5) * .75; const a = Math.cos(way), b = Math.sin(way), big = Math.max(Math.abs(a), Math.abs(b)); x += a / big; y += b / big;
        if (twigs && k > 1 && r.chance(.3)) run(x, y, way + (r.chance(.5) ? 1 : -1) * (.7 + r.next() * .7), at + .1 + r.next() * .2, slow * 1.1, 3 + r.int(5), twigs - 1);
      }
    };
    const x = 6 + r.next() * 4, y = 6 + r.next() * 4, first = r.next() * 6.28, arms = 5; for (let k = 0; k < arms; k++) run(x, y, first + k * 6.283 / arms + (r.next() - .5) * .5, .02 + k * .07, .055, 14, 2);
  }
  return out;
}

const shades = new Map<number, number[][]>();
/** Some points of a block's own pictures. */
export function coloursOf(cell: number): number[][] {
  const d = defOf(cell); let l = shades.get(d.id); if (l) return l; shades.set(d.id, l = []);
  const r = new Rng(d.id * 7 + 5); for (let k = 0; k < 120 && l.length < 24; k++) { const img = textureImage(k % 3 ? d.side : d.top), i = r.int(TS * TS) * 4; if (img && img[i + 3] > 127) l.push([img[i] / 255, img[i + 1] / 255, img[i + 2] / 255]); }
  return l;
}

interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; left: number; turn: number; spin: number; light: number; c: number[]; /** It rises instead of falling: 1 a spark, which glows; 2 smoke. */ up?: 1 | 2 }
/** So many pieces at once, at most: then the oldest go. */
export const MOST = 260;
const FALL = 17, FAR = 28;
const SMOKE = [[.42, .41, .4], [.3, .29, .29], [.58, .56, .54]];
const BLAZES = [[1, .86, .42], [1, .64, .16], [1, .44, .08], [.88, .26, .06]];
const SPARKS = [[1, .86, .42], [1, .66, .22], [1, .95, .75]], PALE = [[.93, .95, 1], [.78, .83, .9]];
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class Chips {
  readonly all: Chip[] = [];
  private readonly world: World; private readonly light: (x: number, y: number, z: number) => number;
  constructor(world: World, light: (x: number, y: number, z: number) => number) { this.world = world; this.light = light; }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, left: number, l: number[][]): void {
    if (this.all.length >= MOST) this.all.shift();
    this.all.push({ x, y, z, vx, vy, vz, size, left, turn: between(0, 6.28), spin: between(-7, 7), light: this.light(x, y, z), c: l[Math.floor(Math.random() * l.length)] });
  }
  private boxes(x: number, y: number, z: number, cell: number): readonly (readonly number[])[] { return drawnBoxes(cell, (a, b, c) => this.world.get(x + a, y + b, z + c)); }
  /** A block is gone: pieces from everywhere in it. from: where the eye is; far away nothing is made. */
  burst(x: number, y: number, z: number, cell: number, from: readonly number[]): void {
    const d = defOf(cell); if (!cell || d.kind === 'liquid' || Math.hypot(x - from[0], y - from[1], z - from[2]) > FAR) return;
    const l = coloursOf(cell); if (!l.length) return; let b = this.boxes(x, y, z, cell); if (!b.length) b = [[4, 0, 4, 12, 10, 12]];
    const small = d.kind !== 'cube' && d.kind !== 'log' && d.kind !== 'stairs' && d.kind !== 'slab';
    for (let k = small ? 10 : 28; k > 0; k--) {
      const q = b[k % b.length], [u, v, w] = [0, 1, 2].map(i => between(q[i], q[i + 3]) / 16);
      this.add(x + u, y + v, z + w, (u - .5) * 3.4 + between(-.6, .6), v * 1.6 + between(.4, 2), (w - .5) * 3.4 + between(-.6, .6), between(.045, .11), between(.45, 1), l);
    }
  }
  /** One piece jumps off the side one is digging at. n: which way that side looks. */
  scratch(x: number, y: number, z: number, cell: number, n: readonly number[]): void {
    const l = coloursOf(cell), b = this.boxes(x, y, z, cell); if (!l.length || !b.length) return; const q = b[Math.floor(Math.random() * b.length)];
    const p = [x, y, z].map((o, i) => o + (n[i] ? n[i] > 0 ? q[i + 3] / 16 + .04 : q[i] / 16 - .04 : between(q[i], q[i + 3]) / 16)), v = n.map(q => q * between(.6, 1.7) + between(-.7, .7));
    this.add(p[0], p[1], p[2], v[0], v[1] + between(.5, 1.6), v[2], between(.035, .075), between(.35, .7), l);
  }
  /** A jump hit throws sparks to all sides; a sweep draws a flat bow of them from one side to the other. from: who hit. */
  sparks(how: 'jump' | 'sweep', at: readonly number[], from: readonly number[], eye: readonly number[]): void {
    const [x, y, z] = at; if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > FAR) return; const way = Math.atan2(x - from[0], z - from[2]);
    if (how === 'jump') { for (let k = 0; k < 16; k++) { const a = k * .3927, v = between(1.6, 3.4); this.add(x, y + between(-.2, .3), z, Math.sin(a) * v, between(.6, 3), Math.cos(a) * v, between(.05, .1), between(.25, .5), SPARKS); } return; }
    const far = Math.max(.9, Math.hypot(x - from[0], z - from[2]) - .35);
    for (let k = 0; k < 22; k++) { const a = way + (k / 21 - .5) * 1.7; this.add(from[0] + Math.sin(a) * far, y + (k / 21 - .5) * .35, from[2] + Math.cos(a) * far, Math.cos(a) * 1.4, 1.5, -Math.sin(a) * 1.4, between(.05, .09), between(.18, .3), PALE); }
  }
  /** TNT goes off: fire and smoke to all sides. */
  bang(at: readonly number[], eye: readonly number[]): void {
    const [x, y, z] = at; if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > FAR * 2) return;
    for (let k = 0; k < 90; k++) { const a = between(0, 6.283), u = between(-.5, 1), v = between(2, 11), s = Math.sqrt(1 - Math.min(1, u * u)), smoke = k % 3 === 0; this.add(x, y, z, Math.sin(a) * s * v, u * v + 2, Math.cos(a) * s * v, smoke ? between(.2, .42) : between(.08, .2), between(.4, 1.3), smoke ? SMOKE : SPARKS); }
  }
  /** Flames on somebody who burns, from their feet (x, y, z) to their head. */
  aflame(x: number, y: number, z: number, eye: readonly number[], dt: number): void {
    if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > FAR) return;
    for (let n = dt * 260 + Math.random(); n >= 1 && this.all.length < MOST * .8; n--) {                    // yellow and broad below, red and thin above
      const a = between(0, 6.283), u = Math.random() * between(.45, 1), r = between(.2, .34) * (1 - u * .5); this.add(x + Math.sin(a) * r, y + .05 + u * 1.75, z + Math.cos(a) * r, -Math.sin(a) * .25, between(1, 2.1), -Math.cos(a) * .25, between(.06, .14) * (1 - u * .4), between(.2, .42), [BLAZES[Math.min(3, Math.floor((u + Math.random() * .35) * 4))]]);
      const q = this.all.at(-1)!; q.up = 1; q.light = 1;
    }
  }
  /** How far away the nearest fire is, as far as it was looked for lately; for its crackling. */ fire = Infinity;
  private looked = 0;
  /** Sparks and smoke of whatever burns near the eye. It doesn't know where the fires are: it looks at some places around by chance, often enough to find each a few times a second. */
  smolder(eye: readonly number[], dt: number): void {
    this.fire += dt * 12; this.looked = Math.min(900, this.looked + dt * 42000);
    for (; this.looked >= 1; this.looked--) {
      const x = Math.floor(eye[0] + between(-12, 13)), y = Math.floor(eye[1] + between(-8, 9)), z = Math.floor(eye[2] + between(-12, 13)), c = this.world.get(x, y, z); if (!c) continue;
      const k = defOf(c).kind; if (k !== 'fire' && !(k === 'camp' && prop(c, 'lit'))) continue; this.fire = Math.min(this.fire, Math.hypot(x + .5 - eye[0], y + .5 - eye[1], z + .5 - eye[2])); if (this.all.length > MOST * .6) continue;
      const camp = k === 'camp', wide = camp ? .28 : .1;
      if (Math.random() < (camp ? .35 : .8)) { this.add(x + between(wide, 1 - wide), y + between(.3, .9), z + between(wide, 1 - wide), between(-.3, .3), between(1, 2.3), between(-.3, .3), between(.025, .05), between(.5, 1.2), SPARKS); const q = this.all.at(-1)!; q.up = 1; q.light = 1; }
      if (Math.random() < (camp ? .6 : .55)) { this.add(x + between(.25, .75), y + between(.8, 1.1), z + between(.25, .75), between(-.12, .12), between(.6, 1.1), between(-.12, .12), between(.05, .12), camp ? between(2, 3.6) : between(1.1, 2.2), SMOKE); this.all.at(-1)!.up = 2; }
    }
  }
  step(dt: number): void {
    const w = this.world; let n = 0;
    for (const c of this.all) {
      c.left -= dt; if (c.left <= 0) continue;
      if (!c.up) c.vy -= FALL * dt; const x = c.x + c.vx * dt, y = c.y + c.vy * dt, z = c.z + c.vz * dt, half = c.size / 2;
      if (solidAt(w, x, c.y, c.z)) c.vx *= -.2; else c.x = x; if (solidAt(w, c.x, c.y, z)) c.vz *= -.2; else c.z = z;
      if (solidAt(w, c.x, y - half, c.z)) { const slow = Math.exp(-9 * dt); c.vy = 0; c.vx *= slow; c.vz *= slow; c.spin *= slow; } else c.y = y;
      c.turn += c.spin * dt; c.light = c.up === 1 ? 1 : Math.max(this.light(c.x, c.y, c.z), c.light - dt); this.all[n++] = c;
    }
    this.all.length = n;
  }
  /** For the graphics card: place (seen from the eye), size, colour, turn: 8 numbers each. They get smaller at the end. */
  pack(out: Float32Array, eye: { x: number; y: number; z: number }): number {
    this.all.forEach((c, i) => { const l = c.light; out.set([c.x - eye.x, c.y - eye.y, c.z - eye.z, c.size * Math.min(1, c.left / .22), c.c[0] * l, c.c[1] * l, c.c[2] * l, c.turn], i * 8); }); return this.all.length;
  }
}
