// The recipes. A grid of 3 x 3 (2 x 2 without a workbench): the shape counts, not where in the grid it is.
import { BLOCKS, WOOD_IDS } from '../world/blocks.ts';
import { SHIELDS, SUITS, TIERS, type Slot, type Stack } from './items.ts';

export interface Recipe {
  /** Rows of letters, and what each letter stands for; or just a list, in any order. */
  rows?: string[]; key?: Record<string, string>; any?: string[];
  out: Stack;
}
/** #name = any of these. */
const GROUPS: Record<string, string[]> = { '#planks': WOOD_IDS.map(w => `${w}_planks`), '#cloth': BLOCKS.filter(b => b.name.endsWith('_cloth')).map(b => b.name) };
export const groupOf = (want: string): string[] => GROUPS[want] ?? [want];
export const is = (id: string | undefined, want: string): boolean => id !== undefined && (GROUPS[want]?.includes(id) ?? id === want);

export const RECIPES: Recipe[] = [];
const shape = (out: Stack, rows: string[], key: Record<string, string>): void => { RECIPES.push({ rows, key, out }); };
const mix = (out: Stack, ...any: string[]): void => { RECIPES.push({ any, out }); };

for (const w of WOOD_IDS) {
  const p = `${w}_planks`; mix([p, 4], `${w}_log`);
  shape([`${w}_fence`, 3], ['P/P', 'P/P'], { P: p, '/': 'stick' }); shape([`${w}_gate`, 1], ['/P/', '/P/'], { P: p, '/': 'stick' }); shape([`${w}_door`, 1], ['PP', 'PP', 'PP'], { P: p });
  shape([`${w}_trapdoor`, 2], ['PPP', 'PPP'], { P: p }); shape([`${w}_table`, 1], ['PPP', '/ /', '/ /'], { P: p, '/': 'stick' }); shape([`${w}_chair`, 2], ['P ', 'PP', '//'], { P: p, '/': 'stick' });
}
shape(['stick', 4], ['P', 'P'], { P: '#planks' });
shape(['workbench', 1], ['PP', 'PP'], { P: '#planks' });
shape(['furnace', 1], ['CCC', 'C C', 'CCC'], { C: 'cobblestone' });
shape(['crate', 1], ['PPP', 'P P', 'PPP'], { P: '#planks' });
shape(['torch', 4], ['o', '/'], { o: 'coal', '/': 'stick' });
shape(['ladder', 3], ['/ /', '///', '/ /'], { '/': 'stick' });
shape(['bed', 1], ['WWW', 'PPP'], { W: '#cloth', P: '#planks' });
shape(['bookshelf', 1], ['PPP', 'LLL', 'PPP'], { P: '#planks', L: 'leather' });
shape(['rail', 16], ['I I', 'I/I', 'I I'], { I: 'iron_ingot', '/': 'stick' });
shape(['bucket', 1], ['I I', ' I '], { I: 'iron_ingot' });
shape(['bell', 1], [' / ', 'CCC', 'C C'], { C: 'copper_ingot', '/': 'stick' });
shape(['lantern', 2], [' C ', 'GTG', ' C '], { C: 'copper_ingot', G: 'glass_pane', T: 'torch' });
shape(['sign', 3], ['PPP', 'PPP', ' / '], { P: '#planks', '/': 'stick' });
for (const m of ['cobblestone', 'stone_bricks']) shape([`${m}_wall`, 6], ['MMM', 'MMM'], { M: m });
for (const t of TIERS) {
  const key = { M: t.from, '/': 'stick' };
  shape([`${t.id}_pickaxe`, 1], ['MMM', ' / ', ' / '], key); shape([`${t.id}_axe`, 1], ['MM', 'M/', ' /'], key);
  shape([`${t.id}_shovel`, 1], ['M', '/', '/'], key); shape([`${t.id}_sword`, 1], ['M', 'M', '/'], key);
}
for (const s of SHIELDS) shape([s.id, 1], ['MPM', 'PLP', ' M '], { M: s.from, P: '#planks', L: 'leather' });
for (const s of SUITS) {                                                       // armour: the metal outside, leather inside
  const key = { M: s.from, L: s.lining };
  shape([`${s.id}_helmet`, 1], ['MMM', 'L L'], key); shape([`${s.id}_body_armour`, 1], ['M M', 'MLM', 'MLM'], key); shape([`${s.id}_leg_armour`, 1], ['MLM', 'M M'], key); shape([`${s.id}_boots`, 1], ['M M', 'L L'], key);
}
for (const m of ['copper', 'iron', 'gold', 'silver', 'nickel']) { shape([`${m}_block`, 1], ['MMM', 'MMM', 'MMM'], { M: `${m}_ingot` }); mix([`${m}_ingot`, 9], `${m}_block`); }
for (const m of ['coal', 'emerald', 'diamond']) { shape([`${m}_block`, 1], ['MMM', 'MMM', 'MMM'], { M: m }); mix([m, 9], `${m}_block`); }
shape(['bow', 1], ['/ ', 'L/', '/ '], { '/': 'stick', L: 'leather' }); shape(['arrow', 6], ['S', '/', 'F'], { S: 'cobblestone', '/': 'stick', F: 'feather' });
// building
const four = (out: Stack, from: string): void => shape(out, ['MM', 'MM'], { M: from });
four(['stone_bricks', 4], 'stone'); four(['sandstone', 1], 'sand'); four(['sandstone_bricks', 4], 'sandstone'); four(['roof_tiles', 4], 'bricks'); four(['thatch', 1], 'tall_grass'); four(['thatch', 2], 'reeds');
mix(['mossy_cobblestone', 1], 'cobblestone', 'tall_grass'); mix(['plaster', 2], 'limestone', 'sand'); mix(['plaster_ochre', 1], 'plaster', 'yellow_flower'); mix(['path', 2], 'dirt', 'gravel');
shape(['glass_pane', 16], ['GGG', 'GGG'], { G: 'glass' }); shape(['iron_bars', 16], ['III', 'III'], { I: 'iron_ingot' });
for (const b of BLOCKS) if (b.kind === 'stairs' || b.kind === 'slab') {
  const short = b.name.replace(/_(stairs|slab)$/, ''), from = BLOCKS.some(q => q.name === `${short}_planks`) ? `${short}_planks` : short;
  if (b.kind === 'stairs') shape([b.name, 4], ['M  ', 'MM ', 'MMM'], { M: from }); else shape([b.name, 6], ['MMM'], { M: from });
}
// colours
const dye = (c: string, ...from: string[]): void => mix([`${c}_cloth`, 1], 'white_cloth', ...from);
dye('red', 'red_flower'); dye('yellow', 'yellow_flower'); dye('blue', 'blue_flower'); dye('orange', 'red_flower', 'yellow_flower'); dye('green', 'blue_flower', 'yellow_flower');
dye('purple', 'red_flower', 'blue_flower'); dye('black', 'coal'); dye('brown', 'dry_bush');
dye('orange', 'orange_flower'); dye('purple', 'purple_flower'); dye('pink', 'pink_flower'); dye('red', 'red_mushroom');

