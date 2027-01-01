// Everything you can carry: every block, and tools, metals, food... Used by the server (which decides) and the browser.
// Items are stored by name, so this list may change freely; only renaming needs care once the real world exists.
import { BLOCKS, blockId, defOf, idOf, isCrop, isFarmland, isFirm, POTTED, prop, RIPE, WOOD_IDS } from '../world/blocks.ts';

/** Name, how many, and for tools and armour how worn they are, and what a smith made better (two levels in one number, see `packed`). */
export type Stack = [id: string, n: number, wear?: number, better?: number];
export type Slot = Stack | null;
export type ToolKind = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'bow' | 'shield' | 'spear' | 'crossbow' | 'shears' | 'lighter';
export interface Item {
  id: string; label: string; max: number;
  /** Its picture. Blocks have none: they are drawn as a block. */
  tex?: string;
  /** What it puts down. Seeds have this and a picture. */
  block?: number;
  tool?: { kind: ToolKind; tier: number; speed: number; uses: number; damage: number };
  /** Worn on: 0 head, 1 body, 2 legs, 3 feet. stops: the part of a blow it takes away, 0 to 1. */
  armour?: { on: number; of: string; stops: number; uses: number };
  /** How filling it is, of 20. */
  food?: number;
}
export const LOADED = 'loaded_crossbow';
const ITEMS = new Map<string, Item>();
const NOT_CARRIED = new Set(['air', 'water', 'lava', 'deep_rock', 'bare_bush', 'grave', 'farmland', 'wet_farmland', 'wheat_crop', 'carrot_crop', 'potato_crop', 'fire']);
for (const b of BLOCKS) if (!NOT_CARRIED.has(b.name)) ITEMS.set(b.name, { id: b.name, label: b.label, max: b.kind === 'bed' ? 1 : 64, block: b.id });
const add = (id: string, label: string, more: Partial<Item> = {}): void => { ITEMS.set(id, { id, label, max: 64, tex: `item_${id}`, ...more }); };

add('stick', 'Stick'); add('coal', 'Coal'); add('emerald', 'Emerald'); add('diamond', 'Diamond'); add('leather', 'Leather'); add('feather', 'Feather'); add('sulphur', 'Sulphur');
export const METALS = ['copper', 'iron', 'gold', 'silver', 'nickel', 'steel', 'nickel_steel'];
for (const m of METALS) add(`${m}_ingot`, `${m[0].toUpperCase()}${m.slice(1).replace('_', ' ')} ingot`);
/** Nobody can make coins: they only come from selling to traders (sim/trade.ts). */
add('coin', 'Coin', { max: 100 });
add('telescope', 'Telescope', { max: 1 });
/** Nobody can make keys: they only lie in ruins. One opens one vault chest once, for whoever turns it. */
add('copper_key', 'Copper key', { max: 16 }); add('gold_key', 'Gold key', { max: 16 });
add('bucket', 'Bucket', { max: 16 }); add('water_bucket', 'Bucket of water', { max: 1 }); add('lava_bucket', 'Bucket of lava', { max: 1 });
add('flint', 'Flint'); add('flint_and_steel', 'Flint and steel', { max: 1, tool: { kind: 'lighter', tier: 0, speed: 1, uses: 64, damage: 1 } });
add('minecart', 'Minecart', { max: 1 }); add('boat', 'Boat', { max: 1 }); add('saddle', 'Saddle', { max: 1 }); add('rope', 'Rope'); add('fur', 'Fur'); add('tusk', 'Boar tusk'); add('arrow', 'Arrow'); add('silk', 'Spider silk'); add('shark_tooth', 'Shark tooth');
add('bow', 'Bow', { max: 1, tool: { kind: 'bow', tier: 0, speed: 1, uses: 220, damage: 1 } });
/** Loading one makes it the other, with the arrow in it; the shot turns it back. So a loaded one stays loaded, whatever happens to it. */
for (const [id, label] of [['crossbow', 'Crossbow'], [LOADED, 'Loaded crossbow']]) add(id, label, { max: 1, tool: { kind: 'crossbow', tier: 0, speed: 1, uses: 300, damage: 1 } });
add('shears', 'Shears', { max: 1, tool: { kind: 'shears', tier: 0, speed: 8, uses: 240, damage: 1 } });
add('apple', 'Apple', { food: 4 }); add('berries', 'Berries', { food: 2 }); add('cooked_mushroom', 'Fried mushrooms', { food: 4 });
// farming: seeds, carrots and potatoes are planted on farmland
add('wheat_seeds', 'Wheat seeds', { block: blockId('wheat_crop') }); add('wheat', 'Wheat'); add('bread', 'Bread', { food: 5 });
add('honey', 'Honey', { food: 4 }); add('pumpkin_pie', 'Pumpkin pie', { food: 9 });
add('carrot', 'Carrot', { food: 3, block: blockId('carrot_crop') }); add('potato', 'Potato', { food: 1, block: blockId('potato_crop') }); add('baked_potato', 'Baked potato', { food: 5 });
for (const [m, L, raw, cooked] of [['beef', 'Beef', 3, 9], ['mutton', 'Mutton', 2, 7], ['chicken', 'Chicken', 2, 6], ['pork', 'Boar meat', 3, 9], ['fish', 'Fish', 2, 6]] as const) { add(m, `Raw ${L.toLowerCase()}`, { food: raw }); add(`cooked_${m}`, L, { food: cooked }); }

