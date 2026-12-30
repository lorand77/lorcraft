// Choosing what you look like: a figure in front, and the colours of shirt, trousers and hair beside it. When joining, and in the settings.
import { WARDROBE, type Clothes, type RGB } from '../sim/clothes.ts';
import { el } from './el.ts';

const css = (c: RGB, k = 1): string => `rgb(${c.map(v => Math.round(Math.min(1, v * k) * 255)).join()})`;
const W = 88, H = 156, U = 76;                                               // points, and points in a block
/** The figure from the front, with the same measures as in the game (render/people.ts). */
function figure(e: HTMLCanvasElement, c: Clothes): void {
  const k = Math.min(3, devicePixelRatio || 1), g = e.getContext('2d')!; e.width = W * k; e.height = H * k; g.scale(k, k);
  const box = (x: number, y: number, w: number, h: number, q: RGB, shade = 1): void => { g.fillStyle = css(q, shade); g.fillRect(W / 2 + x * U, H - 4 - (y + h) * U, w * U, h * U); }, [shirt, legs, hair] = c.map((n, i) => WARDROBE[i][1][n][1]), skin: RGB = [.84, .65, .5];
  for (const q of [-1, 1]) { box(q * .12 - .1, 0, .2, .74, legs, q > 0 ? .9 : 1); box(q * .31 - .075, .72, .15, .5, skin, q > 0 ? .9 : 1); box(q * .31 - .085, 1.06, .17, .3, shirt, q > 0 ? .84 : .94); }
  box(-.23, .74, .46, .64, shirt); box(-.22, 1.38, .44, .4, skin); box(-.235, 1.7, .47, .13, hair); for (const q of [-1, 1]) { box(q * .228 - .012, 1.5, .024, .2, hair, .85); box(q * .125 - .025, 1.58, .05, .08, [.95, .95, .95]); box(q * .075 - .025, 1.58, .05, .08, [.13, .12, .16]); }
  box(-.07, 1.46, .14, .035, skin, .6);
}
export function wardrobe(now: () => Clothes, choose: (c: Clothes) => void): { root: HTMLElement; show(): void } {
  const e = el('canvas', { className: 'figure' }), rows = WARDROBE.map(([label, l], i) => l.map(([name, c], n) => {
    const b = el('button', { type: 'button', title: `${label}: ${name}`, ariaLabel: `${label}: ${name}`, onclick: () => { const q = [...now()] as [number, number, number]; q[i] = n; choose(q); show(); } }); b.style.background = css(c); return b;
  }));
  const show = (): void => { const c = now(); figure(e, c); rows.forEach((r, i) => r.forEach((b, n) => { b.classList.toggle('on', n === c[i]); b.ariaPressed = String(n === c[i]); })); };
  const root = el('div', { className: 'wardrobe' }, e, el('div', {}, ...rows.flatMap((r, i) => [el('span', { textContent: WARDROBE[i][0] }), el('div', { className: 'swatches' }, ...r)]))); show(); return { root, show };
}
