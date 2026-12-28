// Writes docs/recipes.md from the real recipes, so the two never differ. Run: npm run recipes
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RECIPES } from '../src/sim/craft.ts';
import { ALLOYS, FUEL, itemOf, SMELT } from '../src/sim/items.ts';

const name = (id: string): string => id === '#planks' ? 'any planks' : id === '#cloth' ? 'any cloth' : itemOf(id)!.label.toLowerCase();
const made = (id: string, n: number): string => `**${itemOf(id)!.label}**${n > 1 ? ` (${n})` : ''}`;
const small: string[] = [], big: string[] = [], mix: string[] = [];
for (const r of RECIPES) {
  if (r.any) { mix.push(`- ${made(r.out[0], r.out[1])}: ${r.any.map(name).join(' + ')}`); continue; }
  const letters = Object.entries(r.key!).map(([k, v]) => `${k} = ${name(v)}`).join(', ');
  (r.rows!.length < 3 && r.rows![0].length < 3 ? small : big).push(`${made(r.out[0], r.out[1])}: ${letters}\n\n\`\`\`\n${r.rows!.map(q => [...q].map(c => c === ' ' ? '.' : c).join(' ')).join('\n')}\n\`\`\`\n`);
}
const text = `# LorCraft recipes

Made by \`npm run recipes\` from \`src/sim/craft.ts\`. The shape counts, not where in the grid it is. A dot is an empty place.
The number in brackets is how many you get.

## In the bag (2 x 2)

${small.join('\n')}
## At the workbench (3 x 3)

${big.join('\n')}
## In any order

Up to 4 things also in the bag.

${mix.join('\n')}

## Furnace

Use the furnace: what melts goes on top, coal or wood below the flames, and the result comes out at the side.
Two things side by side melt together.

${ALLOYS.map(a => `- ${a.of.map(q => itemOf(q)!.label).join(' + ')} → ${itemOf(a.out)!.label}`).join('\n')}
${Object.entries(SMELT).map(([a, b]) => `- ${itemOf(a)!.label} → ${itemOf(b)!.label}`).join('\n')}

Fuel, and for how many things one piece lasts: ${Object.entries(FUEL).map(([a, n]) => `${name(a)} ${n}`).join(', ')}.
`;
writeFileSync(join(import.meta.dirname, '..', 'docs', 'recipes.md'), text); console.log(`docs/recipes.md: ${RECIPES.length} recipes`);
