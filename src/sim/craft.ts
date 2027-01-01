// The recipes. A grid of 3 x 3 (2 x 2 without a workbench): the shape counts, not where in the grid it is.
import { BLOCKS, COLOURS, WOOD_IDS } from '../world/blocks.ts';
import { bestOf, itemOf, lasts, LOADED, PIECES, SHIELDS, SUITS, TIERS, TOOLS, usesOf, wornStack, type Slot, type Stack } from './items.ts';

export interface Recipe {
  /** Rows of letters, and what each letter stands for; or just a list, in any order. */
  rows?: string[]; key?: Record<string, string>; any?: string[];
  out: Stack;
}
/** #name = any of these. */
const GROUPS: Record<string, string[]> = { '#planks': WOOD_IDS.map(w => `${w}_planks`), '#cloth': BLOCKS.filter(b => b.name.endsWith('_cloth')).map(b => b.name), '#slabs': WOOD_IDS.map(w => `${w}_slab`), '#logs': WOOD_IDS.flatMap(w => [`${w}_log`, `bare_${w}_log`]) };
/** What such a group is called. */
export const GROUP_NAMES: Record<string, string> = { '#planks': 'planks', '#cloth': 'cloth', '#slabs': 'wooden slab', '#logs': 'log' };
export const groupOf = (want: string): string[] => GROUPS[want] ?? [want];
export const is = (id: string | undefined, want: string): boolean => id !== undefined && (GROUPS[want]?.includes(id) ?? id === want);

export const RECIPES: Recipe[] = [];
const shape = (out: Stack, rows: string[], key: Record<string, string>): void => { RECIPES.push({ rows, key, out }); };
const mix = (out: Stack, ...any: string[]): void => { RECIPES.push({ any, out }); };

