// Everything drawn over the game: hotbar, start screen, block picker, design window, messages.
import { BLOCKS, defOf, type Group } from '../world/blocks.ts';
import { fitsSite, SITES } from '../world/design.ts';
import { fileName, type DesignInfo } from '../store.ts';
import type { Clothes } from '../sim/clothes.ts';
import { playersPanel } from './players.ts';
import { wardrobe } from './wardrobe.ts';
import { PACES, PRESETS, presetOf, type Preset, type Settings } from '../settings.ts';
import { CHOICES, type WorldRules } from '../net/protocol.ts';
import { nameOf, type Slot } from '../sim/items.ts';
import { showSlot } from './bagWindow.ts';
import { el } from './el.ts';
import { tapped } from '../input/touch.ts';
import { drawIcon } from './icons.ts';

const icon = (id: number, size: number): HTMLCanvasElement => { const c = el('canvas'); drawIcon(c, id, size); return c; };

const KEYS: [string, string][] = [
  ['W A S D', 'walk'], ['Space', 'jump, swim or fly up'], ['Shift', 'sneak, fly down'], ['W twice, or Q', 'run'], ['F, or Space twice', 'fly / walk'],
  ['Left click', 'break'], ['Right click', 'place, open doors'], ['Middle click', 'take the block you look at'], ['1–9, wheel', 'choose from the hotbar'],
  ['E', 'all blocks'], ['Z / Y', 'undo / redo'], ['C', 'mark a corner of your design'], ['R / T', 'move the side of the marked box you look at out / in'], ['X', 'remove the marks'], ['B', 'save and load designs'],
];
const LIFE_KEYS: [string, string][] = [
  ['W A S D', 'walk'], ['Space', 'jump, swim'], ['Shift', 'sneak'], ['W twice, or R', 'run'], ['Hold left click', 'dig, fight; with a spear, run first'], ['Hit while you fall', 'hurts half as much again'], ['Hold right click', 'bow, crossbow (then click), throw a spear, shield'], ['F', 'into your other hand, and back'], ['Right click', 'build, open, use, eat, put on armour'],
  ['E', 'bag and crafting'], ['1–9, wheel', 'choose from the hotbar'], ['Q', 'throw one away'], ['T or Enter', 'chat'], ['Middle click', 'hold the block you look at'], ['In the bag', 'right click: half, or just one'], ['Shift + click', 'move it over at once'], ['Drag', 'spread what you hold evenly'], ['Double click', 'take all of a kind'],
];
const LIFE_TOUCH: [string, string][] = [
  ['Left thumb', 'walk; push all the way to run'], ['Drag', 'look around'], ['Hold your finger still', 'dig there; bow, crossbow (then tap), throw a spear'], ['Tap', 'build, open, use, hit, eat, put on armour, take a shield'], ['Shield button', 'hold it to block; slide to turn'],
  ['▲', 'jump; hit while you fall, that hurts more'], ['▼', 'sneak'], ['Bag', 'things and crafting: tap a thing, then a place'], ['In the bag', 'hold: take half'],
];
const TOUCH_KEYS: [string, string][] = [
  ['Left thumb', 'walk; push all the way to run'], ['Drag', 'look around'], ['Tap', 'break that block, open doors'], ['Hold your finger still', 'place a block there'],
  ['Tap: break / place', 'swap the two'], ['▲', 'jump, fly up (twice: fly)'], ['▼', 'sneak, fly down'], ['Hotbar', 'tap a block to hold it'], ['Mark', 'two corners of your design; Bigger and Smaller move the side you look at'],
];
export interface UiActions {
  /** '' = the building ground. */
  name: string;
  /** Your name when playing online. */
  me: string;
  survival: boolean;
  settings: Settings;
  /** Is this a phone (or is somebody playing with fingers)? */
  phone(): boolean;
  /** What you wear, online. */
  clothes: { name: string; now(): Clothes; choose(c: Clothes): void } | null;
  /** The rules of the world, online in survival. mine: may you change them? */
  rules: { /** May others teleport to you? */ visits(on?: boolean): boolean; mine: boolean; now(): WorldRules; choose(what: keyof WorldRules, to: string): void } | null;
  /** Do you run this server? Then you see who plays here, and the code for joining. */
  runs: boolean;
  /** Opens a saved design in a survival world of its own. null: not from here. */
  tryOut: ((name: string) => void) | null;
  /** This is such a world. */
  trial: { name: string; free: boolean; say(command: string): void; mode(free: boolean): void; out(): void } | null;
  logout(): Promise<void>;
  /** A setting was changed. */
  change(): void;
  /** Go to a world ('' = the building ground). */
  go(name: string): Promise<void>;
  play(): void;
  choose(id: number): void;
  slot(i: number): void;
  save(name: string, site: string): Promise<string>;
  load(name: string, clear: boolean): Promise<void>;
  list(): Promise<DesignInfo[]>;
}
export type Screen = 'none' | 'start' | 'blocks' | 'designs' | 'settings' | 'bag' | 'trade' | 'chat' | 'sign' | 'dead';

