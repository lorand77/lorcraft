// Small pictures of blocks for the hotbar and the block picker.
import { defOf, isBare, makeCell, withProp } from '../world/blocks.ts';
import { drawnBoxes } from '../world/shapes.ts';
import { itemOf } from '../sim/items.ts';
import { textureImage, TS } from '../render/textures.ts';

const cache = new Map<string, HTMLCanvasElement>();
function picture(name: string, light: number): HTMLCanvasElement {
  const k = `${name}|${light}`; let c = cache.get(k);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = TS;
    const d = new ImageData(TS, TS); textureImage(name).forEach((v, i) => { d.data[i] = i % 4 === 3 ? v : v * light; });
    c.getContext('2d')!.putImageData(d, 0, 0); cache.set(k, c);
  }
  return c;
}
/** Any item: a block, or a flat picture. */
export function drawItemIcon(cv: HTMLCanvasElement, id: string, size = 48): void {
  const i = itemOf(id); if (!i?.tex) { drawIcon(cv, i?.block ?? 0, size); return; }
  const n = Math.round(size * Math.min(2, window.devicePixelRatio || 1)), g = cv.getContext('2d')!; cv.width = cv.height = n; cv.style.width = cv.style.height = `${size}px`;
  g.imageSmoothingEnabled = false; g.drawImage(picture(i.tex, 1), n * .06, n * .06, n * .88, n * .88);
}
export function drawIcon(cv: HTMLCanvasElement, id: number, size = 48): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1), n = Math.round(size * dpr), g = cv.getContext('2d')!;
  cv.width = cv.height = n; cv.style.width = cv.style.height = `${size}px`;
  g.imageSmoothingEnabled = false;
  const d = defOf(id);
  if (d.kind === 'door') { const h = n * .46; g.drawImage(picture(d.top, 1), n * .27, n * .04, h, h); g.drawImage(picture(d.side, 1), n * .27, n * .04 + h, h, h); return; }
  if (d.kind === 'torch') { g.drawImage(picture(d.side, 1), 7, 6, 2, 10, n * .43, n * .16, n * .14, n * .7); return; }
  if (d.kind === 'ladder' || d.kind === 'pane' || d.kind === 'plant' || d.kind === 'rail' || d.kind === 'moss' || d.kind === 'sign' || d.kind === 'lily' || d.kind === 'web') { g.drawImage(picture(d.kind === 'moss' || d.name === 'reeds' ? d.top : d.side, 1), n * .12, n * .12, n * .76, n * .76); return; }
  const cell = d.kind === 'stairs' ? withProp(makeCell(id), 'facing', 0) : d.kind === 'chair' || d.kind === 'chest' ? withProp(makeCell(id), 'facing', 2) : makeCell(id);
  const boxes = [...drawnBoxes(cell, dx => dx && (d.kind === 'fence' || d.kind === 'wall') ? id : 0).map((b, i) => [...b, d.parts?.[i] ?? ''] as const)].sort((a, b) => d.kind === 'column' ? a[1] - b[1] || a[2] - b[2] : a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const mid = d.kind === 'pot' ? 3 : d.kind === 'button' ? 1 : 8, s = n / (d.kind === 'pot' ? 20 : d.kind === 'button' ? 13 : d.kind === 'chain' ? 24 : 36), C = .87 * s, H = .5 * s, X = (x: number, z: number): number => n / 2 + (x - z) * C, Y = (x: number, y: number, z: number): number => n * .5 + (x + z - 16) * H - (y - mid) * s;
  for (const [x0, y0, z0, x1, y1, z1, part] of boxes) {
    const top = part || d.top, side = part || d.side, right = part || (d.kind === 'chest' ? d.bottom : d.kind === 'slit' ? 'arrow_slit' : d.side);
    g.setTransform(C, H, -C, H, X(0, 0), Y(0, y1, 0)); const rim = isBare(cell) ? 1 : 0; g.drawImage(picture(top, 1.06), x0 + rim, z0 + rim, x1 - x0 - 2 * rim, z1 - z0 - 2 * rim, x0, z0, x1 - x0, z1 - z0);
    g.setTransform(C, H, 0, s, X(0, z1), Y(0, 16, z1)); g.drawImage(picture(side, .82), x0, 16 - y1, x1 - x0, y1 - y0, x0, 16 - y1, x1 - x0, y1 - y0);
    g.setTransform(C, -H, 0, s, X(x1, 16), Y(x1, 16, 16)); g.drawImage(picture(right, .64), 16 - z1, 16 - y1, z1 - z0, y1 - y0, 16 - z1, 16 - y1, z1 - z0, y1 - y0);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
