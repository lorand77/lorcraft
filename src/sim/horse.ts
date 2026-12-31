// Horses: what makes each one different, how fast and how high it carries somebody, and how it comes to trust them.
// The server decides who sits on which; the browser of the rider moves the two of them with the same body as on foot (player.ts), only bigger.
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
