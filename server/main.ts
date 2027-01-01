// npm start. Settings come from the environment (docs/setup.md). --build: everybody builds freely, no survival.
// --test: survival with test commands in the chat for whoever runs the server. Such a world is thrown away one day, so nobody checks whether its land stays the same.
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { LandChanged, startServer } from './server.ts';

const here = (p: string): string => fileURLToPath(new URL(`../${p}`, import.meta.url));
const open = process.argv.includes('--host'), host = open ? '0.0.0.0' : process.env.LORCRAFT_HOST ?? '127.0.0.1';
const build = process.argv.includes('--build') || process.env.LORCRAFT_MODE === 'build', test = process.argv.includes('--test');
const s = await startServer({ data: process.env.LORCRAFT_DATA ?? here('data/online'), designs: process.env.LORCRAFT_DESIGNS ?? here('designs'), dist: process.env.LORCRAFT_DIST ?? here('dist'), port: Number(process.env.PORT ?? 5180), host, world: process.env.LORCRAFT_WORLD,
  mode: build ? 'build' : 'survival', death: process.env.LORCRAFT_DEATH === 'keep' ? 'keep' : 'grave', pvp: process.env.LORCRAFT_PVP === 'off' || process.env.LORCRAFT_PVP === 'villages' ? process.env.LORCRAFT_PVP : 'on', test, land: !test }).catch((e: unknown) => { console.error(e instanceof LandChanged ? e.message : e); process.exit(1); });
// Whoever knows the name can draw a map of the whole world, so one that was drawn by lot is never printed.
console.log(`LorCraft, ${process.env.LORCRAFT_WORLD === s.world.name ? `world "${s.world.name}"` : 'a world with a secret name'}, ${build ? 'building freely' : 'survival'}${test ? ', TEST COMMANDS ON: /give /time /heal /hurt /xp /animal /village /city /ship /treasure /tomb /castle /ghost /nest /horse' : ''}\n  here:        http://localhost:${s.port}/`);
if (open) for (const l of Object.values(networkInterfaces())) for (const a of l ?? []) if (a.family === 'IPv4' && !a.internal) console.log(`  from others: http://${a.address}:${s.port}/`);
console.log(`  invite code for new players: ${s.invite}   (whoever joins first runs the server)`);
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { if (stopping) return; stopping = true; console.log('Saving...'); void s.stop().then(() => process.exit(0)); });