for (const w of WOOD_IDS) {
  const p = `${w}_planks`; mix([p, 4], `${w}_log`); mix([p, 4], `bare_${w}_log`);
  shape([`${w}_fence`, 3], ['P/P', 'P/P'], { P: p, '/': 'stick' }); shape([`${w}_gate`, 1], ['/P/', '/P/'], { P: p, '/': 'stick' }); shape([`${w}_door`, 1], ['PP', 'PP', 'PP'], { P: p });
  shape([`${w}_trapdoor`, 2], ['PPP', 'PPP'], { P: p }); shape([`${w}_table`, 1], ['PPP', '/ /', '/ /'], { P: p, '/': 'stick' }); shape([`${w}_chair`, 2], ['P ', 'PP', '//'], { P: p, '/': 'stick' });
}
shape(['stick', 4], ['P', 'P'], { P: '#planks' });
shape(['workbench', 1], ['PP', 'PP'], { P: '#planks' });
shape(['furnace', 1], ['CCC', 'C C', 'CCC'], { C: 'cobblestone' });
shape(['chest', 1], ['PPP', 'P P', 'PPP'], { P: '#planks' }); shape(['crate', 1], ['P P', 'PPP', 'PPP'], { P: '#planks' });      // open on top
shape(['barrel', 1], ['PSP', 'P P', 'PSP'], { P: '#planks', S: '#slabs' });
shape(['torch', 4], ['o', '/'], { o: 'coal', '/': 'stick' });
shape(['ladder', 3], ['/ /', '///', '/ /'], { '/': 'stick' });
shape(['bed', 1], ['WWW', 'PPP'], { W: '#cloth', P: '#planks' });
shape(['bookshelf', 1], ['PPP', 'LLL', 'PPP'], { P: '#planks', L: 'leather' });
shape(['boat', 1], ['P P', 'PPP'], { P: '#planks' }); shape(['minecart', 1], ['I I', 'III'], { I: 'iron_ingot' }); shape(['rail', 16], ['I I', 'I/I', 'I I'], { I: 'iron_ingot', '/': 'stick' });
shape(['saddle', 1], [' L ', 'LIL'], { L: 'leather', I: 'iron_ingot' }); shape(['rope', 2], ['CC ', 'CC ', '  C'], { C: '#cloth' }); shape(['bucket', 1], ['I I', ' I '], { I: 'iron_ingot' });
shape(['bell', 1], [' / ', 'CCC', 'C C'], { C: 'copper_ingot', '/': 'stick' });
shape(['lantern', 2], [' C ', 'GTG', ' C '], { C: 'copper_ingot', G: 'glass_pane', T: 'torch' });
shape(['chain', 4], ['I', 'I'], { I: 'iron_ingot' }); shape(['flower_pot', 1], ['B B', ' B '], { B: 'bricks' });
shape(['sign', 3], ['PPP', 'PPP', ' / '], { P: '#planks', '/': 'stick' });
for (const b of BLOCKS) if (b.kind === 'wall') shape([b.name, 6], ['MMM', 'MMM'], { M: b.name.slice(0, -5) });
for (const t of TIERS) if (t.id !== 'tipped') {
  const key = { M: t.from, '/': 'stick' };
  shape([`${t.id}_pickaxe`, 1], ['MMM', ' / ', ' / '], key); shape([`${t.id}_axe`, 1], ['MM', 'M/', ' /'], key);
  shape([`${t.id}_shovel`, 1], ['M', '/', '/'], key); shape([`${t.id}_sword`, 1], ['M', 'M', '/'], key);
  shape([`${t.id}_hoe`, 1], ['MM', ' /', ' /'], key); shape([`${t.id}_spear`, 1], ['  M', ' / ', '/  '], key);
}
for (const k of TOOLS) mix([`tipped_${k}`, 1], `nickel_steel_${k}`, 'diamond', 'diamond');      // a worn tool stays as worn as it was
for (const s of SHIELDS) if (s.id !== 'roman_shield') shape([s.id, 1], ['PMP', 'PPP', ' P '], { M: s.from, P: '#planks' });      // as in Minecraft: six planks and one ingot; the wooden one is all planks
shape(['roman_shield', 1], ['PIP', 'PCP', 'PIP'], { I: 'iron_ingot', C: 'red_cloth', P: '#planks' });
for (const s of SUITS) {                                                       // armour: all of one material, 24 for a suit
  const key = { M: s.from };
  shape([`${s.id}_helmet`, 1], ['MMM', 'M M'], key); shape([`${s.id}_body_armour`, 1], ['M M', 'MMM', 'MMM'], key); shape([`${s.id}_leg_armour`, 1], ['MMM', 'M M', 'M M'], key); shape([`${s.id}_boots`, 1], ['M M', 'M M'], key);
}
for (const m of ['copper', 'iron', 'gold', 'silver', 'nickel', 'steel', 'nickel_steel']) { shape([`${m}_block`, 1], ['MMM', 'MMM', 'MMM'], { M: `${m}_ingot` }); mix([`${m}_ingot`, 9], `${m}_block`); }
for (const m of ['coal', 'emerald', 'diamond']) { shape([`${m}_block`, 1], ['MMM', 'MMM', 'MMM'], { M: m }); mix([m, 9], `${m}_block`); }
shape(['bow', 1], ['/ ', 'L/', '/ '], { '/': 'stick', L: 'leather' }); shape(['bow', 1], ['/S ', '/ S', '/S '], { '/': 'stick', S: 'silk' }); shape(['white_cloth', 1], ['SS', 'SS'], { S: 'silk' }); shape(['arrow', 6], ['S', '/', 'F'], { S: 'cobblestone', '/': 'stick', F: 'feather' });
shape(['crossbow', 1], ['/I/', 'C/C', ' / '], { '/': 'stick', I: 'iron_ingot', C: '#cloth' }); shape(['shears', 1], [' I', 'I '], { I: 'iron_ingot' });
mix(['flint_and_steel', 1], 'flint', 'steel_ingot'); shape(['campfire', 1], [' / ', '/C/', 'LLL'], { '/': 'stick', C: 'coal', L: '#logs' }); shape(['powder_keg', 1], ['PSP', 'SCS', 'PSP'], { P: '#planks', S: 'sulphur', C: 'coal' });
shape(['bread', 1], ['WWW'], { W: 'wheat' }); shape(['hay_bale', 1], ['WWW', 'WWW', 'WWW'], { W: 'wheat' }); mix(['wheat', 9], 'hay_bale');
mix(['pumpkin_pie', 1], 'pumpkin', 'honey', 'wheat'); shape(['pumpkin_lamp', 1], ['P', 'T'], { P: 'pumpkin', T: 'torch' }); shape(['beehive', 1], ['PPP', 'HHH', 'PPP'], { P: '#planks', H: 'honey' });
// building
const four = (out: Stack, from: string): void => shape(out, ['MM', 'MM'], { M: from });
four(['stone_bricks', 4], 'stone'); four(['sandstone', 1], 'sand'); four(['sandstone_bricks', 4], 'sandstone'); four(['roof_tiles', 4], 'bricks'); four(['thatch', 1], 'tall_grass'); four(['thatch', 2], 'reeds');
mix(['mossy_cobblestone', 1], 'cobblestone', 'tall_grass'); mix(['mossy_stone_bricks', 1], 'stone_bricks', 'tall_grass'); mix(['plaster', 2], 'limestone', 'sand'); mix(['plaster_ochre', 1], 'plaster', 'yellow_flower'); mix(['path', 2], 'dirt', 'gravel');
shape(['glass_pane', 16], ['GGG', 'GGG'], { G: 'glass' }); shape(['iron_bars', 16], ['III', 'III'], { I: 'iron_ingot' });
for (const b of BLOCKS) if (b.kind === 'stairs' || b.kind === 'slab') {
  const short = b.name.replace(/_(stairs|slab)$/, ''), from = BLOCKS.some(q => q.name === `${short}_planks`) ? `${short}_planks` : short;
  if (b.kind === 'stairs') shape([b.name, 4], ['M  ', 'MM ', 'MMM'], { M: from }); else shape([b.name, 6], ['MMM'], { M: from });
}
// for vaults, tombs and ruins
for (const m of ['granite', 'basalt', 'limestone']) four([`polished_${m}`, 4], m);
for (const m of ['stone', 'limestone', 'marble']) shape([`${m}_pillar`, 2], ['M', 'M'], { M: m });
for (const m of ['stone', 'limestone', 'marble', 'sandstone']) shape([`${m}_column`, 3], ['M', 'M', 'M'], { M: m });
shape(['cobweb', 4], ['W W', ' W ', 'W W'], { W: 'white_cloth' });
for (const [p, ...from] of [['sun', 'yellow_flower'], ['eye', 'blue_flower'], ['bird', 'red_flower'], ['boat', 'red_flower', 'yellow_flower'], ['border', 'red_flower', 'blue_flower']]) mix([`painted_wall_${p}`, 1], 'polished_limestone', ...from);
shape(['telescope', 1], ['GC', 'CG'], { G: 'glass', C: 'copper_ingot' });
// traps for vaults. A sarcophagus can't be made: the builder pays well for one from a tomb. Vault chests and keys can't either: whoever could, would open every ruin
shape(['pressure_plate', 1], ['SS'], { S: 'stone' }); shape(['lever', 1], ['/', 'C'], { '/': 'stick', C: 'cobblestone' }); mix(['button', 1], 'stone'); shape(['iron_door', 3], ['II', 'II', 'II'], { I: 'iron_ingot' }); shape(['iron_trapdoor', 1], ['II', 'II'], { I: 'iron_ingot' }); shape(['arrow_slit', 1], ['SSS', 'SBS', 'SCS'], { S: 'stone_bricks', B: 'bow', C: 'copper_ingot' });
mix(['crumbling_stone', 2], 'cracked_stone_bricks', 'gravel'); mix(['crumbling_planks', 2], '#planks', '#planks', 'gravel'); shape(['spikes', 2], ['I I', 'III', 'CCC'], { I: 'iron_ingot', C: 'cobblestone' });
shape(['fire_bowl', 1], ['OOO', 'CCC', ' C '], { O: 'coal', C: 'copper_ingot' }); shape(['pedestal', 1], ['LLL', ' L ', 'LLL'], { L: 'polished_limestone' }); shape(['clay_jar', 1], ['C C', 'C C', ' C '], { C: 'clay' });
// colours
const dye = (c: string, ...from: string[]): void => mix([`${c}_cloth`, 1], 'white_cloth', ...from);
dye('red', 'red_flower'); dye('yellow', 'yellow_flower'); dye('blue', 'blue_flower'); dye('orange', 'red_flower', 'yellow_flower'); dye('green', 'blue_flower', 'yellow_flower');
dye('purple', 'red_flower', 'blue_flower'); dye('black', 'coal'); dye('brown', 'dry_bush');
mix(['grey_cloth', 2], 'white_cloth', 'black_cloth'); mix(['light_blue_cloth', 2], 'white_cloth', 'blue_cloth');
dye('orange', 'orange_flower'); dye('purple', 'purple_flower'); dye('pink', 'pink_flower'); dye('red', 'red_mushroom');
for (const c of COLOURS) {                                                    // the cloth gives its colour to the glass
  shape([`${c}_carpet`, 3], ['CC'], { C: `${c}_cloth` }); shape([`${c}_glass`, 8], ['GGG', 'GCG', 'GGG'], { G: 'glass', C: `${c}_cloth` }); shape([`${c}_glass_pane`, 16], ['GGG', 'GGG'], { G: `${c}_glass` });
}