/** Wood, stone, copper, iron, steel, then diamond (needs no furnace) and nickel steel, about equal; at the top nickel steel with diamond tips.
 *  from: what they are made of, and mended with. */
export const TIERS: { id: string; label: string; from: string; tier: number; speed: number; uses: number; damage: number }[] = [
  { id: 'wooden', label: 'Wooden', from: '#planks', tier: 0, speed: 2, uses: 60, damage: 4 },
  { id: 'stone', label: 'Stone', from: 'cobblestone', tier: 1, speed: 4, uses: 130, damage: 5 },
  { id: 'copper', label: 'Copper', from: 'copper_ingot', tier: 2, speed: 5, uses: 190, damage: 6 },
  { id: 'iron', label: 'Iron', from: 'iron_ingot', tier: 3, speed: 6.5, uses: 280, damage: 7 },
  { id: 'steel', label: 'Steel', from: 'steel_ingot', tier: 4, speed: 8, uses: 520, damage: 8 },
  { id: 'nickel_steel', label: 'Nickel steel', from: 'nickel_steel_ingot', tier: 5, speed: 9.5, uses: 950, damage: 9 },
  { id: 'diamond', label: 'Diamond', from: 'diamond', tier: 5, speed: 9, uses: 800, damage: 9 },
  { id: 'tipped', label: 'Diamond-tipped', from: 'diamond', tier: 6, speed: 11, uses: 1700, damage: 10 }];
export const TOOLS: ToolKind[] = ['pickaxe', 'axe', 'shovel', 'sword', 'hoe', 'spear'];
for (const t of TIERS) for (const k of TOOLS) add(`${t.id}_${k}`, `${t.label} ${k}`, { max: 1, tool: { kind: k, tier: t.tier, speed: t.speed, uses: t.uses, damage: k === 'sword' ? t.damage : k === 'axe' || k === 'spear' ? t.damage - 1 : k === 'hoe' ? 1 : 2 } });

/** Shields: held in the hand, hold to block (sim/armour.ts). uses: how much hurt they stop until they break. */
export const SHIELDS: { id: string; label: string; from: string; uses: number }[] = [
  { id: 'wooden_shield', label: 'Wooden shield', from: '#planks', uses: 90 }, { id: 'iron_shield', label: 'Iron shield', from: 'iron_ingot', uses: 300 }, { id: 'steel_shield', label: 'Steel shield', from: 'steel_ingot', uses: 650 },
  { id: 'roman_shield', label: 'Roman shield', from: 'iron_ingot', uses: 300 }];                                          // tall and curved, as strong as the iron one: a matter of taste
for (const s of SHIELDS) add(s.id, s.label, { max: 1, tool: { kind: 'shield', tier: 0, speed: 1, uses: s.uses, damage: 1 } });

/** Armour. stops: all four pieces together; uses: how many blows a piece takes. */
export const SUITS: { id: string; label: string; from: string; stops: number; uses: number }[] = [
  { id: 'leather', label: 'Leather', from: 'leather', stops: .15, uses: 80 },
  { id: 'copper', label: 'Copper', from: 'copper_ingot', stops: .24, uses: 120 },
  { id: 'iron', label: 'Iron', from: 'iron_ingot', stops: .34, uses: 180 },
  { id: 'steel', label: 'Steel', from: 'steel_ingot', stops: .43, uses: 320 },
  { id: 'nickel_steel', label: 'Nickel steel', from: 'nickel_steel_ingot', stops: .52, uses: 560 },
  { id: 'diamond', label: 'Diamond', from: 'diamond', stops: .58, uses: 750 }];
