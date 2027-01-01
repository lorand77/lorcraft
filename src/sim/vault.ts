// The rule of the vault ruins (the owner, 1 January 2027): whoever designs one uses whatever blocks they like, and in survival nobody breaks or
// builds anything in it, except what is meant to break. The server decides with this file, the browser says so before it asks.
import type { Sites } from '../gen/sites.ts';
import { AIR, crumbles, defOf, idOf } from '../world/blocks.ts';
import type { Edit } from '../world/world.ts';

/** x0, y0, z0, x1, y1, z1: all of them belong to it. */
export type Box = readonly number[];
export const SEALED = 'This ruin is sealed: only clay jars, cobwebs and cracked floors break in it, and you can put up torches';
/** What breaks in a vault ruin. */
export const breaksIn = (cell: number): boolean => { const k = defOf(cell).kind; return k === 'jar' || k === 'web' || k === 'torch' || crumbles(cell); };
/** May a player do this there? Doors, levers, pots and the like only change their state; torches come and go. */
export function mayChange(from: number, to: number): boolean {
  if (idOf(from) === idOf(to)) return defOf(from).kind !== 'slab'; return to === AIR ? breaksIn(from) : from === AIR && defOf(to).kind === 'torch';
}

export class Vaults {
  /** Places besides those of the world: a design that is tried out. */ more: Box[] = []; private readonly sites: Sites; private at = ''; private near: Box[] = [];
  constructor(sites: Sites) { this.sites = sites; }
  has(x: number, y: number, z: number): boolean {
    const k = `${x >> 5},${z >> 5}`, within = (b: Box): boolean => x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5];
    if (k !== this.at) { this.at = k; this.near = this.sites.near('vault', x - 110, z - 110, x + 110, z + 110).map(s => s.box!); } return this.near.some(within) || this.more.some(within);
  }
  /** Is there something among these changes that nobody may do there? */
  bars(e: readonly Edit[]): boolean { return e.some(q => !mayChange(q.from, q.to) && this.has(q.x, q.y, q.z)); }
}
