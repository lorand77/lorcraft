// Every block type. A world cell is one 16-bit number: block id (low 10 bits) + state (high 6 bits: which way
// stairs face, whether a door is open, ...). Ids follow the order of the list below: only ever ADD AT THE END
// once a real world is stored (milestone 3). Design files store names, not numbers, so they are always safe.

export type Kind = 'cube' | 'log' | 'slab' | 'stairs' | 'fence' | 'gate' | 'door' | 'pane' | 'torch' | 'ladder' | 'liquid' | 'plant' | 'cactus' | 'bed' | 'furnace' | 'rail' | 'grave' | 'moss' | 'bell' | 'lantern' | 'sign' | 'trapdoor' | 'table' | 'chair' | 'wall' | 'lily' | 'carpet' | 'chain' | 'pot' | 'chest' | 'web' | 'sarcophagus' | 'plate' | 'lever' | 'slit' | 'spikes' | 'bowl' | 'pedestal' | 'jar' | 'button' | 'fire' | 'camp' | 'keg' | 'column' | 'weed' | 'hive' | 'lamp';
/** How a face's picture may be turned at random, so big surfaces show no grid. */
export type Turn = 'all' | 'mirror' | 'none';
export type Group = 'Nature' | 'Stone' | 'Wood' | 'Building' | 'Ores and metals' | 'Colours';

export interface BlockDef {
  id: number; name: string; label: string; kind: Kind; group: Group;
  top: string; side: string; bottom: string;     // texture names
  turn: Turn;
  opaque: boolean;                               // a full block that hides what is behind it
  breakable: boolean;
  /** Other textures for some of its boxes, in the order of shapes.ts ('': the usual ones). */
  parts?: readonly string[];
}

export const AIR = 0;
export const ID_BITS = 10, ID_MASK = (1 << ID_BITS) - 1;
export const idOf = (cell: number): number => cell & ID_MASK;
export const stateOf = (cell: number): number => cell >> ID_BITS;
export const makeCell = (id: number, state = 0): number => id | (state << ID_BITS);

export const BLOCKS: BlockDef[] = [];
const byName = new Map<string, BlockDef>();

type Tex = string | [top: string, side: string, bottom: string];
function add(name: string, label: string, group: Group, kind: Kind, tex: Tex, opts: Partial<BlockDef> = {}): void {
  const [top, side, bottom] = typeof tex === 'string' ? [tex, tex, tex] : tex;
  const def: BlockDef = {
    id: BLOCKS.length, name, label, kind, group, top, side, bottom,
    turn: 'none', opaque: kind === 'cube' || kind === 'log', breakable: true, ...opts,
  };
  BLOCKS.push(def);
  byName.set(name, def);
}

add('air', 'Air', 'Nature', 'cube', '', { opaque: false });
add('grass', 'Grass', 'Nature', 'cube', ['grass_top', 'grass_side', 'dirt'], { turn: 'mirror' });
add('dirt', 'Dirt', 'Nature', 'cube', 'dirt', { turn: 'all' });
add('path', 'Path', 'Nature', 'cube', 'path', { turn: 'all' });
add('sand', 'Sand', 'Nature', 'cube', 'sand', { turn: 'all' });
add('gravel', 'Gravel', 'Nature', 'cube', 'gravel', { turn: 'all' });
add('clay', 'Clay', 'Nature', 'cube', 'clay', { turn: 'all' });
add('snow', 'Snow', 'Nature', 'cube', 'snow', { turn: 'all' });
add('ice', 'Ice', 'Nature', 'cube', 'ice', { turn: 'mirror' });
add('water', 'Water', 'Nature', 'liquid', 'water');
add('lava', 'Lava', 'Nature', 'liquid', 'lava');
add('deep_rock', 'Deep rock', 'Nature', 'cube', 'deep_rock', { turn: 'all', breakable: false });

add('stone', 'Stone', 'Stone', 'cube', 'stone', { turn: 'all' });
add('cobblestone', 'Cobblestone', 'Stone', 'cube', 'cobblestone', { turn: 'mirror' });
add('mossy_cobblestone', 'Mossy cobblestone', 'Stone', 'cube', 'mossy_cobblestone', { turn: 'mirror' });
add('stone_bricks', 'Stone bricks', 'Stone', 'cube', 'stone_bricks');
add('cracked_stone_bricks', 'Cracked stone bricks', 'Stone', 'cube', 'cracked_stone_bricks');
add('sandstone', 'Sandstone', 'Stone', 'cube', ['sandstone_top', 'sandstone', 'sandstone_top']);
add('sandstone_bricks', 'Sandstone bricks', 'Stone', 'cube', 'sandstone_bricks');
add('marble', 'Marble', 'Stone', 'cube', 'marble');                                      // never turned: its veins run on from block to block
add('obsidian', 'Obsidian', 'Stone', 'cube', 'obsidian', { turn: 'all' });

