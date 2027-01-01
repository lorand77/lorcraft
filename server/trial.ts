// "Try it" in the designer: a saved design in a small survival world of its own that is thrown away afterwards, with its traps,
// chests and animals. tools/designStore.ts starts this file as a process beside the design server and passes the connection on.
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { PLAINS, SEA, spot } from '../src/gen/land.ts';
import type { SiteKind } from '../src/gen/sites.ts';
import { MAX_MESSAGE, type Place } from '../src/net/protocol.ts';
import { AIR, blockId, defOf, isLiquid } from '../src/world/blocks.ts';
import { fileToDesign, pasteEdits, type Design, type DesignFile } from '../src/world/design.ts';
import { boxesOf } from '../src/world/shapes.ts';
import { Live } from './live.ts';
import { Store, type PlayerRow } from './store.ts';
import { ServerWorld } from './world.ts';

const GRASS = blockId('grass'), DIRT = blockId('dirt'), STONE = blockId('stone');
/** Flat ground on every side of the building, and how much air above it. */
const ROOM = 14, SKY = 26;
const open = (c: number): boolean => c === AIR || defOf(c).kind === 'door' || defOf(c).kind === 'gate' || !boxesOf(c, () => AIR).length && !isLiquid(c);

/** Where you walk into a design (0 north, 1 east, 2 south, 3 west) and how deep it has to stand in the ground for that: first a door or gate in an outer wall, then
 *  an opening two blocks high, the outermost and the south side before the others. -1: it stands on the ground, not in it. */
export function wayIn(d: Design): { way: number; deep: number; /** Which block of that side. */ at: number } {
  const at = (x: number, y: number, z: number): number => d.cells[x + z * d.w + y * d.w * d.l], sides = [2, 1, 3, 0];
  const entry = (c: number): boolean => defOf(c).kind === 'door' || defOf(c).kind === 'gate', row = (way: number, inside: number): [number, number][] => way % 2 ? Array.from({ length: d.l }, (_, z) => [way === 1 ? d.w - 1 - inside : inside, z]) : Array.from({ length: d.w }, (_, x) => [x, way === 2 ? d.l - 1 - inside : inside]);
  for (const door of [true, false]) for (const inside of door ? [0, 1, 2] : [0]) for (const way of sides) for (let y = door ? 0 : 1; y < (door ? d.h : d.h - 1); y++) {
    if (inside >= (way % 2 ? d.w : d.l)) continue; const half = (way % 2 ? d.l : d.w) >> 1;
    const ways = row(way, inside).flatMap(([x, z], i) => (door ? entry(at(x, y, z)) : open(at(x, y, z)) && open(at(x, y + 1, z))) ? [i] : []).sort((a, b) => Math.abs(a - half) - Math.abs(b - half));
    if (ways.length) return { at: ways[0], way, deep: d.site === 'stall' && at(d.w >> 1, 0, d.l >> 1) === AIR ? -1 : Math.max(0, y - 1) };
  }
  return { way: 2, deep: 0, at: d.w >> 1 };
}

export class Trial {
  readonly store: Store; readonly world: ServerWorld; readonly live: Live; readonly name: string;
  /** Blocks between the lowest layer and the grass. null: as `wayIn` says. */
  deep: number | null;
  /** The middle of the flat place, and the height of its grass. */
  readonly x: number; readonly y: number; readonly z: number;
  private start: Place = [0, 0, 0, 0, 0, 0]; private box: [number, number, number, number, number, number] | null = null; private readonly read: () => DesignFile;

