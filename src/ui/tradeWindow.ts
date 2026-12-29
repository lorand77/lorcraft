// The window at a trader's stall: sell metals for coins, or buy them. Big buttons, the same with a mouse and with fingers.
import type { Bag } from '../sim/bag.ts';
import { labelOf } from '../sim/items.ts';
import { has, priceOf, PRICES, type Mood } from '../sim/trade.ts';
import { el } from './el.ts';
import { drawItemIcon } from './icons.ts';

const picture = (id: string, size: number): HTMLElement => { const c = el('canvas'); drawItemIcon(c, id, size); return c; };
interface Row { id: string; icon: HTMLElement; what: HTMLElement; have: HTMLElement; sell: HTMLButtonElement; buy: HTMLButtonElement }
export class TradeWindow {
  readonly root: HTMLElement;
  private readonly title = el('h2'); private readonly says = el('p'); private readonly coins = el('b'); private readonly rows: Row[] = [];
  /** How many at a time. */
  private many = 1; private readonly amounts: [number, HTMLElement][];
  private readonly bag: () => Bag; private readonly known: () => ReadonlySet<string>; private mood: Mood = 0;

  constructor(bag: () => Bag, known: () => ReadonlySet<string>, deal: (what: string, sell: boolean, of: number) => void, close: () => void) {
    this.bag = bag; this.known = known;
    this.amounts = [1, 10].map(n => [n, el('button', { textContent: `${n} at a time`, onclick: () => { this.many = n; this.show(); } })]);
    const list = el('div', { className: 'goods' });
    for (const id of Object.keys(PRICES)) {
      const have = el('small'), r: Row = { id, icon: picture(id, 30), what: el('div', { className: 'what' }, el('span', { textContent: labelOf([id, 1]) }), have), have, sell: el('button', { onclick: () => deal(id, true, this.count(id, true)) }), buy: el('button', { onclick: () => deal(id, false, this.count(id, false)) }) };
      this.rows.push(r); list.append(r.icon, r.what, r.sell, r.buy);
    }
    this.root = el('div', { className: 'screen', id: 'trade' }, el('div', { className: 'panel' },
      el('div', { className: 'head' }, this.title, el('div', { className: 'purse' }, picture('coin', 26), this.coins), el('div', { className: 'amounts' }, ...this.amounts.map(a => a[1])), el('button', { className: 'close', textContent: '✕', title: 'Close', onclick: close })), this.says, list));
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) close(); });
  }
  /** How many a button sells or buys now: what is chosen, or less if you have less. Nothing is sold to you that you never had. */
  private count(id: string, sell: boolean): number { return !sell && !this.known().has(id) ? 0 : Math.min(this.many, sell ? has(this.bag(), id) : Math.floor(has(this.bag(), 'coin') / priceOf(id, this.mood).asks)); }
  greet(name: string, text: string, mood: Mood = 0): void { this.mood = mood; this.title.textContent = name; this.says.textContent = text; }
  show(): void {
    const b = this.bag(); this.coins.textContent = String(has(b, 'coin')); for (const [n, e] of this.amounts) e.classList.toggle('on', n === this.many);
    for (const r of this.rows) {
      const have = has(b, r.id), found = have > 0 || this.known().has(r.id); r.have.textContent = have ? `you have ${have}` : found ? '' : 'find one first'; for (const e of [r.icon, r.what]) e.classList.toggle('unknown', !found);
      for (const [e, sell] of [[r.sell, true], [r.buy, false]] as const) {
        const n = this.count(r.id, sell), k = Math.max(1, n), t = `${sell ? 'Sell' : 'Buy'} ${k}|${k * (sell ? priceOf(r.id, this.mood).gives : priceOf(r.id, this.mood).asks)}`; e.disabled = !n;
        if (e.dataset.t !== t) { e.dataset.t = t; const [word, price] = t.split('|'); e.replaceChildren(word, el('b', { textContent: `${sell ? '+' : '−'}${price}` }), picture('coin', 16)); }
      }
    }
  }
}
