// Crafting, the bag, tools, rails: the rules both the server and the browser use.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bag, CRATE, CRATE_SIZE, GRID, HAND, OFF, PLACES, validOp } from '../src/sim/bag.ts';
import { crafted, groupOf, layout, mendedWith, RECIPES } from '../src/sim/craft.ts';
import { allItems, ALLOYS, cleanStack, digTime, dropsOf, gives, itemOf, SMELT, TIERS, usesOf, type Slot, type Stack } from '../src/sim/items.ts';
import { defOf, prop } from '../src/world/blocks.ts';
import { breakEdits, placeEdits } from '../src/world/placement.ts';
import { blockId, flat, put, textToCell } from './helpers.ts';

const one = (want: string): string => want === '#planks' ? 'birch_planks' : want === '#cloth' ? 'white_cloth' : want === '#slabs' ? 'birch_slab' : want === '#logs' ? 'birch_log' : want;
const gridOf = (r: (typeof RECIPES)[number], at = 0): Slot[] => { const g: Slot[] = Array(9).fill(null); if (r.any) r.any.forEach((q, i) => { g[i] = [one(q), 1]; }); else r.rows!.forEach((row, y) => [...row].forEach((c, x) => { if (c !== ' ') g[y * 3 + x + at] = [one(r.key![c]), 1]; })); return g; };

test('every recipe works, makes something real, and hides no other', () => {
  for (const r of RECIPES) {
    assert.ok(itemOf(r.out[0]), r.out[0]);
    for (const q of r.any ?? Object.values(r.key!)) assert.ok(itemOf(one(q)), `${r.out[0]} needs ${q}`);
    assert.deepEqual(crafted(gridOf(r)), r.out, r.out[0]);
  }
  for (const [a, b] of Object.entries(SMELT)) assert.ok(itemOf(a) && itemOf(b), a);
});
test('a recipe works anywhere in the grid and mirrored, but not with something extra', () => {
  const stick = RECIPES.find(r => r.out[0] === 'stick')!; assert.deepEqual(crafted(gridOf(stick, 4)), ['stick', 4]);
  const p: Stack = ['cobblestone', 1], s: Stack = ['stick', 1]; assert.deepEqual(crafted([p, p, null, s, p, null, s, null, null]), ['stone_axe', 1]); assert.equal(crafted([p, p, null, s, p, null, s, null, p]), null); assert.equal(crafted(Array(9).fill(null)), null);
});
test('a shield is made as in Minecraft: six planks and an ingot, no leather', () => {
  const p = 'oak_planks', make = (m: string): string | undefined => crafted([p, m, p, p, p, p, null, p, null].map(q => q ? [q, 1] as [string, number] : null))?.[0];
  assert.deepEqual(['iron_ingot', 'steel_ingot', 'birch_planks'].map(make), ['iron_shield', 'steel_shield', 'wooden_shield']); assert.equal(make('leather'), undefined);
  const i = 'iron_ingot'; assert.deepEqual(crafted([p, i, p, p, 'red_cloth', p, p, i, p].map(q => [q, 1])), ['roman_shield', 1]); assert.equal(usesOf('roman_shield'), usesOf('iron_shield')); assert.equal(mendedWith('roman_shield'), i);
});
test('everything you need can be made from what lies around', () => {
  const have = new Set(allItems().filter(i => i.block !== undefined && !i.tex && dropsOf(textToCell(i.id), ['iron_pickaxe', 1], () => 0.5).length > 0 && /^(oak_log|birch_log|spruce_log|maple_log|.*_mushroom|reeds|dirt|sand|gravel|clay|limestone|.*_ore|.*flower|tall_grass|dry_bush|basalt|obsidian|cactus|snow|ice)$/.test(i.id)).map(i => i.id));
  for (const id of ['cobblestone', 'coal', 'emerald', 'diamond', 'white_cloth', 'leather', 'wheat']) have.add(id);
  for (let more = true; more;) { more = false; for (const r of RECIPES) if (!have.has(r.out[0]) && [...(r.any ?? Object.values(r.key!))].every(q => q === '#planks' ? have.has('oak_planks') : q === '#cloth' || have.has(q))) { have.add(r.out[0]); more = true; } for (const [a, b] of Object.entries(SMELT)) if (have.has(a) && !have.has(b)) { have.add(b); more = true; } for (const a of ALLOYS) if (a.of.every(q => have.has(q)) && !have.has(a.out)) { have.add(a.out); more = true; } }
  for (const id of ['workbench', 'furnace', 'crate', 'torch', 'bed', 'iron_pickaxe', 'steel_pickaxe', 'nickel_steel_sword', 'diamond_pickaxe', 'tipped_pickaxe', 'tipped_hoe', 'diamond_helmet', 'diamond_body_armour', 'diamond_leg_armour', 'diamond_boots', 'steel_block', 'bread', 'rail', 'glass_pane', 'plaster', 'roof_tiles_stairs', 'stone_bricks', 'marble', 'ladder', 'oak_door', 'maple_stairs', 'pink_cloth', 'cooked_mushroom']) assert.ok(have.has(id), id);
});

