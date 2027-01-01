// What the server and the browsers say to each other. Used by both sides.
import type { Op } from '../sim/bag.ts';
import type { Clothes } from '../sim/clothes.ts';
import type { Flight } from '../sim/arrow.ts';
import type { FireRule } from '../sim/fire.ts';
import type { Tack } from '../sim/horse.ts';
import type { Better, Slot } from '../sim/items.ts';
import type { Mood } from '../sim/trade.ts';
import type { Box } from '../sim/vault.ts';
import type { DesignFile, Packed } from '../world/design.ts';

/** Goes up when old browsers would no longer understand the server: they reload. */
export const VERSION = 31;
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
  | { t: 'act'; seq: number; n: number; what: 'dig' | 'put' | 'use'; h: [x: number, y: number, z: number, nx: number, ny: number, nz: number]; fy: number; yaw: number; slot: number; e: number[]; /** Sneaking: a chest put down stays single. */ low?: boolean }
  /** A move in the bag. n: goes up by one with everything that changes the bag. */
  | { t: 'op'; n: number; op: Op }
  /** Use a crate, workbench, furnace, bed, bush or grave. */
  | { t: 'touch'; n: number; x: number; y: number; z: number; slot: number }
  /** Sell something to a trader beside you, or buy it. of: how many. who: their number in the village. */
  | { t: 'trade'; n: number; what: string; sell: boolean; of: number; who: number }
  /** Let the smith beside you make what is in this place of the bag better (sim/smithing.ts). */
  | { t: 'improve'; n: number; place: number; what: Better; who: number }
  /** What this sign says: up to four lines of your own, or without them one of its pictures. */
  | { t: 'sign'; x: number; y: number; z: number; shows: number; l: string[] }
  /** May other players teleport to you? */
  | { t: 'visits'; on: boolean }
  | { t: 'eat'; n: number; slot: number }
  /** Give an animal what it eats, or shear a sheep. Like building and eating, also from the second hand (slot 50), but shears not. */
  | { t: 'feed'; n: number; id: number; slot: number }
  /** Hit an animal, another player, or a villager (home: their village, id: their number in it). */
  | { t: 'hit'; what: 'animal' | 'player' | 'folk' | 'cart' | 'boat'; id: number; home: number; slot: number }
  /** Load the crossbow in that place of the hotbar. */
  | { t: 'load'; n: number; slot: number }
  /** Shoot an arrow, or throw a spear. d: the way it goes; pull: how far the bow is drawn or the spear raised, 0 to 1 (a loaded crossbow: whatever). */
  | { t: 'shoot'; n: number; slot: number; pull: number; d: [number, number, number] }
  /** The place in the hotbar that is in your hand, and what your arm does, so that the others see it (1: hits or digs, 2: draws a bow, loads a crossbow or raises a spear, 3: holds a shield up, in either hand). */
  | { t: 'hold'; slot: number; does: Does }
  /** Only for whoever runs the server: changes one of the rules of the world. */
  | { t: 'rule'; what: keyof WorldRules; to: string }
  /** Other clothes, from now on (sim/clothes.ts). */
  | { t: 'dress'; c: Clothes }
  /** Put a minecart on the rail at this place; sit down in one (0: get out); push on (1), brake (-1) or neither, and where you look. */
  | { t: 'cart'; n: number; x: number; y: number; z: number; slot: number } | { t: 'ride'; id: number } | { t: 'steer'; go: number; yaw: number }
  /** Put a boat on the water or the ground at this place; sit down in one (0: get out); which way its bow points, if you steer it. */
  | { t: 'boat'; n: number; x: number; y: number; z: number; slot: number; yaw: number } | { t: 'board'; id: number } | { t: 'row'; yaw: number }
  /** Get on this horse (0: get off); take the saddle or the rope off an animal; tie those you lead to the fence at this place. */
  | { t: 'mount'; id: number } | { t: 'untack'; n: number; id: number; what: 'saddle' | 'rope' } | { t: 'tie'; x: number; y: number; z: number }
  | { t: 'fall'; h: number }
  | { t: 'up' } | { t: 'respawn' } | { t: 'say'; text: string };

