// What traders buy and sell, each stall its own trade, and for how much. Every village pays its own prices, and they move: what is sold there
// often gets cheap, what is bought there gets dear, and both are forgotten in a few days. A stall that is bought empty has nothing to sell. What only
// few players have ever found is worth more everywhere.
// The browser does a trade at once and tells the server, which does the same on the real bag with the same prices.
import { hash } from '../gen/noise.ts';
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
  bread: { gives: 2, asks: 5, day: 4 }, cooked_beef: { gives: 2, asks: 6, day: 4 }, cooked_pork: { gives: 2, asks: 6, day: 4 }, cooked_mutton: { gives: 2, asks: 5, day: 4 }, cooked_chicken: { gives: 2, asks: 5, day: 4 }, oak_sapling: { gives: 0, asks: 3 }, saddle: { gives: 5, asks: 24 },
  beef: { gives: 1, asks: 3, day: 4 }, pork: { gives: 1, asks: 3, day: 4 }, mutton: { gives: 1, asks: 3, day: 4 }, chicken: { gives: 1, asks: 3, day: 4 },
  fur: { gives: 4, asks: 9 }, tusk: { gives: 5, asks: 11 }, leather: { gives: 2, asks: 5, day: 8 }, feather: { gives: 1, asks: 3, day: 8 }, arrow: { gives: 0, asks: 2 }, bow: { gives: 0, asks: 14 }, crossbow: { gives: 0, asks: 30 }, sulphur: { gives: 2, asks: 5 },
  glass: { gives: 0, asks: 2 }, white_cloth: { gives: 1, asks: 4, day: 8 }, bricks: { gives: 0, asks: 3 }, roof_tiles: { gives: 0, asks: 3 }, marble: { gives: 0, asks: 4 }, obsidian: { gives: 0, asks: 12 },
  lantern: { gives: 0, asks: 8 }, bell: { gives: 0, asks: 32 }, fossil: { gives: 1, asks: 2 }, shark_tooth: { gives: 7, asks: 15 }, sarcophagus: { gives: 50, asks: 90 },      // nobody can make a sarcophagus: they come from tombs
};
/** What anybody can buy, also who never had it: food, what fields and houses begin with, and arrows. Finding it is no feat, so it is not worth more either. */
export const OPEN: ReadonlySet<string> = new Set(['wheat', 'bread', 'carrot', 'potato', 'apple', 'cooked_beef', 'cooked_pork', 'cooked_mutton', 'cooked_chicken', 'beef', 'pork', 'mutton', 'chicken', 'wheat_seeds', 'oak_sapling',
  'saddle', 'arrow', 'glass', 'bricks', 'roof_tiles', 'white_cloth', 'lantern']);
