// The smith makes tools, weapons and armour better, for coins: a sharper edge, or so that they last longer. Three levels of each, every one dearer
// than the last. The browser does it at once and tells the server, which does the same on the real bag.
import { HAND, OFF, PLACES, WORN, type Bag } from './bag.ts';
import { BEST, edgeOf, hasEdge, lastOf, packed, SHIELDS, SUITS, TIERS, usesOf, wornStack, type Slot } from './items.ts';
import { has, pay, type Mood } from './trade.ts';

export type Better = 'edge' | 'last';
/** The first level of a thing of this material; the second costs twice, the third three times as much. */
const COST: Record<string, number> = { wooden: 4, stone: 6, leather: 8, copper: 10, iron: 16, roman: 16, steel: 28, nickel_steel: 45, diamond: 45, tipped: 60 };
const OTHERS: Record<string, number> = { bow: 14, crossbow: 20, loaded_crossbow: 20, shears: 10 };
const MATERIALS = [...TIERS, ...SUITS, ...SHIELDS.map(s => ({ id: s.id.replace('_shield', '') }))].map(t => t.id).sort((a, b) => b.length - a.length);
const costOf = (id: string): number => OTHERS[id] ?? COST[MATERIALS.find(m => id.startsWith(`${m}_`)) ?? ''] ?? 0;
export const levelOf = (s: Slot, what: Better): number => what === 'edge' ? edgeOf(s) : lastOf(s);
/** What the next level costs. 0: a smith can't do that, or no more. */
export function costs(s: Slot, what: Better, mood: Mood): number {
  if (!s || !usesOf(s[0]) || (what === 'edge' && !hasEdge(s[0])) || levelOf(s, what) >= BEST || mood === 2) return 0;
  const c = costOf(s[0]) * (levelOf(s, what) + 1); return mood ? Math.ceil(c * 1.5) : c;
}
/** Places of the bag from which a smith takes things: what you carry and what you wear. */
export const reaches = (place: number): boolean => Number.isInteger(place) && ((place >= 0 && place < PLACES) || (place >= WORN && place <= OFF && place !== HAND));
/** Makes it better and takes the coins. false: nothing changed. */
export function improve(b: Bag, place: number, what: Better, mood: Mood): boolean {
  const s = reaches(place) ? b.s[place] : null, c = costs(s, what, mood); if (!s || !c || has(b, 'coin') < c) return false;
  pay(b, 'coin', c); b.s[place] = wornStack(s[0], s[2] ?? 0, packed(edgeOf(s) + (what === 'edge' ? 1 : 0), lastOf(s) + (what === 'last' ? 1 : 0))); return true;
}