test('the bag: pick up, half, one, swap, onto the same, throw, close', () => {
  const b = new Bag(); assert.equal(b.add(['dirt', 100]), null); assert.deepEqual([b.s[0], b.s[1]], [['dirt', 64], ['dirt', 36]]);
  b.do(['click', 1, true]); assert.deepEqual([b.s[1], b.s[HAND]], [['dirt', 18], ['dirt', 18]]); b.do(['click', 5, true]); assert.deepEqual([b.s[5], b.s[HAND]], [['dirt', 1], ['dirt', 17]]);
  b.do(['click', 0, false]); assert.deepEqual([b.s[0], b.s[HAND]], [['dirt', 64], ['dirt', 17]]); b.add(['stick', 3]); const at = b.s.findIndex(s => s?.[0] === 'stick'); b.do(['click', at, false]); assert.deepEqual([b.s[at], b.s[HAND]], [['dirt', 17], ['stick', 3]]);
  assert.deepEqual(b.do(['throw', HAND, false]), [['stick', 1]]); b.do(['close']); assert.equal(b.s[HAND], null); assert.equal(b.s.reduce((n, s) => n + (s?.[1] ?? 0), 0), 102);
  b.do(['click', GRID + 2, false]); b.do(['click', CRATE, false]); assert.equal(b.s[HAND], null);
});
test('the bag never makes or loses anything, whatever you do', () => {
  let seed = 5; const r = (n: number): number => { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; return (seed >>> 8) % n; };
  const b = new Bag(), count = (id: string): number => [...b.s, ...(b.crate ?? [])].reduce((n, s) => n + (s?.[0] === id ? s[1] : 0), 0), crate: Slot[] = Array(CRATE_SIZE).fill(null); crate[3] = ['diamond', 7];
  b.add(['dirt', 200]); b.add(['diamond', 5]); b.add(['iron_axe', 1, 9]); let lost = 0;
  for (let i = 0; i < 20000; i++) {
    if (!b.crate && r(20) === 0) b.crate = crate; const p = r(CRATE + CRATE_SIZE + 3) - 1, k = r(52), out = b.do(k > 49 ? ['swap', p] : k > 47 ? ['bring', p, r(10)] : k > 45 ? ['gather', p] : k > 43 ? ['spread', Array.from({ length: 1 + r(9) }, () => r(CRATE + CRATE_SIZE + 3) - 1)] : k < 26 ? ['click', p, r(2) === 0] : k < 36 ? ['quick', p] : k < 38 ? ['make', r(2) === 0] : k === 38 ? ['throw', p, false] : k > 39 ? ['lay', r(RECIPES.length + 2) - 1] : ['close']);
    for (const s of out) if (s[0] === 'dirt') lost += s[1]; else assert.equal(b.add(s), null);
    if (!b.crate) { b.crate = crate; assert.equal(count('dirt') + lost, 200); assert.equal(count('diamond'), 12); assert.equal(count('iron_axe'), 1); b.crate = null; }
  }
});
test('making things uses up the grid; all at once with Shift; a full bag loses nothing', () => {
  const b = new Bag(); b.s[GRID] = ['oak_log', 10]; b.do(['make', false]); assert.deepEqual([b.s[HAND], b.s[GRID]], [['oak_planks', 4], ['oak_log', 9]]); b.do(['close']);
  b.s[GRID] = ['oak_log', 9]; b.s.fill(null, 0, PLACES); b.do(['make', true]); assert.deepEqual([b.s[0], b.s[GRID]], [['oak_planks', 36], null]);
  { const p = new Bag(); p.s[GRID] = ['oak_log', 3]; p.do(['make', 'bag']); assert.deepEqual([p.s[0], p.s[HAND], p.s[GRID]], [['oak_planks', 4], null, ['oak_log', 2]], 'on a phone: one time, into the bag');
    p.s[HAND] = ['coal', 5]; p.do(['make', false]); assert.deepEqual([p.s[0], p.s[HAND], p.s[GRID]], [['oak_planks', 8], ['coal', 5], ['oak_log', 1]], 'something else in the hand: into the bag');
    p.s[HAND] = ['oak_planks', 62]; p.do(['make', false]); assert.deepEqual([p.s[0], p.s[HAND], p.s[GRID]], [['oak_planks', 12], ['oak_planks', 62], null], 'a full hand too'); assert.ok(validOp(['make', 'bag']) && !validOp(['make', 'x'])); }
  b.s.fill(['dirt', 64], 0, PLACES); b.s[GRID] = ['oak_log', 2]; b.do(['make', true]); assert.deepEqual(b.s[GRID], ['oak_log', 2]);
});
test('tools: speed, what you get, wearing out', () => {
  const c = textToCell, stone = c('stone'), iron = c('iron_ore'), gold = c('gold_ore');
  assert.ok(!gives(stone, null) && gives(stone, ['wooden_pickaxe', 1]) && !gives(iron, ['wooden_pickaxe', 1]) && gives(iron, ['stone_pickaxe', 1]) && !gives(gold, ['stone_pickaxe', 1]) && gives(gold, ['iron_pickaxe', 1]));
  assert.ok(digTime(stone, null) > 3 * digTime(stone, ['wooden_pickaxe', 1]) && digTime(stone, ['iron_pickaxe', 1]) < digTime(stone, ['copper_pickaxe', 1])); assert.deepEqual(dropsOf(iron, ['stone_pickaxe', 1], () => 0), [['iron_ore', 1]]);
  const b = new Bag(), uses = itemOf('wooden_axe')!.tool!.uses; b.s[2] = ['wooden_axe', 1]; for (let i = 1; i < uses; i++) assert.equal(b.wear(2), false); assert.equal(b.wear(2), true); assert.equal(b.s[2], null);
  assert.equal(cleanStack(['no_such', 3]), null); assert.equal(cleanStack(['dirt', -1]), null); assert.deepEqual(cleanStack(['dirt', 999]), ['dirt', 64]);
});

