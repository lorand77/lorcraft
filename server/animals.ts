// Cows, sheep and chickens. Herds appear the first time somebody comes near, and stay: every animal is saved.
// Only animals near a player move.
import { ANIMALS } from '../src/sim/animals.ts';
import { hash, Rng } from '../src/gen/noise.ts';
import { AIR, blockId, defOf, idOf } from '../src/world/blocks.ts';
import type { Cells } from '../src/world/placement.ts';
import { solidBoxesOf } from '../src/world/shapes.ts';
import type { Store } from './store.ts';
import type { ServerWorld } from './world.ts';

export interface Animal { id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; flee: number; wait: number; walking: boolean; hurt: number; /** Goes up when it moves, turns or is hit. */ seen: number; saved: boolean }
const NEAR = 60, SQUARE = 48, GRASS = blockId('grass'), SNOW = blockId('snow');
/** Seconds of play until a square whose animals are all gone gets new ones. */
const AGAIN = 3600;

/** The height of the ground under a place, looking from a little above y; null: nothing to stand on within 4 blocks. */
export function groundAt(w: Cells, x: number, y: number, z: number, up = 1): number | null {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let by = Math.floor(y + 0.01) + up; by > y - 5; by--) {
    const c = w.get(bx, by, bz); if (!c) continue;
    if (defOf(c).kind === 'liquid') return by + 0.55;                         // they swim
    const boxes = solidBoxesOf(c, (a, b, d) => w.get(bx + a, by + b, bz + d)); if (boxes.length) return by + Math.max(...boxes.map(b => b[4])) / 16;
  }
  return null;
}

export class Animals {
  readonly all = new Map<number, Animal>();
  private readonly herds = new Map<string, number>(); private readonly newHerds: [number, number, number][] = [];
  private next = 1; private readonly gone: number[] = [];
  private readonly world: ServerWorld; private readonly store: Store;
  constructor(world: ServerWorld, store: Store) {
    this.world = world; this.store = store;
    for (const r of store.all<{ id: number; kind: number; x: number; y: number; z: number; hp: number }>('SELECT * FROM animals')) if (ANIMALS[r.kind]) { this.add(r.kind, r.x, r.y, r.z, r.hp, r.id).saved = true; }
    for (const r of store.all<{ gx: number; gz: number; time: number }>('SELECT * FROM herds')) this.herds.set(`${r.gx},${r.gz}`, r.time);
  }
  add(kind: number, x: number, y: number, z: number, hp = ANIMALS[kind].hp, id = this.next): Animal {
    this.next = Math.max(this.next, id + 1);
    const a: Animal = { id, kind, x, y, z, yaw: Math.random() * 6.28, hp, flee: 0, wait: Math.random() * 5, walking: false, hurt: 0, seen: 1, saved: false };
    this.all.set(id, a); return a;
  }
  remove(a: Animal): void { this.all.delete(a.id); this.gone.push(a.id); }

