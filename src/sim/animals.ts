// The kinds of animals: used by the server (which moves them) and the browser (which draws them).
import type { Stack } from './items.ts';
export interface AnimalKind { name: string; hp: number; walk: number; run: number; tall: number; half: number; drops: [id: string, min: number, max: number][] }
export const ANIMALS: AnimalKind[] = [
  { name: 'Cow', hp: 12, walk: 1, run: 3.6, tall: 1.35, half: 0.5, drops: [['beef', 1, 3], ['leather', 1, 2]] },
  { name: 'Sheep', hp: 9, walk: 1, run: 3.6, tall: 1.2, half: 0.45, drops: [['mutton', 1, 2], ['white_cloth', 1, 2]] },
  { name: 'Chicken', hp: 4, walk: 0.8, run: 3, tall: 0.75, half: 0.25, drops: [['chicken', 1, 1], ['feather', 1, 3]] },
];
export const animalDrops = (kind: number, chance: () => number): Stack[] => ANIMALS[kind].drops.map(([id, a, b]) => [id, a + Math.floor(chance() * (b - a + 1))]);
