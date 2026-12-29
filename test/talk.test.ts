// What villagers say about what goes on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { talk, type Around } from '../src/sim/talk.ts';

const all = (a: Around): string[] => [...new Set(Array.from({ length: 400 }, (_, n) => talk(n, a)))], some = (a: Around, w: RegExp): boolean => all(a).some(t => w.test(t));
test('villagers talk about what is so, and never about what is not', () => {
  const calm = all({}); assert.ok(calm.length > 8); for (const t of calm) assert.doesNotMatch(t, /undefined|null|[Ww]ol(f|ves)|bleeding|armour|heard/);
  assert.ok(some({}, /standing/) && !some({ sitting: true }, /standing/) && some({ sitting: true }, /seat/)); assert.ok(!some({ night: true }, /weather/) && some({ night: true }, /in bed/) && some({ night: true, trade: 'farmer' }, /shopping|awake|sleep/));
  assert.ok(all({ beast: 'wolf', night: true }).every(t => /Wolves|howling/.test(t))); assert.ok(all({ hp: 4 }).every(t => /bleeding|terrible/.test(t))); assert.ok(!some({ hp: 20, food: 20 }, /stomach/) && some({ hp: 20, food: 3 }, /stomach/));
  assert.ok(some({ armour: { of: 'iron', n: 4 } }, /All in iron!/) && some({ armour: { of: 'steel', n: 1 } }, /Is that steel\?/)); assert.ok(some({ tip: 'There is a mine.' }, /mine/));
});
test('they know who died, who you are, and what you sold to whom', () => {
  assert.ok(some({ died: { name: 'Ben', how: 'drowned', you: false } }, /I heard Ben drowned/)); assert.ok(some({ died: { name: 'Ann', how: 'was killed by wolves', you: true } }, /They say you were killed by wolves/)); assert.ok(!some({ died: { name: 'Ann', how: 'drowned', you: true } }, /Ann/));
  const s = { what: 'copper', n: 12, to: 'Rose' }; assert.ok(some({ sold: { ...s, mine: true }, trade: 'smith' }, /That copper you sold me/)); assert.ok(some({ sold: { ...s, mine: false } }, /Rose is very happy/) && some({ sold: { ...s, mine: false } }, /So much copper/) && !some({ sold: { ...s, n: 1, mine: false } }, /So much/));
});
test('anger comes before everything, every news is told, and there is always something else to say', () => {
  const lot: Around = { night: true, hp: 20, food: 4, armour: { of: 'gold', n: 4 }, died: { name: 'Ben', how: 'drowned', you: false }, sold: { what: 'fur', n: 2, to: 'Rose', mine: false } };
  assert.ok(all({ ...lot, mood: 2, beast: 'wolf' }).every(t => /nothing to say|Go away|what you did|step nearer/.test(t))); assert.deepEqual(all({ ...lot, mood: 1, trade: 'smith' }), ['For you it costs more. You know why.']);
  for (const w of [/Ben/, /fur/, /gold/, /stomach/, /night|bed|quiet|stars/i, /wells|apples|Cows/]) assert.ok(some(lot, w), String(w));
});
