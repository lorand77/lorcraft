// The bag, the crafting grid and the open crate. PC: click, right-click, Shift-click, double click, drag what you hold over several places.
// Phones: tap things and places, or drag them there.
import { stops, wornOf } from '../sim/armour.ts';
import { Bag, CRATE, CRATE_SIZE, GRID, HAND, OFF, PLACES, WEAR, WORN, type Op } from '../sim/bag.ts';
import { GROUP_NAMES, groupOf, layout, RECIPES } from '../sim/craft.ts';
import { ALLOYS, doneTo, FIRE, FUEL, hasRoom, itemOf, labelOf, lasts, levelOf, MELT, melts, MIX, nameOf, PIECES, READY, SMELT, SMELT_SECONDS, type Slot } from '../sim/items.ts';
import { el } from './el.ts';
import { drawItemIcon } from './icons.ts';

/** Fills a button with an item's picture, number and wear. Does nothing if it already shows that. */
export function showSlot(b: HTMLElement, s: Slot, size: number): void {
  const k = s ? `${s.join()}|${size}` : ''; if (b.dataset.k === k) return; b.dataset.k = k;
  if (!s) { b.replaceChildren(); b.title = ''; return; }
  const c = el('canvas'); drawItemIcon(c, s[0], size); b.replaceChildren(c); b.title = nameOf(s);
  if (s[1] > 1) b.append(el('span', { className: 'n', textContent: String(s[1]) }));
  if (s[3]) b.append(el('span', { className: 'better', textContent: '◆'.repeat(Math.max(...doneTo(s).map(w => levelOf(s, w)))) }));
  const uses = lasts(s); if (uses && s[2]) { const w = el('i', { className: 'wear' }), left = 1 - s[2] / uses; w.style.width = `${Math.max(6, left * 84)}%`; w.style.background = `hsl(${left * 120} 75% 48%)`; b.append(w); }
}
/** Flames for the furnace window, drawn here: small dots, wide below and pointed above. */
function flames(): HTMLCanvasElement {
  const c = el('canvas', { className: 'flames', width: 16, height: 14 }), g = c.getContext('2d')!;
  for (const [mid, tall, wide] of [[3, 8, 2.6], [8, 13, 3.6], [13, 9, 2.6]]) for (let y = 0; y < tall; y++) for (let x = 0; x < 16; x++) {
    const w = wide * Math.sqrt(1 - y / tall) * (y < 2 ? .86 : 1), d = Math.abs(x - mid + (y > tall * .6 ? .7 : 0)) / w; if (d < 1) { g.fillStyle = d < .4 && y < tall * .5 ? '#ffe08a' : d < .72 && y < tall * .75 ? '#f7a531' : '#dc5a1c'; g.fillRect(x, 13 - y, 1, 1); }
  }
  return c;
}
/** What the window needs to know about the open furnace. since: when it was told (performance.now()). */
export interface Fire { fuel: number; left: number; since: number }
/** A finger or button that is down. from: where it began; over: the places it went over; what: it carries the thing it began on, spreads what is in the hand, or drops one each. */
interface Drag { id: number; from: number; over: number[]; what: 'carry' | 'spread' | 'ones'; touch: boolean }
/** What everybody needs comes first in the recipe book, then tools, then the rest. */
const FIRST = ['workbench', 'stick', 'torch', 'furnace', 'crate', 'bed', 'bucket', 'ladder', 'rail', 'oak_planks', 'birch_planks', 'spruce_planks', 'maple_planks'];
export class BagWindow {
  readonly root: HTMLElement;
  private readonly places: [i: number, b: HTMLElement][] = []; private readonly result = el('button', { className: 'place result', title: '' });
  private readonly craft = el('div', { className: 'craft' }); private readonly grid = el('div', { className: 'places' }); private readonly crate = el('div', { className: 'places nine' });
  /** What the open crate is called. */
  called = 'Crate';
  private readonly title = el('h2'); private readonly hand = el('div', { id: 'inhand', hidden: true }); private readonly tip = el('div', { className: 'tip' }); private readonly toss = el('button', { textContent: 'Throw away' });
  /** What you wear. */ private readonly suit = el('div', { className: 'suit' }); private readonly stops = el('span');
  // the furnace
  private readonly oven = el('div', { className: 'oven' }); private readonly burning = el('div', { className: 'burning' }, flames()); private readonly done = el('i'); private readonly state = el('p');
  // the recipe book
  private open = false; private chosen = -1; private readonly book = el('div', { className: 'book', hidden: true }); private readonly how = el('div', { className: 'how' }); private readonly recipes = el('div', { className: 'recipes' });
  private readonly turn = el('button', { className: 'recipesbutton', textContent: 'Recipes' }); private readonly own = el('div'); private readonly entries: { b: HTMLElement; i: number }[] = [];
  private readonly find = el('input', { type: 'search', placeholder: 'Search', className: 'find', hidden: true });
  private readonly bag: () => Bag; private readonly phone: () => boolean;