  constructor(dir: string, name: string, read: () => DesignFile, deep: number | null = null) {
    this.name = name; this.read = read; this.deep = deep;
    this.store = new Store(dir); this.world = new ServerWorld(this.store, 'try', []);
    this.live = new Live(this.world, this.store, 'survival', { test: true, death: 'keep', tp: 'anywhere', trial: { start: () => this.start, again: how => this.again(how) } });
    const d = fileToDesign(read()); [this.x, this.y, this.z] = this.meadow((Math.max(d.w, d.l) >> 1) + ROOM); this.build();
  }
  /** Open grassland, as flat as there is some nearby, away from villages and the like. Always the same one for the same size. */
  private meadow(r: number): [number, number, number] {
    const m = this.world.maker, v = m.sites.spawn(), o = spot(), towns: SiteKind[] = ['village', 'city', 'crater', 'tombs', 'treasure']; let best: [number, number, number] = [v.x, 0, v.z], least = Infinity;
    for (let k = 40; k < 4000 && least > 2; k++) {
      const d = 26 * Math.sqrt(k), x = Math.round(v.x + Math.cos(k * 2.4) * d), z = Math.round(v.z + Math.sin(k * 2.4) * d); if (m.land.biome(m.land.at(x, z, o), x, z, 0) !== PLAINS) continue;
      let lo = Infinity, hi = -Infinity, sum = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const h = m.ground(x + a * r, z + b * r); lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; }
      if (lo < SEA + 2 || hi - lo >= least || towns.some(q => m.sites.closest(q, x, z, r + 70)) || m.sites.openMine(x, z, r + 30)) continue;
      least = hi - lo; best = [x, Math.round(sum / 9), z];
    }
    return best;
  }
  /** Makes the ground flat and puts the design on it, as it is saved now. Only what differs is changed, also what somebody broke or built here. */
  private build(): void {
    const d = fileToDesign(this.read()), way = wayIn(d), deep = this.deep ?? way.deep, G = this.y, x0 = this.x - (d.w >> 1), z0 = this.z - (d.l >> 1), y0 = G - deep, w = this.world;
    const flat = (_x: number, y: number, _z: number): number => y > G ? AIR : y === G ? GRASS : y > G - 4 ? DIRT : STONE;
    const put = new Map<string, number>(); for (const e of pasteEdits({ get: flat }, d, [x0, y0, z0], true)) put.set(`${e.x},${e.y},${e.z}`, e.to);
    const b = this.box, box = this.box = [Math.min(x0 - ROOM, b?.[0] ?? Infinity), Math.min(y0 - 3, G - 8, b?.[1] ?? Infinity), Math.min(z0 - ROOM, b?.[2] ?? Infinity), Math.max(x0 + d.w - 1 + ROOM, b?.[3] ?? -Infinity), Math.max(y0 + d.h + 3, G + SKY, b?.[4] ?? -Infinity), Math.max(z0 + d.l - 1 + ROOM, b?.[5] ?? -Infinity)];
    this.live.life!.clear(box); this.live.life!.seal(d.site === 'vault' ? [[x0, y0, z0, x0 + d.w - 1, y0 + d.h - 1, z0 + d.l - 1]] : []); const e: number[] = [];
    for (let y = box[1]; y <= box[4]; y++) for (let z = box[2]; z <= box[5]; z++) for (let x = box[0]; x <= box[3]; x++) { if (!w.inside(x, y, z)) continue; const from = w.get(x, y, z), to = put.get(`${x},${y},${z}`) ?? flat(x, y, z); if (from !== to && defOf(from).breakable && defOf(to).breakable) e.push(x, y, z, from, to); }
    // Not through Survival.commit: like a building the world made, its water and sand rest until somebody changes something beside them.
    for (let i = 0; i < e.length; i += 5000) { const why = this.live.commit(0, 0, e.slice(i, i + 5000), false); if (why) throw new Error(why); }
    const far = 6, q = way.way, sx = q === 1 ? x0 + d.w + far : q === 3 ? x0 - 1 - far : x0 + way.at, sz = q === 2 ? z0 + d.l + far : q === 0 ? z0 - 1 - far : z0 + way.at; this.start = [sx + .5, G + 1, sz + .5, ((q + 2) & 3) * Math.PI / 2, 0, 0];
  }
  /** Everything as new, and everybody in front of it. how: 'deeper', 'higher', or nothing. */
  again(how = ''): string {
    const d = fileToDesign(this.read()), auto = wayIn(d).deep; let n = this.deep ?? auto; if (how) { n = Math.max(-1, Math.min(d.h, n + (how === 'deeper' ? 1 : -1))); this.deep = n === auto ? null : n; }
    this.build(); this.store.run('UPDATE players SET at = ?', JSON.stringify(this.start)); this.live.bring(k => { const p: Place = [...this.start]; p[k ? 0 : 2] += k; return p; });
    return how ? `${n < 0 ? 'On the ground' : n ? `${n} ${n === 1 ? 'block' : 'blocks'} deep in the ground` : 'Its lowest layer is level with the grass'}` : 'As new';
  }
  /** The player behind this browser: every browser (your PC, your phone) is somebody else. */
  player(key: string): PlayerRow {
    const find = (): PlayerRow | undefined => this.store.one<PlayerRow>('SELECT id, name, key, pass, admin, at, life, look, banned FROM players WHERE key = ?', key); let p = find();
    if (!p) { const n = this.store.one<{ n: number }>('SELECT COUNT(*) AS n FROM players')!.n; this.store.run('INSERT INTO players (name, key, pass, admin, at, created) VALUES (?, ?, ?, 1, ?, ?)', n ? `Tester ${n + 1}` : 'Tester', key, '', JSON.stringify(this.start), Date.now()); p = find()!; }
    return p;
  }
  stop(): void { this.live.stop(); this.store.close(); }
}

/** Seconds without anybody until the world is thrown away. */
const ALONE = 60;
if (import.meta.main) {
  const [name, file, deep] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), 'lorcraft-try-'));
  const read = (): DesignFile => JSON.parse(readFileSync(file, 'utf8')) as DesignFile, age = (): number => { try { return statSync(file).mtimeMs; } catch { return built; } }; let built = 0; built = age();
  let trial: Trial | null = null; const end = (): void => { try { trial?.stop(); } catch (e) { console.error(e); } rmSync(dir, { recursive: true, force: true }); process.exit(0); };
  try { trial = new Trial(dir, name, read, deep ? Number(deep) : null); } catch (e) { process.send?.({ error: (e as Error).message }); rmSync(dir, { recursive: true, force: true }); process.exit(1); }
  const t = trial, sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: false }), server = createServer((_, res) => { res.writeHead(404); res.end(); });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy()); const q = new URL(req.url ?? '/', 'http://x').searchParams, who = q.get('who') ?? ''; if (!/^[a-z0-9]{6,40}$/.test(who)) { socket.destroy(); return; }
    sockets.handleUpgrade(req, socket, head, ws => {
      if (age() !== built) { built = age(); try { t.again(); } catch (e) { console.error(e); } }                          // saved again since: the new one
      t.live.join(ws, t.player(who), q.get('epoch') ?? '', Number(q.get('rev') ?? -1), q.has('free'));
    });
  });
  let alone = 0, told = t.deep; setInterval(() => { try { t.live.save(); } catch (e) { console.error(e); } alone = t.live.online ? 0 : alone + 1; if (t.deep !== told) process.send?.({ deep: told = t.deep }); if (alone > ALONE) end(); }, 1000);
  for (const s of ['SIGINT', 'SIGTERM', 'disconnect'] as const) process.on(s, end);
  server.listen(0, '127.0.0.1', () => process.send?.({ port: (server.address() as AddressInfo).port }));
}