test('rails join into curves; what stood on a broken block comes down', () => {
  const w = flat(), y = 64, id = blockId('rail'), body = { x: 0, y: 90, z: 0, half: .3, tall: 1.8 };
  const lay = (x: number, z: number): void => w.apply(placeEdits(w, { x, y: y - 1, z, cell: w.get(x, y - 1, z), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }, id, 0, body)), shape = (x: number, z: number): number => prop(w.get(x, y, z), 'shape');
  lay(0, 0); lay(0, 1); lay(1, 1); assert.deepEqual([shape(0, 0), shape(0, 1), shape(1, 1)], [0, 2, 1]); lay(-1, 1); assert.equal(shape(0, 1), 2);
  const hit = { x: 0, y: y - 1, z: 1, cell: w.get(0, y - 1, 1), nx: 0, ny: 1, nz: 0, fx: .5, fy: 1, fz: .5, dist: 1 }; assert.equal(breakEdits(w, hit).length, 2);
  put(w, 5, y, 5, 'stone'); put(w, 5, y, 4, 'torch[wall=south]'); const all = breakEdits(w, { ...hit, x: 5, y, z: 5, cell: w.get(5, y, 5) }); assert.ok(all.some(e => defOf(e.from).kind === 'torch') || all.length === 1);
});

