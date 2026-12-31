// The rows of small signs above the hotbar: ten hearts and ten foods, each worth two points. Drawn here pixel by pixel, our own.
import { el } from './el.ts';

export interface Sign { ink: Record<string, string>; rows: readonly string[] }
/** k: the outline, which also stays when the sign is empty. */
export const HEART: Sign = { ink: { k: '#3a0d10', r: '#d2323a', d: '#96202c', w: '#ff9d94' }, rows: [
  '..kkk.kkk..', '.krrrkrrrk.', 'krwrrrrrrdk', 'krwrrrrrrdk', 'krrrrrrrrdk', '.krrrrrrdk.', '..krrrrdk..', '...krrdk...', '....kdk....', '.....k.....', '...........'] };
export const BREAD: Sign = { ink: { k: '#40240e', o: '#d2913f', d: '#9c6226', y: '#f4cf86' }, rows: [
  '...........', '....kkkkk..', '..kkooookk.', '.kooyooyook', 'koyooyoooyk', 'kooyooyoodk', 'koooooooddk', '.kdddddddk.', '..kkkkkkk..', '...........', '...........'] };

/** A picture of it: full, only one half full (the left or the right one), or empty. */
function picture(s: Sign, full: (x: number) => boolean): string {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 11;
  s.rows.forEach((row, y) => [...row].forEach((q, x) => { if (q !== '.') { g.fillStyle = full(x) ? s.ink[q] : q === 'k' ? '#0c0e12' : 'rgba(34, 38, 46, .8)'; g.fillRect(x, y, 1, 1); } }));
  return `url(${c.toDataURL()})`;
}
/** A row of ten. back: it empties from the left, like the food in the right half. */
export class Signs {
  readonly root: HTMLElement; private readonly all = Array.from({ length: 10 }, () => el('i')); private readonly looks: string[]; private readonly shown: string[] = [];
  constructor(name: string, s: Sign, back = false) {
    this.looks = [picture(s, () => false), picture(s, x => back ? x > 5 : x < 6), picture(s, () => true)];
    this.root = el('div', { className: `signs ${name}` }, ...(back ? this.all.slice().reverse() : this.all));
  }
  /** Of 20. */
  show(n: number, label: string): void { this.all.forEach((e, i) => { const l = this.looks[Math.max(0, Math.min(2, Math.ceil(n) - 2 * i))]; if (this.shown[i] !== l) { this.shown[i] = l; e.style.backgroundImage = l; } }); this.root.title = `${label} ${n} of 20`; }
}