const WOODS: [string, string][] = [['oak', 'Oak'], ['birch', 'Birch'], ['spruce', 'Spruce']];
for (const [w, W] of WOODS) {
  add(`${w}_log`, `${W} log`, 'Wood', 'log', [`${w}_log_top`, `${w}_log`, `${w}_log_top`]);
  add(`${w}_planks`, `${W} planks`, 'Wood', 'cube', `${w}_planks`);
  add(`${w}_leaves`, `${W} leaves`, 'Wood', 'cube', `${w}_leaves`, { opaque: false, turn: 'all' });
  add(`${w}_fence`, `${W} fence`, 'Wood', 'fence', `${w}_planks`);
  add(`${w}_gate`, `${W} fence gate`, 'Wood', 'gate', `${w}_planks`);
  add(`${w}_door`, `${W} door`, 'Wood', 'door', [`${w}_door_upper`, `${w}_door_lower`, `${w}_door_lower`]);
}

add('bricks', 'Bricks', 'Building', 'cube', 'bricks');
add('roof_tiles', 'Roof tiles', 'Building', 'cube', 'roof_tiles');
add('thatch', 'Thatch', 'Building', 'cube', 'thatch', { turn: 'mirror' });
add('plaster', 'White plaster', 'Building', 'cube', 'plaster', { turn: 'all' });
add('plaster_ochre', 'Ochre plaster', 'Building', 'cube', 'plaster_ochre', { turn: 'all' });
add('glass', 'Glass', 'Building', 'cube', 'glass', { opaque: false });
add('glass_pane', 'Glass pane', 'Building', 'pane', 'glass');
add('iron_bars', 'Iron bars', 'Building', 'pane', 'iron_bars');
add('ladder', 'Ladder', 'Building', 'ladder', 'ladder');
add('torch', 'Torch', 'Building', 'torch', 'torch');
add('bookshelf', 'Bookshelf', 'Building', 'cube', ['oak_planks', 'bookshelf', 'oak_planks']);
add('crate', 'Crate', 'Building', 'cube', 'crate');

const ORES: [string, string][] = [['coal', 'Coal'], ['copper', 'Copper'], ['iron', 'Iron'], ['gold', 'Gold'], ['silver', 'Silver'],
  ['nickel', 'Nickel'], ['aluminium', 'Aluminium'], ['emerald', 'Emerald'], ['diamond', 'Diamond']];
for (const [o, O] of ORES) add(`${o}_ore`, `${O} ore`, 'Ores and metals', 'cube', `${o}_ore`, { turn: 'mirror' });
for (const [o, O] of ORES) add(`${o}_block`, `${O} block`, 'Ores and metals', 'cube', `${o}_block`);

for (const [c, L] of [['white', 'White'], ['black', 'Black'], ['red', 'Red'], ['orange', 'Orange'], ['yellow', 'Yellow'], ['green', 'Green'],
  ['blue', 'Blue'], ['purple', 'Purple'], ['brown', 'Brown']]) add(`${c}_cloth`, `${L} cloth`, 'Colours', 'cube', `${c}_cloth`, { turn: 'mirror' });

// Stairs and slabs of every building material.
for (const m of ['oak_planks', 'birch_planks', 'spruce_planks', 'cobblestone', 'stone_bricks', 'sandstone_bricks', 'marble', 'bricks',
  'roof_tiles', 'thatch']) {
  const base = byName.get(m)!, short = m.replace('_planks', ''), label = base.label.replace(' planks', '');
  add(`${short}_stairs`, `${label} stairs`, base.group, 'stairs', base.side);
  add(`${short}_slab`, `${label} slab`, base.group, 'slab', base.side);
}

// ---------- milestone 2: the wild world ----------
for (const [n, L] of [['tall_grass', 'Tall grass'], ['fern', 'Fern'], ['red_flower', 'Poppy'], ['yellow_flower', 'Buttercup'], ['blue_flower', 'Cornflower'],
  ['dry_bush', 'Dry bush']]) add(n, L, 'Nature', 'plant', n);
add('cactus', 'Cactus', 'Nature', 'cactus', ['cactus_top', 'cactus', 'cactus_top']);
add('granite', 'Granite', 'Stone', 'cube', 'granite', { turn: 'all' });
add('limestone', 'Limestone', 'Stone', 'cube', 'limestone', { turn: 'mirror' });
add('basalt', 'Basalt', 'Stone', 'cube', 'basalt', { turn: 'all' });
add('quartz', 'Quartz', 'Stone', 'cube', 'quartz', { turn: 'all' });
add('amethyst', 'Amethyst', 'Stone', 'cube', 'amethyst', { turn: 'all' });
add('amethyst_crystal', 'Amethyst crystal', 'Stone', 'plant', 'amethyst_crystal');
add('fossil', 'Fossil bone', 'Stone', 'log', ['fossil_end', 'fossil', 'fossil_end']);
add('meteorite', 'Meteorite', 'Stone', 'cube', 'meteorite', { turn: 'all' });
add('scorched_earth', 'Scorched earth', 'Nature', 'cube', 'scorched_earth', { turn: 'all' });

