// Everything you can carry: every block, and tools, metals, food... Used by the server (which decides) and the browser.
// Items are stored by name, so this list may change freely; only renaming needs care once the real world exists.
import { BLOCKS, defOf, idOf, prop } from '../world/blocks.ts';

/** Name, how many, and for tools how worn it is. */
export type Stack = [id: string, n: number, wear?: number];
export type Slot = Stack | null;
export type ToolKind = 'pickaxe' | 'axe' | 'shovel' | 'sword';
export interface Item {
  id: string; label: string; max: number;
  /** Its picture. Blocks have none: they are drawn as a block. */
  tex?: string;
  block?: number;
  tool?: { kind: ToolKind; tier: number; speed: number; uses: number; damage: number };
  /** How filling it is, of 20. */
  food?: number;
}
const ITEMS = new Map<string, Item>();
const NOT_CARRIED = new Set(['air', 'water', 'lava', 'deep_rock', 'bare_bush', 'grave']);
for (const b of BLOCKS) if (!NOT_CARRIED.has(b.name)) ITEMS.set(b.name, { id: b.name, label: b.label, max: b.kind === 'bed' ? 1 : 64, block: b.id });
const add = (id: string, label: string, more: Partial<Item> = {}): void => { ITEMS.set(id, { id, label, max: 64, tex: `item_${id}`, ...more }); };

add('stick', 'Stick'); add('coal', 'Coal'); add('emerald', 'Emerald'); add('diamond', 'Diamond'); add('leather', 'Leather'); add('feather', 'Feather');
export const METALS = ['copper', 'iron', 'gold', 'silver', 'nickel'];
for (const m of METALS) add(`${m}_ingot`, `${m[0].toUpperCase()}${m.slice(1)} ingot`);
add('bucket', 'Bucket', { max: 16 }); add('water_bucket', 'Bucket of water', { max: 1 }); add('lava_bucket', 'Bucket of lava', { max: 1 });
add('apple', 'Apple', { food: 4 }); add('berries', 'Berries', { food: 2 });
for (const [m, L, raw, cooked] of [['beef', 'Beef', 3, 9], ['mutton', 'Mutton', 2, 7], ['chicken', 'Chicken', 2, 6]] as const) { add(m, `Raw ${L.toLowerCase()}`, { food: raw }); add(`cooked_${m}`, L, { food: cooked }); }

/** Wood, stone, copper, iron. Steel, nickel steel and diamond-tipped tools come with milestone 5. */
export const TIERS: { id: string; label: string; from: string; tier: number; speed: number; uses: number; damage: number }[] = [
  { id: 'wooden', label: 'Wooden', from: '#planks', tier: 0, speed: 2, uses: 60, damage: 4 },
  { id: 'stone', label: 'Stone', from: 'cobblestone', tier: 1, speed: 4, uses: 130, damage: 5 },
  { id: 'copper', label: 'Copper', from: 'copper_ingot', tier: 2, speed: 5, uses: 190, damage: 6 },
  { id: 'iron', label: 'Iron', from: 'iron_ingot', tier: 3, speed: 6.5, uses: 280, damage: 7 }];
export const TOOLS: ToolKind[] = ['pickaxe', 'axe', 'shovel', 'sword'];
for (const t of TIERS) for (const k of TOOLS) add(`${t.id}_${k}`, `${t.label} ${k}`, { max: 1, tool: { kind: k, tier: t.tier, speed: t.speed, uses: t.uses, damage: k === 'sword' ? t.damage : k === 'axe' ? t.damage - 1 : 2 } });

export const itemOf = (id: string): Item | undefined => ITEMS.get(id);
export const allItems = (): Item[] => [...ITEMS.values()];
export const labelOf = (s: Stack): string => ITEMS.get(s[0])?.label ?? s[0];

