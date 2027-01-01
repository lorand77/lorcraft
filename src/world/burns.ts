// What burns: how easily each block catches fire from flames near it, and how fast it is gone. As in Minecraft crates, chests, barrels,
// beds, signs, doors and trapdoors don't burn, so nobody loses what is in them.
import { BLOCKS, blockId, ID_MASK } from './blocks.ts';

export const FLAME = blockId('fire'), KEG = blockId('powder_keg'), CAMP = blockId('campfire');
/** [catches, burns away] of each block; both 0: never. */
const BURNS: readonly (readonly [number, number])[] = BLOCKS.map(b => {
  const n = b.name;
  if (b.kind === 'log' && b.group === 'Wood') return [5, 5];
  if (n.endsWith('_leaves') || n.endsWith('_cloth')) return [30, 60];
  if (b.kind === 'carpet' || n === 'hay_bale' || n.startsWith('thatch')) return [60, 20];
  if (n === 'bookshelf') return [30, 20]; if (n === 'coal_block') return [5, 5]; if (n === 'ivy' || n === 'powder_keg') return [15, 100];
  if (n === 'tall_grass' || n === 'fern' || n === 'dry_bush' || n === 'berry_bush' || n === 'bare_bush' || n.endsWith('_flower')) return [60, 100];
  if (n === 'beehive' || n === 'crumbling_planks' || (b.group === 'Wood' && b.kind !== 'door' && b.kind !== 'trapdoor')) return [5, 20];
  return [0, 0];
});
export const catches = (cell: number): number => BURNS[cell & ID_MASK]?.[0] ?? 0;
export const burnsAway = (cell: number): number => BURNS[cell & ID_MASK]?.[1] ?? 0;
export const fuelOf = (cell: number): boolean => catches(cell) > 0;