/** GET /api/players, only for whoever runs the server: the code for joining, and everybody who has an account. */
export interface People { invite: string; players: { id: number; name: string; admin: boolean; banned: boolean; /** Playing right now. */ here: boolean }[] }
/** The connection was closed because this player was banned. */
export const BANNED = 4004;
export type Mode = 'survival' | 'build';
export type Does = 0 | 1 | 2 | 3;
/** Where players may hurt each other: everywhere, not in villages, or nowhere. */
export type Pvp = 'on' | 'villages' | 'off';
/** What whoever runs the server can choose in the settings, and what there is to choose from. pvp: where players may hurt each other; death: do your
 *  things wait in a grave when you die, or do you keep them; graves: who may open one; tp: who may use /tp, to go to other players or anywhere;
 *  fire: where it burns and spreads (sim/fire.ts); kegs: where TNT tears blocks apart. */
export interface WorldRules { pvp: Pvp; death: 'grave' | 'keep'; graves: 'all' | 'owner'; tp: 'off' | 'players' | 'anywhere'; fire: FireRule; kegs: 'on' | 'villages' | 'off' }
export const CHOICES: { readonly [K in keyof WorldRules]: readonly WorldRules[K][] } = { pvp: ['on', 'villages', 'off'], death: ['grave', 'keep'], graves: ['all', 'owner'], tp: ['off', 'players', 'anywhere'], fire: ['on', 'villages', 'still', 'off'], kegs: ['on', 'villages', 'off'] };
/** Seconds in a day, and the part of it that is day. It begins at sunrise. */
export const DAY_SECONDS = 1200, DAY_PART = 0.62;
export const isNight = (clock: number): boolean => clock % DAY_SECONDS > DAY_SECONDS * (DAY_PART - 0.02);
export interface Health { hp: number; food: number; air: number; dead: string | null; asleep: boolean; /** Points of experience (sim/learn.ts). */ xp: number; /** On fire. */ hot: boolean }
export const FULL = 20;
/** What a new or returning player needs to know in survival. */
export interface Survival { me: Health; n: number; s: Slot[]; clock: number; said: [name: string, text: string][];  /** Villagers who are dead (home/number), who ran from a fire, and villages that are angry with you. */ gone: string[]; fled: [who: string, x: number, y: number, z: number, burns: 0 | 1][]; /** What you have had before (sim/trade.ts). */ goods: string[]; sold: [what: string, n: number][]; markets: [home: number, l: [what: string, p: number][]][]; few: [what: string, more: number][]; moods: [home: number, mood: Mood][]; rules: WorldRules; /** May others teleport to you? */ visits: boolean; /** Sealed like a vault ruin (sim/vault.ts): a design that is tried out. */ sealed: Box[]; signs: Sign[] }
/** A sign with somebody's own words. No lines: it has none any more. */
export type Sign = [x: number, y: number, z: number, l: string[]];
/** How much goes on a sign. */
export const LINES = 4, LETTERS = 15;
/** What you see somebody hold and wear. worn: head, body, legs, feet; off: in the second hand; '' for nothing. */
export type Looks = [id: number, held: string, does: Does, worn: string[], off: string];

/** What there is to know about a horse (sim/horse.ts), who sits on it (0: nobody), and where the rope around its neck leads: to a player, or to a fence. */
export interface MobMore { horse?: Tack; rider?: number; rope?: number | [x: number, y: number, z: number] }

export type Dressed = [name: string, c: Clothes];

