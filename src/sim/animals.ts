// The kinds of animals: used by the server (which moves them) and the browser (which draws them).
import type { Stack } from './items.ts';
/** What makes an animal dangerous. */
export interface Fierce { /** Hurt of one bite, of 20. */ bite: number; /** From how far its mouth reaches. */ reach: number; /** Blocks a second when it attacks. */ rush: number; /** How near you may come. */ sees: number; /** How hard you are thrown back. */ push: number; /** For the news when somebody dies. */ did: string }
export interface AnimalKind { name: string; hp: number; walk: number; run: number; tall: number; half: number; drops: [id: string, min: number, max: number][]; fierce?: Fierce; /** What you feed it so that it has young, and what it runs after. */ eats?: string; /** Where it lives, if not on the ground: it swims or flies, and nobody puts it on a rope. */ lives?: 'water' | 'air' }
/** Stored by number: only add at the end. */
export const ANIMALS: AnimalKind[] = [
  { name: 'Cow', hp: 12, walk: 1, run: 3.6, tall: 1.35, half: 0.5, drops: [['beef', 1, 3], ['leather', 1, 2]], eats: 'wheat' },
  { name: 'Sheep', hp: 9, walk: 1, run: 3.6, tall: 1.2, half: 0.45, drops: [['mutton', 1, 2], ['white_cloth', 1, 2]], eats: 'wheat' },
  { name: 'Chicken', hp: 4, walk: 0.8, run: 3, tall: 0.75, half: 0.25, drops: [['chicken', 1, 1], ['feather', 1, 3]], eats: 'wheat_seeds' },
  { name: 'Wolf', hp: 10, walk: 1.4, run: 5, tall: 0.95, half: 0.35, drops: [['fur', 1, 1]], fierce: { bite: 2, reach: 1.5, rush: 6.2, sees: 20, push: 4, did: 'was killed by wolves' } },
  { name: 'Bear', hp: 34, walk: 0.9, run: 3.8, tall: 1.5, half: 0.65, drops: [['fur', 2, 4], ['leather', 1, 2]], fierce: { bite: 5, reach: 2, rush: 4.7, sees: 7, push: 8, did: 'was killed by a bear' } },
  { name: 'Boar', hp: 14, walk: 1.1, run: 4.5, tall: 0.95, half: 0.45, drops: [['pork', 2, 3], ['tusk', 0, 2]], fierce: { bite: 3, reach: 1.5, rush: 7.5, sees: 5, push: 10, did: 'was run over by a boar' } },
  { name: 'Horse', hp: 24, walk: 1.2, run: 6.5, tall: 1.6, half: 0.6, drops: [['leather', 0, 2]], eats: 'carrot' },
  // in caves and in the water (1 January 2027). These come and go: they are never saved.
  { name: 'Spider', hp: 14, walk: 1, run: 4, tall: 0.7, half: 0.55, drops: [['silk', 1, 2]], fierce: { bite: 2, reach: 1.45, rush: 4.4, sees: 11, push: 3, did: 'was bitten by a spider' } },
  { name: 'Bat', hp: 4, walk: 4, run: 5, tall: 0.5, half: 0.25, drops: [], lives: 'air' },
  { name: 'Fish', hp: 2, walk: 1, run: 2.9, tall: 0.32, half: 0.24, drops: [['fish', 1, 1]], lives: 'water' },
  { name: 'Shark', hp: 28, walk: 1.5, run: 3.4, tall: 0.8, half: 0.7, drops: [['fish', 1, 3], ['shark_tooth', 1, 2]], fierce: { bite: 4, reach: 1.9, rush: 5.2, sees: 18, push: 5, did: 'was killed by a shark' }, lives: 'water' },
];
export const COW = 0, SHEEP = 1, WOLF = 3, BEAR = 4, BOAR = 5, HORSE = 6, SPIDER = 7, BAT = 8, FISH = 9, SHARK = 10;
/** Seconds: how long a fed animal looks for another one, until its parents can have young again, and until those are grown up. Feeding them takes a tenth off that. */
export const LOVE = 30, PAUSE = 300, GROW = 1200;
/** Seconds until a sheep has its wool back after somebody cut it. */
export const WOOL = 600;
/** How big the young are, and how many of a kind may stand around one place before nobody feeds more. */
export const SMALL = .55, CROWD = 30;
/** What it leaves. loot: the level of a smith's work on the sword: each kind of thing has a chance of a quarter more for every level to be one more. */
export const animalDrops = (kind: number, chance: () => number, loot = 0): Stack[] => ANIMALS[kind].drops.map(([id, a, b]): Stack => [id, a + Math.floor(chance() * (b - a + 1)) + (loot && chance() < loot * .25 ? 1 : 0)]).filter(s => s[1] > 0);