// ---------- milestone 3 ----------
add('bed', 'Bed', 'Building', 'bed', ['bed_head', 'bed_side', 'oak_planks']);

// ---------- milestone 4 ----------
add('workbench', 'Workbench', 'Building', 'cube', ['workbench_top', 'workbench_side', 'oak_planks']);
add('furnace', 'Furnace', 'Building', 'furnace', ['furnace_top', 'furnace', 'furnace_top'], { opaque: true });
add('rail', 'Rail', 'Building', 'rail', 'rail');
add('berry_bush', 'Berry bush', 'Nature', 'plant', 'berry_bush');
add('bare_bush', 'Bush without berries', 'Nature', 'plant', 'bare_bush');
add('grave', 'Grave', 'Stone', 'grave', 'grave');
add('glow_moss', 'Glow moss', 'Nature', 'moss', ['glow_moss', 'glow_moss_stalks', 'glow_moss'], { turn: 'all' });          // like goblin's gold, a real cave moss
add('glow_worms', 'Glow-worms', 'Nature', 'moss', ['glow_worms', 'glow_worm_threads', 'glow_worms'], { turn: 'all' });      // like in New Zealand's caves: only on ceilings

// ---------- for the villages (28 December) ----------
const DARK = 'lantern_metal', POST = 'spruce_planks';
add('bell', 'Bell', 'Building', 'bell', 'bell', { parts: ['', '', '', DARK, DARK, POST, POST, POST] });
add('lantern', 'Lantern', 'Building', 'lantern', 'lantern', { parts: ['', DARK, DARK, DARK, DARK] });
add('sign', 'Sign', 'Building', 'sign', 'sign_blank', { parts: ['', 'oak_planks'] });
for (const [w, W] of WOODS) {
  add(`${w}_trapdoor`, `${W} trapdoor`, 'Wood', 'trapdoor', `${w}_trapdoor`);
  add(`${w}_table`, `${W} table`, 'Wood', 'table', `${w}_planks`);
  add(`${w}_chair`, `${W} chair`, 'Wood', 'chair', `${w}_planks`);
}
add('cobblestone_wall', 'Cobblestone wall', 'Stone', 'wall', 'cobblestone');
add('stone_bricks_wall', 'Stone brick wall', 'Stone', 'wall', 'stone_bricks');

for (const [w, W] of WOODS) add(`${w}_sapling`, `${W} sapling`, 'Nature', 'plant', `${w}_sapling`);      // grows into a tree in survival (gen/trees.ts)

// ---------- more that grows wild, and a fourth wood (28 December) ----------
add('white_flower', 'Daisy', 'Nature', 'plant', 'white_flower');
add('pink_flower', 'Foxglove', 'Nature', 'plant', 'pink_flower');
add('purple_flower', 'Lavender', 'Nature', 'plant', 'purple_flower');
add('orange_flower', 'Marigold', 'Nature', 'plant', 'orange_flower');
add('brown_mushroom', 'Brown mushroom', 'Nature', 'plant', 'brown_mushroom');
add('red_mushroom', 'Fly agaric', 'Nature', 'plant', 'red_mushroom');
add('reeds', 'Reeds', 'Nature', 'plant', ['reeds_top', 'reeds', 'reeds']);        // up to three high, only beside water; grow again (server/survival.ts)
add('water_lily', 'Water lily', 'Nature', 'lily', 'water_lily', { turn: 'all' });  // lies on still water
add('ivy', 'Ivy', 'Nature', 'ladder', 'ivy');                                      // on walls and trunks; one can climb it
add('maple_log', 'Maple log', 'Wood', 'log', ['maple_log_top', 'maple_log', 'maple_log_top']);
add('maple_planks', 'Maple planks', 'Wood', 'cube', 'maple_planks');
add('maple_leaves', 'Maple leaves', 'Wood', 'cube', 'maple_leaves', { opaque: false, turn: 'all' });
add('maple_fence', 'Maple fence', 'Wood', 'fence', 'maple_planks');
add('maple_gate', 'Maple fence gate', 'Wood', 'gate', 'maple_planks');
add('maple_door', 'Maple door', 'Wood', 'door', ['maple_door_upper', 'maple_door_lower', 'maple_door_lower']);
add('maple_stairs', 'Maple stairs', 'Wood', 'stairs', 'maple_planks');
add('maple_slab', 'Maple slab', 'Wood', 'slab', 'maple_planks');
add('maple_trapdoor', 'Maple trapdoor', 'Wood', 'trapdoor', 'maple_trapdoor');
add('maple_table', 'Maple table', 'Wood', 'table', 'maple_planks');
add('maple_chair', 'Maple chair', 'Wood', 'chair', 'maple_planks');
add('maple_sapling', 'Maple sapling', 'Nature', 'plant', 'maple_sapling');
add('pink_cloth', 'Pink cloth', 'Colours', 'cube', 'pink_cloth', { turn: 'mirror' });
// ---------- 29 December: metals in blocks, farming ----------
add('steel_block', 'Steel block', 'Ores and metals', 'cube', 'steel_block');
add('nickel_steel_block', 'Nickel steel block', 'Ores and metals', 'cube', 'nickel_steel_block');
add('farmland', 'Dry farmland', 'Nature', 'cube', ['farmland', 'dirt', 'dirt']);       // made with a hoe; water near it makes it the next one (server/survival.ts)
add('wet_farmland', 'Farmland', 'Nature', 'cube', ['wet_farmland', 'dirt', 'dirt']);
/** What grows on farmland, in 8 steps (state `age`). Each looks like the last of its four pictures in lists and in the bag. */
export const CROPS = ['wheat_crop', 'carrot_crop', 'potato_crop'] as const, RIPE = 7;
for (const [n, L] of [['wheat_crop', 'Wheat, growing'], ['carrot_crop', 'Carrots, growing'], ['potato_crop', 'Potatoes, growing']]) add(n, L, 'Nature', 'plant', `${n}_3`);