export class Ui {
  screen: Screen = 'start';
  private readonly info = el('div', { id: 'info' }); private readonly bar = el('div', { id: 'bar' }); private readonly name = el('div', { id: 'name' });
  private readonly hint = el('div', { id: 'hint', hidden: true }); private readonly notes = el('div', { id: 'notes' }); private readonly water = el('div', { id: 'water' });
  private readonly start: HTMLElement; private readonly blocks: HTMLElement; private readonly designs: HTMLElement; private readonly options: HTMLElement;
  private readonly search = el('input', { placeholder: 'Search', type: 'search' });
  private readonly nameBox = el('input', { placeholder: 'Name, for example "small house"', maxLength: 48 }); private readonly site = el('select');
  private readonly boxText = el('p'); private readonly saveButton = el('button', { textContent: 'Save design', className: 'main' });
  private readonly tryButton = el('button', { hidden: true }); private readonly saved = el('div', { className: 'list' }); private readonly clear = el('input', { type: 'checkbox', checked: true });
  private box: [number, number, number] | null = null; private names: string[] = []; private readonly kinds = new Map<string, string>(); private nameTimer = 0; private overwrite = '';
  private readonly a: UiActions;

  constructor(a: UiActions) {
    this.a = a;
    const play = el('button', { textContent: 'Play', className: 'main big', onclick: () => a.play() });
    const other = el('input', { value: a.name || 'lorcraft', maxLength: 40, title: 'Every name is a different world' });
    const keys = (id: string, l: [string, string][]): HTMLElement => el('div', { className: `keys ${id}` }, ...l.map(([k, t]) => el('div', {}, el('b', { textContent: k }), ` ${t}`)));
    const settings = el('button', { type: 'button', textContent: 'Settings', onclick: () => this.show('settings') });
    this.start = el('div', { className: 'screen', id: 'start' }, el('div', { className: 'panel' }, el('h1', { textContent: 'LorCraft' }),
      el('p', { textContent: a.trial ? `Trying out "${a.trial.name}" in a world of its own. Nothing here is kept${a.trial.free ? ', except designs you save' : ''}.` : a.me ? `World "${a.name}". You are ${a.me}.` : a.name ? `World "${a.name}". Everything you build here is saved.` : 'Building ground: design houses, tombs and ships for the real world.' }),
      ...(a.trial ? [el('div', { className: 'row' }, play, settings, el('button', { textContent: 'Close', onclick: a.trial.out })), this.trialRows(a.trial)] : a.me ? [el('div', { className: 'row' }, play, settings, el('button', { textContent: 'Log out', onclick: () => void a.logout().catch(e => this.note((e as Error).message, true)) }))]
        : [el('div', { className: 'row' }, play, settings), el('form', { className: 'row', onsubmit: e => { e.preventDefault(); const n = fileName(other.value); if (n) void a.go(n); } }, other,
          el('button', { textContent: 'Go to this world' }), ...(a.name ? [el('button', { type: 'button', textContent: 'Building ground', onclick: () => void a.go('') })] : []))]),
      keys('mouse', a.survival ? LIFE_KEYS : KEYS.concat(a.name && !a.me ? [['G', 'visit the next structure (only for testing)']] : [])), keys('fingers', a.survival ? LIFE_TOUCH : TOUCH_KEYS)));
    document.body.classList.toggle('survival', a.survival);
    this.options = this.makeSettings();

    const groups = new Map<Group, HTMLElement>();
    for (const b of BLOCKS) {
      if (b.name === 'air' || !b.breakable || b.kind === 'fire') continue;
      let g = groups.get(b.group); if (!g) groups.set(b.group, g = el('div', { className: 'grid' }));
      const cell = el('button', { className: 'cell', title: b.label, onclick: () => a.choose(b.id) }, icon(b.id, 44));
      cell.dataset.label = b.label.toLowerCase(); g.append(cell);
    }
    this.search.oninput = () => {
      const q = this.search.value.trim().toLowerCase();
      for (const g of groups.values()) {
        let any = false;
        for (const c of g.children as HTMLCollectionOf<HTMLElement>) { const on = c.dataset.label!.includes(q); c.hidden = !on; any ||= on; }
        (g.parentElement as HTMLElement).hidden = !any;
      }
    };
    this.blocks = el('div', { className: 'screen' }, el('div', { className: 'panel wide' }, el('div', { className: 'head' }, el('h2', { textContent: 'Blocks' }), this.search, this.close()),
      el('div', { className: 'scroll' }, ...[...groups].map(([n, g]) => el('section', {}, el('h3', { textContent: n }), g)))));

    this.site.append(...SITES.map(s => el('option', { value: s.id, textContent: s.label + (s.size ? ` (up to ${s.size[0]} × ${s.size[1]}, ${s.size[2]} high)` : '') })));
    this.nameBox.oninput = this.site.onchange = () => this.refreshSave();
    this.saveButton.onclick = () => void this.doSave();
    this.nameBox.onkeydown = e => { if (e.key === 'Enter' && !this.saveButton.disabled) void this.doSave(); };
    this.designs = el('div', { className: 'screen' }, el('div', { className: 'panel' }, el('div', { className: 'head' }, el('h2', { textContent: 'Designs' }), this.close()),
      el('h3', { textContent: 'Save what you marked' }), this.boxText, this.nameBox, this.site, el('div', { className: 'two' }, this.saveButton, this.tryButton),
      el('h3', { textContent: 'Load' }), this.saved, el('label', {}, this.clear, ' Empty space in the design also clears the ground')));

    this.bar.append(...Array.from({ length: 9 }, (_, i) => tapped(el('button', { className: 'slot' }), () => a.slot(i))));
    this.bar.append(this.off); document.body.append(this.water, el('div', { id: 'cross' }), this.info, this.name, this.bar, this.hint, this.notes, this.start, this.blocks, this.designs, this.options, this.offline);
    for (const s of [this.blocks, this.designs]) s.addEventListener('mousedown', e => { if (e.target === s) a.play(); });
    this.show('start');
  }
  /** Windows of survival: the bag, the chat, dying. */
  private readonly more = new Map<Screen, HTMLElement>();
  addScreen(s: Screen, e: HTMLElement): void { e.hidden = true; this.more.set(s, e); document.body.append(e); }
  private close(): HTMLElement { return el('button', { className: 'close', textContent: '✕', title: 'Close', onclick: () => this.a.play() }); }
  private readonly offline = el('div', { id: 'offline', hidden: true, textContent: 'No connection. Trying again...' });
  /** The server says that the rules are different now. */
  rulesChanged(): void { this.redrawSettings(); }
  setOnline(on: boolean): void { this.offline.hidden = on; }

