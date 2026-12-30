// What traders buy and sell, each stall its own trade, and for how much. Fixed for now: living prices come with the market (milestone 7).
// The browser does a trade at once and tells the server, which does the same on the real bag.
import { PLACES, type Bag } from './bag.ts';
import { mendedWith } from './craft.ts';

/** What a stall deals in. The first one of a village is always a smith. */
export type Trade = 'smith' | 'farmer' | 'hunter' | 'builder';
/** For one: what a trader gives you (0: they don't buy it), and what they ask. They always ask more, and nothing made of what they sell pays more than that
 *  cost: nobody gets rich by carrying things from one stall to the next. day: so many they take from you in one day, of what grows again. */
export const PRICES: Record<string, { gives: number; asks: number; day?: number }> = {
  copper_ingot: { gives: 2, asks: 4 }, iron_ingot: { gives: 3, asks: 6 }, nickel_ingot: { gives: 5, asks: 9 },
  steel_ingot: { gives: 5, asks: 9 }, nickel_steel_ingot: { gives: 12, asks: 20 },
  silver_ingot: { gives: 8, asks: 14 }, gold_ingot: { gives: 15, asks: 25 },
  diamond: { gives: 25, asks: 45 }, emerald: { gives: 30, asks: 55 },
  iron_pickaxe: { gives: 0, asks: 24 }, iron_axe: { gives: 0, asks: 24 }, steel_pickaxe: { gives: 0, asks: 36 },
  wheat_seeds: { gives: 0, asks: 1 }, wheat: { gives: 1, asks: 2, day: 8 }, carrot: { gives: 1, asks: 2, day: 8 }, potato: { gives: 1, asks: 2, day: 8 }, apple: { gives: 1, asks: 2, day: 8 },
  bread: { gives: 2, asks: 5, day: 4 }, cooked_beef: { gives: 2, asks: 6, day: 4 }, oak_sapling: { gives: 0, asks: 3 },
  fur: { gives: 4, asks: 9 }, tusk: { gives: 5, asks: 11 }, leather: { gives: 2, asks: 5, day: 8 }, feather: { gives: 1, asks: 3, day: 8 }, arrow: { gives: 0, asks: 2 }, bow: { gives: 0, asks: 14 }, crossbow: { gives: 0, asks: 30 }, sulphur: { gives: 2, asks: 5 },
  glass: { gives: 0, asks: 2 }, white_cloth: { gives: 1, asks: 4, day: 8 }, bricks: { gives: 0, asks: 3 }, roof_tiles: { gives: 0, asks: 3 }, marble: { gives: 0, asks: 4 }, obsidian: { gives: 0, asks: 12 },
  lantern: { gives: 0, asks: 8 }, bell: { gives: 0, asks: 32 }, fossil: { gives: 1, asks: 2 },
};
/** What each trade buys and sells, in the order of the window. At most twelve: they fit on a phone without scrolling. */
export const STOCK: Record<Trade, readonly string[]> = {
  smith: ['copper_ingot', 'iron_ingot', 'nickel_ingot', 'steel_ingot', 'nickel_steel_ingot', 'silver_ingot', 'gold_ingot', 'diamond', 'emerald', 'iron_pickaxe', 'iron_axe', 'steel_pickaxe'],
  farmer: ['wheat', 'bread', 'carrot', 'potato', 'apple', 'cooked_beef', 'wheat_seeds', 'oak_sapling'],
  hunter: ['fur', 'tusk', 'leather', 'feather', 'arrow', 'bow', 'crossbow', 'sulphur'],
  builder: ['fossil', 'white_cloth', 'glass', 'bricks', 'roof_tiles', 'marble', 'obsidian', 'lantern', 'bell'],
};
/** The trade of a village's stall number k. */
export const tradeOf = (seed: number, k: number): Trade => k === 0 ? 'smith' : (['farmer', 'hunter', 'builder'] as const)[(k - 1 + (seed >>> 4)) % 3];
/** Tools a smith sells to whoever knows the metal. */
const FORGED: Record<string, string[]> = { iron_ingot: ['iron_pickaxe', 'iron_axe'], steel_ingot: ['steel_pickaxe'] };
/** Which goods somebody learns about by having this thing: the metal or jewel itself, or what is made of it (tools, armour, shields, blocks). */
export function goodsOf(id: string): string[] {
  const block = id.replace(/_block$/, ''), all = [id, mendedWith(id), ...(block === id ? [] : [block, `${block}_ingot`]), ...(id.startsWith('tipped_') ? ['nickel_steel_ingot'] : [])];
  return [...new Set(all.flatMap(q => q === null ? [] : [q, ...(FORGED[q] ?? [])]))].filter(q => Object.hasOwn(PRICES, q));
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
export function priceOf(id: string, mood: Mood): { gives: number; asks: number } { const p = PRICES[id]; return mood ? { gives: p.gives && Math.max(1, Math.floor(p.gives * .6)), asks: Math.ceil(p.asks * 1.5) } : p; }
export const has = (b: Bag, id: string): number => b.s.slice(0, PLACES).reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
function pay(b: Bag, id: string, n: number): void { for (let i = PLACES - 1; i >= 0 && n; i--) { const s = b.s[i]; if (s?.[0] === id) { const k = Math.min(n, s[1]); b.take(i, k); n -= k; } } }
/** How many of this somebody can still sell today. sold: what they sold today. */
export const wanted = (id: string, sold: ReadonlyMap<string, number>): number => !PRICES[id].gives ? 0 : PRICES[id].day === undefined ? 64 : Math.max(0, PRICES[id].day! - (sold.get(id) ?? 0));
/** Sells or buys up to n. known: what this player has had before; nothing else is sold to them. of: the trade of the stall; sold: what they sold today, it is
 *  counted there. Returns how many it were; 0: nothing changed. */
export function trade(b: Bag, id: string, sell: boolean, n: number, mood: Mood, known: ReadonlySet<string>, of?: Trade, sold: Map<string, number> = new Map()): number {
  if (!Object.hasOwn(PRICES, id) || mood === 2 || (!sell && !known.has(id)) || (of && !STOCK[of].includes(id))) return 0; const p = priceOf(id, mood);
  for (n = Math.min(n, 64, sell ? Math.min(has(b, id), wanted(id, sold)) : Math.floor(has(b, 'coin') / p.asks)); n > 0; n--) {
    const before = b.s.slice();
    if (sell) pay(b, id, n); else pay(b, 'coin', n * p.asks);
    if (!b.add(sell ? ['coin', n * p.gives] : [id, n])) { if (sell && PRICES[id].day !== undefined) sold.set(id, (sold.get(id) ?? 0) + n); return n; }
    b.s = before;                                                           // no room in the bag: try with one less
  }
  return 0;
}
