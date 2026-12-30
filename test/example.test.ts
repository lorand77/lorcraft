// The example design for vault ruins, put into the world with the test command /design and walked through.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { arena, hold } from './arena.ts';
import { AIR, defOf, prop } from '../src/world/blocks.ts';
import type { DesignFile } from '../src/world/design.ts';
test('the example vault, walked through from the front to the back', () => {
  const file = new URL('../designs/example-vault.json', import.meta.url), a = arena(); a.life.rules.design = n => n === 'example-vault' ? JSON.parse(readFileSync(file, 'utf8')) as DesignFile : null;
  const X = a.X - 6, Y = a.Y, Z0 = a.Z - 1 - 46; a.life.hear(1, { t: 'say', text: '/design example-vault 3' });
  const at = (x: number, y: number, z: number): number => a.world.get(X + x, Y - 4 + y, Z0 + z), name = (x: number, y: number, z: number): string => defOf(at(x, y, z)).name;
  assert.equal(name(6, 4, 2), 'pedestal'); assert.equal(name(6, 3, 45) !== 'air', true); assert.equal(at(6, 4, 45), AIR);
  const go = (x: number, z: number, s = .15): void => { a.at.set(1, [X + x + .5, Y, Z0 + z + .5, 0, 0, 0]); a.run(s); }, B = a.ann; a.at.set(2, [X + 6.5, Y + 40, Z0 + 60, 0, 0, 0]); B.safe = 0;
  hold(B, null); go(6, 43); assert.equal(prop(at(6, 4, 39), 'open'), 0); go(6, 40, .3); assert.equal(prop(at(6, 4, 39), 'open'), 1, 'the first plate opens the door');
  assert.equal(B.me.hp, 20); const arrows = (x: number, z: number): number => a.life.stock(X + x, Y + 1, Z0 + z).reduce((n, s) => n + (s ? s[1] : 0), 0), n = arrows(4, 31), far = arrows(4, 24); go(6, 38, 2); assert.equal(arrows(4, 31), n, 'the door plate fires nothing');
  for (const z of [33, 32]) go(7, z); go(7, 31, 1); assert.equal(B.me.hp, 20, 'along the free side nothing happens'); B.me.hp = 20; go(5, 31, 1.2); assert.ok(B.me.hp < 20, 'on the plate an arrow hits'); assert.equal(arrows(4, 31), n - 1); assert.equal(arrows(4, 24), far, 'the other row keeps its arrows');
  B.me.hp = 20; go(5, 26, 1); go(5, 25); go(5, 24, 1); assert.equal(B.me.hp, 20); const safe = [[6, 19], [6, 18], [7, 18], [8, 18], [8, 17], [8, 16], [7, 16], [6, 16], [5, 16], [4, 16], [4, 15], [4, 14], [5, 14], [6, 14], [6, 13]]; for (const [x, z] of safe) go(x, z, 1);
  let whole = 0; for (let x = 2; x <= 10; x++) for (let z = 13; z <= 19; z++) if (name(x, 3, z) === 'crumbling_stone') whole++; assert.equal(whole, 63 - safe.length - 1, 'nothing broke on the safe way'); go(4, 18, 1); assert.equal(at(4, 3, 18), AIR, 'and beside it the floor breaks'); assert.equal(name(4, 1, 18), 'spikes');
  for (const [x, z, n2] of [[6, 11, 'oak_door'], [6, 5, 'oak_door'], [9, 8, 'oak_door']] as const) for (const y of [4, 5]) assert.equal(name(x, y, z), n2);
  assert.equal(name(3, 4, 9), 'copper_vault_chest'); assert.equal(name(8, 4, 1), 'gold_vault_chest'); const e = a.life.stock(X + 2, Y + 1, Z0 + 7); assert.ok(e.some(s => s?.[0] === 'arrow')); assert.equal(name(8, 5, 7), 'lever'); assert.equal(name(2, 3, 19), 'ladder');
});
