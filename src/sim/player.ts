// The player's body: walking, jumping, swimming, climbing, flying, and bumping into block shapes.
// Fixed 60 steps a second; no drawing or browser code, so the server can run the same thing later.
import { defOf, DX, DZ, idOf, prop } from '../world/blocks.ts';
import { LIQUID_HIGH, solidBoxesOf } from '../world/shapes.ts';
import type { World } from '../world/world.ts';

export const DT = 1 / 60;
export const TUNE = {
  half: 0.3, tall: 1.8, eye: 1.62, sneakEye: 1.42,
  gravity: 32, jump: 9.2, walk: 4.3, sprint: 5.8, sneak: 1.5, guard: 1.5,
  fly: 11, flyFast: 24, step: 0.6,
  swim: 2.4, climb: 2.6, drift: 1.3, /** So much of your speed is left in a cobweb. */ web: 0.18,
  groundGrip: 16, airGrip: 5, flyGrip: 9,          // how fast the speed follows the keys
};
export interface Intent { forward: number; side: number; jump: boolean; down: boolean; sprint: boolean; yaw: number; /** Jump by itself against a block (phones). */ hop?: boolean }

type Solid = [number, number, number, number, number, number];

export class Player {
  x = 0.5; y = 64; z = 0.5;                         // middle of the feet
  px = 0.5; py = 64; pz = 0.5;                      // one step earlier, for smooth drawing
  vx = 0; vy = 0; vz = 0;
  onGround = false; flying = false; sneaking = false; /** Behind a shield: slower. */ guarding = false; inWater = false; eyesInWater = false; onLadder = false; /** In a cobweb: hardly gets anywhere, and falls slowly. */ inWeb = false;
  /** Left-over height after walking up a step; the camera catches up smoothly. */
  lift = 0;
  private readonly solids: Solid[] = [];
  readonly world: World;
  constructor(world: World) { this.world = world; }

  teleport(x: number, y: number, z: number): void {
    this.x = this.px = x; this.y = this.py = y; this.z = this.pz = z; this.vx = this.vy = this.vz = this.lift = 0;
  }
  get eyeHeight(): number { return this.sneaking ? TUNE.sneakEye : TUNE.eye; }

  /** All solid boxes near the space between two corners. */
  private collect(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid[] {
    const out = this.solids, w = this.world;
    out.length = 0;
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++)
      for (let y = Math.floor(y0) - 1; y <= Math.floor(y1); y++) {              // one lower: fences are 1.5 high
        if (x < -w.half || x >= w.half || z < -w.half || z >= w.half || y < w.minY || !w.ready(x, z)) { out.push([x, y, z, x + 1, y + 1, z + 1]); continue; }  // edge of the world, or not loaded yet
        const c = w.get(x, y, z);
        if (c) for (const b of solidBoxesOf(c, (dx, dy, dz) => w.get(x + dx, y + dy, z + dz)))
          out.push([x + b[0] / 16, y + b[1] / 16, z + b[2] / 16, x + b[3] / 16, y + b[4] / 16, z + b[5] / 16]);
      }
    return out;
  }
  /** How far the body at p can really move along one axis (0 x, 1 y, 2 z). */
  private clip(solids: Solid[], p: number[], axis: number, d: number): number {
    if (d === 0) return 0;
    const h = TUNE.half, lo = [p[0] - h, p[1], p[2] - h], hi = [p[0] + h, p[1] + TUNE.tall, p[2] + h], e = 1e-7;
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    for (const s of solids) {
      if (hi[a] <= s[a] + e || lo[a] >= s[a + 3] - e || hi[b] <= s[b] + e || lo[b] >= s[b + 3] - e) continue;
      if (d > 0 && hi[axis] <= s[axis] + e) d = Math.max(0, Math.min(d, s[axis] - hi[axis]));
      else if (d < 0 && lo[axis] >= s[axis + 3] - e) d = Math.min(0, Math.max(d, s[axis + 3] - lo[axis]));
    }
    return d;
  }
  private slide(solids: Solid[], from: number[], dx: number, dy: number, dz: number): number[] {
    const p = [...from];
    p[1] += this.clip(solids, p, 1, dy);
    const xFirst = Math.abs(dx) >= Math.abs(dz);
    if (xFirst) p[0] += this.clip(solids, p, 0, dx);
    p[2] += this.clip(solids, p, 2, dz);
    if (!xFirst) p[0] += this.clip(solids, p, 0, dx);
    return p;
  }
  private bodyTouches(test: (cell: number) => boolean, y0: number, y1: number): boolean {
    const h = TUNE.half - 0.01;
    for (let x = Math.floor(this.x - h); x <= Math.floor(this.x + h); x++) for (let z = Math.floor(this.z - h); z <= Math.floor(this.z + h); z++)
      for (let y = Math.floor(this.y + y0); y <= Math.floor(this.y + y1); y++) if (test(this.world.get(x, y, z))) return true;
    return false;
  }