/** The pieces from top to bottom, and their share of what the whole suit stops. */
export const PIECES: { id: string; label: string; share: number }[] = [{ id: 'helmet', label: 'helmet', share: .2 }, { id: 'body_armour', label: 'body armour', share: .4 }, { id: 'leg_armour', label: 'leg armour', share: .25 }, { id: 'boots', label: 'boots', share: .15 }];
for (const s of SUITS) PIECES.forEach((p, on) => add(`${s.id}_${p.id}`, `${s.label} ${p.label}`, { max: 1, armour: { on, of: s.id, stops: s.stops * p.share, uses: s.uses } }));

export const itemOf = (id: string): Item | undefined => ITEMS.get(id);
export const allItems = (): Item[] => [...ITEMS.values()];
/** A name in the middle of a sentence. */
export const inText = (label: string): string => label === label.toUpperCase() ? label : label.toLowerCase();
export const labelOf = (s: Stack): string => ITEMS.get(s[0])?.label ?? s[0];

// ---------- what a smith makes better, for coins (smithing.ts) ----------
/** The highest level. */
export const BEST = 3;
/** One level of an edge: so much more hurt, or so much faster digging; one level of lasting longer: so many more uses. */
export const EDGE_HURT = 1, EDGE_SPEED = .2, LASTS = .3;
/** What a smith can do, each to these tools. Two bits of one number hold the level of each, in this order: only add at the end. */
export type Better = 'edge' | 'last' | 'shot' | 'quick' | 'push' | 'loot' | 'hunt';
const FOR: Record<Better, ToolKind[] | null> = { edge: ['sword', 'spear', 'pickaxe', 'axe', 'shovel'], last: null, shot: ['bow', 'crossbow'], quick: ['bow', 'crossbow'], push: ['sword', 'spear', 'bow'], loot: ['sword'], hunt: ['sword', 'spear', 'axe'] };
export const BETTER = Object.keys(FOR) as Better[];
/** One thing can have only so many of them: one has to choose (the owner). */
export const KINDS_AT_ONCE = 2;
export const levelOf = (s: Slot, what: Better): number => (s?.[3] ?? 0) >> 2 * BETTER.indexOf(what) & 3;
export const withLevel = (better: number, what: Better, n: number): number => { const k = 2 * BETTER.indexOf(what); return better & ~(3 << k) | n << k; };
/** Is this something the smith can do to such a thing at all? */
export const suits = (id: string, what: Better): boolean => { const i = ITEMS.get(id), l = FOR[what]; return !!i && (l ? !!i.tool && l.includes(i.tool.kind) : !!(i.tool ?? i.armour)?.uses); };
/** What was done to it. */
export const doneTo = (s: Slot): Better[] => s?.[3] ? BETTER.filter(w => levelOf(s, w)) : [];
export const edgeOf = (s: Slot): number => levelOf(s, 'edge');
export const lastOf = (s: Slot): number => levelOf(s, 'last');
export const packed = (edge: number, last: number): number => edge | last << 2;
/** The best of what was done to two of a kind: the higher level of each, but never more than two; then the highest stay, and among equals those of the first. */
export function bestOf(a: Slot, b: Slot): number {
  const top = (w: Better): number => Math.max(levelOf(a, w), levelOf(b, w)), l = BETTER.filter(w => top(w)).sort((v, w) => top(w) - top(v) || levelOf(a, w) - levelOf(a, v));
  return l.slice(0, KINDS_AT_ONCE).reduce((n, w) => withLevel(n, w, top(w)), 0);
}
/** A worn thing with these improvements. Written as short as it can be, so that equal things look equal. */
export const wornStack = (id: string, wear: number, better = 0): Stack => better ? [id, 1, wear, better] : wear ? [id, 1, wear] : [id, 1];
const stabs = (id: string): boolean => ['sword', 'spear'].includes(ITEMS.get(id)?.tool?.kind ?? '');
/** What each is called. */
export const betterName = (id: string, what: Better): string => ({ edge: stabs(id) ? 'Sharper' : 'Faster', last: 'Lasts longer', shot: 'Stronger shot', quick: ITEMS.get(id)?.tool?.kind === 'bow' ? 'Quicker to draw' : 'Quicker to load', push: 'Harder push', loot: 'Good loot', hunt: 'Fighter\'s edge' })[what];
/** Its name with everything a smith did to it. */
export const nameOf = (s: Stack): string => labelOf(s) + doneTo(s).map(w => `, ${betterName(s[0], w).toLowerCase()} ${'I'.repeat(levelOf(s, w))}`).join('');

