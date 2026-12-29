// A picture of a world from above plus a cut through it, for judging the generator. For us, never in the game: seed maps
// are cheating. Run: npm run map -- [name] [blocks across]
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { WorldMaker } from '../src/gen/generate.ts';
import { BIOMES, spot } from '../src/gen/land.ts';
import { seedOf } from '../src/gen/noise.ts';
import { RULES, type SiteKind } from '../src/gen/sites.ts';

function png(file: string, w: number, h: number, rgb: Uint8Array): void {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = (b: Buffer): number => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
  const part = (type: string, data: Buffer): Buffer => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(data.length); e.writeUInt32BE(crc(b)); return Buffer.concat([n, b, e]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
const name = process.argv[2] ?? 'lorcraft', across = Number(process.argv[3] ?? 4000), N = 900, step = across / N;
const maker = new WorldMaker(seedOf(name)), o = spot(), rgb = new Uint8Array(N * N * 3), count = new Array(BIOMES.length).fill(0) as number[];
const COLOR = [[40, 80, 160], [70, 130, 210], [230, 215, 160], [140, 190, 90], [60, 130, 50], [130, 170, 80], [50, 100, 80], [235, 240, 245], [225, 195, 120], [135, 130, 125], [250, 250, 252]];
const origin = maker.sites.spawn(), left = origin.x - across / 2, up = origin.z - across / 2;
let last = 0;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = Math.floor(left + i * step), z = Math.floor(up + j * step), h = maker.land.at(x, z, o).h, b = maker.land.biome(o, x, z, 0), light = h < 62 ? 0.55 + (h - 20) / 90 : 0.8 + (h - 62) / 260 + Math.max(-0.35, Math.min(0.35, (h - last) * 0.09 / Math.sqrt(step / 4)));
  last = h; count[b]++;
  for (let k = 0; k < 3; k++) rgb[(i + j * N) * 3 + k] = Math.max(0, Math.min(255, COLOR[b][k] * light));
}
const DOT: Record<string, number[]> = { village: [255, 0, 0], mine: [0, 0, 0], crater: [255, 0, 255], vault: [0, 255, 255], ghost: [150, 0, 0], castle: [255, 140, 0], tombs: [120, 60, 0], ship: [255, 255, 0], treasure: [255, 200, 0], city: [120, 0, 255], spare_big: [255, 255, 255], spare_small: [200, 200, 200], spare_high: [255, 180, 220], spare_deep: [0, 120, 120], spare_sea: [180, 255, 0] };
const lines: string[] = [];
for (const k of Object.keys(RULES) as SiteKind[]) {
  const all = maker.sites.near(k, left, up, left + across, up + across);
  lines.push(`${k.padEnd(9)} ${String(all.length).padStart(4)}   per km2 ${(all.length / (across / 1000) ** 2).toFixed(1)}`);
  if (DOT[k]) for (const s of all) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const i = Math.floor((s.x - left) / step) + a, j = Math.floor((s.z - up) / step) + b; if (i >= 0 && j >= 0 && i < N && j < N) rgb.set(DOT[k], (i + j * N) * 3); }
}
mkdirSync(new URL('../shots/', import.meta.url), { recursive: true });
png(new URL(`../shots/map-${name}.png`, import.meta.url).pathname, N, N, rgb);
console.log(`world "${name}": start at ${origin.x} ${origin.y} ${origin.z}, ${across} blocks across`);
console.log(BIOMES.map((b, i) => `${b} ${(count[i] / N / N * 100).toFixed(1)}%`).join(', ')); console.log(lines.join('\n'));
// a cut through the start: 300 blocks wide, 3 pixels per block
const W = 304, Q = 3, cut = new Uint8Array(W * Q * 320 * Q * 3), PAINT: Record<string, number[]> = { air: [200, 225, 250], stone: [128, 128, 130], dirt: [128, 90, 62], grass: [90, 160, 60], sand: [220, 205, 156], sandstone: [205, 185, 130], water: [60, 110, 200], lava: [250, 120, 30], granite: [160, 120, 105], limestone: [190, 182, 160], basalt: [75, 75, 85], deep_rock: [20, 20, 25], snow: [250, 250, 255], gravel: [130, 125, 122], coal_ore: [20, 20, 20], iron_ore: [220, 180, 150], copper_ore: [230, 120, 60], gold_ore: [255, 220, 40], diamond_ore: [90, 240, 240], oak_leaves: [60, 120, 40], spruce_leaves: [40, 80, 55], birch_leaves: [110, 150, 60], amethyst: [150, 90, 220], fossil: [255, 245, 200], nickel_ore: [190, 190, 120], silver_ore: [225, 235, 245], aluminium_ore: [180, 195, 210], emerald_ore: [40, 200, 90] };
const { defOf } = await import('../src/world/blocks.ts');
const t0 = performance.now(); let cols = 0;
for (let i = 0; i < W; i += 16) {
  const cx = (origin.x - W / 2 + i) >> 4, { cells } = maker.column(cx, origin.z >> 4); cols++;
  for (let x = 0; x < 16; x++) for (let y = 0; y < 320; y++) {
    const c = PAINT[defOf(cells[x | 8 << 4 | y << 8] ?? 0).name] ?? [170, 110, 60];
    for (let a = 0; a < Q; a++) for (let b = 0; b < Q; b++) cut.set(c, ((i + x) * Q + a + ((319 - y) * Q + b) * W * Q) * 3);
  }
}
console.log(`${((performance.now() - t0) / cols).toFixed(1)} ms per column`);
png(new URL(`../shots/cut-${name}.png`, import.meta.url).pathname, W * Q, 320 * Q, cut);
