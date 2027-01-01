// A small world for tests, without a network: a pretend host, and time by hand.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';
import { ServerWorld } from '../server/world.ts';
import { Store } from '../server/store.ts';
import { Survival, type Body, type Host } from '../server/survival.ts';
import type { Place, Pvp, ToBrowser, ToServer } from '../src/net/protocol.ts';
import { DAY_PART, DAY_SECONDS } from '../src/net/protocol.ts';
import type { Slot } from '../src/sim/items.ts';
import { AIR, textToCell } from '../src/world/blocks.ts';
import type { DesignFile } from '../src/world/design.ts';

const dirs: string[] = []; after(() => { for (const d of dirs) rmSync(d, { recursive: true }); });
/** A world with a stone floor high in the air, 60 x 60, far from any village; Ann (1) and Bob (2) on it. */
export function arena(o: { pvp?: Pvp; dir?: string; village?: boolean; designs?: string[]; /** Designs that aren't in designs/. */ houses?: DesignFile[]; world?: string } = {}) {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'lorcraft-fight-')); if (!o.dir) dirs.push(dir);
  const store = new Store(dir), world = new ServerWorld(store, o.world ?? 'fightland', o.houses ?? (o.designs ?? []).map(n => JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8')))), at = new Map<number, Place>(), got: { to: number; m: ToBrowser }[] = [];
  const host: Host = { send: (to, m) => { got.push({ to, m }); }, tell: m => { got.push({ to: 0, m }); }, commit: (by, _seq, e, log) => world.change(e, by, log ?? true), refuse: () => {}, place: id => at.get(id) ?? null, move: (id, p) => { at.set(id, p); } };
  const life = new Survival(world, store, host, { death: 'keep', test: true, pvp: o.pvp ?? 'on' }), v = world.maker.sites.spawn();
  let X = v.x, Z = v.z; const Y = 200; if (!o.village) while (world.maker.sites.closest('village', X, Z, 150)) X += 40;
  const e: number[] = []; for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) e.push(X + x, Y - 1, Z + z, AIR, textToCell('stone')); if (!o.dir) assert.equal(world.change(e, 0), null);
  for (const [id, name] of [[1, 'Ann'], [2, 'Bob']] as const) { life.join(id, name, id === 1, store.one<{ life: string }>('SELECT life FROM players WHERE id = ?', id)?.life ?? null); at.set(id, [X + .5 + (id - 1) * 3, Y, Z + .5, Math.PI / 2, 0, 0]); }
  const ann = life.bodies.get(1)!, bob = life.bodies.get(2)!, say = (b: Body, m: ToServer): boolean => { b.hits = b.shot = -99; return life.hear(b.id, m); }; ann.safe = bob.safe = 0; let n = 0;
  const run = (seconds: number, each: () => void = () => {}): void => { for (let k = 0; k < seconds * 10; k++) { life.tick(.1); each(); } };
  return { life, world, store, at, got, ann, bob, say, run, X, Y, Z, dir, next: () => ++n, night: () => { life.time = DAY_SECONDS * (DAY_PART + .05); }, day: () => { life.time = DAY_SECONDS * .2; } };
}
export const hold = (b: Body, ...s: Slot[]): void => { b.bag.s.fill(null); s.forEach((q, i) => { b.bag.s[i] = q; }); };