// ---------- 29 December: for the owner's designs ----------
add('grey_cloth', 'Grey cloth', 'Colours', 'cube', 'grey_cloth', { turn: 'mirror' });
add('light_blue_cloth', 'Light blue cloth', 'Colours', 'cube', 'light_blue_cloth', { turn: 'mirror' });
/** Every colour there is of cloth, carpet and glass. */
export const COLOURS = ['white', 'grey', 'black', 'brown', 'red', 'orange', 'yellow', 'green', 'light_blue', 'blue', 'purple', 'pink'] as const;
const colour = (c: string): string => byName.get(`${c}_cloth`)!.label.replace(' cloth', '');
for (const c of COLOURS) add(`${c}_carpet`, `${colour(c)} carpet`, 'Colours', 'carpet', `${c}_cloth`);
for (const c of COLOURS) add(`${c}_glass`, `${colour(c)} glass`, 'Colours', 'cube', `${c}_glass`, { opaque: false });
for (const c of COLOURS) add(`${c}_glass_pane`, `${colour(c)} glass pane`, 'Colours', 'pane', `${c}_glass`);
for (const m of ['stone', 'plaster', 'plaster_ochre']) {
  const b = byName.get(m)!; add(`${m}_stairs`, `${b.label} stairs`, b.group, 'stairs', m); add(`${m}_slab`, `${b.label} slab`, b.group, 'slab', m);
}
add('chain', 'Chain', 'Building', 'chain', DARK);
add('barrel', 'Barrel', 'Building', 'log', ['barrel_top', 'barrel', 'barrel_top']);          // holds as much as a crate; stands or lies
add('hay_bale', 'Hay bale', 'Building', 'log', ['hay_top', 'hay', 'hay_top']);
add('flower_pot', 'Flower pot', 'Building', 'pot', ['flower_pot_top', 'flower_pot', 'flower_pot']);
/** What can stand in a flower pot (state `holds`). */
export const POTTED = ['none', 'red_flower', 'yellow_flower', 'blue_flower', 'white_flower', 'pink_flower', 'purple_flower', 'orange_flower', 'fern', 'dry_bush', 'brown_mushroom', 'red_mushroom',
  'oak_sapling', 'birch_sapling', 'spruce_sapling', 'maple_sapling'] as const;