  step(i: Intent): void {
    const T = TUNE, w = this.world;
    this.px = this.x; this.py = this.y; this.pz = this.z;
    this.lift *= 0.75; if (this.lift < 0.001) this.lift = 0;
    const bx = Math.floor(this.x), bz = Math.floor(this.z), cell = (y: number): number => w.get(bx, Math.floor(y), bz);
    const liquidAt = (y: number): boolean => { const c = cell(y); if (defOf(c).kind !== 'liquid') return false; const l = prop(c, 'level'); return l === 0 || l === 8 || (y - Math.floor(y)) * 16 < LIQUID_HIGH[l]; };
    this.inWater = liquidAt(this.y + 0.4);
    this.eyesInWater = liquidAt(this.y + this.eyeHeight);
    this.onLadder = !this.flying && this.bodyTouches(c => defOf(c).kind === 'ladder', 0, 1);
    this.inWeb = !this.flying && this.bodyTouches(c => defOf(c).kind === 'web', 0, 1.7);
    this.sneaking = i.down && !this.flying && !this.inWater;

    // Sideways speed the keys ask for.
    const n = Math.max(1, Math.hypot(i.forward, i.side)), f = i.forward / n, s = i.side / n;
    const top = this.flying ? (i.sprint ? T.flyFast : T.fly) : this.sneaking ? T.sneak : this.guarding ? T.guard : (i.sprint && i.forward > 0 ? T.sprint : T.walk) * (this.inWater ? 0.55 : 1) * (this.inWeb ? T.web : 1);
    const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw), grip = this.flying ? T.flyGrip : this.onGround || this.inWater || this.onLadder ? T.groundGrip : T.airGrip;
    const k = 1 - Math.exp(-grip * DT);
    let pushX = 0, pushZ = 0;                                                    // running water and lava take you along
    const run = cell(this.y + 0.1), low = defOf(run).kind === 'liquid' && !this.flying ? prop(run, 'level') : 0;
    if (low) for (let q = 0; q < 4; q++) {
      const c = w.get(bx + DX[q], Math.floor(this.y + 0.1), bz + DZ[q]), l = idOf(c) === idOf(run) ? prop(c, 'level') & 7 : c === 0 ? 8 : -1;
      if (l >= 0) { pushX += DX[q] * (l - (low & 7)); pushZ += DZ[q] * (l - (low & 7)); }
    }
    const push = Math.hypot(pushX, pushZ); if (push) { pushX *= T.drift / push; pushZ *= T.drift / push; }
    this.vx += ((sin * f + cos * s) * top + pushX - this.vx) * k;
    this.vz += ((-cos * f + sin * s) * top + pushZ - this.vz) * k;

    if (this.flying) this.vy += (((i.jump ? 1 : 0) - (i.down ? 1 : 0)) * top * 0.8 - this.vy) * k;
    else if (this.inWater) this.vy = i.jump ? Math.min(this.vy + 22 * DT, T.swim * 1.4) : Math.max(this.vy < -4 ? this.vy * 0.85 : this.vy - 9 * DT, -T.swim);
    else if (this.onLadder) this.vy = i.jump || i.forward > 0 ? T.climb : i.down ? 0 : Math.max(this.vy - T.gravity * DT, -3);
    else {
      if (i.jump && this.onGround) this.vy = T.jump * (this.inWeb ? 0.4 : 1);
      this.vy = Math.max(this.inWeb ? -1.2 : -60, this.vy - T.gravity * DT);
    }

    let dx = this.vx * DT, dz = this.vz * DT;
    const dy = this.vy * DT, r = T.half, at = [this.x, this.y, this.z];
    const solids = this.collect(this.x - r - Math.abs(dx), this.y - Math.abs(dy) - T.step, this.z - r - Math.abs(dz),
      this.x + r + Math.abs(dx), this.y + T.tall + Math.abs(dy) + 1.1, this.z + r + Math.abs(dz));
    const hasFloor = (x: number, z: number): boolean => this.clip(solids, [x, this.y, z], 1, -T.step) > -T.step;
    if (this.sneaking && this.onGround) {                                        // sneaking: don't step off an edge
      if (!hasFloor(this.x + dx, this.z)) { dx = 0; this.vx = 0; }
      if (!hasFloor(this.x + dx, this.z + dz)) { dz = 0; this.vz = 0; }
    }

    let p = this.slide(solids, at, dx, dy, dz);
    const landed = dy < 0 && p[1] > at[1] + dy + 1e-9;
    const blocked = Math.abs(p[0] - at[0] - dx) > 1e-9 || Math.abs(p[2] - at[2] - dz) > 1e-9;
    let hop = false;
    if (blocked && (this.onGround || landed) && !this.flying) {                  // walk up stairs and slabs without jumping
      const up = this.clip(solids, at, 1, T.step), q = this.slide(solids, [at[0], at[1] + up, at[2]], dx, 0, dz);
      q[1] += this.clip(solids, q, 1, -up);
      if (Math.hypot(q[0] - at[0], q[2] - at[2]) > Math.hypot(p[0] - at[0], p[2] - at[2]) + 1e-6 && q[1] >= p[1] - 1e-6) {
        this.lift += q[1] - p[1]; this.py += q[1] - p[1];
        p = q;
      } else if (i.hop && !this.inWater && !this.sneaking) {
        const high = this.clip(solids, at, 1, 1.1), over = this.slide(solids, [at[0], at[1] + high, at[2]], dx, 0, dz);
        if (high > 1.02 && Math.hypot(over[0] - at[0], over[2] - at[2]) > Math.hypot(p[0] - at[0], p[2] - at[2]) + 1e-3) hop = true;
      }
    }
    if (this.inWater && i.jump && blocked) this.vy = 6.5;                        // climb out at the shore
    else if (Math.abs(p[1] - at[1] - dy) > 1e-9 && !(p[1] > at[1] && dy <= 0 && !landed)) this.vy = 0;
    if (Math.abs(p[0] - at[0] - dx) > 1e-9) this.vx = 0;
    if (Math.abs(p[2] - at[2] - dz) > 1e-9) this.vz = 0;
    if (hop) this.vy = T.jump * 0.95;
    this.onGround = landed;
    [this.x, this.y, this.z] = p;
    if (this.flying && landed && i.down) this.flying = false;                    // fly down onto the ground: walk again
  }
}