// ---------- digging ----------
/** How hard (seconds of work), the tool that helps, and the tool level without which nothing comes out (-1: by hand is fine). */
interface Hard { hard: number; tool: ToolKind | null; need: number }
const HARD: Hard[] = BLOCKS.map(b => {
  const n = b.name, h = (hard: number, tool: ToolKind | null = null, need = -1): Hard => ({ hard, tool, need });
  if (b.kind === 'plant' || b.kind === 'torch' || b.kind === 'moss') return h(0);
  if (/^(dirt|sand|gravel|clay|snow|grass|path|scorched_earth)$/.test(n)) return h(0.5, 'shovel');
  if (n.endsWith('_leaves') || n === 'thatch') return h(0.25, 'axe');
  if (n === 'glass' || n === 'glass_pane') return h(0.3);
  if (n.endsWith('_cloth') || n === 'bed') return h(0.6);
  if (n === 'cactus' || n === 'ladder' || n === 'grave') return h(0.4);
  if (n === 'lantern') return h(0.5);
  if (n === 'bell') return h(2, 'pickaxe', 0);
  if (n === 'rail') return h(0.4, 'pickaxe');
  if (n === 'ice') return h(0.5, 'pickaxe');
  if (b.group === 'Wood' || n === 'sign' || n === 'crate' || n === 'bookshelf' || n === 'workbench') return h(1.4, 'axe');
  if (n === 'obsidian') return h(25, 'pickaxe', 3);
  if (/^(gold|emerald|diamond|aluminium)_ore$/.test(n)) return h(2.6, 'pickaxe', 3);
  if (/^(iron|copper|silver|nickel)_ore$/.test(n)) return h(2.4, 'pickaxe', 1);
  if (/_block$/.test(n)) return h(3.5, 'pickaxe', n === 'coal_block' ? 0 : 1);
  if (n === 'iron_bars') return h(3, 'pickaxe', 0);
  if (n === 'meteorite' || n === 'basalt') return h(2.4, 'pickaxe', 0);
  if (n.startsWith('plaster')) return h(0.8, 'pickaxe');
  return h(1.5, 'pickaxe', 0);                                              // stone and everything made of it
});
/** Does digging this with that give anything? */
export function gives(cell: number, held: Slot): boolean { const h = HARD[idOf(cell)], t = held && ITEMS.get(held[0])?.tool; return h.need < 0 || (!!t && t.kind === h.tool && t.tier >= h.need); }
/** Seconds of digging. */
export function digTime(cell: number, held: Slot): number {
  const h = HARD[idOf(cell)], t = held && ITEMS.get(held[0])?.tool, right = !!t && t.kind === h.tool;
  return gives(cell, held) ? h.hard * 1.5 / (right ? t.speed : 1) : h.hard * 5 / (right ? t.speed : 1);
}
/** What comes out of a broken block. chance: a random number from 0 to 1. */
export function dropsOf(cell: number, held: Slot, chance: () => number): Stack[] {
  const d = defOf(cell), n = d.name;
  if (!gives(cell, held)) return [];
  if (d.kind === 'door' && prop(cell, 'part')) return [];                    // the lower half gives the door
  if (d.kind === 'bed' && prop(cell, 'part')) return [];
  if (n.endsWith('_leaves')) { const q = chance(); return q < (n === 'oak_leaves' ? 0.07 : 0) ? [['apple', 1]] : q < 0.15 ? [['stick', 1]] : q < 0.4 ? [[n, 1]] : []; }
  if (n === 'stone') return [['cobblestone', 1]];
  if (n === 'grass') return [['dirt', 1]];
  if (n === 'coal_ore') return [['coal', 1 + Math.floor(chance() * 2)]];
  if (n === 'emerald_ore' || n === 'diamond_ore') return [[n.slice(0, -4), 1]];
  if (n === 'berry_bush') return [['berries', 2], [n, 1]];
  if (n === 'bare_bush') return [['berry_bush', 1]];
  if (d.kind === 'slab' && prop(cell, 'part') === 2) return [[n, 2]];
  return ITEMS.has(n) ? [[n, 1]] : [];
}
/** The hurt a hit with this does, of 20. */
export const damageOf = (held: Slot): number => (held && ITEMS.get(held[0])?.tool?.damage) || 1;

// ---------- the furnace: put ore and coal in, take the result out ----------
export const SMELT: Record<string, string> = {
  copper_ore: 'copper_ingot', iron_ore: 'iron_ingot', gold_ore: 'gold_ingot', silver_ore: 'silver_ingot', nickel_ore: 'nickel_ingot',
  sand: 'glass', cobblestone: 'stone', clay: 'bricks', stone_bricks: 'cracked_stone_bricks', limestone: 'marble',
  beef: 'cooked_beef', mutton: 'cooked_mutton', chicken: 'cooked_chicken',
};
/** How many things one piece of fuel melts or cooks. */
export const FUEL: Record<string, number> = { coal: 8, coal_block: 80, stick: 1 };
for (const w of ['oak', 'birch', 'spruce']) { FUEL[`${w}_log`] = 4; FUEL[`${w}_planks`] = 2; }
export const SMELT_SECONDS = 4;
/** What is in a furnace. `t`: when the piece in the fire is ready (server time, 0 = the fire is out). */
export interface Oven { in: Slot; out: Slot; fuel: number; t: number }

/** Is this really a stack somebody could have? (For everything that is stored.) */
export function cleanStack(v: unknown): Slot {
  if (!Array.isArray(v) || typeof v[0] !== 'string') return null;
  const i = ITEMS.get(v[0]), n = Math.floor(Number(v[1])); if (!i || !(n > 0)) return null;
  return i.tool ? [i.id, 1, Math.max(0, Math.floor(Number(v[2]) || 0))] : [i.id, Math.min(n, i.max)];
}
