// The smith makes tools, weapons and armour better, for coins: a sharper edge, a stronger shot, or so that they last longer (the list: `Better` in items.ts).
// Three levels of each, every one dearer than the last, and at most two kinds on one thing. The browser does it at once and tells the server, which does the same on the real bag.
import { HAND, OFF, PLACES, WORN, type Bag } from './bag.ts';
import { BEST, BETTER, doneTo, KINDS_AT_ONCE, levelOf, SHIELDS, suits, SUITS, TIERS, usesOf, withLevel, wornStack, type Better, type Slot } from './items.ts';
import { levelAt, spend } from './learn.ts';
import { has, pay, type Mood } from './trade.ts';

/** The first level of a thing of this material; the second costs twice, the third three times as much. */
const COST: Record<string, number> = { wooden: 4, stone: 6, leather: 8, copper: 10, iron: 16, roman: 16, steel: 28, nickel_steel: 45, diamond: 45, tipped: 60 };
const OTHERS: Record<string, number> = { bow: 14, crossbow: 20, loaded_crossbow: 20, shears: 10, flint_and_steel: 8 };
const MATERIALS = [...TIERS, ...SUITS, ...SHIELDS.map(s => ({ id: s.id.replace('_shield', '') }))].map(t => t.id).sort((a, b) => b.length - a.length);
const costOf = (id: string): number => OTHERS[id] ?? COST[MATERIALS.find(m => id.startsWith(`${m}_`)) ?? ''] ?? 0;
/** These cost half as much again: they only help who fights. */
const DEAR: Better[] = ['loot', 'hunt'];
/** Has this two other kinds already? */
export const full = (s: Slot, what: Better): boolean => !levelOf(s, what) && doneTo(s).length >= KINDS_AT_ONCE;
export const isBetter = (v: unknown): v is Better => BETTER.includes(v as Better);
/** What the next level costs. 0: a smith can't do that, or no more. */
export function costs(s: Slot, what: Better, mood: Mood): number {
  if (!s || !usesOf(s[0]) || !suits(s[0], what) || full(s, what) || levelOf(s, what) >= BEST || mood === 2) return 0;
  const c = Math.ceil(costOf(s[0]) * (levelOf(s, what) + 1) * (DEAR.includes(what) ? 1.5 : 1)); return mood ? Math.ceil(c * 1.5) : c;
}
/** Levels of experience for the first, second and third step, whatever it is made of. */
export const LEVELS = [3, 6, 10];
/** What the last step takes besides coins and levels: something to go out for. */
export const RARE: Record<Better, readonly [id: string, n: number]> = { edge: ['silver_ingot', 2], last: ['steel_ingot', 2], shot: ['gold_ingot', 1], quick: ['gold_ingot', 1], push: ['sulphur', 3], loot: ['emerald', 1], hunt: ['tusk', 2] };
/** The same for the next step of this thing; null: only coins and levels. */
export const rareFor = (s: Slot, what: Better): readonly [id: string, n: number] | null => levelOf(s, what) === BEST - 1 ? RARE[what] : null;
/** Places of the bag from which a smith takes things: what you carry and what you wear. */
export const reaches = (place: number): boolean => Number.isInteger(place) && ((place >= 0 && place < PLACES) || (place >= WORN && place <= OFF && place !== HAND));
/** Makes it better and takes the coins, the levels of experience and, for the last step, something rare. false: nothing changed. */
export function improve(b: Bag, place: number, what: Better, mood: Mood, me: { xp: number }): boolean {
  const s = reaches(place) ? b.s[place] : null, c = costs(s, what, mood); if (!s || !c || has(b, 'coin') < c) return false; const l = LEVELS[levelOf(s, what)]; if (levelAt(me.xp) < l) return false; const r = rareFor(s, what); if (r && has(b, r[0]) < r[1]) return false;
  pay(b, 'coin', c); if (r) pay(b, ...r); me.xp = spend(me.xp, l); b.s[place] = wornStack(s[0], s[2] ?? 0, withLevel(s[3] ?? 0, what, levelOf(s, what) + 1)); return true;
}