export type ToBrowser =
  | { t: 'welcome'; v: number; epoch: string; rev: number; you: number; name: string; admin: boolean; world: string; houses: DesignFile[]; at: Place | null;
      /** Columns somebody changed: cx, cz, cx, cz, ... */ columns: number[]; players: [id: number, name: string][]; /** Everybody who chose their clothes, also who isn't here. */ clothes: Dressed[]; mode: Mode; life: Survival | null }
  /** After a lost connection: everything that was missed. */
  | { t: 'resume'; rev: number; you: number; players: [id: number, name: string][]; clothes: Dressed[]; missed: Edited[]; life: Survival | null }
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
  | { t: 'open'; what: 'crate' | 'bench' | 'furnace' | 'none'; at?: string; /** What it is called: crate, barrel, chest. */ name?: string }
  | { t: 'me'; me: Health; hurt?: string }
  | { t: 'clock'; at: number }
  | { t: 'sleep'; n: number; of: number }
  /** Animals near you that moved, and the ones that are gone. hurt: 1 just hit, 2 growls, 4 young, 8 looks for another one, 16 a sheep without its wool; added up. */
  | { t: 'mobs'; l: [id: number, kind: number, x: number, y: number, z: number, yaw: number, hurt: number, more?: MobMore][]; gone: number[] }
  /** Minecarts near you that changed (sim/cart.ts; the browser rolls them on by itself), and the ones that are gone. hit: 1 just now. */
  | { t: 'carts'; l: [id: number, x: number, y: number, z: number, s: number, v: number, rider: number, go: number, yaw: number, hit: number][]; gone: number[] }
  /** Boats near you that moved or changed: where, which way the bow points, who steers and who sits behind (0: nobody). hit: 1 just now. */
  | { t: 'boats'; l: [id: number, x: number, y: number, z: number, yaw: number, first: number, second: number, hit: number][]; gone: number[] }
  /** Sand and gravel in the air (sim/falling.ts): where they began to fall, and the ones that are down. */
  | { t: 'sand'; l: [id: number, x: number, y: number, z: number, cell: number][]; gone: number[] }
  /** Things lying on the ground near you, also again when water moved them. from: the height they just fell from. */
  | { t: 'things'; l: [id: number, x: number, y: number, z: number, item: string, n: number, from: number][]; gone: number[] }
  /** A furnace near you: its places (sim/items.ts), how many things the fire is still good for, and seconds until the next one is ready (0: no fire). */
  | { t: 'fire'; x: number; y: number; z: number; s: Slot[]; fuel: number; left: number }
  /** An arrow flies, or the spear that `item` names (sim/arrow.ts); it stops at a place, in a block or in somebody. */
  | { t: 'shot'; id: number; f: Flight; item?: string } | { t: 'stuck'; id: number; at: [number, number, number]; block: boolean }
  /** Somebody pulled a stuck arrow out. */
  | { t: 'taken'; id: number }
  /** You are thrown back: blocks a second. */
  | { t: 'push'; v: [number, number, number] }
  /** Somebody else was hurt: they turn red for a moment. */
  | { t: 'struck'; id: number }
  /** Somebody (id) hit while falling, or swept with a sword: for the eye and ear. at: where it hit. */
  | { t: 'blow'; id: number; how: 'jump' | 'sweep'; at: [number, number, number] }
  /** A horse neighs. */
  | { t: 'neigh'; at: [number, number, number] }
  /** TNT goes off here, or its fuse was lit. */
  | { t: 'boom'; at: [number, number, number]; fuse: boolean }
  /** Somebody's shield stopped a blow. down: an axe knocked it away, for so many seconds. */
  | { t: 'blocked'; id: number; down?: number }
  /** All dead villagers, and one who was just hit. */
  | { t: 'folk'; gone: string[]; hit?: string }
  /** All villagers who ran from a fire or burn: who (home/number), where they are now. Everybody else is where they belong. */
  | { t: 'fled'; l: [who: string, x: number, y: number, z: number, burns: 0 | 1][] }
  | { t: 'moods'; l: [home: number, mood: Mood][] }
  /** What you have had before: traders sell you only that. */
  | { t: 'goods'; l: string[] }
  /** What you sold today of the things traders take only a few of. */
  | { t: 'sold'; l: [what: string, n: number][] }
  /** How the market of a village stands: what was sold there more than bought (sim/trade.ts). */
  | { t: 'market'; home: number; l: [what: string, p: number][] }
  /** What not all players have found yet, and how much more it is worth for that, in hundredths. */
  | { t: 'sealed'; l: Box[] }
  | { t: 'few'; l: [what: string, more: number][] }
  /** Players who look different now. */
  | { t: 'looks'; l: Looks[] }
  | { t: 'rules'; rules: WorldRules }
  | { t: 'signs'; l: Sign[] }
  /** Somebody chose other clothes, perhaps you. */
  | { t: 'dressed'; name: string; c: Clothes }
  | { t: 'tell'; text: string; bad?: boolean }
  | { t: 'said'; name: string; text: string }
  /** A player died. The villagers talk about it. */
  | { t: 'died'; id: number; name: string; how: string }
  | { t: 'tick' };
/** x, y, z, to, x, y, z, to, ... `by` is the player's fixed number, seq the one the sender gave it. */
export interface Edited { t: 'edit'; rev: number; by: number; seq: number; e: number[] }
