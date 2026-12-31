// The window at a trader's stall: sell things for coins, or buy them; the smith also makes tools and armour better. Big buttons, the same with a mouse and with fingers.
import type { Bag } from '../sim/bag.ts';
import { BEST, BETTER, betterName, itemOf, KINDS_AT_ONCE, labelOf, levelOf, nameOf, suits, type Better } from '../sim/items.ts';
import { costs, full, LEVELS, RARE, rareFor, reaches } from '../sim/smithing.ts';
import { buyable, has, open, PRICES, stock, STOCK, sum, trend, wanted, type Market, type Mood, type Trade } from '../sim/trade.ts';
import { el } from './el.ts';
import { showSlot } from './bagWindow.ts';
import { drawItemIcon } from './icons.ts';

/** What one level does, in a few words. */
const DOES: Record<Better, string> = { edge: 'hurts 1 more', last: 'three tenths more use', shot: 'arrows hurt 1 more', quick: 'a seventh faster', push: 'throws them further back', loot: 'more often extra meat, fur and tusks', hunt: 'hurts wolves, bears, boars and players 2 more' };
const picture = (id: string, size: number): HTMLElement => { const c = el('canvas'); drawItemIcon(c, id, size); return c; };
interface Row { id: string; trend: HTMLElement; icon: HTMLElement; what: HTMLElement; have: HTMLElement; sell: HTMLButtonElement; buy: HTMLButtonElement }
export class TradeWindow {
  readonly root: HTMLElement;
  private readonly title = el('h2'); private readonly says = el('p'); private readonly coins = el('b'); private readonly rows: Row[] = []; private readonly list = el('div', { className: 'goods' }); private readonly more = el('p', { className: 'more' });
  private readonly legend = el('p', { className: 'legend' }, el('i', { className: 'dear', textContent: '▲' }), ' dearer than usual  ', el('i', { className: 'cheap', textContent: '▼' }), ' cheaper. Dear is what the stall has little of, and what few players have found.');
  /** How many at a time. */
  private many = 1; private readonly amounts: [number, HTMLElement][];
  private readonly bag: () => Bag; private readonly known: () => ReadonlySet<string>; private readonly sold: () => ReadonlyMap<string, number>; private readonly market: () => Market; private mood: Mood = 0; private of: Trade = 'smith'; private shown = '';

