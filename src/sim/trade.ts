// What traders buy and sell (metals, jewels, fur, tusks and fossil bones), and for how much. Fixed for now: living prices come with the market (milestone 7).
// The browser does a trade at once and tells the server, which does the same on the real bag.
import { PLACES, type Bag } from './bag.ts';
import { mendedWith } from './craft.ts';

/** For one ingot: what a trader gives you, and what they ask. They always ask more, and an alloy never pays more than its metals cost: nobody gets
 *  rich by carrying things from one stall to the next. */
export const PRICES: Record<string, { gives: number; asks: number }> = {
  copper_ingot: { gives: 2, asks: 4 }, iron_ingot: { gives: 3, asks: 6 }, nickel_ingot: { gives: 5, asks: 9 },
  steel_ingot: { gives: 5, asks: 9 }, nickel_steel_ingot: { gives: 12, asks: 20 },
  silver_ingot: { gives: 8, asks: 14 }, gold_ingot: { gives: 15, asks: 25 },
  diamond: { gives: 25, asks: 45 }, emerald: { gives: 30, asks: 55 },
  fur: { gives: 4, asks: 9 }, tusk: { gives: 5, asks: 11 }, fossil: { gives: 1, asks: 2 },
};
/** Which goods somebody learns about by having this thing: the metal or jewel itself, or what is made of it (tools, armour, shields, blocks). */
export function goodsOf(id: string): string[] {
  const block = id.replace(/_block$/, ''), all = [id, mendedWith(id), ...(block === id ? [] : [block, `${block}_ingot`]), ...(id.startsWith('tipped_') ? ['nickel_steel_ingot'] : [])];
  return all.filter((q): q is string => q !== null && Object.hasOwn(PRICES, q));
}
/** Remembers what is in this bag. Traders sell somebody only what they have had before. true: something new. */
export function learn(known: Set<string>, b: Bag): boolean {
  const was = known.size; if (was < GOODS) for (const s of b.s) if (s) for (const id of goodsOf(s[0])) known.add(id); return known.size > was;
}
const GOODS = Object.keys(PRICES).length;
/** How a village thinks of you, after you hurt somebody there: 0 fine, 1 everything costs more and brings less, 2 nobody trades with you. */
export type Mood = 0 | 1 | 2;
/** How much a village holds against you, and from when it feels like what. A point is forgotten every FORGET seconds of play. */
export const ANGER = { hit: 15, kill: 60, most: 150, dear: 5, refuse: 50 }, FORGET = 20;
export const moodOf = (points: number): Mood => points >= ANGER.refuse ? 2 : points >= ANGER.dear ? 1 : 0;
export function priceOf(id: string, mood: Mood): { gives: number; asks: number } { const p = PRICES[id]; return mood ? { gives: Math.max(1, Math.floor(p.gives * .6)), asks: Math.ceil(p.asks * 1.5) } : p; }
export const has = (b: Bag, id: string): number => b.s.slice(0, PLACES).reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
function pay(b: Bag, id: string, n: number): void { for (let i = PLACES - 1; i >= 0 && n; i--) { const s = b.s[i]; if (s?.[0] === id) { const k = Math.min(n, s[1]); b.take(i, k); n -= k; } } }
/** Sells or buys up to n. known: what this player has had before; nothing else is sold to them. Returns how many it were; 0: nothing changed. */
export function trade(b: Bag, id: string, sell: boolean, n: number, mood: Mood, known: ReadonlySet<string>): number {
  if (!Object.hasOwn(PRICES, id) || mood === 2 || (!sell && !known.has(id))) return 0; const p = priceOf(id, mood);
  for (n = Math.min(n, 64, sell ? has(b, id) : Math.floor(has(b, 'coin') / p.asks)); n > 0; n--) {
    const before = b.s.slice();
    if (sell) pay(b, id, n); else pay(b, 'coin', n * p.asks);
    if (!b.add(sell ? ['coin', n * p.gives] : [id, n])) return n;
    b.s = before;                                                           // no room in the bag: try with one less
  }
  return 0;
}