  constructor(bag: () => Bag, move: (o: Op) => void, close: () => void, phone: () => boolean) {
    this.bag = bag; this.phone = phone;
    this.turn.onclick = () => { this.open = !this.open; this.chosen = -1; this.explain(null); this.find.value = ''; if (this.open) this.sort(); this.show(true); };
    this.find.oninput = () => { this.sort(); this.show(true); }; this.find.onkeydown = e => { if (e.key === 'Enter') this.find.blur(); };
    let later = 0; const finding = (on: boolean): void => { this.root.classList.toggle('finding', on); };       // the keyboard of a phone leaves little room: then only what was found shows
    this.find.onfocus = () => { clearTimeout(later); if (phone()) finding(true); }; this.find.onblur = () => { later = window.setTimeout(() => finding(false), 250); };        // not at once: a finger may just be tapping something
    this.book.append(this.how, this.recipes); this.fillBook(move);
    this.move = move;
    const place = (i: number): HTMLElement => {
      const b = el('button', { className: 'place' }); this.places.push([i, b]); this.at.set(b, i);
      b.onpointerdown = e => {
        e.preventDefault(); const held = bag().s[HAND], touch = e.pointerType === 'touch'; if (this.drag) return;
        if (touch) { this.drag = { id: e.pointerId, from: i, over: [i], what: held ? 'spread' : 'carry', touch }; this.timer = window.setTimeout(() => { this.drag = null; this.click(i, true); }, 380); return; }
        if (e.button === 0 && e.shiftKey) move(['quick', i]);
        else if (e.button === 0) { if (held) this.drag = { id: e.pointerId, from: i, over: [i], what: 'spread', touch }; else { move(['click', i, false]); this.last = { i, at: performance.now() }; } }
        else if (e.button === 2) { move(['click', i, true]); if (held) this.drag = { id: e.pointerId, from: i, over: [i], what: 'ones', touch }; }
      };
      return b;
    };
    addEventListener('pointermove', e => this.moved(e)); addEventListener('pointerup', e => this.dropped(e)); addEventListener('pointercancel', e => { if (this.drag?.id === e.pointerId) this.stop(); });
    for (let i = GRID; i < HAND; i++) this.grid.append(place(i));
    for (let i = CRATE; i < CRATE + 2 * CRATE_SIZE; i++) this.crate.append(place(i));
    const at = (k: number, name: string): HTMLElement => { const b = place(CRATE + k); b.classList.add(name); return b; };
    this.oven.append(el('div', { className: 'fireplace' }, at(MELT, 'melt'), at(MIX, 'mix'), this.burning, at(FIRE, 'fuel'), el('div', { className: 'ready' }, this.done), at(READY, 'result')), this.state);
    const five = el('div', { className: 'places five' }); for (let k = 0; k <= WEAR; k++) {
      const b = place(WORN + k), c = el('canvas'); drawItemIcon(c, `iron_${PIECES[k]?.id ?? 'shield'}`, 40); b.classList.add('worn'); b.style.backgroundImage = `linear-gradient(rgba(34, 38, 46, .8), rgba(34, 38, 46, .8)), url(${c.toDataURL()})`; five.append(b);
    }
    this.suit.append(five, this.stops);
    const main = el('div', { className: 'places nine' }), bar = el('div', { className: 'places nine hot' });
    for (let i = 9; i < PLACES; i++) main.append(place(i)); for (let i = 0; i < 9; i++) bar.append(place(i));
    this.result.onpointerdown = e => {                                      // on a phone nobody sees the hand: there it goes into the bag, and a finger that stays makes all of it
      e.preventDefault(); if (e.button !== 0) return; const touch = e.pointerType === 'touch', all = e.shiftKey || this.open; this.make(all || (touch ? 'bag' : false));
      clearTimeout(this.timer); if (touch && !all) this.timer = window.setTimeout(() => this.make(true), 380);
    };
    this.result.onpointerup = this.result.onpointercancel = () => clearTimeout(this.timer);
    this.toss.onclick = () => move(['throw', HAND, true]);
    this.craft.append(this.grid, el('div', { className: 'arrow', textContent: '➜' }), this.result, this.made);
    this.root = el('div', { className: 'screen', id: 'bag' }, el('div', { className: 'panel' }, el('div', { className: 'head' }, this.title, this.tip, this.toss, this.find, this.turn, el('button', { className: 'close', textContent: '✕', title: 'Close', onclick: close })),
      el('div', { className: 'sides' }, el('div', {}, this.craft, this.oven, this.crate, this.suit), this.own, this.book)));
    this.own.append(main, bar);
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) { if (bag().s[HAND]) move(['throw', HAND, e.button !== 2]); else close(); } });
    this.root.addEventListener('contextmenu', e => e.preventDefault());
    this.root.addEventListener('pointerover', e => { const t = (e.target as HTMLElement).closest('button')?.title; if (!phone()) this.tip.textContent = t ?? ''; });
    addEventListener('pointermove', e => { this.hand.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`; });
    document.body.append(this.hand);
  }
  private readonly at = new Map<Element, number>(); private drag: Drag | null = null; private timer = 0; private readonly move: (o: Op) => void;
  /** The place something was just taken from: a second click there gathers all of its kind. */
  private last = { i: -1, at: 0 };
  /** What was just made and went into the bag: beside the golden place, for in the recipe book one doesn't see the bag. */
  private readonly made = el('div', { className: 'made' }); private madeTimer = 0;
  private make(how: boolean | 'bag'): void {
    const b = this.bag(), r = b.result, count = (): number => b.s.reduce((n, s, i) => n + (r && s?.[0] === r[0] && (i < PLACES || i === OFF) ? s[1] : 0), 0); if (!r) return;
    const had = count(), held = b.s[HAND]?.[1] ?? 0; this.move(['make', how]); const now = count(), more = now - had; if (!more && (b.s[HAND]?.[1] ?? 0) !== held) return;      // it is on the mouse
    this.made.replaceChildren(...(more > 0 ? [el('b', { textContent: `+${more} ${labelOf(r)}` }), el('br'), `${now} in your bag`] : ['No room in your bag'])); clearTimeout(this.madeTimer); this.madeTimer = window.setTimeout(() => this.made.replaceChildren(), 2600);
  }
  /** A simple click. On phones a tap in the grid puts down only one. */
  private click(i: number, right: boolean): void {
    const b = this.bag(), h = b.s[HAND], again = this.last.i === i && performance.now() - this.last.at < 350; this.last = { i: -1, at: 0 };
    if (!right && h && again && !b.get(i) && b.more()) { this.move(['gather', i]); return; }
    this.move(['click', i, right || (this.phone() && !!h && i >= GRID && i < HAND)]); if (!right && !h) this.last = { i, at: performance.now() };
  }
  private stop(): void { clearTimeout(this.timer); const was = this.drag; this.drag = null; for (const [, e] of this.places) e.classList.remove('over', 'lifted'); if (was?.what === 'carry') this.hand.classList.remove('carried'); if (was) this.show(true); }
  private moved(e: PointerEvent): void {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; const b = this.bag(), t = document.elementFromPoint(e.clientX, e.clientY)?.closest('.place'), i = t ? this.at.get(t) ?? -1 : -1, h = b.s[HAND];
    if (d.what === 'carry') {                                               // a finger takes a thing along
      if (d.over.length < 2 && i === d.from) return; if (!b.get(d.from)) { this.stop(); return; }
      if (d.over.length < 2) { clearTimeout(this.timer); this.hand.classList.add('carried'); } d.over = [d.from, i]; for (const [k, p] of this.places) { p.classList.toggle('over', k === i && i !== d.from); p.classList.toggle('lifted', k === d.from); } this.show(true); return;
    }
    if (i < 0 || d.over.includes(i)) return; clearTimeout(this.timer); if (!h || !b.takes(i, h)) return;
    if (d.what === 'ones') { d.over.push(i); this.move(['click', i, true]); return; }
    if (d.over.length === 1 && !b.takes(d.from, h)) d.over = []; if (d.over.length < h[1]) { d.over.push(i); for (const [k, p] of this.places) p.classList.toggle('over', d.over.includes(k)); this.show(true); }
  }
  private dropped(e: PointerEvent): void {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; const to = d.over[1]; this.stop();
    if (d.what === 'ones') return;
    if (d.what === 'carry') { if (d.over.length < 2) this.click(d.from, false); else if (to >= 0 && to !== d.from) { this.move(['click', d.from, false]); this.move(['click', to, false]); if (this.bag().s[HAND]) this.move(['click', d.from, false]); } return; }
    if (d.over.length === 1 && d.over[0] === d.from) this.click(d.from, false); else this.move(['spread', d.over]);
  }
  /** The bag as it will be when you let go: while dragging you see the numbers at once. */
  private get shown(): Bag {
    const b = this.bag(), d = this.drag; if (d?.what !== 'spread' || d.over.length < 2) return b;
    const c = new Bag(); c.s = b.s.slice(); c.crate = b.crate && b.crate.slice(); c.wide = b.wide; c.do(['spread', d.over]); return c;
  }
  /** Which place the mouse is over (for throwing with Q). */
  get over(): number { for (const [i, b] of this.places) if (b.matches(':hover')) return i; return -1; }
  show(open: boolean): void {
    if (!open) { this.made.replaceChildren(); clearTimeout(this.timer); this.drag = null; this.hand.hidden = true; return; }
    const b = this.shown, carry = this.drag?.what === 'carry' && this.drag.over.length > 1 ? b.get(this.drag.from) : null, h = b.s[HAND], size = this.phone() ? 32 : 40; this.hand.hidden = carry ? false : !h || this.phone();
    const oven = b.oven; this.title.textContent = oven ? 'Furnace' : b.crate ? this.called : b.wide ? 'Workbench' : 'Bag'; this.craft.hidden = !!b.crate; this.crate.hidden = !b.crate || oven; this.oven.hidden = !oven; this.grid.classList.toggle('two', !b.wide);
    for (const [i, e] of this.places) { if (i < CRATE || b.crate) showSlot(e, b.get(i), size); if (i >= CRATE + CRATE_SIZE) e.hidden = i >= CRATE + b.room; }
    this.suit.hidden = !!b.crate; const worn = wornOf(b), part = Math.round(stops(worn) * 100); this.stops.textContent = part ? `Armour: stops ${part} %` : 'Armour: none';
    for (const [i, e] of this.places) if (i >= WORN && i <= OFF) { e.classList.toggle('full', !!b.s[i]); if (!b.s[i]) e.title = i === OFF ? 'Second hand: shield, torches, food...' : `Here goes: ${PIECES[i - WORN].label}`; }
    this.turn.hidden = !!b.crate; this.turn.classList.toggle('on', this.open); const book = this.open && !b.crate; this.book.hidden = !book; this.own.hidden = book; this.find.hidden = !book; this.tip.hidden = book && this.phone();
    if (book) for (const { b: e, i } of this.entries) e.classList.toggle('can', b.can(i));
    const r = b.result; showSlot(this.result, r, size); showSlot(this.hand, carry ?? h, 40); this.toss.hidden = !h;
    if (this.phone()) this.tip.textContent = h ? `In your hand: ${h[1]} ${nameOf(h)}. Tap a place.` : r ? `${nameOf(r)}. Tap it; hold: make all` : '';
  }

  // ---------- the furnace ----------
  /** Every picture: how far the melting is, and whether there is a fire. */
  heat(f: Fire | null): void {
    const s = this.bag().crate; if (!this.bag().oven || !s) return;
    const on = !!f && f.left > 0; this.burning.classList.toggle('on', on);
    this.done.style.width = `${on ? Math.max(0, Math.min(100, 100 * (1 - (f.left - (performance.now() - f.since) / 1000) / SMELT_SECONDS))) : 0}%`;
    const m = melts(s), only = s[MELT] ?? s[MIX], also = only && ALLOYS.find(a => a.of[0] === only[0]), name = (id: string): string => labelOf([id, 1]).toLowerCase(), more = (f?.fuel ?? 0) + (s[FIRE] ? s[FIRE][1] * FUEL[s[FIRE][0]] : 0);
    const text = m ? !hasRoom(s, m.out) ? 'Take out what is ready first.' : !on && !more ? 'It needs a fire: put coal or wood below the flames.' : `Makes: ${name(m.out)}. The fire lasts for ${more} more.`
      : also ? `Put ${name(also.of[1])} beside it to make a ${name(also.out)}.` : only ? 'This melts only together with something else.' : 'On top: ore, sand, raw meat, or two things for steel. Below the flames: coal or wood.';
    if (this.state.textContent !== text) this.state.textContent = text;
  }

  // ---------- the recipe book: everything there is; what you can make now comes first ----------
  private fillBook(move: (o: Op) => void): void {
    RECIPES.forEach((r, i) => {
      const b = el('button', { className: 'recipe', title: labelOf(r.out) }), c = el('canvas'); drawItemIcon(c, r.out[0], 34); b.append(c); if (r.out[1] > 1) b.append(el('span', { className: 'n', textContent: String(r.out[1]) }));
      b.onclick = () => { this.find.blur(); this.explain(i); if (this.bag().can(i)) move(['lay', i]); else this.show(true); };
      this.entries.push({ b, i });
    });
    const pictures = (l: HTMLElement, from: string[], out: string): void => { const one = (id: string): HTMLElement => { const c = el('canvas'); drawItemIcon(c, id, 26); c.title = labelOf([id, 1]); return c; }; l.append(...from.flatMap((id, i) => i ? ['+', one(id)] : [one(id)]), '➜', one(out)); };
    for (const a of ALLOYS) { const l = el('div', {}); l.dataset.names = [...a.of, a.out].map(id => labelOf([id, 1])).join(); pictures(l, a.of, a.out); this.melting.push(l); }
    for (const [a, z] of Object.entries(SMELT)) { const l = el('div', {}); l.dataset.names = [a, z].map(id => labelOf([id, 1])).join(); pictures(l, [a], z); this.melting.push(l); }
    this.fires.append(el('h3', { textContent: 'In a furnace' }), el('p', { textContent: `Two things side by side make steel. Fuel: ${Object.entries(FUEL).filter(([id]) => ['coal', 'oak_log', 'oak_planks', 'stick'].includes(id)).map(([id, n]) => `${labelOf([id, 1]).toLowerCase().replace('oak ', '')} (for ${n})`).join(', ')}.` }), this.furnace,
      el('h3', { textContent: 'Mending' }), el('p', { textContent: 'Lay two worn ones of the same kind together: they become one. Or a worn one with what it is made of (iron for iron, diamond for diamond tips): each piece brings back a quarter. A bow or crossbow only with another one.' }));
    this.explain(null);
  }
  private readonly fires = el('div'); private readonly furnace = el('div', { className: 'fires' }); /** What melts into what: while one searches, those that fit stand elsewhere. */ private readonly melting: HTMLElement[] = [];
  private sort(): void {
    const rank = (i: number): number => { const id = RECIPES[i].out[0], k = FIRST.indexOf(id); return k >= 0 ? k : itemOf(id)?.tool ? 50 : itemOf(id)?.armour ? 60 : 99; }; this.entries.sort((a, z) => rank(a.i) - rank(z.i) || a.i - z.i);
    const q = this.find.value.trim().toLowerCase();
    if (q) {                                                                   // first what is called so, then what is made with something called so
      const says = (t: string): boolean => t.toLowerCase().includes(q), named = this.entries.filter(e => says(labelOf(RECIPES[e.i].out))), uses = this.entries.filter(e => !named.includes(e) && (layout(RECIPES[e.i], true) ?? []).some(p => p && (says(GROUP_NAMES[p] ?? '') || groupOf(p).some(id => says(labelOf([id, 1]))))));
      const melted = this.melting.filter(d => says(d.dataset.names!));
      const part = (t: string, l: HTMLElement[], className = 'grid'): HTMLElement[] => l.length ? [el('h3', { textContent: t }), el('div', { className }, ...l)] : [], all = [...part('By name', named.map(e => e.b)), ...part('Made with it', uses.map(e => e.b)), ...part('In a furnace', melted, 'fires')];
      this.recipes.replaceChildren(...(all.length ? all : [el('p', { textContent: 'Nothing found.' })])); this.recipes.scrollTop = 0; return;
    }
    this.furnace.replaceChildren(...this.melting); const b = this.bag(), now = this.entries.filter(e => b.can(e.i)), rest = this.entries.filter(e => !now.includes(e)), part = (t: string, l: typeof now): HTMLElement[] => l.length ? [el('h3', { textContent: t }), el('div', { className: 'grid' }, ...l.map(e => e.b))] : [];
    this.recipes.replaceChildren(...part('You can make now', now), ...part(now.length ? 'Everything else' : 'Everything', rest), this.fires); this.recipes.scrollTop = 0;
  }
  /** Shows how one thing is made. */
  private explain(i: number | null): void {
    for (const e of this.entries) e.b.classList.toggle('on', e.i === i);
    if (i === null) { this.how.replaceChildren(el('p', { textContent: 'Tap something to see how it is made. If you have what it takes, it is laid out for you: then take it from the golden place.' })); return; }
    const r = RECIPES[i], small = layout(r, false), l = small ?? layout(r, true)!, need = new Map<string, number>(); for (const q of l) if (q) need.set(q, (need.get(q) ?? 0) + 1);
    const name = (q: string): string => GROUP_NAMES[q] ?? labelOf([q, 1]).toLowerCase(), has = (q: string): number => this.bag().s.reduce((n, s, k) => n + (s && k < HAND && groupOf(q).includes(s[0]) ? s[1] : 0), 0);
    const cells = l.map((q, k) => { const c = el('i'); if (small && (k % 3 === 2 || k > 5)) c.hidden = true; if (q) { const v = el('canvas'); drawItemIcon(v, groupOf(q)[0], 20); c.append(v); } return c; }), text = el('div');
    text.append(el('b', { textContent: `${labelOf(r.out)}${r.out[1] > 1 ? ` (${r.out[1]})` : ''}` }), el('br'), ...[...need].flatMap(([q, n], k) => { const h = has(q); return [k ? ', ' : '', el('span', { className: h < n ? 'less' : '', textContent: `${n} ${name(q)}${h < n ? ` (you have ${h})` : ''}` })]; }));
    if (!small) text.append(el('br'), el('span', { className: this.bag().wide ? '' : 'less', textContent: 'at a workbench' }));
    this.how.replaceChildren(el('div', { className: small ? 'mini two' : 'mini' }, ...cells), text);
  }
}