// ---------- digging ----------
/** How hard (seconds of work), the tool that helps, and the tool level without which nothing comes out (-1: by hand is fine). */
interface Hard { hard: number; tool: ToolKind | null; need: number }
const HARD: Hard[] = BLOCKS.map(b => {
  const n = b.name, h = (hard: number, tool: ToolKind | null = null, need = -1): Hard => ({ hard, tool, need });
  if (n.endsWith('_vault_chest') || n === 'vault_stone') return h(25, 'pickaxe', 5);               // building freely only: in survival nobody can break it (server/survival.ts)
  if (n === 'crumbling_planks') return h(0.5, 'axe'); if (n === 'crumbling_stone') return h(0.5, 'pickaxe', 0);
  if (b.kind === 'plate' || b.kind === 'lever' || b.kind === 'button') return h(0.4, 'pickaxe'); if (b.kind === 'spikes' || b.kind === 'bowl') return h(2, 'pickaxe', 0);
  if (b.kind === 'jar' || b.kind === 'fire') return h(0); if (b.kind === 'camp') return h(1.4, 'axe'); if (b.kind === 'keg') return h(0.5, 'axe');
  if (b.kind === 'plant' || b.kind === 'weed' || b.kind === 'torch' || b.kind === 'moss' || b.kind === 'lily' || b.kind === 'pot') return h(0);
  if (/^(dirt|sand|gravel|clay|snow|grass|path|scorched_earth|farmland|wet_farmland)$/.test(n)) return h(0.5, 'shovel');
  if (n.endsWith('_leaves') || n === 'thatch' || n === 'ivy') return h(0.25, 'axe');
  if (n.endsWith('glass') || n.endsWith('glass_pane')) return h(0.3);
  if (b.kind === 'carpet') return h(0.15);
  if (b.kind === 'web') return h(2, 'sword');
  if (b.kind === 'chain') return h(2, 'pickaxe', 0);
  if (n === 'hay_bale') return h(0.5, 'hoe');
  if (n.endsWith('_cloth') || n === 'bed') return h(0.6);
  if (n === 'cactus' || n === 'ladder' || n === 'grave') return h(0.4);
  if (n === 'lantern' || n === 'beehive') return h(0.5); if (n === 'pumpkin' || n === 'pumpkin_lamp') return h(1, 'axe');
  if (n === 'bell') return h(2, 'pickaxe', 0);
  if (n === 'rail') return h(0.4, 'pickaxe');
  if (n === 'ice') return h(0.5, 'pickaxe');
  if (b.group === 'Wood' || n === 'sign' || n === 'crate' || n === 'barrel' || n === 'chest' || n === 'bookshelf' || n === 'workbench') return h(1.4, 'axe');
  if (n === 'obsidian') return h(25, 'pickaxe', 3);
  if (/^(gold|emerald|diamond|aluminium)_ore$/.test(n)) return h(2.6, 'pickaxe', 3);
  if (/^(iron|copper|silver|nickel|sulphur)_ore$/.test(n)) return h(2.4, 'pickaxe', 1);
  if (/_block$/.test(n)) return h(3.5, 'pickaxe', n === 'coal_block' ? 0 : 1);
  if (n === 'iron_bars' || n === 'iron_door' || n === 'iron_trapdoor') return h(3, 'pickaxe', 0);
  if (n === 'meteorite' || /basalt/.test(n)) return h(2.4, 'pickaxe', 0);
  if (n.startsWith('plaster')) return h(0.8, 'pickaxe');
  return h(1.5, 'pickaxe', 0);                                              // stone and everything made of it
});
/** How well something stands an explosion: stone 6, wood 2, earth .5; water swallows it, and some things nothing breaks. */
export function tough(cell: number): number {
  const d = defOf(cell), h = HARD[idOf(cell)]; if (!d.breakable || isFirm(cell) || d.kind === 'grave' || d.name === 'obsidian') return Infinity;
  return d.kind === 'liquid' ? 100 : h.tool === 'pickaxe' ? 6 : h.hard >= 1 ? 2 : Math.min(h.hard, .5);
}
/** What shears cut fast. */
const CUT: boolean[] = BLOCKS.map(b => b.name.endsWith('_leaves') || b.name.endsWith('_cloth') || b.name === 'ivy' || b.kind === 'web' || b.kind === 'carpet');
const helps = (cell: number, k: ToolKind): boolean => k === HARD[idOf(cell)].tool || (k === 'shears' && CUT[idOf(cell)]);
/** Does digging this with that give anything? */
export function gives(cell: number, held: Slot): boolean { const h = HARD[idOf(cell)], t = held && ITEMS.get(held[0])?.tool; return h.need < 0 || (!!t && t.kind === h.tool && t.tier >= h.need); }
/** Seconds of digging. */
export function digTime(cell: number, held: Slot): number {
  const h = HARD[idOf(cell)], t = held && ITEMS.get(held[0])?.tool, right = !!t && helps(cell, t.kind);
  const speed = right ? t.speed * (1 + EDGE_SPEED * edgeOf(held)) : 1;
  return h.hard * (gives(cell, held) ? 1.5 : 5) / speed;
}
/** How often tall grass hides a seed. */
const SEEDS = .125;
/** How often gravel hides a flint. */
const FLINT = .1;
/** What comes out of a broken block. chance: a random number from 0 to 1. */
export function dropsOf(cell: number, held: Slot, chance: () => number): Stack[] {
  const d = defOf(cell), n = d.name;
  if (!gives(cell, held)) return [];
  if (d.kind === 'door' && prop(cell, 'part')) return [];                    // the lower half gives the door
  if ((d.kind === 'bed' || d.kind === 'sarcophagus') && prop(cell, 'part')) return [];
  if (n.endsWith('_leaves') && held && ITEMS.get(held[0])?.tool?.kind === 'shears') return [[n, 1]];
  if (n.endsWith('_leaves')) { const q = chance(); return q < (n === 'oak_leaves' ? 0.07 : 0) ? [['apple', 1]] : q < 0.15 ? [['stick', 1]] : q < 0.23 ? [[n.replace('leaves', 'sapling'), 1]] : q < 0.4 ? [[n, 1]] : []; }
  if (d.kind === 'jar' && held && ITEMS.get(held[0])?.tool) return [];       // smashed; an empty hand picks it up whole
  if (n === 'stone') return [['cobblestone', 1]];
  if (n === 'grass' || isFarmland(cell)) return [['dirt', 1]];
  if (n === 'tall_grass') return chance() < SEEDS ? [[n, 1], ['wheat_seeds', 1]] : [[n, 1]];
  if (isCrop(cell)) {                                                       // too early: only what was planted
    const ripe = prop(cell, 'age') === RIPE, many = (a: number, b: number): number => a + Math.floor(chance() * (b - a + 1));
    if (n === 'wheat_crop') return ripe ? [['wheat', 1], ['wheat_seeds', many(1, 3)]] : [['wheat_seeds', 1]];
    return [[n.slice(0, -5), ripe ? many(2, 5) : 1]];
  }
  if (n === 'gravel' && chance() < FLINT) return [['flint', 1]];
  if (n === 'coal_ore') return [['coal', 1 + Math.floor(chance() * 2)]];
  if (n === 'emerald_ore' || n === 'diamond_ore' || n === 'sulphur_ore') return [[n.slice(0, -4), 1]];
  if (d.kind === 'pot') { const i = prop(cell, 'holds'); return i ? [[n, 1], [POTTED[i], 1]] : [[n, 1]]; }
  if (n === 'berry_bush') return [['berries', 2], [n, 1]];
  if (n === 'bare_bush') return [['berry_bush', 1]];
  if (d.kind === 'slab' && prop(cell, 'part') === 2) return [[n, 2]];
  return ITEMS.has(n) ? [[n, 1]] : [];
}
/** How often a tool or a piece of armour can be used. 0: it doesn't wear. */
export const usesOf = (id: string): number => { const i = ITEMS.get(id); return i?.tool?.uses ?? i?.armour?.uses ?? 0; };
/** The same for this very one, which a smith may have made to last longer. */
export const lasts = (s: Stack): number => Math.round(usesOf(s[0]) * (1 + LASTS * lastOf(s)));
/** The hurt a hit with this does, of 20. */
export const damageOf = (held: Slot): number => ((held && ITEMS.get(held[0])?.tool?.damage) || 1) + (held && stabs(held[0]) ? EDGE_HURT * edgeOf(held) : 0);

