// Polished metal: which pictures shine, and from where one looks at a thing in the hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eyeOf, multiply, perspective, placed, viewRotation } from '../src/render/math.ts';
import { layerOf, shinyLayers, textureImage, texturePixels, TS } from '../src/render/textures.ts';

test('metal blocks shine all over, ores only where the metal is, and nothing else does', () => {
  const m = shinyLayers(), shines = (n: string): boolean => (m[layerOf(n) >> 5] >>> (layerOf(n) & 31) & 1) === 1, px = texturePixels(0);
  const polished = (n: string): number => { let k = 0; for (let i = 0; i < TS * TS; i++) if (px[(layerOf(n) * TS * TS + i) * 4 + 3] < 250) k++; return k; };
  for (const n of ['copper', 'iron', 'nickel', 'steel', 'nickel_steel', 'silver', 'gold', 'aluminium', 'diamond', 'emerald']) { assert.ok(shines(`${n}_block`), n); assert.equal(polished(`${n}_block`), 256, n); }
  for (const n of ['copper', 'iron', 'nickel', 'silver', 'gold', 'aluminium', 'diamond', 'emerald']) { assert.ok(shines(`${n}_ore`), n); const k = polished(`${n}_ore`); assert.ok(k >= 16 && k <= 40, `${n} ${k}`); }
  for (const n of ['coal_ore', 'sulphur_ore', 'coal_block', 'stone', 'oak_leaves', 'red_glass', 'glass', 'water']) assert.ok(!shines(n), n);
  assert.equal([...m].reduce((k, v) => k + v.toString(2).replaceAll('0', '').length, 0), 18);
  for (const n of ['gold_block', 'gold_ore']) assert.ok(textureImage(n).every((v, i) => i % 4 !== 3 || v === 255), 'its own picture stays solid, for the bag');
});
test('the eye, seen from a thing that is drawn somewhere', () => {
  const near = (a: readonly number[], b: readonly number[]): void => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-3, `${a} ${b}`)), view = perspective(1.2, 1.7, .05, 100);
  near(eyeOf(multiply(view, viewRotation(.7, -.3))), [0, 0, 0]);
  near(eyeOf(multiply(view, placed(2, -1, -4, .5, 0))), [-3.5, 2.5, 8.5]);                    // half as big: everything is twice as far
  near(eyeOf(multiply(multiply(view, viewRotation(.7, -.3)), placed(2, -1, -4, .5, 0))), [-3.5, 2.5, 8.5]);        // turning the head changes nothing
});