// ---------- 29 December: for vaults, tombs and ruins ----------
for (const [m, M] of [['granite', 'Polished granite'], ['basalt', 'Polished basalt'], ['limestone', 'Polished limestone']]) {
  add(`polished_${m}`, M, 'Stone', 'cube', `polished_${m}`); add(`polished_${m}_stairs`, `${M} stairs`, 'Stone', 'stairs', `polished_${m}`); add(`polished_${m}_slab`, `${M} slab`, 'Stone', 'slab', `polished_${m}`);
}
for (const [m, M] of [['stone', 'Stone'], ['limestone', 'Limestone'], ['marble', 'Marble']]) add(`${m}_pillar`, `${M} pillar`, 'Stone', 'log', [`${m}_pillar_top`, `${m}_pillar`, `${m}_pillar_top`]);
add('mossy_stone_bricks', 'Mossy stone bricks', 'Stone', 'cube', 'mossy_stone_bricks');
add('mossy_stone_bricks_stairs', 'Mossy stone bricks stairs', 'Stone', 'stairs', 'mossy_stone_bricks'); add('mossy_stone_bricks_slab', 'Mossy stone bricks slab', 'Stone', 'slab', 'mossy_stone_bricks');
add('mossy_stone_bricks_wall', 'Mossy stone brick wall', 'Stone', 'wall', 'mossy_stone_bricks');
add('chest', 'Chest', 'Building', 'chest', ['chest_top', 'chest_front', 'chest_side'], { parts: ['', '', '', '', 'copper_block'] });      // holds as much as a crate; the last part is its lock
add('cobweb', 'Cobweb', 'Building', 'web', 'cobweb');                              // slows down whoever walks into it (sim/player.ts)
/** Pictures on tomb walls. */
export const PAINTED = ['sun', 'eye', 'bird', 'boat', 'border'] as const;
for (const p of PAINTED) add(`painted_wall_${p}`, `Painted wall, ${p}`, 'Building', 'cube', ['polished_limestone', `painted_wall_${p}`, 'polished_limestone']);
add('sarcophagus', 'Sarcophagus', 'Building', 'sarcophagus', ['sarcophagus_head', 'sarcophagus_side', 'polished_limestone']);      // two long, like a bed
add('sulphur_ore', 'Sulphur ore', 'Ores and metals', 'cube', 'sulphur_ore', { turn: 'mirror' });

// ---------- 30 December: traps and locks for the vault ruins ----------
add('pressure_plate', 'Pressure plate', 'Building', 'plate', 'polished_granite');  // works on doors and arrow slits near it (placement.ts), while somebody stands on it
add('lever', 'Lever', 'Building', 'lever', 'oak_planks', { parts: ['cobblestone'] });
add('arrow_slit', 'Arrow slit', 'Building', 'slit', 'stone_bricks', { opaque: true });      // holds arrows; its front is drawn by the mesher
add('crumbling_stone', 'Crumbling stone', 'Building', 'cube', 'crumbling_stone');           // breaks under whoever stands on it, and is whole again later
add('crumbling_planks', 'Rotten planks', 'Building', 'cube', 'crumbling_planks');
for (const m of ['copper', 'gold']) add(`${m}_vault_chest`, `Vault chest, ${m} lock`, 'Building', 'chest', ['vault_chest_top', `${m}_vault_chest_front`, 'vault_chest_side'], { parts: ['', '', '', '', `${m}_block`] });      // only opens with its key, and nobody can break it
add('spikes', 'Spikes', 'Building', 'spikes', 'steel_block', { parts: ['cobblestone'] });
add('fire_bowl', 'Fire bowl', 'Building', 'bowl', 'fire_bowl', { parts: ['', '', DARK, DARK, DARK] });
add('pedestal', 'Pedestal', 'Building', 'pedestal', 'polished_limestone');                  // shows one thing
add('clay_jar', 'Clay jar', 'Building', 'jar', ['clay_jar_top', 'clay_jar', 'clay_jar_top']);

// ---------- 31 December ----------
for (const [m, M] of [['stone', 'Stone'], ['marble', 'Marble'], ['sandstone_bricks', 'Sandstone brick'], ['bricks', 'Brick'], ['plaster', 'White plaster'], ['plaster_ochre', 'Ochre plaster'], ['polished_granite', 'Polished granite'],
  ['polished_basalt', 'Polished basalt'], ['polished_limestone', 'Polished limestone']]) add(`${m}_wall`, `${M} wall`, byName.get(m)!.group, 'wall', m);