  private makeSettings(): HTMLElement {
    const s = this.a.settings, redraw: (() => void)[] = [], changed = (): void => { this.a.change(); for (const f of redraw) f(); };
    const slider = (label: string, key: 'far' | 'sharp' | 'mouse' | 'touch' | 'volume', min: number, max: number, step: number, say: (v: number) => string): HTMLElement => {
      const v = el('b'), i = el('input', { type: 'range', min: String(min), max: String(max), step: String(step) });
      i.oninput = () => { s[key] = +i.value; changed(); };
      let was = s[key]; i.addEventListener('pointerdown', () => { was = s[key]; }); i.addEventListener('pointercancel', () => { s[key] = was; changed(); });      // the finger only wanted to scroll
      redraw.push(() => { i.value = String(s[key]); v.textContent = say(s[key]); });
      return el('label', { className: `set ${key}` }, el('span', { textContent: label }), i, v);
    };
    const check = (label: string, key: 'shadows' | 'hop' | 'tapPlaces'): HTMLElement => {
      const i = el('input', { type: 'checkbox' }); i.onchange = () => { s[key] = i.checked; changed(); }; redraw.push(() => { i.checked = s[key]; });
      return el('label', { className: 'set check' }, i, ` ${label}`);
    };
    const presets = (Object.keys(PRESETS) as Preset[]).map(k => { const b = el('button', { textContent: k[0].toUpperCase() + k.slice(1), onclick: () => { Object.assign(s, PRESETS[k]); changed(); } }); redraw.push(() => b.classList.toggle('main', presetOf(s) === k)); return b; });
    const paces = PACES.map(n => { const b = el('button', { textContent: n ? `${n}` : 'No limit', onclick: () => { s.fps = n; changed(); } }); redraw.push(() => b.classList.toggle('main', s.fps === n)); return b; });
    // the rules of the world: whoever runs the server chooses, the others only read them
    const world: HTMLElement[] = [], mine: HTMLElement[] = [], r = this.a.rules, said: Record<string, Record<string, [string, string]>> = {
      pvp: { '': ['Fighting between players', ''], on: ['Everywhere', 'Players can hurt each other everywhere.'], villages: ['Not in villages', 'Players can hurt each other, but not in villages.'], off: ['Nowhere', 'Players can\'t hurt each other.'] },
      death: { '': ['When you die', ''], grave: ['Things in a grave', 'Your things and your experience wait in a grave where you died.'], keep: ['Keep everything', 'You keep all your things and your experience.'] },
      graves: { '': ['Opening graves', ''], all: ['Everybody', 'Every player can open every grave.'], owner: ['Only their owner', 'Nobody can open the grave of another player.'] },
      tp: { '': ['Teleporting', ''], off: ['Off', 'Nobody can teleport.'], players: ['To players', 'Type /tp and a name in the chat to go to another player.'], anywhere: ['Anywhere', 'Type in the chat: /tp and a name, /tp bed, or /tp X Z.'] },
      fire: { '': ['Fire', ''], on: ['Burns everywhere', 'Fire spreads over wood, leaves, cloth and grass, and can burn houses and villages down for good.'], villages: ['Not in villages', 'Fire spreads, but nothing burns in villages.'], still: ['Doesn\'t spread', 'A fire only burns what is right beside it.'], off: ['No fire', 'Nobody can make fire, and what burns goes out. Campfires still work.'] },
      kegs: { '': ['TNT', ''], on: ['Everywhere', 'TNT breaks blocks everywhere.'], villages: ['Not in villages', 'TNT breaks blocks, but not in villages. It hurts people everywhere.'], off: ['Off', 'Nobody can light TNT.'] } };
    if (r) {
      world.push(el('h2', { textContent: 'Rules of this world' }), el('p', { textContent: r.mine ? 'Only you can change them.' : 'Whoever runs the server chooses them.' }));
      for (const what of Object.keys(CHOICES) as (keyof WorldRules)[]) {
        const text = el('p'), row = el('div', { className: 'row rule', id: what }, ...(r.mine ? CHOICES[what].map(k => { const b = el('button', { textContent: said[what][k][0], onclick: () => r.choose(what, k) }); redraw.push(() => b.classList.toggle('main', r.now()[what] === k)); return b; }) : []));
        redraw.push(() => { text.textContent = said[what][r.now()[what]][1]; }); world.push(el('h3', { textContent: said[what][''][0] }), row, text);
      }
    }
    if (r) { const i = el('input', { type: 'checkbox' }); i.onchange = () => { r.visits(i.checked); }; redraw.push(() => { i.checked = r.visits(); }); mine.push(el('h3', { textContent: 'Visitors' }), el('label', { className: 'set check', id: 'visits' }, i, ' Other players may teleport to me'), el('p', { textContent: 'It only counts when teleporting is on in this world.' })); }
    const c = this.a.clothes, closet = c && wardrobe(c.now, c.choose); if (closet) redraw.push(closet.show);
    const crowd = this.a.runs ? playersPanel() : null; if (crowd) this.onSettings = crowd.show;
    const times = (v: number): string => `${Math.round(v * 100)} %`;
    const e = el('div', { className: 'screen', id: 'settings' }, el('div', { className: 'panel' }, el('h2', { textContent: 'Settings' }),
      el('h3', { textContent: 'Graphics' }), el('div', { className: 'row' }, ...presets), slider('View distance', 'far', 4, 20, 1, v => `${v * 16} blocks`), slider('Sharpness', 'sharp', .5, 3, .25, times), check('Sun shadows', 'shadows'), el('div', { className: 'row rule', id: 'fps' }, el('span', { textContent: 'Pictures a second' }), ...paces),
      el('p', { textContent: 'If the game stutters or the phone gets hot, choose Low. 30 pictures a second save battery.' }),
      el('h3', { textContent: 'Sound' }), slider('Volume', 'volume', 0, 1, .05, times),
      el('h3', { textContent: 'Controls' }), slider('Mouse speed', 'mouse', .2, 3, .1, times), slider('Finger speed', 'touch', .2, 3, .1, times), check('Phone: jump up blocks by itself', 'hop'), ...(this.a.survival ? [] : [check('Phone: a tap places, holding breaks', 'tapPlaces')]),
      ...(closet ? [el('h3', { textContent: 'Your clothes' }), closet.root, el('p', { textContent: 'The others see them at once. Your name in the chat gets the colour of your shirt.' })] : []),
      ...mine, ...(crowd ? [crowd.root] : []), ...world, el('div', { className: 'row' }, el('button', { className: 'main big', textContent: 'Done', onclick: () => this.show('start') }))));
    this.redrawSettings = () => { for (const f of redraw) f(); };
    return e;
  }
  /** What you can do with a design that is being tried out. */
  private trialRows(t: NonNullable<UiActions['trial']>): HTMLElement {
    const b = (text: string, f: () => void, on = false): HTMLElement => el('button', { textContent: text, className: on ? 'main' : '', onclick: f }), go = (c: string) => (): void => { t.say(c); this.a.play(); }, stay = (c: string) => (): void => t.say(c);
    const rows: [string, HTMLElement[]][] = [['You', [b('Survival', () => { if (t.free) t.mode(false); }, !t.free), b('Build freely', () => { if (!t.free) t.mode(true); }, t.free)]], ['Building', [b('Put back as new', go('/again')), b('1 deeper', go('/again deeper')), b('1 higher', go('/again higher'))]]];
    if (!t.free) rows.push(['Bag', [b('Tools and armour', stay('/kit')), b('Heal', stay('/heal'))]], ['Time', [b('Day', stay('/time day')), b('Night', stay('/time night'))]], ['Animals', [b('Wolves', go('/animal wolf 3')), b('Bear', go('/animal bear 8')), b('Send all away', stay('/animal none'))]]);
    return el('div', { id: 'trial' }, ...rows.flatMap(([label, l]) => [el('b', { textContent: label }), el('div', { className: 'row' }, ...l)]));
  }
  private redrawSettings: () => void = () => {};
  private onSettings: () => void = () => {};
  show(s: Screen): void {
    if (s === 'settings') { this.redrawSettings(); this.onSettings(); if (this.a.phone() && history.state !== 'playing') history.pushState('playing', ''); }      // so that the phone's back button comes back here
    document.body.classList.toggle('touch', this.a.phone());
    this.screen = s;
    this.start.hidden = s !== 'start'; this.blocks.hidden = s !== 'blocks'; this.designs.hidden = s !== 'designs'; this.options.hidden = s !== 'settings'; for (const [k, e] of this.more) e.hidden = k !== s;
    document.body.classList.toggle('playing', s === 'none'); document.body.classList.toggle('chatting', s === 'chat');
    (document.activeElement as HTMLElement | null)?.blur();
    if (s === 'blocks') { this.search.value = ''; this.search.dispatchEvent(new Event('input')); if (!this.a.phone()) this.search.focus(); }        // on a phone that would open the keyboard
    if (s === 'designs') { void this.refreshList(); if (this.box && !this.a.phone()) this.nameBox.focus(); }
  }
  hotbar(ids: readonly number[], selected: number): void {
    ids.forEach((id, i) => { const b = this.bar.children[i] as HTMLElement; b.classList.toggle('on', i === selected); if (b.dataset.id !== String(id)) { b.dataset.id = String(id); b.title = defOf(id).label; b.replaceChildren(icon(id, 40)); } });
    this.name.textContent = defOf(ids[selected]).label; this.name.classList.add('on');
    clearTimeout(this.nameTimer); this.nameTimer = window.setTimeout(() => this.name.classList.remove('on'), 1500);
  }
  /** Beside the hotbar: what is in the second hand. */
  readonly off = el('div', { className: 'slot off', hidden: true });
  /** Survival: what you really have. */
  slots(s: readonly Slot[], selected: number, named: boolean, off: Slot): void {
    this.off.hidden = !off; showSlot(this.off, off, 40);
    s.forEach((q, i) => { const b = this.bar.children[i] as HTMLElement; b.classList.toggle('on', i === selected); showSlot(b, q, 40); });
    if (!named) return;
    const q = s[selected]; this.name.textContent = q ? nameOf(q) : ''; this.name.classList.toggle('on', !!q); clearTimeout(this.nameTimer); this.nameTimer = window.setTimeout(() => this.name.classList.remove('on'), 1500);
  }
  setInfo(t: string): void { if (this.info.textContent !== t) this.info.textContent = t; }
  setHint(t: string): void { if (this.hint.textContent !== t) { this.hint.textContent = t; this.hint.hidden = !t; } }
  /** The colour of what your eyes are in. */
  setWater(on: boolean, buried = false): void { this.water.hidden = !on && !buried; this.water.className = buried ? 'sand' : ''; }
  note(text: string, bad = false): void {
    const n = el('div', { textContent: text, className: bad ? 'bad' : '' }); this.notes.append(n);
    while (this.notes.children.length > 4) this.notes.firstChild!.remove();
    setTimeout(() => n.remove(), bad ? 9000 : 3500);
  }
  /** The marked box (width, height, length), or null. */
  setBox(b: [number, number, number] | null): void { this.box = b; this.refreshSave(); }
  /** Fill in the name when a saved design was placed to be changed. */
  setDesign(name: string, site: string): void { this.nameBox.value = name; this.site.value = site; this.refreshSave(); }

