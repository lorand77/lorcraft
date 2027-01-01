// Experience: what gives how much, how many points a level takes, and how levels are spent. The server gives it, both sides count with it.
import { ANIMALS } from './animals.ts';

/** Points somebody has at the beginning of a level. Each level takes more than the one before, as players know it. */
export const pointsTo = (l: number): number => l <= 16 ? l * l + 6 * l : l <= 31 ? 2.5 * l * l - 40.5 * l + 360 : 4.5 * l * l - 162.5 * l + 2220;
export function levelAt(xp: number): number { let l = 0; while (l < 1000 && pointsTo(l + 1) <= xp) l++; return l; }
/** How far it is to the next level, 0 to 1. */
export const partAt = (xp: number): number => { const l = levelAt(xp), a = pointsTo(l); return Math.min(1, (xp - a) / (pointsTo(l + 1) - a)); };
/** The points left after giving away so many levels. The way to the next one stays as far as it was. */
export const spend = (xp: number, levels: number): number => { const l = Math.max(0, levelAt(xp) - levels), a = pointsTo(l); return a + Math.floor(partAt(xp) * (pointsTo(l + 1) - a)); };

/** Ores that give something themselves, at least and at most. Metal gives it when it comes out of the furnace. */
const ORES: Record<string, [number, number]> = { coal_ore: [0, 2], sulphur_ore: [1, 3], emerald_ore: [3, 7], diamond_ore: [3, 7] };
/** For one piece that comes out of a furnace. Everything else: OTHER. */
const MELTED: Record<string, number> = { copper_ingot: .7, iron_ingot: .7, silver_ingot: .8, gold_ingot: 1, nickel_ingot: 1, steel_ingot: .7, nickel_steel_ingot: 1 }, OTHER = .1, FOOD = .35;
/** For each coin a trader pays. */
export const SOLD = .25;
const between = ([a, b]: readonly [number, number], chance: () => number): number => a + Math.floor(chance() * (b - a + 1));
export const oreGives = (name: string, chance: () => number): number => ORES[name] ? between(ORES[name], chance) : 0;
export const meltGives = (out: string): number => MELTED[out] ?? (out.startsWith('cooked_') || out.startsWith('baked_') ? FOOD : OTHER);
export const beastGives = (kind: number, chance: () => number): number => ANIMALS[kind].fierce ? ANIMALS[kind].name === 'Bear' || ANIMALS[kind].name === 'Shark' ? 10 : 5 : ANIMALS[kind].drops.length ? between([1, 3], chance) : 0;
export const youngGives = (chance: () => number): number => between([1, 7], chance);
/** A whole number: what is left over counts by luck, so that small things are worth something too. */
export const whole = (n: number, chance: () => number): number => Math.floor(n) + (chance() < n - Math.floor(n) ? 1 : 0);
