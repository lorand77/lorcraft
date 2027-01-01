// Arrows and thrown spears, and what a hit does to people. The server decides what an arrow hits; the browser only draws the same path.
import { damageOf, itemOf, levelOf, type Slot } from './items.ts';
import { defOf } from '../world/blocks.ts';
import type { Cells } from '../world/placement.ts';
import { solidBoxesOf } from '../world/shapes.ts';

/** Seconds until a bow is fully drawn; less than LEAST of that does not shoot. */
export const DRAW = 0.9, LEAST = 0.2;
/** Seconds to load a crossbow, and how hard it shoots (a bow at most 1). */
export const LOAD = 1.25, BOLT = 1.35;
/** Seconds until a spear is raised to be thrown as far as it goes; less than TOSS of that does not throw it. It flies slower than an arrow. */
export const RAISED = 0.7, TOSS = 0.4, HEAVY = 0.5;
/** What each level of the smith's work does: arrows hurt so much more; drawing and loading go so much faster; people are thrown so much harder (blocks a second) and animals so many steps further;
 *  so much more hurt to dangerous animals and to players. (More loot: sim/animals.ts.) */
export const SMITH = { shot: 1, quick: .15, push: 3, steps: 2, hunt: 2 };
/** Seconds until this very bow is drawn, this crossbow loaded, this spear raised. */
export const drawTime = (s: Slot): number => { const k = s && itemOf(s[0])?.tool?.kind; return (k === 'crossbow' ? LOAD : k === 'spear' ? RAISED : DRAW) / (1 + SMITH.quick * levelOf(s, 'quick')); };
const FALL = 14;
/** Where it started and how fast, in blocks a second. */
export type Flight = [x: number, y: number, z: number, vx: number, vy: number, vz: number];
/** pull: 0 to 1. d: the way you look, one block long. */
export function shootFrom(x: number, y: number, z: number, d: readonly number[], pull: number): Flight { const v = 12 + 26 * pull; return [x, y, z, d[0] * v, d[1] * v, d[2] * v]; }
/** Where it is after t seconds. */
export const arrowAt = (f: Flight, t: number): [number, number, number] => [f[0] + f[3] * t, f[1] + f[4] * t - FALL / 2 * t * t, f[2] + f[5] * t];
/** Which way it points: yaw and pitch like a player's. */
export function arrowWay(f: Flight, t: number): [yaw: number, pitch: number] { return [Math.atan2(f[3], -f[5]), Math.atan2(f[4] - FALL * t, Math.hypot(f[3], f[5]))]; }
/** Is there something solid here? Arrows go through plants, torches and water. */
export function solidAt(w: Pick<Cells, 'get'>, x: number, y: number, z: number): boolean {
  const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
  for (const u of [by, by - 1]) {                                            // one lower: fences are higher than a block
    const c = w.get(bx, u, bz); if (!c) continue;
    for (const b of solidBoxesOf(c, (a, q, d) => w.get(bx + a, u + q, bz + d))) if (x >= bx + b[0] / 16 && x <= bx + b[3] / 16 && y >= u + b[1] / 16 && y <= u + b[4] / 16 && z >= bz + b[2] / 16 && z <= bz + b[5] / 16) return true;
  }
  return false;
}
/** What an arrow does to an animal. s: what shot it. */
export const arrowHurt = (pull: number, s: Slot = null): number => Math.round(1 + 7 * pull + SMITH.shot * levelOf(s, 'shot') * Math.min(1, pull));

/** Only these hurt people: so that nobody hits a friend by accident with a block or a bare hand. */
export const isWeapon = (s: Slot): boolean => { const k = s && itemOf(s[0])?.tool?.kind; return k === 'sword' || k === 'axe' || k === 'spear'; };
/** From how far away a blow with this reaches somebody, in the browser. */
export const reachOf = (s: Slot): number => s && itemOf(s[0])?.tool?.kind === 'spear' ? 5.6 : 4.2;
/** Seconds between two blows: a spear is slower. */
export const restOf = (s: Slot): number => s && itemOf(s[0])?.tool?.kind === 'spear' ? .6 : .42;
/** The running stab: so many seconds of running towards somebody (blocks a second: more than walking, less than running), then a stab with a spear hurts `more` and throws them back harder. */
export const CHARGE = { run: .8, speed: 5, more: 1.5 };
/** The jump hit: a blow with anything while you fall, at least `fell` blocks already, hurts `more`. */
export const JUMP = { more: 1.5, fell: .1 };
/** The sweep: a blow with a sword from the ground also does `hurt` to the others within `near` blocks of whoever it hit. */
export const SWEEP = { hurt: 2, near: 1.7, tall: 1.3 };
/** Is there something under these feet? */
export function standsOn(w: Pick<Cells, 'get'>, x: number, y: number, z: number): boolean { return [[0, 0], [.28, .28], [.28, -.28], [-.28, .28], [-.28, -.28]].some(([a, b]) => solidAt(w, x + a, y - .1, z + b)); }
/** Does somebody at (x, y, z) fall, who was as high as `top` a moment ago? Not in water, on a ladder or in a cobweb. */
export function fallsAt(w: Pick<Cells, 'get'>, x: number, y: number, z: number, top: number): boolean {
  if (top - y < JUMP.fell || standsOn(w, x, y, z)) return false;
  return [y + .1, y + 1].every(u => { const k = defOf(w.get(Math.floor(x), Math.floor(u), Math.floor(z))).kind; return k !== 'liquid' && k !== 'weed' && k !== 'ladder' && k !== 'web'; });
}
/** What a thrown spear does: a little more than a stab with it. */
export const throwHurt = (s: Slot, pull: number): number => Math.round((damageOf(s) + 2) * Math.min(1, pull + .1));
/** People hurt each other less than they hurt animals, also without armour (sim/armour.ts takes away more). */
export const toPeople = (hurt: number): number => Math.max(1, Math.round(hurt * 0.6));
