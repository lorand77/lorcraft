// Horses: what makes each one different, how fast and how high it carries somebody, and how it comes to trust them.
// The server decides who sits on which; the browser of the rider moves the two of them with the same body as on foot (player.ts), only bigger.
import { defOf } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import { boxesOf, solidBoxesOf } from '../world/shapes.ts';
import { HORSE } from './animals.ts';

/** What is special about one horse. coat: its colour; quick, leap: 0 to MOST; trust: 0 to 100, the chance (in hundredths) that it lets you stay. */
export interface Tack { coat: number; quick: number; leap: number; trust: number; tame: boolean; saddle: boolean }
/** Stored by number: only add at the end. */
export const COATS = ['white', 'cream', 'chestnut', 'brown', 'black', 'grey', 'dark brown'];
export const MOST = 10;
/** Blocks a second (running on foot: 5.8), and blocks high with the button held to the end. */
export const speedOf = (t: Tack): number => 7 + t.quick * .5;
export const jumpOf = (t: Tack): number => 1.3 + t.leap * .24;
/** Tamed and saddled: it goes where its rider wants. */
export const steers = (t: Tack | null | undefined): t is Tack => !!t && t.tame && t.saddle;
/** Its feet are so far below the rider's (who sits), and the eyes of the rider so far above them. */
export const SEAT = .74, RIDER_EYE = 2.3;
/** Seconds until a jump is as high as it gets, and the part of it that a short press gives. */
export const WIND_UP = .8, HOP = .35;
export const leapOf = (t: Tack, held: number): number => { const f = Math.min(1, held / WIND_UP); return 1.2 + (jumpOf(t) - 1.2) * (f < .15 ? 0 : HOP + (1 - HOP) * f); };

/** What a horse likes, and how much trust that brings. Carrots also make tame ones have young. */
export const LIKES: Record<string, number> = { carrot: 10, apple: 10, wheat: 5 };
/** Trust after every try to stay on. */
export const TRY = 10;
const whole = (v: number): number => Math.max(0, Math.min(MOST, Math.round(v)));
/** A wild one: most are in the middle, few are very fast or jump very high. coat: the colour of its herd, which most of them share. */
export function wildHorse(chance: () => number, coat = -1): Tack {
  const any = (): number => whole((chance() + chance() + chance()) / 3 * MOST * 1.3 - MOST * .15);
  return { coat: coat >= 0 && chance() < .7 ? coat : Math.floor(chance() * COATS.length), quick: any(), leap: any(), trust: Math.floor(chance() * 20), tame: false, saddle: false };
}
/** A foal is about what its parents are, a little better or worse, and tame from the beginning. */
export function foalOf(a: Tack, b: Tack, chance: () => number): Tack {
  const mixed = (p: number, q: number): number => { const f = chance(); return whole(p * f + q * (1 - f) + (chance() - .5) * 5); }, c = chance();
  return { coat: c < .45 ? a.coat : c < .9 ? b.coat : Math.floor(chance() * COATS.length), quick: mixed(a.quick, b.quick), leap: mixed(a.leap, b.leap), trust: 100, tame: true, saddle: false };
}
/** From the database: only what makes sense. */
export function cleanTack(kind: number, v: unknown, chance: () => number): Tack | null {
  if (kind !== HORSE) return null; const t = v as Partial<Tack> | null, n = (q: unknown, most: number): number => Number.isFinite(q) ? Math.max(0, Math.min(most, Math.floor(q as number))) : 0;
  return t && typeof t === 'object' ? { coat: n(t.coat, COATS.length - 1), quick: n(t.quick, MOST), leap: n(t.leap, MOST), trust: n(t.trust, 100), tame: t.tame === true, saddle: t.saddle === true } : wildHorse(chance);
}

/** A rope: from which distance an animal comes after you, how far away it breaks, and how far from its post a tied one goes. */
export const ROPE = { slack: 3.5, breaks: 12, post: 4 };

// ---------- its neck ----------
/** How it holds its neck: where the neck begins (base: in front of the middle), how far it leans (less than 0: forward), where the head sits on it (up, front) and how the nose points (less than 0: down). */
export interface Neck { base: number; lean: number; up: number; front: number; nose: number }
/** lift: 1: upright, the chin drawn in, because something is in front of it. low: 1: stretched out below the eyes of its rider. */
export function neckOf(lift: number, low = 0, nod = 0): Neck {
  const mix = (a: number, b: number): number => a + (b - a) * lift, base = mix(.52, .44), lean = mix(-.62 - .5 * low, .2) + nod, nose = mix(-.38 - .1 * low, -1.25);
  return { base, lean, nose, up: 1.16 + .65 * Math.cos(lean), front: base + .07 - .65 * Math.sin(lean) };
}
/** The corners of the head that meet a wall first: up and forward from where it sits, when the nose points straight ahead. */
const HEAD = [[.06, .59], [-.13, .59], [.17, .24], [-.13, .24], [.3, .04]];
/** Is there something to be seen here that stops somebody? (A fence only as high as it looks.) */
function full(w: Pick<Cells, 'get'>, x: number, y: number, z: number): boolean {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z), c = w.get(bx, by, bz); if (!c || defOf(c).kind === 'liquid') return false;
  const near = (a: number, q: number, d: number): number => w.get(bx + a, by + q, bz + d); if (!solidBoxesOf(c, near).length) return false;
  return boxesOf(c, near).some(b => x >= bx + b[0] / 16 && x <= bx + b[3] / 16 && y >= by + b[1] / 16 && y <= by + b[4] / 16 && z >= bz + b[2] / 16 && z <= bz + b[5] / 16);
}
/** How far this horse must lift its head so that it is in no wall, 0 to 1. size: 1, or less for a foal. */
export function liftOf(w: Pick<Cells, 'get'>, x: number, y: number, z: number, yaw: number, size = 1, low = 0): number {
  const dx = Math.sin(yaw), dz = -Math.cos(yaw);
  for (const lift of [0, .25, .5, .75]) {
    const n = neckOf(lift, low), c = Math.cos(n.nose), s = Math.sin(n.nose);
    if (!HEAD.some(([a, b]) => { const up = (n.up + c * a + s * b) * size, on = (n.front - s * a + c * b) * size; return [-.13, 0, .13].some(q => full(w, x + dx * on - dz * q * size, y + up, z + dz * on + dx * q * size)); })) return lift;
  }
  return 1;
}