/** What the grid (9 places, row by row) makes, or null. */
export function crafted(grid: readonly Slot[]): Stack | null {
  const used = grid.flatMap((s, i) => s ? [i] : []); if (!used.length) return null;
  const x0 = Math.min(...used.map(i => i % 3)), x1 = Math.max(...used.map(i => i % 3)), y0 = Math.floor(used[0] / 3), y1 = Math.floor(used[used.length - 1] / 3), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const at = (x: number, y: number): string | undefined => grid[(y0 + y) * 3 + x0 + x]?.[0];
  for (const r of RECIPES) {
    if (r.any) {
      if (r.any.length !== used.length) continue;
      const left = used.map(i => grid[i]![0]); if (r.any.every(q => { const i = left.findIndex(id => is(id, q)); if (i < 0) return false; left.splice(i, 1); return true; })) return [...r.out] as Stack;
      continue;
    }
    const rows = r.rows!; if (rows.length !== h || rows[0].length !== w) continue;
    for (const back of [false, true]) {                                     // also the other way round, as in a mirror
      let ok = true;
      for (let y = 0; y < h && ok; y++) for (let x = 0; x < w; x++) { const c = rows[y][back ? w - 1 - x : x], id = at(x, y); if (c === ' ' ? id !== undefined : !is(id, r.key![c])) { ok = false; break; } }
      if (ok) return [...r.out] as Stack;
    }
  }
  return null;
}

/** What goes where in the grid (9 places) for a recipe, or null if it needs a workbench. */
export function layout(r: Recipe, wide: boolean): (string | null)[] | null {
  const out: (string | null)[] = Array.from({ length: 9 }, () => null), side = wide ? 3 : 2;
  if (r.any) { if (r.any.length > side * side) return null; r.any.forEach((q, i) => { out[Math.floor(i / side) * 3 + i % side] = q; }); return out; }
  const rows = r.rows!, w = rows[0].length; if (rows.length > side || w > side) return null;
  const dx = wide && w === 1 ? 1 : 0; rows.forEach((l, y) => [...l].forEach((c, x) => { if (c !== ' ') out[y * 3 + x + dx] = r.key![c]; }));
  return out;
}