// ---------- the furnace: things to melt on top, fuel below, the result comes out at the side ----------
export const SMELT: Record<string, string> = {
  copper_ore: 'copper_ingot', iron_ore: 'iron_ingot', gold_ore: 'gold_ingot', silver_ore: 'silver_ingot', nickel_ore: 'nickel_ingot',
  sand: 'glass', cobblestone: 'stone', clay: 'bricks', stone_bricks: 'cracked_stone_bricks', limestone: 'marble',
  beef: 'cooked_beef', mutton: 'cooked_mutton', chicken: 'cooked_chicken', pork: 'cooked_pork', fish: 'cooked_fish', brown_mushroom: 'cooked_mushroom', potato: 'baked_potato',
};
/** How many things one piece of fuel melts or cooks. */
export const FUEL: Record<string, number> = { coal: 8, coal_block: 80, stick: 1, boat: 6 };
for (const w of WOOD_IDS) { FUEL[`${w}_log`] = FUEL[`bare_${w}_log`] = 4; FUEL[`${w}_planks`] = 2; }
export const SMELT_SECONDS = 4;
/** Two things melted together. */
export const ALLOYS: { of: [string, string]; out: string }[] = [
  { of: ['iron_ingot', 'coal'], out: 'steel_ingot' }, { of: ['steel_ingot', 'nickel_ingot'], out: 'nickel_steel_ingot' }];
