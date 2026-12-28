// What traders buy and sell, and for how much. Fixed for now: living prices come with the market (milestone 7).
// The browser does a trade at once and tells the server, which does the same on the real bag.
import { PLACES, type Bag } from './bag.ts';

/** For one ingot: what a trader gives you, and what they ask. They always ask more, and an alloy never pays more than its metals cost: nobody gets
 *  rich by carrying things from one stall to the next. */
export const PRICES: Record<string, { gives: number; asks: number }> = {
  copper_ingot: { gives: 2, asks: 4 }, iron_ingot: { gives: 3, asks: 6 }, nickel_ingot: { gives: 5, asks: 9 },
  steel_ingot: { gives: 5, asks: 9 }, nickel_steel_ingot: { gives: 12, asks: 20 },
  silver_ingot: { gives: 8, asks: 14 }, gold_ingot: { gives: 15, asks: 25 },
};
export const has = (b: Bag, id: string): number => b.s.slice(0, PLACES).reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
function pay(b: Bag, id: string, n: number): void { for (let i = PLACES - 1; i >= 0 && n; i--) { const s = b.s[i]; if (s?.[0] === id) { const k = Math.min(n, s[1]); b.take(i, k); n -= k; } } }
/** Sells or buys up to n. Returns how many it were; 0: nothing changed. */
export function trade(b: Bag, id: string, sell: boolean, n: number): number {
  const p = Object.hasOwn(PRICES, id) ? PRICES[id] : null; if (!p) return 0;
  for (n = Math.min(n, 64, sell ? has(b, id) : Math.floor(has(b, 'coin') / p.asks)); n > 0; n--) {
    const before = b.s.slice();
    if (sell) pay(b, id, n); else pay(b, 'coin', n * p.asks);
    if (!b.add(sell ? ['coin', n * p.gives] : [id, n])) return n;
    b.s = before;                                                           // no room in the bag: try with one less
  }
  return 0;
}