// ---------- mending ----------
const MENDS = new Map<string, string>([...TIERS.flatMap(t => TOOLS.map((k): [string, string] => [`${t.id}_${k}`, t.from])), ...SUITS.flatMap(s => PIECES.map((p): [string, string] => [`${s.id}_${p.id}`, s.from])), ...SHIELDS.map((s): [string, string] => [s.id, s.from]), ['shears', 'iron_ingot'], ['flint_and_steel', 'steel_ingot']]);
/** What a worn thing is mended with ('#planks': any planks), or null (a bow or a crossbow: only with another one). */
export const mendedWith = (id: string): string | null => MENDS.get(id) ?? null;
/** The part of all its uses that one piece of its material brings back, and what two worn ones together get on top. */
export const MEND = .25, BOTH = .05;
/** Two worn ones of a kind become one, with the better of what a smith did to each; or a worn one gets better with pieces of what it is made of. Never uses up more than helps. */
function mended(used: readonly Stack[]): Stack | null {
  const worn = used.filter(s => usesOf(s[0])), rest = used.filter(s => !usesOf(s[0])), id = worn[0]?.[0]; if (!id || id === LOADED) return null;
  const [p, q] = worn, both = q && bestOf(p, q), better = both ?? p[3] ?? 0, out = (w: number): Stack => wornStack(id, w, better), all = lasts(out(0)), a = p[2] ?? 0;
  if (worn.length === 2 && !rest.length && q[0] === id) { const b = q[2] ?? 0; return a || b ? out(all - Math.min(all, lasts(p) - a + lasts(q) - b + Math.floor(all * BOTH))) : null; }
  const from = mendedWith(id), one = Math.ceil(all * MEND); if (worn.length !== 1 || !rest.length || !from || !rest.every(s => is(s[0], from)) || a <= one * (rest.length - 1)) return null;
  return out(Math.max(0, a - one * rest.length));
}
/** What it makes; a tool made better from another one (diamond tips) keeps the part it was worn, and what a smith did to it. */
function made(r: Recipe, used: readonly Stack[]): Stack {
  const old = itemOf(r.out[0])!.tool && used.find(s => s[2] || s[3]); return old ? wornStack(r.out[0], Math.floor((old[2] ?? 0) / usesOf(old[0]) * usesOf(r.out[0])), old[3]) : [...r.out] as Stack;
}