  /** New herds around a player: at most one square at a time. time: the world's clock. */
  populate(px: number, pz: number, time: number): void {
    const gx0 = Math.floor(px / SQUARE), gz0 = Math.floor(pz / SQUARE);
    for (let gx = gx0 - 1; gx <= gx0 + 1; gx++) for (let gz = gz0 - 1; gz <= gz0 + 1; gz++) {
      const k = `${gx},${gz}`, was = this.herds.get(k); if (was !== undefined && time - was < AGAIN) continue;
      this.herds.set(k, time); this.newHerds.push([gx, gz, time]);
      if (was !== undefined && [...this.all.values()].some(a => Math.floor(a.x / SQUARE) === gx && Math.floor(a.z / SQUARE) === gz)) return;
      const m = this.world.maker, r = new Rng(hash(m.seed + 500, gx, Math.floor(was ?? 0), gz)); if (!r.chance(0.5)) return;
      const kind = r.int(ANIMALS.length), x = (gx + 0.2 + r.next() * 0.6) * SQUARE, z = (gz + 0.2 + r.next() * 0.6) * SQUARE;
      for (let n = r.range(2, 4); n > 0; n--) {
        const ax = Math.floor(x + r.range(-5, 5)), az = Math.floor(z + r.range(-5, 5)), y = m.ground(ax, az), on = idOf(this.world.get(ax, y, az));
        const free = (u: number): boolean => { const c = this.world.get(ax, y + u, az); return c === AIR || defOf(c).kind === 'plant'; };
        if ((on === GRASS || on === SNOW) && free(1) && free(2)) this.add(kind, ax + 0.5, y + 1, az + 0.5);
      }
      return;
    }
  }
  /** dt: seconds since the last time. */
  tick(dt: number, players: readonly (readonly number[])[]): void {
    for (const a of this.all.values()) {
      if (!players.some(p => Math.abs(p[0] - a.x) < NEAR && Math.abs(p[2] - a.z) < NEAR)) continue;
      const k = ANIMALS[a.kind], w = this.world, under = groundAt(w, a.x, a.y, a.z, 0);
      if (a.hurt > 0) a.hurt -= dt;
      if (under === null || under < a.y - 0.02) { const y = Math.max(under ?? a.y - 8 * dt, a.y - 8 * dt); a.y = y; a.seen++; a.saved = false; if (y < -64) this.remove(a); continue; }
      if (under > a.y) { a.y = under; a.seen++; }
      a.flee -= dt; a.wait -= dt;
      if (a.wait <= 0 && a.flee <= 0) { a.walking = !a.walking && Math.random() < 0.7; a.wait = a.walking ? 1.5 + Math.random() * 3 : 2 + Math.random() * 6; a.yaw += (Math.random() - 0.5) * 3; a.seen++; }
      if (!a.walking && a.flee <= 0) continue;
      const v = a.flee > 0 ? k.run : k.walk, dx = Math.sin(a.yaw), dz = -Math.cos(a.yaw), x = a.x + dx * v * dt, z = a.z + dz * v * dt, front = k.half + 0.1;
      const g = groundAt(w, a.x + dx * (front + v * dt), a.y, a.z + dz * (front + v * dt)), here = groundAt(w, x, a.y, z);
      const wet = defOf(w.get(Math.floor(x + dx * front), Math.floor((g ?? a.y) - 0.1), Math.floor(z + dz * front))).kind === 'liquid', was = defOf(w.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z))).kind === 'liquid';
      if (g === null || here === null || g > a.y + 1.05 || here > a.y + 1.05 || g < a.y - 2.1 || (wet && !was)) { a.yaw += 1.6 + Math.random() * 1.6; a.seen++; continue; }
      a.x = x; a.z = z; if (here > a.y) a.y = here; a.seen++; a.saved = false;
    }
  }
  /** Somebody at (x, z) hits it. */
  hit(a: Animal, x: number, z: number, damage: number): boolean {
    a.hp -= damage; a.saved = false; a.hurt = 0.4; a.seen++; a.flee = 4 + Math.random() * 2; a.yaw = Math.atan2(a.x - x, -(a.z - z)) + (Math.random() - 0.5) * 0.8;
    if (a.hp <= 0) { this.remove(a); return true; }
    return false;
  }
  /** Called inside the server's save. */
  write(): void {
    for (const id of this.gone.splice(0)) this.store.run('DELETE FROM animals WHERE id = ?', id);
    for (const a of this.all.values()) if (!a.saved) { a.saved = true; this.store.run('INSERT OR REPLACE INTO animals VALUES (?, ?, ?, ?, ?, ?)', a.id, a.kind, a.x, a.y, a.z, a.hp); }
    for (const [gx, gz, t] of this.newHerds.splice(0)) this.store.run('INSERT OR REPLACE INTO herds VALUES (?, ?, ?)', gx, gz, t);
  }
}