add('iron_door', 'Iron door', 'Building', 'door', ['iron_door_upper', 'iron_door_lower', 'iron_door_lower']);      // these two open only by a button, a lever or a plate
add('iron_trapdoor', 'Iron trapdoor', 'Building', 'trapdoor', 'iron_trapdoor');
add('button', 'Button', 'Building', 'button', 'polished_limestone');               // a lever that lets go by itself (server/traps.ts)
/** Logs without their bark: an axe makes them (placement.ts). Their ends are those of the log, without its outermost ring. */
for (const w of ['oak', 'birch', 'spruce', 'maple']) add(`bare_${w}_log`, `Bare ${w} log`, 'Wood', 'log', [`${w}_log_top`, `bare_${w}_log`, `${w}_log_top`]);
/** In the designer one can take it away like any other, but in survival nobody can break it (`isFirm`): for a shell around the rooms of a vault ruin. */
add('vault_stone', 'Vault stone', 'Building', 'cube', 'vault_stone');
add('fire', 'Fire', 'Nature', 'fire', 'fire');                                     // drawn as crossing flames; how it spreads: sim/fire.ts
add('campfire', 'Campfire', 'Building', 'camp', ['oak_log', 'oak_log', 'oak_log'], { parts: ['', '', '', '', 'coal_block'] });      // the last part is its embers
add('powder_keg', 'Powder keg', 'Building', 'keg', ['barrel_top', 'powder_keg', 'barrel_top'], { parts: ['', 'white_cloth'] });      // and its fuse
/** Round columns: foot and head come by themselves (shapes.ts). The first seven parts are the shaft, with the grooves of the pillars; all others are plain stone. */
for (const [m, M] of [['stone', 'Stone'], ['limestone', 'Limestone'], ['marble', 'Marble'], ['sandstone', 'Sandstone']]) {
  const plain = m === 'limestone' ? 'polished_limestone' : m === 'sandstone' ? 'sandstone_top' : m;
  add(`${m}_column`, `${M} column`, 'Stone', 'column', [plain, m === 'sandstone' ? 'sandstone_top' : `${m}_pillar`, plain], { parts: [...Array<string>(7).fill(''), ...Array<string>(20).fill(plain)] });
}

// ---------- 1 January 2027: what grows in the sea, pumpkins, beehives ----------
/** They stand in water, and their place counts as a spring of it (`isWater`): nothing runs in or out around them. */
add('seagrass', 'Seagrass', 'Nature', 'weed', 'seagrass');
add('kelp', 'Kelp', 'Nature', 'weed', 'kelp');                                     // stands on itself, many high
add('pink_coral', 'Pink coral', 'Nature', 'weed', 'pink_coral'); add('orange_coral', 'Orange coral', 'Nature', 'weed', 'orange_coral');
add('pumpkin', 'Pumpkin', 'Nature', 'cube', ['pumpkin_top', 'pumpkin', 'pumpkin_top'], { turn: 'mirror' });
add('pumpkin_lamp', 'Pumpkin lamp', 'Building', 'lamp', ['pumpkin_top', 'pumpkin', 'pumpkin_top'], { opaque: true });      // its face is drawn by the mesher
add('beehive', 'Beehive', 'Nature', 'hive', 'beehive', { parts: ['', '', '', 'lantern_metal'] });      // the last part is the hole

/** Every kind of wood. */
export const WOOD_IDS = ['oak', 'birch', 'spruce', 'maple'] as const;

export const defOf = (cell: number): BlockDef => BLOCKS[cell & ID_MASK] ?? BLOCKS[0];
export function blockId(name: string): number {
  const d = byName.get(name);
  if (!d) throw new Error(`Unknown block: ${name}`);
  return d.id;
}
export const hasBlock = (name: string): boolean => byName.has(name);
/** Every log, and the same one without its bark. */
export const BARE_LOG = new Map(WOOD_IDS.map(w => [blockId(`${w}_log`), blockId(`bare_${w}_log`)])); const BARE = new Set(BARE_LOG.values());
export const isBare = (cell: number): boolean => BARE.has(cell & ID_MASK);
/** Doors and trapdoors that no hand opens, only a button, a lever or a plate near them. */
const IRON = new Set([blockId('iron_door'), blockId('iron_trapdoor')]);
export const byHand = (cell: number): boolean => !IRON.has(cell & ID_MASK);
const WATER_ID = blockId('water');
/** Water, also where something grows in it. */
export const isWater = (cell: number): boolean => (cell & ID_MASK) === WATER_ID || defOf(cell).kind === 'weed';
/** Something one swims in: water or lava. */
export const isLiquid = (cell: number): boolean => { const k = defOf(cell).kind; return k === 'liquid' || k === 'weed'; };
/** What is left where this is taken away: plants of the sea leave water. */
export const leaves = (cell: number): number => defOf(cell).kind === 'weed' ? WATER_ID : AIR;
const FIRST_CROP = blockId(CROPS[0]), FARMLAND = blockId('farmland'), WET_FARMLAND = blockId('wet_farmland');
const COPPER_LOCK = blockId('copper_vault_chest'), GOLD_LOCK = blockId('gold_vault_chest');
/** The key that opens this chest, or null: it has no lock. */
export const lockOf = (cell: number): 'copper_key' | 'gold_key' | null => { const i = cell & ID_MASK; return i === COPPER_LOCK ? 'copper_key' : i === GOLD_LOCK ? 'gold_key' : null; };
const FIRM = blockId('vault_stone');
/** In survival nobody can break this: vault stone, and chests with a lock. */
export const isFirm = (cell: number): boolean => (cell & ID_MASK) === FIRM || lockOf(cell) !== null;
/** Floors that break under your feet. */
const CRUMBLES = new Set(['crumbling_stone', 'crumbling_planks'].map(blockId));
export const crumbles = (cell: number): boolean => CRUMBLES.has(cell & ID_MASK);
export const isCrop = (cell: number): boolean => { const i = cell & ID_MASK; return i >= FIRST_CROP && i < FIRST_CROP + CROPS.length; };
export const isFarmland = (cell: number): boolean => { const i = cell & ID_MASK; return i === FARMLAND || i === WET_FARMLAND; };