  private refreshSave(): void {
    this.overwrite = ''; this.saveButton.textContent = 'Save design';
    const b = this.box, ok = !!b && fitsSite(this.site.value, b[0], b[1], b[2]);
    this.boxText.textContent = !b ? 'Nothing marked yet. While playing, mark any two blocks of your building (C, or the Mark button), then move the sides of the box until everything is inside.'
      : `Marked: ${b[0]} × ${b[2]}, ${b[1]} high.${ok ? '' : ' That is too big for this kind of place.'}`;
    this.boxText.classList.toggle('bad', !!b && !ok);
    this.saveButton.disabled = !ok || !fileName(this.nameBox.value); this.refreshTry();
  }
  /** Beside "Save": try out what is saved under this name. */
  private refreshTry(): void { const n = fileName(this.nameBox.value), f = this.a.tryOut; this.tryButton.hidden = !f || !this.names.includes(n); this.tryButton.textContent = `Try the saved "${n}"`; this.tryButton.onclick = () => f?.(n); }
  private async doSave(): Promise<void> {
    const n = fileName(this.nameBox.value);
    if (this.names.includes(n) && this.overwrite !== n) { this.overwrite = n; 
      const label = (id: string): string => SITES.find(s => s.id === id)?.label ?? id, was = this.kinds.get(n), other = was !== undefined && was !== this.site.value;      // the kind may still be set from the design before
      this.saveButton.textContent = other ? `Replace "${n}" and change it from "${label(was)}" to "${label(this.site.value)}"?` : `Replace "${n}"?`; return; }
    this.saveButton.disabled = true;
    try { this.note(await this.a.save(n, this.site.value)); } catch (e) { this.note((e as Error).message, true); }
    this.refreshSave(); await this.refreshList();
  }
  private async refreshList(): Promise<void> {
    try {
      const list = await this.a.list();
      this.names = list.map(d => d.name); this.kinds.clear(); for (const d of list) this.kinds.set(d.name, d.site);
      this.refreshTry(); const f = this.a.tryOut;
      this.saved.replaceChildren(...list.map(d => el('div', { className: 'two' }, el('button', { onclick: () => void this.a.load(d.name, this.clear.checked).catch(e => this.note((e as Error).message, true)) },
        el('b', { textContent: d.name }), ` ${d.size[0]} × ${d.size[2]}, ${d.size[1]} high${d.by ? `, by ${d.by}` : ''}`), ...(f ? [el('button', { textContent: 'Try it', title: 'Walk through it in survival, with its traps and chests', onclick: () => f(d.name) })] : []))));
      if (!list.length) this.saved.textContent = 'No designs saved yet.';
    } catch (e) { this.saved.textContent = (e as Error).message; }
  }
}
