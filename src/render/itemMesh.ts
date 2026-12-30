// Items as small 3D things: a block is a small block, everything else its picture, cut out of a thin board: every
// pixel has a front, a back and edges.
import { itemOf } from '../sim/items.ts';
import { defOf, makeCell, withProp, type Kind } from '../world/blocks.ts';
import { World } from '../world/world.ts';
import { meshSection } from './mesher.ts';
import { layerOf, textureImage, TS } from './textures.ts';

const FLAT = new Set<Kind>(['door', 'torch', 'ladder', 'pane', 'plant', 'rail', 'moss', 'sign', 'lily', 'web']);
/** The picture of an item that is not drawn as a block. */
export function flatPicture(id: string): string | null { if (/^(bow_[123]|crossbow_1)$/.test(id)) return `item_${id}`; const i = itemOf(id); if (!i) return null; if (i.tex) return i.tex; const d = defOf(i.block!); return FLAT.has(d.kind) ? d.kind === 'door' || d.kind === 'moss' || d.name === 'reeds' ? d.top : d.side : null; }
/** The picture of a bow that is drawn this far, 0 to 1. */
export const bowDrawn = (pull: number): string => `bow_${pull < .4 ? 1 : pull < .95 ? 2 : 3}`;
/** The picture of a crossbow while it is loaded. */
export const bowLoaded = (nock: number): string => nock > .5 ? 'crossbow_1' : 'crossbow';
/** The middle of the board, which is two thick. */
const MIDDLE = 8;
/** A Roman shield is bent: strips of its picture (from, to), and how far each is towards the enemy. */
const BENT: readonly (readonly [from: number, to: number, out: number])[] = [[2, 3, 0], [3, 5, 1], [5, 11, 2], [11, 13, 1], [13, 14, 0]];
/** The faces of a picture as a solid thing: front, back, and an edge wherever a pixel has nothing beside it (one long face for a whole row).
 *  Across an edge the picture runs over just its own pixel, so the edge has that pixel's colour. cut: the part of the picture that counts; back: so much further away, in sixteenths. */
export function solidPicture(img: ArrayLike<number>, layer: number, cut: readonly [x0: number, y0: number, x1: number, y1: number] = [0, 0, TS, TS], back = 0): number[] {
  const [l, t, r, b] = cut, NEAR = MIDDLE + 1 + back, FAR = MIDDLE - 1 + back;
  const out: number[] = [], on = (x: number, y: number): boolean => x >= l && y >= t && x < r && y < b && img[(y * TS + x) * 4 + 3] > 127;
  // corners: x, height, depth, and the place in the picture. bright: 3 full, 0 half
  const face = (bright: number, ...c: [number, number, number, number, number][]): void => { for (const [x, y, z, u, v] of c) out.push((x | y << 9 | z << 18 | 2 << 27 | bright << 30) >>> 0, (layer | u << 10 | v << 15 | 30 << 21) >>> 0); };
  face(3, [l, 16 - b, NEAR, l, b], [r, 16 - b, NEAR, r, b], [r, 16 - t, NEAR, r, t], [l, 16 - t, NEAR, l, t]);
  face(3, [r, 16 - b, FAR, r, b], [l, 16 - b, FAR, l, b], [l, 16 - t, FAR, l, t], [r, 16 - t, FAR, r, t]);
  /** Calls f(line, from, to) for every row of pixels that is open on one side. */
  const runs = (open: (line: number, k: number) => boolean, f: (line: number, a: number, b: number) => void): void => {
    for (let line = 0; line < TS; line++) for (let k = 0; k < TS; k++) if (open(line, k)) { const a = k; while (k < TS && open(line, k)) k++; f(line, a, k); }
  };
  runs((y, x) => on(x, y) && !on(x, y - 1), (y, a, b) => { const h = 16 - y; face(2, [a, h, NEAR, a, y + 1], [b, h, NEAR, b, y + 1], [b, h, FAR, b, y], [a, h, FAR, a, y]); });
  runs((y, x) => on(x, y) && !on(x, y + 1), (y, a, b) => { const h = 15 - y; face(0, [a, h, FAR, a, y + 1], [b, h, FAR, b, y + 1], [b, h, NEAR, b, y], [a, h, NEAR, a, y]); });
  runs((x, y) => on(x, y) && !on(x - 1, y), (x, a, b) => face(1, [x, 16 - b, FAR, x, b], [x, 16 - b, NEAR, x + 1, b], [x, 16 - a, NEAR, x + 1, a], [x, 16 - a, FAR, x, a]));
  runs((x, y) => on(x, y) && !on(x + 1, y), (x, a, b) => face(1, [x + 1, 16 - b, NEAR, x, b], [x + 1, 16 - b, FAR, x + 1, b], [x + 1, 16 - a, FAR, x + 1, a], [x + 1, 16 - a, NEAR, x, a]));
  return out;
}
const cache = new Map<string, { faces: Uint32Array; flat: boolean }>();
export function itemFaces(id: string): { faces: Uint32Array; flat: boolean } {
  let m = cache.get(id); if (m) return m;
  const pic = flatPicture(id);
  if (pic) {
    const img = textureImage(pic), out = id === 'roman_shield' ? BENT.flatMap(([a, b, out]) => solidPicture(img, layerOf(pic), [a, 0, b, TS], 1 - out)) : solidPicture(img, layerOf(pic), id === 'torch' ? [7, 6, 9, 16] : undefined);          // a torch is only the middle of its picture
    m = { faces: new Uint32Array(out), flat: true };
  } else {
    const w = new World(16, 0, 16), b = itemOf(id)?.block ?? 1, d = defOf(b), cell = d.kind === 'stairs' || d.kind === 'furnace' || d.kind === 'slit' || d.kind === 'chest' || d.kind === 'chair' ? withProp(makeCell(b), 'facing', d.kind === 'stairs' ? 0 : 2) : makeCell(b);
    w.set(0, 0, 0, cell); const faces = meshSection(w, 0, 0, 0); m = { faces: faces.solid.length ? faces.solid : faces.blend, flat: false };
  }
  cache.set(id, m); return m;
}
