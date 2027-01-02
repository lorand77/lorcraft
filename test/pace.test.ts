// How often the game draws, and how the sun glides.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_SECONDS } from '../src/net/protocol.ts';
import { Pace } from '../src/pace.ts';
import { skyAt } from '../src/render/sky.ts';

/** Ten seconds on a screen of so many refreshes a second: how many pictures a second, and the longest wait between two (in refreshes). shake: how unsteady the clock is (ms). */
function screen(hz: number, most: number, shake = 0): { rate: number; longest: number } {
  const p = new Pace(); let n = 0, last = 0, longest = 0;
  for (let k = 1; k <= hz * 10; k++) { const t = 5000 + k * 1000 / hz + Math.sin(k * 7.3) * shake; if (p.due(t, most)) { if (n) longest = Math.max(longest, k - last); last = k; n++; } }
  return { rate: n / 10, longest };
}
test('at most 60 pictures a second on every screen, and a screen of about 60 skips none', () => {
  for (const hz of [59.94, 60, 60.05, 61]) for (const shake of [0, .8]) { const r = screen(hz, 60, shake); assert.equal(r.longest, 1, `${hz} ${shake}`); }
  for (const hz of [75, 90, 120, 144, 165, 240]) { const r = screen(hz, 60); assert.ok(r.rate > 55 && r.rate < 64, `${hz}: ${r.rate}`); } assert.deepEqual(screen(120, 60), { rate: 60, longest: 2 }, 'even on 120');
  for (const hz of [60, 90, 120, 144]) { const r = screen(hz, 30); assert.ok(r.rate > 28 && r.rate < 32, `${hz}: ${r.rate}`); } assert.equal(screen(60, 30).longest, 2);
  for (const hz of [30, 50, 60, 144]) assert.equal(screen(hz, 0).longest, 1, 'no limit'); assert.equal(screen(50, 60).longest, 1, 'a slow one draws whenever it can');
});
test('after a long break there is no burst, and a new limit counts at once', () => {
  const p = new Pace(); assert.ok(p.due(1000, 60)); assert.ok(p.due(60000, 60)); assert.ok(!p.due(60004, 60)); assert.ok(!p.due(60008, 60)); assert.ok(p.due(60016.6, 60));
  assert.ok(p.due(60050, 30)); assert.ok(!p.due(60062, 30)); assert.ok(p.due(60065, 60), 'from 30 to 60'); assert.ok(p.due(60066, 0));
});
test('the sun glides, the shadows follow in small steps and are never far from it', () => {
  const far = (a: number[], b: number[]): number => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI; let casts = 0, last = skyAt(5);
  for (let t = 5 + 1 / 60; t < DAY_SECONDS + 5; t += 1 / 60) { const s = skyAt(t); if (s.cast[0] !== last.cast[0]) casts++; if (far(s.sun, last.sun) > .01 || s.sun[0] === last.sun[0] || far(s.sun, s.cast) > .24) assert.fail(`${t}`); last = s; }
  assert.ok(casts > 700 && casts < 800, `the shadows are drawn as often as before: ${casts}`);
});