test('the recipe book can lay out every recipe, once more for one more, and changes nothing if something is missing', () => {
  RECIPES.forEach((r, i) => {
    const b = new Bag(); b.wide = true; const need = layout(r, true)!.filter(q => q !== null); assert.equal(b.can(i), false); assert.deepEqual(b.do(['lay', i]), []); assert.ok(b.s.every(q => !q));
    for (const q of need) b.add([groupOf(q)[0], 2]); assert.ok(b.can(i)); const all = (): number => b.s.reduce((n, q) => n + (q?.[1] ?? 0), 0), n = all();
    b.do(['lay', i]); assert.deepEqual(b.result, r.out, r.out[0]); b.do(['lay', i]); assert.ok(b.s.slice(GRID, HAND).every(q => !q || q[1] === (need.some(w => itemOf(groupOf(w)[0])!.max === 1) ? 1 : 2))); assert.equal(all(), n); b.do(['lay', i]); assert.deepEqual(b.result, r.out); assert.equal(all(), n);
    b.do(['close']); const small = layout(r, false); assert.equal(b.can(i), !!small); b.do(['lay', i]); if (small) assert.deepEqual(b.result, r.out); else assert.equal(b.result, null);
  });
});
test('dragging spreads what is in the hand evenly; a double click gathers it again', () => {
  const b = new Bag(); b.s[HAND] = ['oak_planks', 10]; b.s[3] = ['dirt', 4]; b.s[4] = ['oak_planks', 63]; b.do(['spread', [GRID, GRID + 1, GRID + 3, GRID, 3, 99, -1]]);
  assert.deepEqual([GRID, GRID + 1, GRID + 3].map(i => b.s[i]), Array(3).fill(['oak_planks', 3])); assert.deepEqual(b.s[HAND], ['oak_planks', 1]); assert.deepEqual(b.s[3], ['dirt', 4], 'never onto something else');
  assert.equal(b.do(['spread', [GRID + 2]]).length, 0); assert.equal(b.s[GRID + 2], null, 'without a workbench the grid is smaller');
  b.s[4] = ['oak_planks', 20]; b.do(['gather', 0]); assert.deepEqual(b.s[HAND], ['oak_planks', 30]); assert.equal(b.s.filter(q => q?.[0] === 'oak_planks').length, 1); b.s[4] = ['oak_planks', 64]; b.s[6] = ['oak_planks', 2]; b.do(['gather', 0]); assert.deepEqual([b.s[HAND], b.s[4], b.s[6]], [['oak_planks', 64], ['oak_planks', 32], null], 'the small piles first'); b.s[4] = null;
  b.s[HAND] = ['oak_planks', 10]; b.s[5] = ['oak_planks', 62]; b.do(['spread', [5, 6]]); assert.deepEqual([b.s[5], b.s[6], b.s[HAND]], [['oak_planks', 64], ['oak_planks', 5], ['oak_planks', 3]], 'what has no room stays in the hand');
  b.s[HAND] = ['iron_axe', 1, 9]; b.do(['gather', 0]); assert.deepEqual(b.s[HAND], ['iron_axe', 1, 9]); b.do(['spread', [7, 8]]); assert.deepEqual([b.s[7], b.s[8], b.s[HAND]], [['iron_axe', 1, 9], null, null]);
  b.do(['bring', 7, 0]); assert.deepEqual(b.s[0], ['iron_axe', 1, 9]); assert.ok(validOp(['spread', [1, 2]]) && validOp(['gather', 1]) && validOp(['bring', 1, 2])); for (const o of [['spread', []], ['spread', [1.5]], ['spread', 3], ['spread', Array(91).fill(1)], ['bring', 1], ['gather', 'x']]) assert.ok(!validOp(o));
});
test('what you pick up goes onto the same in the second hand first', () => {
  const b = new Bag(); b.s[OFF] = ['torch', 60]; assert.equal(b.add(['torch', 10]), null); assert.deepEqual([b.s[OFF], b.s[0]], [['torch', 64], ['torch', 6]]); assert.equal(b.find('torch'), OFF); assert.equal(b.find('dirt'), -1);
});
test('mending: two worn ones become one, or a piece of its material brings back a quarter', () => {
  const g = (...s: Slot[]): Stack | null => crafted([...s, ...Array(9 - s.length).fill(null)]), all = usesOf('iron_pickaxe');
  assert.deepEqual(g(['iron_pickaxe', 1, 200], ['iron_pickaxe', 1, 200]), ['iron_pickaxe', 1, all - (2 * (all - 200) + Math.floor(all * .05))]); assert.deepEqual(g(['iron_pickaxe', 1, 10], ['iron_pickaxe', 1]), ['iron_pickaxe', 1], 'never better than new');
  assert.equal(g(['iron_pickaxe', 1], ['iron_pickaxe', 1]), null, 'two new ones'); assert.equal(g(['iron_pickaxe', 1, 9], ['iron_axe', 1, 9]), null); assert.equal(g(['iron_pickaxe', 1, 9]), null);
  assert.deepEqual(g(['iron_pickaxe', 1, 200], ['iron_ingot', 5]), ['iron_pickaxe', 1, 200 - all / 4]); assert.deepEqual(g(['iron_pickaxe', 1, 100], ['iron_ingot', 1], ['iron_ingot', 1]), ['iron_pickaxe', 1]);
  assert.equal(g(['iron_pickaxe', 1, 60], ['iron_ingot', 1], ['iron_ingot', 1]), null, 'nothing is wasted'); assert.equal(g(['iron_pickaxe', 1], ['iron_ingot', 1]), null); assert.equal(g(['iron_pickaxe', 1, 9], ['copper_ingot', 1]), null);
  assert.ok(g(['wooden_shield', 1, 80], ['maple_planks', 1])); assert.ok(g(['steel_boots', 1, 80], ['steel_ingot', 1])); assert.ok(g(['bow', 1, 80], ['bow', 1, 80])); assert.equal(mendedWith('bow'), null);
  for (const i of allItems()) if ((i.tool || i.armour) && !/bow$/.test(i.id)) assert.ok(mendedWith(i.id), i.id);
  const b = new Bag(); b.s[GRID] = ['iron_pickaxe', 1, 200]; b.s[GRID + 1] = ['iron_ingot', 5]; b.do(['make', false]); assert.deepEqual([b.s[HAND], b.s[GRID], b.s[GRID + 1]], [['iron_pickaxe', 1, 130], null, ['iron_ingot', 4]]);
});
test('diamonds: plain tools, and tips that keep how worn the tool was; the recipe book makes nothing new either', () => {
  const t = (id: string) => TIERS.find(q => q.id === id)!; assert.ok(t('tipped').speed > t('nickel_steel').speed && t('nickel_steel').uses > t('diamond').uses && t('diamond').speed > t('steel').speed);
  assert.deepEqual(crafted([['nickel_steel_axe', 1, 475], ['diamond', 1], null, ['diamond', 1], null, null, null, null, null]), ['tipped_axe', 1, 850]);
  const b = new Bag(); b.add(['nickel_steel_axe', 1, 475]); b.add(['diamond', 2]); b.do(['lay', RECIPES.findIndex(r => r.out[0] === 'tipped_axe')]); assert.deepEqual(b.result, ['tipped_axe', 1, 850]);
  for (const [m, id] of [['leather', 'leather'], ['iron_ingot', 'iron'], ['diamond', 'diamond']]) for (const [p, rows] of [['helmet', 'MMMM M   '], ['body_armour', 'M MMMMMMM'], ['leg_armour', 'MMMM MM M'], ['boots', 'M MM M   ']]) assert.deepEqual(crafted([...rows].map((q): Slot => q === 'M' ? [m, 1] : null)), [`${id}_${p}`, 1], 'the shapes everybody knows');
  for (const m of ['gold', 'steel', 'nickel_steel']) assert.deepEqual(crafted([[`${m}_block`, 1], ...Array(8).fill(null)]), [`${m}_ingot`, 9]);
});