/** The places in a furnace: what melts, what melts with it, the fuel, what is ready. */
export const MELT = 0, MIX = 1, FIRE = 2, READY = 3, OVEN_SIZE = 4;
/** A furnace. `fuel`: how many things the piece in the fire is still good for. `t`: when the next one is ready (server time, 0 = the fire is out). */
export interface Oven { s: Slot[]; fuel: number; t: number; /** What it is making. */ makes?: string; /** Experience for whoever takes out what is ready. */ xp?: number }
/** May this go there? Nothing can be put where the result comes out. */
export const ovenTakes = (place: number, id: string): boolean => place === FIRE ? FUEL[id] > 0 : place !== READY && (!!SMELT[id] || ALLOYS.some(a => a.of.includes(id)));
/** What comes out of the two upper places, and what one piece of it uses up. */
export function melts(s: readonly Slot[]): { out: string; from: number[] } | null {
  const a = s[MELT]?.[0], b = s[MIX]?.[0], both = ALLOYS.find(q => (q.of[0] === a && q.of[1] === b) || (q.of[0] === b && q.of[1] === a));
  return both ? { out: both.out, from: [MELT, MIX] } : a && SMELT[a] ? { out: SMELT[a], from: [MELT] } : b && SMELT[b] ? { out: SMELT[b], from: [MIX] } : null;
}
/** Is there room for one more of these where the result comes out? */
export const hasRoom = (s: readonly Slot[], out: string): boolean => !s[READY] || (s[READY][0] === out && s[READY][1] < ITEMS.get(out)!.max);

/** Is this really a stack somebody could have? (For everything that is stored.) */
export function cleanStack(v: unknown): Slot {
  if (!Array.isArray(v) || typeof v[0] !== 'string') return null;
  const i = ITEMS.get(v[0]), n = Math.floor(Number(v[1])); if (!i || !(n > 0)) return null;
  if (!i.tool && !i.armour) return [i.id, Math.min(n, i.max)];
  const wear = Math.max(0, Math.floor(Number(v[2]) || 0)), b = Number(v[3]), better = Number.isInteger(b) && b > 0 && b < 4 ** BETTER.length ? bestOf([i.id, 1, 0, BETTER.reduce((n, w) => suits(i.id, w) ? n : withLevel(n, w, 0), b)], null) : 0; return better ? [i.id, 1, wear, better] : [i.id, 1, wear];
}