/** What the grid (9 places, row by row) makes, or null. */
export function crafted(grid: readonly Slot[]): Stack | null {
  const used = grid.flatMap((s, i) => s ? [i] : []); if (!used.length) return null;
  const x0 = Math.min(...used.map(i => i % 3)), x1 = Math.max(...used.map(i => i % 3)), y0 = Math.floor(used[0] / 3), y1 = Math.floor(used[used.length - 1] / 3), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const at = (x: number, y: number): string | undefined => grid[(y0 + y) * 3 + x0 + x]?.[0];
  for (const r of RECIPES) {
    if (r.any) {
      if (r.any.length !== used.length) continue;
      const left = used.map(i => grid[i]![0]); if (r.any.every(q => { const i = left.findIndex(id => is(id, q)); if (i < 0) return false; left.splice(i, 1); return true; })) return made(r, grid.filter(s => s !== null));
      continue;
    }
    const rows = r.rows!; if (rows.length !== h || rows[0].length !== w) continue;
    for (const back of [false, true]) {                                     // also the other way round, as in a mirror
      let ok = true;
      for (let y = 0; y < h && ok; y++) for (let x = 0; x < w; x++) { const c = rows[y][back ? w - 1 - x : x], id = at(x, y); if (c === ' ' ? id !== undefined : !is(id, r.key![c])) { ok = false; break; } }
      if (ok) return [...r.out] as Stack;
    }
  }
  return mended(grid.filter(s => s !== null));
}

/** What goes where in the grid (9 places) for a recipe, or null if it needs a workbench. */
export function layout(r: Recipe, wide: boolean): (string | null)[] | null {
  const out: (string | null)[] = Array.from({ length: 9 }, () => null), side = wide ? 3 : 2;
  if (r.any) { if (r.any.length > side * side) return null; r.any.forEach((q, i) => { out[Math.floor(i / side) * 3 + i % side] = q; }); return out; }
  const rows = r.rows!, w = rows[0].length; if (rows.length > side || w > side) return null;
  const dx = wide && w === 1 ? 1 : 0; rows.forEach((l, y) => [...l].forEach((c, x) => { if (c !== ' ') out[y * 3 + x + dx] = r.key![c]; }));
  return out;
}