  constructor(bag: () => Bag, known: () => ReadonlySet<string>, sold: () => ReadonlyMap<string, number>, market: () => Market, deal: (what: string, sell: boolean, of: number) => void, close: () => void, improve: (place: number, what: Better) => void, level: () => number) {
    this.improve = improve; this.level = level;
    this.bag = bag; this.known = known; this.sold = sold; this.market = market;
    this.amounts = [1, 10].map(n => [n, el('button', { textContent: `${n} at a time`, onclick: () => { this.many = n; this.show(); } })]);
    for (const id of Object.keys(PRICES)) {
      const have = el('small'), trend = el('i'), r: Row = { id, trend, icon: picture(id, 30), what: el('div', { className: 'what' }, el('span', { textContent: labelOf([id, 1]) }), trend, have), have, sell: el('button', { onclick: () => deal(id, true, this.count(id, true)) }), buy: el('button', { onclick: () => deal(id, false, this.count(id, false)) }) };
      if (!PRICES[id].gives) r.sell.classList.add('none'); this.rows.push(r);
    }
    this.root = el('div', { className: 'screen', id: 'trade' }, el('div', { className: 'panel' },
      el('div', { className: 'head' }, this.title, el('div', { className: 'purse' }, picture('coin', 26), this.coins, this.learned), this.tab, el('div', { className: 'amounts' }, ...this.amounts.map(a => a[1])), el('button', { className: 'close', textContent: '✕', title: 'Close', onclick: close })), this.says, this.list, this.more, this.legend, this.forge));
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) close(); });
  }
  // the smith's other business: what you carry, and for the chosen one everything they can do to it
  private readonly level: () => number; private readonly learned = el('b', { className: 'xp' });
  private readonly improve: (place: number, what: Better) => void; private forging = false; private chosen = -1; private readonly forge = el('div', { className: 'forge' });
  private readonly tab = el('button', { className: 'tab', onclick: () => { this.forging = !this.forging; this.show(); } });
  private forgeShown(): void {
    const b = this.bag(), all = b.s.flatMap((s, i) => reaches(i) && s && suits(s[0], 'last') ? [i] : []); if (!all.includes(this.chosen)) this.chosen = all[0] ?? -1;
    if (!all.length) { this.forge.replaceChildren(el('p', { textContent: 'You have nothing with you that could be made better: bring a tool, a weapon, a shield or armour.' })); return; }
    const s = b.s[this.chosen]!, digs = ['pickaxe', 'axe', 'shovel'].includes(itemOf(s[0])!.tool?.kind ?? ''), coins = has(b, 'coin'), can = BETTER.filter(w => suits(s[0], w));
    const row = (what: Better): HTMLElement[] => {
      const n = levelOf(s, what), c = costs(s, what, this.mood), l = LEVELS[n], r = rareFor(s, what), few = !!r && has(b, r[0]) < r[1], e = el('button', { disabled: !c || c > coins || l > this.level() || few, onclick: () => this.improve(this.chosen, what) }, ...(c ? [`Step ${n + 1}`, el('b', { className: c > coins ? 'short' : '', textContent: `−${c}` }), picture('coin', 16), el('b', { className: l > this.level() ? 'xp short' : 'xp', textContent: `−${l}` }), ...(r ? [el('b', { className: few ? 'short' : '', textContent: `−${r[1]}` }), picture(r[0], 16)] : [])] : [n >= BEST ? 'As good as it gets' : full(s, what) ? 'Has two already' : 'Not possible'])); e.dataset.what = what;
      return [el('div', { className: 'what' }, el('b', { textContent: betterName(s[0], what) }), el('span', { className: 'levels', textContent: '◆'.repeat(n) + '◇'.repeat(BEST - n) }), ...(c ? [el('span', { className: 'rare', title: `The last step also takes ${RARE[what][1]} × ${labelOf([RARE[what][0], 1]).toLowerCase()}` }, `${RARE[what][1]} `, picture(RARE[what][0], 16))] : []), el('small', { textContent: what === 'edge' && digs ? 'digs a fifth faster' : DOES[what] })), e];
    };
    this.forge.replaceChildren(el('div', { className: 'mine' }, ...all.map(i => { const e = el('button', { className: `place${i === this.chosen ? ' on' : ''}`, onclick: () => { this.chosen = i; this.show(); } }); showSlot(e, b.s[i], 36); return e; })), el('p', { textContent: nameOf(s) }),
      el('small', { className: 'choose', textContent: `It costs coins and levels: you are at level ${this.level()}. The third step also takes what the small picture shows.` }),
      ...(can.length > KINDS_AT_ONCE ? [el('small', { className: 'choose', textContent: 'Choose well: one thing can have only two of these, and they stay.' })] : []), el('div', { className: 'jobs' }, ...can.flatMap(row)));
  }
  /** How many a button sells or buys now: what is chosen, or less if you have less. What isn't open to everybody is sold only to who had it before. */
  private count(id: string, sell: boolean): number { return !sell && !open(id, this.known()) ? 0 : Math.min(this.many, sell ? Math.min(has(this.bag(), id), wanted(id, this.sold())) : buyable(has(this.bag(), 'coin'), id, this.many, this.mood, this.market())); }
  greet(name: string, of: Trade, text: string, mood: Mood = 0, hand = -1): void { this.forging = false; this.chosen = hand; this.mood = mood; this.of = of; this.title.textContent = `${name}, ${of}`; this.says.textContent = text; }
  show(): void {
    const b = this.bag(); this.coins.textContent = String(has(b, 'coin')); this.learned.hidden = !this.forging; this.learned.textContent = String(this.level()); this.tab.hidden = this.of !== 'smith'; this.tab.textContent = this.forging ? 'Buy and sell' : 'Make better'; this.root.classList.toggle('forging', this.forging); this.forge.hidden = !this.forging; if (this.forging) { this.forgeShown(); return; }
    for (const [n, e] of this.amounts) e.classList.toggle('on', n === this.many);
    // what you never had isn't shown, only how many there are
    const all = STOCK[this.of], rows = all.filter(id => has(b, id) || open(id, this.known())).map(id => this.rows.find(r => r.id === id)!), less = all.length - rows.length, key = rows.map(r => r.id).join();
    if (key !== this.shown) { this.shown = key; this.list.replaceChildren(...rows.flatMap(r => [r.icon, r.what, r.sell, r.buy])); }
    this.more.textContent = !less ? '' : rows.length ? `${less} more thing${less > 1 ? 's' : ''} you haven't found yet` : `You haven't found any of the ${less} things sold here yet`;
    const market = this.market(); this.legend.hidden = !rows.length;
    for (const r of rows) {
      const up = trend(r.id, market); r.trend.textContent = up > 0 ? '▲' : up < 0 ? '▼' : ''; r.trend.className = up > 0 ? 'dear' : 'cheap'; r.trend.title = up > 0 ? 'Dearer than usual' : up < 0 ? 'Cheaper than usual' : '';
      const have = has(b, r.id), there = stock(r.id, market), full = PRICES[r.id].gives > 0 && !wanted(r.id, this.sold()); r.have.textContent = `${there || 'none'} here${full ? ' · enough for today' : have ? ` · ${have} yours` : ''}`;
      for (const [e, sell] of [[r.sell, true], [r.buy, false]] as const) {
        const n = this.count(r.id, sell), k = Math.max(1, n), t = `${sell ? 'Sell' : 'Buy'} ${k}|${sum(r.id, sell, k, this.mood, market).coins}`; e.disabled = !n;
        if (e.dataset.t !== t) { e.dataset.t = t; const [word, price] = t.split('|'); e.replaceChildren(word, el('b', { textContent: `${sell ? '+' : '−'}${price}` }), picture('coin', 16)); }
      }
    }
  }
}
