// Writing on a sign: four short lines, or one of its pictures. The same with a keyboard and with fingers.
import { LETTERS, LINES } from '../net/protocol.ts';
import { SIGNS } from '../world/blocks.ts';
import { textureImage, TS } from '../render/textures.ts';
import { el } from './el.ts';

const NAMES: Record<(typeof SIGNS)[number], string> = { blank: 'Nothing', coin: 'Coin', bread: 'Bread', hammer: 'Hammer', sword: 'Sword', bed: 'Bed', left: 'Arrow to the left', right: 'Arrow to the right' };
/** The board of a sign, without its post. */
function picture(name: string): HTMLCanvasElement {
  const c = el('canvas', { width: 14, height: 9 }), d = new ImageData(TS, TS); d.data.set(textureImage(`sign_${name}`)); c.getContext('2d')!.putImageData(d, -1, -1); return c;
}
export class SignWindow {
  readonly root: HTMLElement; private readonly lines: HTMLInputElement[]; private readonly pictures: HTMLElement[]; private shows = 0; private had = false;
  /** done: what the sign shall say now. */
  constructor(done: (shows: number, l: string[]) => void, close: () => void) {
    const write = (): void => { const l = this.lines.map(i => i.value.trim()); if (l.some(t => t)) done(0, l); else if (this.had) done(this.shows, []); close(); };
    this.lines = Array.from({ length: LINES }, (_, i) => { const e = el('input', { maxLength: LETTERS, autocomplete: 'off', spellcheck: false, ariaLabel: `Line ${i + 1}` }); e.setAttribute('enterkeyhint', i < LINES - 1 ? 'next' : 'done');
      e.onkeydown = q => { q.stopPropagation(); if (q.key === 'Escape') close(); else if (q.key === 'Enter' || (q.key === 'ArrowDown' && i < LINES - 1)) { q.preventDefault(); if (i < LINES - 1) this.lines[i + 1].focus(); else write(); } else if (q.key === 'ArrowUp' && i) { q.preventDefault(); this.lines[i - 1].focus(); } }; return e; });
    this.pictures = SIGNS.map((n, k) => el('button', { title: NAMES[n], onclick: () => { done(k, []); close(); } }, picture(n)));
    this.root = el('div', { className: 'screen', id: 'sign' }, el('form', { className: 'panel', onsubmit: e => { e.preventDefault(); write(); } }, el('div', { className: 'head' }, el('h2', { textContent: 'Write on the sign' }), el('button', { type: 'button', className: 'close', textContent: '✕', title: 'Close without changing it', onclick: close })),
      el('div', { className: 'board' }, ...this.lines), el('div', { className: 'row' }, el('button', { type: 'submit', className: 'main', textContent: 'Done' }), el('span', { textContent: 'or a picture:' }), ...this.pictures)));
    for (const p of this.pictures) (p as HTMLButtonElement).type = 'button';
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) close(); });
  }
  /** What it says now. */
  open(shows: number, l: readonly string[], focus: boolean): void {
    this.shows = shows; this.had = l.length > 0; this.lines.forEach((e, i) => { e.value = l[i] ?? ''; }); this.pictures.forEach((e, k) => e.classList.toggle('on', !this.had && k === shows)); if (focus) this.lines[0].focus();
  }
}
