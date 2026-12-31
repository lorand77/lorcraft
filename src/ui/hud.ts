// Survival on top of the picture: health, food, air, chat, digging progress, sleeping, dying.
import { FULL, type Health } from '../net/protocol.ts';
import { levelAt, partAt } from '../sim/learn.ts';
import { el } from './el.ts';

export class Hud {
  readonly chat: HTMLElement; readonly dead: HTMLElement;
  private readonly input = el('input', { maxLength: 200, placeholder: 'Say something', autocomplete: 'off' });
  private readonly log = el('div', { id: 'log' }); private readonly bars = el('div', { id: 'bars' }); private readonly hp = el('i'); private readonly food = el('i'); private readonly air = el('i');
  private readonly hpText = el('span'); private readonly foodText = el('span'); private readonly xp = el('i'); private readonly xpText = el('span'); private readonly airBar: HTMLElement;
  private readonly red = el('div', { id: 'red' }); private readonly flames = el('div', { id: 'flames', hidden: true }); private readonly ring = el('div', { id: 'ring', hidden: true }); private readonly sleep = el('div', { id: 'sleep', hidden: true }); private readonly why = el('p');

  constructor(say: (text: string) => void, back: () => void, respawn: () => void) {
    const bar = (cls: string, fill: HTMLElement, text: HTMLElement | string): HTMLElement => el('div', { className: `bar ${cls}` }, fill, text);
    this.airBar = bar('air', this.air, 'Air'); this.airBar.hidden = true;
    this.bars.append(bar('hp', this.hp, this.hpText), bar('food', this.food, this.foodText), bar('xp', this.xp, this.xpText), this.airBar);
    const send = (): void => { const t = this.input.value.trim(); this.input.value = ''; if (t) say(t); back(); };
    this.input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); else if (e.key === 'Escape') { this.input.value = ''; back(); } };
    this.chat = el('div', { className: 'screen', id: 'chat' }, el('form', { onsubmit: e => { e.preventDefault(); send(); } }, this.input, el('button', { type: 'button', textContent: 'Send', className: 'main', onclick: send })));
    this.chat.addEventListener('pointerdown', e => { if (e.target === this.chat) back(); });
    this.dead = el('div', { className: 'screen', id: 'dead' }, el('div', { className: 'panel' }, el('h1', { textContent: 'You died' }), this.why, el('div', { className: 'row' }, el('button', { className: 'main big', textContent: 'Go on', onclick: respawn }))));
    document.body.append(this.red, this.flames, this.bars, this.log, this.ring, this.sleep);
  }
  focusChat(): void { this.input.focus(); }
  health(m: Health, name: string, grave: boolean): void {
    this.hp.style.width = `${m.hp / FULL * 100}%`; this.food.style.width = `${m.food / FULL * 100}%`; this.air.style.width = `${m.air / 15 * 100}%`;
    this.flames.hidden = !m.hot || !!m.dead;
    this.xp.style.width = `${partAt(m.xp) * 100}%`; this.xpText.textContent = `Level ${levelAt(m.xp)}`;
    this.hpText.textContent = `Health ${m.hp}`; this.foodText.textContent = `Food ${m.food}`; this.airBar.hidden = m.air >= 15; this.bars.classList.toggle('low', m.hp <= 5);
    this.why.textContent = m.dead ? `${name} ${m.dead}. ${grave ? 'Your things and your experience wait in a grave where you died.' : 'You keep your things.'}` : '';
  }
  hurt(): void { this.red.animate([{ opacity: .5 }, { opacity: 0 }], { duration: 450 }); }
  say(name: string, text: string, color = ''): void {
    const n = el('b', { textContent: name ? `${name}: ` : '' }); n.style.color = color; const l = el('div', { className: name ? '' : 'news' }, n, text); this.log.append(l);
    while (this.log.children.length > 40) this.log.firstChild!.remove();
    setTimeout(() => l.classList.add('old'), 9000);
  }
  /** Digging: from 0 to 1, at a place of the screen; null: not digging. */
  progress(p: number | null, x = innerWidth / 2, y = innerHeight / 2, big = false): void {
    this.ring.hidden = p === null; if (p === null) return;
    this.ring.classList.toggle('big', big); this.ring.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; this.ring.style.setProperty('--p', `${p * 360}deg`);
  }
  sleeping(on: boolean, n: number, of: number): void { this.sleep.hidden = !on; if (on) this.sleep.textContent = of > 1 ? `Sleeping: ${n} of ${of} in bed. Half is enough.` : 'Sleeping...'; }
}
