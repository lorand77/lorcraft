// What the server and the browsers say to each other. Used by both sides.
import type { Op } from '../sim/bag.ts';
import type { Slot } from '../sim/items.ts';
import type { DesignFile, Packed } from '../world/design.ts';

/** Goes up when old browsers would no longer understand the server: they reload. */
export const VERSION = 6;
/** Most blocks one action may change (placing a big design). */
export const MAX_EDIT = 20000;
export const MAX_MESSAGE = 1 << 20;

/** Where somebody is: x, y, z, yaw, pitch, flags (1 flying, 2 sneaking, 4 dead, 8 asleep). */
export type Place = [x: number, y: number, z: number, yaw: number, pitch: number, flags: number];
export type ColumnData = [sy: number, cells: Packed][];

export type ToServer =
  /** x, y, z, from, to, x, y, z, from, to, ... */
  | { t: 'edit'; seq: number; e: number[] }
  | { t: 'col'; cx: number; cz: number }
  | { t: 'at'; p: Place }
  /** Survival: dig, build or use (doors) at the place you aim at. e: what you think it changes, as in 'edit'. */
  | { t: 'act'; seq: number; n: number; what: 'dig' | 'put' | 'use'; h: [x: number, y: number, z: number, nx: number, ny: number, nz: number]; fy: number; yaw: number; slot: number; e: number[] }
  /** A move in the bag. n: goes up by one with everything that changes the bag. */
  | { t: 'op'; n: number; op: Op }
  /** Use a crate, workbench, furnace, bed, bush or grave. */
  | { t: 'touch'; n: number; x: number; y: number; z: number; slot: number }
  /** Sell metal to the trader beside you, or buy it. of: how many. */
  | { t: 'trade'; n: number; what: string; sell: boolean; of: number }
  | { t: 'eat'; n: number; slot: number }
  | { t: 'hit'; id: number; slot: number }
  | { t: 'fall'; h: number }
  | { t: 'up' } | { t: 'respawn' } | { t: 'say'; text: string };

export type Mode = 'survival' | 'build';
/** Seconds in a day, and the part of it that is day. It begins at sunrise. */
export const DAY_SECONDS = 1200, DAY_PART = 0.62;
export const isNight = (clock: number): boolean => clock % DAY_SECONDS > DAY_SECONDS * (DAY_PART - 0.02);
export interface Health { hp: number; food: number; air: number; dead: string | null; asleep: boolean }
export const FULL = 20;
/** What a new or returning player needs to know in survival. */
export interface Survival { me: Health; n: number; s: Slot[]; clock: number; said: [name: string, text: string][]; /** Do your things wait in a grave when you die? */ grave: boolean }

export type ToBrowser =
  | { t: 'welcome'; v: number; epoch: string; rev: number; you: number; name: string; admin: boolean; world: string; houses: DesignFile[]; at: Place | null;
      /** Columns somebody changed: cx, cz, cx, cz, ... */ columns: number[]; players: [id: number, name: string][]; mode: Mode; life: Survival | null }
  /** After a lost connection: everything that was missed. */
  | { t: 'resume'; rev: number; you: number; players: [id: number, name: string][]; missed: Edited[]; life: Survival | null }
  | { t: 'col'; cx: number; cz: number; s: ColumnData }
  | Edited
  /** Refused: this is what is really there (x, y, z, cell, ...). */
  | { t: 'no'; seq: number; e: number[]; why: string }
  | { t: 'in'; id: number; name: string } | { t: 'out'; id: number }
  | { t: 'at'; l: [id: number, ...Place][] }
  /** Go here (you were somewhere impossible). */
  | { t: 'go'; p: Place; why: string }
  /** Your bag, after everything up to number n. */
  | { t: 'bag'; n: number; s: Slot[]; crate: Slot[] | null }
  /** at: which furnace, x,y,z. */
  | { t: 'open'; what: 'crate' | 'bench' | 'furnace' | 'none'; at?: string }
  | { t: 'me'; me: Health; hurt?: string }
  | { t: 'clock'; at: number }
  | { t: 'sleep'; n: number; of: number }
  /** Animals near you that moved, and the ones that are gone. hurt: 1 = just hit. */
  | { t: 'mobs'; l: [id: number, kind: number, x: number, y: number, z: number, yaw: number, hurt: number][]; gone: number[] }
  /** Things lying on the ground near you. from: the height they just fell from. */
  | { t: 'things'; l: [id: number, x: number, y: number, z: number, item: string, n: number, from: number][]; gone: number[] }
  /** A furnace near you: its places (sim/items.ts), how many things the fire is still good for, and seconds until the next one is ready (0: no fire). */
  | { t: 'fire'; x: number; y: number; z: number; s: Slot[]; fuel: number; left: number }
  | { t: 'tell'; text: string; bad?: boolean }
  | { t: 'said'; name: string; text: string }
  | { t: 'tick' };
/** x, y, z, to, x, y, z, to, ... `by` is the player's fixed number, seq the one the sender gave it. */
export interface Edited { t: 'edit'; rev: number; by: number; seq: number; e: number[] }
