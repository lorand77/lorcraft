// Armour: how much of a blow it stops, and how it wears. Four pieces, each in five materials (sim/items.ts).
import type { Bag } from './bag.ts';
import { OFF, WORN, WEAR } from './bag.ts';
import { itemOf, labelOf, type Slot } from './items.ts';

/** The part of every blow, bite and arrow that the pieces somebody wears stop, 0 to 1. */
export const stops = (worn: readonly Slot[]): number => worn.reduce((n, s) => n + (s && itemOf(s[0])?.armour?.stops || 0), 0);
export const wornOf = (b: Bag): Slot[] => b.s.slice(WORN, WORN + WEAR);
/** What gets through. rest: the part of a point that was left over last time, so that nothing gets lost in rounding. Something always gets through. */
export function through(b: Bag, hurt: number, rest: number): { hurt: number; rest: number } {
  const p = stops(wornOf(b)); if (!p) return { hurt, rest };
  const all = hurt * (1 - p) + rest, n = Math.max(1, Math.floor(all + 1e-9)); return { hurt: n, rest: Math.max(0, all - n) };
}
/** One blow wears every piece a little. Returns the names of those that broke. */
export function wearArmour(b: Bag): string[] {
  const out: string[] = []; for (let i = WORN; i < WORN + WEAR; i++) { const s = b.s[i]; if (s && b.wear(i)) out.push(labelOf(s).toLowerCase()); } return out;
}

export const isShield = (s: Slot): boolean => !!s && itemOf(s[0])?.tool?.kind === 'shield';
/** The place of the shield that goes up: the one in the hand, or else the one in the second hand. -1: none. */
export const shieldAt = (b: Bag, slot: number): number => isShield(b.s[slot]) ? slot : isShield(b.s[OFF]) ? OFF : -1;
/** Seconds until a raised shield stops anything, and for how long a blow with an axe knocks it down. Blows smaller than SMALL don't wear it. */
export const RAISE = .25, DOWN = 5, SMALL = 3;
/** A raised shield stops everything that comes from in front: half of the circle. at: who holds it, and which way they look; from: where the blow comes from. */
export const covers = (at: readonly number[], yaw: number, x: number, z: number): boolean => { const dx = x - at[0], dz = z - at[2], d = Math.hypot(dx, dz); return d > .01 && (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > 0; };
