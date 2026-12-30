// The light of a torch (or anything else that glows) in somebody's hand. Blocks know their light from when their faces were made, far too slow for
// a light that walks. So the graphics card adds this one: brighter the nearer, and a small map around each holder says how much further than
// straight the light has to go to a cell, so that it stops at walls and comes weaker around corners. Only for show: the rules ask the world's own light.
import { blockId, hasBlock, OPAQUE } from '../world/blocks.ts';
import { GLOW, STOPS } from '../world/light.ts';
import type { World } from '../world/world.ts';

/** How many hands can shine at once, and how wide each map is (light reaches 15 at most). */
export const HANDS = 4, WIDE = 32;
const MID = WIDE / 2, LAYER = WIDE * WIDE, NEVER = 255;
const DX = [1, -1, 0, 0, 0, 0], DY = [0, 0, 1, -1, 0, 0], DZ = [0, 0, 0, 0, 1, -1];

/** How strongly a thing shines in the hand, 0 to 15: as strong as when it stands there. */
export function glowOf(item: string | undefined): number { return !item ? 0 : item === 'lava_bucket' ? 15 : hasBlock(item) ? GLOW[blockId(item)] : 0; }

export interface Shining { x: number; y: number; z: number; level: number }

export class HandLight {
  x = 0; y = 0; z = 0; level = 0;
  /** The cell at the corner of the map. */
  readonly corner = [NaN, NaN, NaN];
  /** For every cell around: the steps the light loses on top of the straight way there. */
  readonly map = new Uint8Array(LAYER * WIDE);
  /** The map changed and is not on the graphics card yet. */
  fresh = false;
  private version = -1; private when = 0; private readonly cost = new Uint8Array(LAYER * WIDE); private readonly queue: number[] = [];

  /** version: goes up when blocks change; then the map is made again, but not more than 8 times a second. */
  put(w: World, at: Shining, version: number, now: number): void {
    const same = at.level === this.level; this.x = at.x; this.y = at.y; this.z = at.z; this.level = at.level;
    const a = Math.floor(at.x) - MID, b = Math.floor(at.y) - MID, c = Math.floor(at.z) - MID, k = this.corner;
    if (same && a === k[0] && b === k[1] && c === k[2] && (version === this.version || now - this.when < 125)) return;
    k[0] = a; k[1] = b; k[2] = c; this.version = version; this.when = now; this.fill(w);
  }
  private fill(w: World): void {
    const { cost, queue: q, map } = this, [a, b, c] = this.corner; cost.fill(NEVER); map.fill(NEVER); q.length = 0;
    const first = MID + MID * WIDE + MID * LAYER; cost[first] = 0; q.push(first);
    for (let n = 0; n < q.length; n++) {
      const i = q[n], x = i % WIDE, y = (i / WIDE | 0) % WIDE, z = i / LAYER | 0, was = cost[i]; map[i] = was - Math.abs(x - MID) - Math.abs(y - MID) - Math.abs(z - MID);
      for (let d = 0; d < 6; d++) {
        const u = x + DX[d], v = y + DY[d], t = z + DZ[d], e = (u - MID) ** 2 + (v - MID) ** 2 + (t - MID) ** 2; if (e > 240) continue;          // round, and never over the edge of the map
        const j = u + v * WIDE + t * LAYER; if (was + 1 >= cost[j]) continue;
        const cell = w.get(a + u, b + v, c + t); if (OPAQUE[cell]) continue;
        const stop = STOPS[cell], far = was + 1 + (stop < 15 ? stop : 0); if (far >= cost[j]) continue;
        const more = far - Math.abs(u - MID) - Math.abs(v - MID) - Math.abs(t - MID); if (more + Math.sqrt(e) > this.level + 1) continue;        // nothing left
        cost[j] = far; if (stop < 15) q.push(j); else map[j] = more;            // stairs and slabs: lit, but nothing goes through
      }
    }
    this.fresh = true;
  }
  /** The light that comes to a place, 0 to 15. */
  at(x: number, y: number, z: number): number {
    const r = this.level - Math.hypot(x - this.x, y - this.y, z - this.z); if (r <= 0) return 0;
    const u = Math.floor(x) - this.corner[0], v = Math.floor(y) - this.corner[1], t = Math.floor(z) - this.corner[2]; if (u < 0 || v < 0 || t < 0 || u >= WIDE || v >= WIDE || t >= WIDE) return 0;
    return Math.max(0, r - this.map[u + v * WIDE + t * LAYER]);
  }
}

/** All hands that shine now. A holder keeps their map as long as they shine, so walking makes one new map now and then and not many. */
export class HandLights {
  readonly all: HandLight[] = Array.from({ length: HANDS }, () => new HandLight()); private readonly whose: string[] = Array(HANDS).fill('');
  /** who: a name for each holder, the most important first. */
  put(w: World, who: readonly (Shining & { who: string })[], version: number, now = performance.now()): void {
    const now4 = who.slice(0, HANDS);
    for (let i = 0; i < HANDS; i++) if (!now4.some(q => q.who === this.whose[i])) { this.whose[i] = ''; this.all[i].level = 0; }
    for (const q of now4) { let i = this.whose.indexOf(q.who); if (i < 0) { i = this.whose.indexOf(''); this.whose[i] = q.who; } this.all[i].put(w, q, version, now); }
  }
  at(x: number, y: number, z: number): number { let l = 0; for (const h of this.all) if (h.level) l = Math.max(l, h.at(x, y, z)); return l; }
}