/** May somebody who has had these things buy this one? */
export const open = (id: string, known: ReadonlySet<string>): boolean => OPEN.has(id) || known.has(id);
/** What each trade buys and sells, in the order of the window. At most twelve: they fit on a phone without scrolling. */
export const STOCK: Record<Trade, readonly string[]> = {
  smith: ['copper_ingot', 'iron_ingot', 'nickel_ingot', 'steel_ingot', 'nickel_steel_ingot', 'silver_ingot', 'gold_ingot', 'diamond', 'emerald', 'iron_pickaxe', 'iron_axe', 'steel_pickaxe'],
  farmer: ['wheat', 'bread', 'carrot', 'potato', 'apple', 'cooked_beef', 'cooked_pork', 'cooked_mutton', 'cooked_chicken', 'wheat_seeds', 'oak_sapling', 'saddle'],
  hunter: ['beef', 'pork', 'mutton', 'chicken', 'fur', 'tusk', 'leather', 'feather', 'arrow', 'bow', 'crossbow', 'sulphur'],
  builder: ['fossil', 'shark_tooth', 'white_cloth', 'glass', 'bricks', 'roof_tiles', 'marble', 'obsidian', 'lantern', 'bell', 'sarcophagus'],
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
/** The market of one village. p: how much more was sold there than bought lately, for each thing, from -FULL (dear) to FULL (cheap). Only whole
 *  numbers and one division: the browser and the server must come to the very same price. few: how much more a thing is worth, in hundredths, because
 *  not everybody has found it yet. */
export interface Market { seed: number; home: number; p: Map<string, number>; few: ReadonlyMap<string, number> }
/** At FULL a price is half of the usual one, at -FULL half as much again. DEPTH: so many coins of goods move it from the middle to an end. */
const FULL = 10000, DEPTH = 800, USUAL = [88, 94, 100, 100, 106, 112, 120];
/** What a village pays for this in quiet times, in hundredths of the price in the list. The highest is so little above the lowest that carrying
 *  things from one village to the next earns nothing. */
export function usual(seed: number, home: number, id: string): number { let h = 7; for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) | 0; return USUAL[hash(seed + 7100 | 0, home | 0, h) % USUAL.length]; }
/** So much one piece moves the market. */
const stepOf = (id: string): number => Math.max(25, Math.round(PRICES[id].asks * FULL / DEPTH));
/** How many of these the stall has: the usual number, and what was sold to it more than bought. At none the price is as high as it gets. */
export const stock = (id: string, m: Market): number => Math.round((FULL + (m.p.get(id) ?? 0)) / stepOf(id));
/** What only one player has ever had is worth RARE hundredths more, what all have had nothing more. found: how many have had it; of: how many play here. */
export const RARE = 20;
export const fewer = (found: number, of: number): number => of < 2 ? 0 : Math.round(RARE * (of - Math.max(1, Math.min(of, found))) / (of - 1));
/** What somebody gets for n of these, or pays for them, each one at the price of its moment; and how the market stands afterwards. */
export function sum(id: string, sell: boolean, n: number, mood: Mood, m?: Market): { coins: number; p: number } {
  const base = PRICES[id][sell ? 'gives' : 'asks'], u = m ? usual(m.seed, m.home, id) * (100 + (m.few.get(id) ?? 0)) : 10000, still = !m || (sell && PRICES[id].day !== undefined), step = m ? stepOf(id) * (sell ? 1 : -1) : 0;
  let p = m?.p.get(id) ?? 0, coins = 0; if (!base) return { coins, p };
  for (let i = 0; i < n; i++) {
    const one = Math.max(1, Math.round(base * u * (2 * FULL - (still ? 0 : p)) / (20000 * FULL))); coins += !mood ? one : sell ? Math.max(1, Math.floor(one * .6)) : Math.ceil(one * 1.5);
    p = Math.max(-FULL, Math.min(FULL, p + step));
  }
  return { coins, p };
}
/** How many of n somebody can buy: what they can pay, and what the stall has. */
export function buyable(coins: number, id: string, n: number, mood: Mood, m?: Market): number { if (m) n = Math.min(n, stock(id, m)); while (n > 0 && sum(id, false, n, mood, m).coins > coins) n--; return Math.max(0, n); }
/** 1: dearer here than elsewhere just now, -1: cheaper, 0: about as always. */
export function trend(id: string, m: Market): number { const f = usual(m.seed, m.home, id) * (100 + (m.few.get(id) ?? 0)) * (2 * FULL - (m.p.get(id) ?? 0)) / (20000 * FULL); return f >= 1.1 ? 1 : f <= .9 ? -1 : 0; }
/** Half of what was sold and bought is forgotten in a day: this many seconds pass between two calls. true: something changed. */
export const EASE = 60;
export function ease(p: Map<string, number>): boolean { const was = p.size; for (const [id, v] of p) { const w = Math.trunc(v * .966); if (w) p.set(id, w); else p.delete(id); } return was > 0; }
export const has = (b: Bag, id: string): number => b.s.slice(0, PLACES).reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0);
export function pay(b: Bag, id: string, n: number): void { for (let i = PLACES - 1; i >= 0 && n; i--) { const s = b.s[i]; if (s?.[0] === id) { const k = Math.min(n, s[1]); b.take(i, k); n -= k; } } }
/** How many of this somebody can still sell today. sold: what they sold today. */
export const wanted = (id: string, sold: ReadonlyMap<string, number>): number => !PRICES[id].gives ? 0 : PRICES[id].day === undefined ? 64 : Math.max(0, PRICES[id].day! - (sold.get(id) ?? 0));
/** Sells or buys up to n. known: what this player has had before; besides what is OPEN, nothing else is sold to them. of: the trade of the stall; sold: what they sold today, it is
 *  counted there. m: the market of the village, which the trade moves; without it the prices are those of the list. Returns how many it were; 0: nothing changed. */
export function trade(b: Bag, id: string, sell: boolean, n: number, mood: Mood, known: ReadonlySet<string>, of?: Trade, sold: Map<string, number> = new Map(), m?: Market): number {
  if (!Object.hasOwn(PRICES, id) || mood === 2 || (!sell && !open(id, known)) || (of && !STOCK[of].includes(id))) return 0;
  n = Math.min(n, 64); for (n = sell ? Math.min(n, has(b, id), wanted(id, sold)) : buyable(has(b, 'coin'), id, n, mood, m); n > 0; n--) {
    const before = b.s.slice(), { coins, p } = sum(id, sell, n, mood, m);
    if (sell) pay(b, id, n); else pay(b, 'coin', coins);
    if (!b.add(sell ? ['coin', coins] : [id, n])) { if (p) m?.p.set(id, p); else m?.p.delete(id); if (sell && PRICES[id].day !== undefined) sold.set(id, (sold.get(id) ?? 0) + n); return n; }
    b.s = before;                                                           // no room in the bag: try with one less
  }
  return 0;
}