// ---------- states: named properties packed into the 6 state bits ----------
export const FACINGS = ['north', 'east', 'south', 'west'] as const;     // 0 = -z, 1 = +x, 2 = +z, 3 = -x
export const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
/** What a sign shows. Using it shows the next one. */
export const SIGNS = ['blank', 'coin', 'bread', 'hammer', 'sword', 'bed', 'left', 'right'] as const;
const FACE: [string, readonly string[]] = ['facing', FACINGS];
export const PROPS: Record<Kind, [string, readonly string[]][]> = {
  cube: [], fence: [], pane: [], plant: [], cactus: [], grave: [], table: [], wall: [], lily: [],
  liquid: [['level', ['0', '1', '2', '3', '4', '5', '6', '7', 'fall']]],      // 0: a spring, which stays; 1-7: how far it ran (sim/flow.ts); fall: running down
  moss: [['on', ['floor', 'ceiling', ...FACINGS]]],   // the side it grows on
  log: [['axis', ['y', 'x', 'z']]],
  slab: [['part', ['bottom', 'top', 'double']]],
  stairs: [FACE, ['half', ['bottom', 'top']]],        // facing: the direction you climb
  gate: [FACE, ['open', ['no', 'yes']]],
  door: [FACE, ['part', ['lower', 'upper']], ['open', ['no', 'yes']], ['hinge', ['left', 'right']]],  // facing: where you walk through to
  bed: [FACE, ['part', ['foot', 'head']]],            // facing: from the foot to the head
  torch: [['wall', ['none', ...FACINGS]]],            // the side with the wall it hangs on
  ladder: [['wall', FACINGS]],
  sarcophagus: [FACE, ['part', ['foot', 'head']]],    // as a bed
  furnace: [FACE, ['lit', ['no', 'yes']]],            // facing: where its mouth points
  chest: [FACE, ['joins', ['no', 'left', 'right']]],  // facing: where its lock points; joins: on which side of it, seen from its front, the other half of a double chest is
  weed: [], lamp: [FACE], hive: [FACE, ['honey', ['no', 'yes']]],                // facing: where its face or its hole looks
  web: [], spikes: [], bowl: [], pedestal: [], jar: [],
  plate: [['pressed', ['no', 'yes']]],
  lever: [['wall', ['none', ...FACINGS]], ['on', ['no', 'yes']]],               // the side with the wall it is on
  button: [['wall', ['none', ...FACINGS]], ['on', ['no', 'yes']]],
  fire: [], camp: [['lit', ['no', 'yes']]], keg: [['lit', ['no', 'yes']]],
  slit: [FACE],                                       // facing: where it shoots
  bell: [FACE, ['hang', ['floor', 'ceiling']], ['swung', ['no', 'yes']]],      // swung changes with every ring, so everybody hears of it
  lantern: [['hang', ['floor', 'ceiling']]],
  sign: [FACE, ['stand', ['no', 'yes']], ['shows', SIGNS]],     // facing: where its picture looks
  trapdoor: [FACE, ['half', ['bottom', 'top']], ['open', ['no', 'yes']]],      // facing: the side with the hinge
  chair: [FACE],                                      // facing: where you look when you sit on it
  carpet: [],
  chain: [['axis', ['y', 'x', 'z']]], column: [['axis', ['y', 'x', 'z']]],
  pot: [['holds', POTTED]],
  rail: [['shape', ['ns', 'ew', 'ne', 'se', 'sw', 'nw']], ['climb', ['no', ...FACINGS]]],      // climb: the side it goes up to, only ns and ew
};
/** Leaves somebody put there: they stay when a tree beside them is cut (sim/falling.ts). */
const LEAF_PROPS: [string, readonly string[]][] = [['placed', ['no', 'yes']]];
const CROP_PROPS: [string, readonly string[]][] = [['age', ['0', '1', '2', '3', '4', '5', '6', '7']]];
const propsOf = (d: BlockDef): [string, readonly string[]][] => d.name.endsWith('_leaves') ? LEAF_PROPS : d.name.endsWith('_crop') ? CROP_PROPS : PROPS[d.kind];
const bitsFor = (n: number): number => Math.ceil(Math.log2(n));

