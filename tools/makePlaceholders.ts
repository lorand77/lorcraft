// Simple stand-in designs, so nothing has to wait for the real ones. Run: npm run placeholders
// Never overwrites a file that is already there.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { textToCell } from '../src/world/blocks.ts';
import { copyDesign, designToFile, fitsSite } from '../src/world/design.ts';
import { World } from '../src/world/world.ts';

function house(): World {
  const w = new World(32, 0, 64), put = (x: number, y: number, z: number, t: string): void => { w.set(x, y, z, textToCell(t)); };
  for (let x = 1; x < 8; x++) for (let z = 1; z < 8; z++) {
    const edge = x === 1 || x === 7 || z === 1 || z === 7, corner = (x === 1 || x === 7) && (z === 1 || z === 7);
    put(x, 0, z, edge ? 'cobblestone' : 'oak_planks');
    if (edge) for (let y = 1; y < 4; y++) put(x, y, z, corner ? 'spruce_log' : y === 1 ? 'cobblestone' : 'plaster');
    if (edge && !corner) put(x, 4, z, z === 1 || z === 7 ? 'spruce_log[axis=x]' : 'spruce_log[axis=z]');
    if (corner) put(x, 4, z, 'spruce_log');
  }
  for (const [x, z] of [[2, 7], [6, 7], [3, 1], [5, 1], [1, 3], [1, 5], [7, 3], [7, 5]]) put(x, 2, z, 'glass_pane');
  put(4, 1, 7, 'oak_door[facing=north,part=lower]'); put(4, 2, 7, 'oak_door[facing=north,part=upper]');
  for (let k = 0; k < 4; k++) for (let x = 0; x < 9; x++) {                    // the roof, one step per level
    put(x, 4 + k, k, 'roof_tiles_stairs[facing=south]'); put(x, 4 + k, 8 - k, 'roof_tiles_stairs[facing=north]');
    if (x === 1 || x === 7) for (let z = k + 1; z < 8 - k; z++) if (k) put(x, 4 + k, z, 'plaster');
  }
  for (let x = 0; x < 9; x++) put(x, 8, 4, 'roof_tiles_slab');
  for (const x of [1, 7]) { put(x, 6, 4, 'glass_pane'); put(x, 7, 4, 'spruce_log'); }
  for (let y = 1; y < 10; y++) put(6, y, 2, 'bricks');                         // chimney
  put(2, 1, 2, 'bookshelf'); put(2, 2, 2, 'bookshelf'); put(6, 1, 5, 'crate'); put(2, 1, 5, 'oak_stairs[facing=west]'); put(2, 1, 4, 'oak_stairs[facing=west]');
  put(4, 3, 2, 'torch[wall=north]'); put(3, 3, 6, 'torch[wall=south]');
  return w;
}
/** A small birch cottage with a thatched roof: 7 x 7. */
function cottage(): World {
  const w = new World(32, 0, 64), put = (x: number, y: number, z: number, t: string): void => { w.set(x, y, z, textToCell(t)); };
  for (let x = 1; x < 6; x++) for (let z = 1; z < 6; z++) {
    const side = x === 1 || x === 5, edge = side || z === 1 || z === 5, corner = side && (z === 1 || z === 5); put(x, 0, z, edge ? 'cobblestone' : 'birch_planks');
    if (edge) for (let y = 1; y < 4; y++) put(x, y, z, corner ? 'birch_log' : y === 1 ? 'birch_planks' : 'plaster_ochre');
    if (side) for (let y = 4; y < 4 + 3 - Math.abs(z - 3); y++) put(x, y, z, 'birch_planks');
  }
  for (const [x, z] of [[2, 5], [4, 5], [1, 3], [5, 3], [3, 1]]) put(x, 2, z, 'glass_pane');
  put(3, 1, 5, 'birch_door[facing=north,part=lower]'); put(3, 2, 5, 'birch_door[facing=north,part=upper]');
  for (let k = 0; k < 4; k++) for (let x = 0; x < 7; x++) { put(x, 3 + k, k, 'thatch'); put(x, 3 + k, 6 - k, 'thatch'); }
  put(2, 1, 3, 'bed[facing=north,part=foot]'); put(2, 1, 2, 'bed[facing=north,part=head]'); put(4, 1, 2, 'crate'); put(4, 1, 3, 'workbench'); put(3, 3, 4, 'torch[wall=south]');
  return w;
}
/** A long stone house with a spruce roof and a smithy's furnace: 9 x 8. */
function smithy(): World {
  const w = new World(32, 0, 64), put = (x: number, y: number, z: number, t: string): void => { w.set(x, y, z, textToCell(t)); };
  for (let x = 1; x < 8; x++) for (let z = 1; z < 7; z++) {
    const side = x === 1 || x === 7, edge = side || z === 1 || z === 6, corner = side && (z === 1 || z === 6); put(x, 0, z, edge ? 'cobblestone' : 'stone_bricks');
    if (edge) for (let y = 1; y < 5; y++) put(x, y, z, corner ? 'spruce_log' : y < 3 ? 'stone_bricks' : 'spruce_planks');
    if (side) for (let y = 5; y < 5 + Math.min(z - 1, 6 - z); y++) put(x, y, z, 'spruce_planks');
  }
  for (const [x, z] of [[2, 6], [6, 6], [1, 3], [7, 4], [3, 1], [5, 1]]) put(x, 2, z, 'glass_pane');
  put(4, 1, 6, 'spruce_door[facing=north,part=lower]'); put(4, 2, 6, 'spruce_door[facing=north,part=upper]');
  for (let k = 0; k < 4; k++) for (let x = 0; x < 9; x++) { put(x, 4 + k, k, 'spruce_stairs[facing=south]'); put(x, 4 + k, 7 - k, 'spruce_stairs[facing=north]'); }
  for (let y = 1; y < 9; y++) put(2, y, 2, y === 1 ? 'furnace[facing=south]' : 'cobblestone');
  put(3, 1, 2, 'coal_block'); put(6, 1, 2, 'crate'); put(6, 1, 3, 'workbench'); put(6, 1, 5, 'bed[facing=north,part=foot]'); put(6, 1, 4, 'bed[facing=north,part=head]'); put(4, 3, 2, 'torch[wall=north]'); put(4, 3, 5, 'torch[wall=south]');
  return w;
}
const dir = join(import.meta.dirname, '..', 'designs');
mkdirSync(dir, { recursive: true });
for (const [name, make, x, y, z] of [['placeholder-house', house, 8, 9, 8], ['placeholder-cottage', cottage, 6, 6, 6], ['placeholder-smithy', smithy, 8, 8, 7]] as const) {
  const d = copyDesign(make(), [0, 0, 0], [x, y, z], name, 'house'), file = join(dir, `${name}.json`);
  if (!fitsSite('house', d.w, d.h, d.l)) throw new Error('too big');
  if (existsSync(file)) console.log(`${name}: already there, left alone`);
  else { writeFileSync(file, JSON.stringify(designToFile(d))); console.log(`${name}: written`); }
}
