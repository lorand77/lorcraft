import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allItems } from '../src/sim/items.ts';
import { flatPicture, itemFaces, solidPicture } from '../src/render/itemMesh.ts';
import { textureImage } from '../src/render/textures.ts';

test('a picture becomes a solid thing: every open side of a pixel has an edge', () => {
  const img = new Uint8ClampedArray(16 * 16 * 4), on = (x: number, y: number): void => { img[(y * 16 + x) * 4 + 3] = 255; };
  on(0, 0); on(1, 0); on(1, 1);                                              // three pixels in the corner, two above and one below on the right
  assert.equal(solidPicture(img, 7).length / 8, 2 + 1 + 2 + 2 + 1);          // front and back, one long top, two bottoms, two on the left, one long right side
});
test('every item that is no block has thickness, and its edges close all around', () => {
  let n = 0, most = 0;
  for (const i of allItems()) {
    const pic = flatPicture(i.id); if (!pic) continue;
    const img = textureImage(pic), { faces, flat } = itemFaces(i.id); assert.ok(flat); n++; most = Math.max(most, faces.length / 8);
    const torch = i.id === 'torch', on = (x: number, y: number): number => x >= (torch ? 7 : 0) && y >= (torch ? 6 : 0) && x < (torch ? 9 : 16) && y < 16 && img[(y * 16 + x) * 4 + 3] > 127 ? 1 : 0;
    let want = 0, have = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) want += 4 - on(x - 1, y) - on(x + 1, y) - on(x, y - 1) - on(x, y + 1);
    for (let q = 16; q < faces.length; q += 8) { const p = [0, 4].map(k => [faces[q + k] & 511, faces[q + k] >> 9 & 511]); have += Math.abs(p[0][0] - p[1][0]) + Math.abs(p[0][1] - p[1][1]); }
    if (i.id === 'roman_shield') { assert.equal(have, 2 * (15 + 18 + 22 + 18 + 15) + 2 * (18 + 22 + 18 + 17), 'bent: five closed boards, and the fronts and backs of the last four'); continue; }
    assert.equal(have, want, i.id);
  }
  assert.ok(n > 30); assert.ok(most < 200, `${most} faces`);
});