/** Value (index) of one named property of a cell. */
export function prop(cell: number, name: string): number {
  let s = stateOf(cell);
  for (const [n, vals] of propsOf(defOf(cell))) {
    const b = bitsFor(vals.length), v = s & ((1 << b) - 1);
    if (n === name) return v;
    s >>= b;
  }
  return 0;
}
export function withProp(cell: number, name: string, value: number): number {
  let shift = ID_BITS;
  for (const [n, vals] of propsOf(defOf(cell))) {
    const b = bitsFor(vals.length);
    if (n === name) return (cell & ~(((1 << b) - 1) << shift)) | (value << shift);
    shift += b;
  }
  return cell;
}

/** "oak_stairs[facing=north,half=top]": how cells are written in design files. */
export function cellToText(cell: number): string {
  const d = defOf(cell), ps = !stateOf(cell) && (d.kind === 'liquid' || d.kind === 'cube') ? [] : propsOf(d);
  return ps.length ? `${d.name}[${ps.map(([n, v]) => `${n}=${v[prop(cell, n)] ?? v[0]}`).join(',')}]` : d.name;
}
export function textToCell(text: string): number {
  const m = /^([a-z0-9_]+)(?:\[(.*)\])?$/.exec(text);
  if (!m) throw new Error(`Bad block text: ${text}`);
  if (m[1].endsWith('_vault_door')) {                                       // for one day (30 December) there were vault doors: a chest stands where one was, with its lock to whoever comes
    if (text.includes('part=upper')) return AIR; const f = FACINGS.findIndex(q => text.includes(`facing=${q}`)); return withProp(makeCell(blockId(m[1].replace('door', 'chest'))), 'facing', (f < 0 ? 0 : f) + 2 & 3);
  }
  let cell = makeCell(blockId(m[1]));
  for (const part of m[2] ? m[2].split(',') : []) {
    const [n, v] = part.split('='), p = propsOf(defOf(cell)).find(q => q[0] === n), i = p ? p[1].indexOf(v) : -1;
    if (i < 0) throw new Error(`Bad block text: ${text}`);
    cell = withProp(cell, n, i);
  }
  return cell;
}

/** Is this number a real block in a possible state? (For everything that comes from outside.) */
export function validCell(cell: number): boolean {
  if (!Number.isInteger(cell) || cell < 0 || cell > 65535 || !BLOCKS[cell & ID_MASK]) return false;
  let s = stateOf(cell);
  for (const [, vals] of propsOf(defOf(cell))) { const b = bitsFor(vals.length); if ((s & ((1 << b) - 1)) >= vals.length) return false; s >>= b; }
  return s === 0;
}

/** Which side this rail goes up to (1 north, 2 east, 3 south, 4 west), 0: it is level. */
export function climbOf(cell: number): number { const up = prop(cell, 'climb'); return up && prop(cell, 'shape') === ((up - 1) & 1) ? up : 0; }

/** The cell after turning the world clockwise (seen from above) by q quarter turns. */
export function rotateCell(cell: number, q: number): number {
  q &= 3;
  const kind = defOf(cell).kind;
  if (kind === 'log' || kind === 'chain' || kind === 'column') { const a = prop(cell, 'axis'); return q & 1 && a > 0 ? withProp(cell, 'axis', 3 - a) : cell; }
  if (kind === 'torch' || kind === 'lever' || kind === 'button') { const w = prop(cell, 'wall'); return w > 0 ? withProp(cell, 'wall', ((w - 1 + q) & 3) + 1) : cell; }
  if (kind === 'moss') { const o = prop(cell, 'on'); return o > 1 ? withProp(cell, 'on', 2 + ((o - 2 + q) & 3)) : cell; }
  if (kind === 'ladder') return withProp(cell, 'wall', (prop(cell, 'wall') + q) & 3);
  if (kind === 'stairs' || kind === 'gate' || kind === 'door' || kind === 'bed' || kind === 'sarcophagus' || kind === 'chest' || kind === 'furnace' || kind === 'slit' || kind === 'bell' || kind === 'sign' || kind === 'trapdoor' || kind === 'chair') return withProp(cell, 'facing', (prop(cell, 'facing') + q) & 3);
  if (kind === 'rail') { const s = prop(cell, 'shape'), up = prop(cell, 'climb'); return withProp(withProp(cell, 'shape', s < 2 ? s ^ (q & 1) : 2 + ((s - 2 + q) & 3)), 'climb', up ? ((up - 1 + q) & 3) + 1 : 0); }
  return cell;
}

/** Full blocks that hide the faces behind them and darken corners (1), for every possible cell. */
export const OPAQUE = new Uint8Array(65536);
for (let c = 0; c < 65536; c++) {
  const d = BLOCKS[c & ID_MASK];
  if (d) OPAQUE[c] = d.opaque || (d.kind === 'slab' && prop(c, 'part') === 2) ? 1 : 0;
}
