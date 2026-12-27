import { blockId, textToCell } from '../src/world/blocks.ts';
import { makeFlatWorld, World } from '../src/world/world.ts';
export const flat = (): World => makeFlatWorld(new World(32, 32, 128));
export const put = (w: World, x: number, y: number, z: number, text: string): void => { w.set(x, y, z, textToCell(text)); };
export { blockId, textToCell };
