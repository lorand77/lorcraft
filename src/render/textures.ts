// All block textures, 16 x 16, drawn by this file (no image files). Style E of the plan: flat speckles in one
// colour family per block, with small clusters of darker and lighter pixels. Same result on every computer.
type RGB = readonly [number, number, number];
type Img = Uint8ClampedArray;                       // 16 * 16 * RGBA, first row = top
export const TS = 16;

class Rng {
  private s: number;
  constructor(name: string) { let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619); this.s = h >>> 0; }
  next(): number { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  int(n: number): number { return Math.floor(this.next() * n); }
  between(a: number, b: number): number { return a + this.next() * (b - a); }
  normal(): number { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next()); }
}
const px = (x: number, y: number): number => ((y & 15) * TS + (x & 15)) * 4;
function put(i: Img, x: number, y: number, c: RGB, a = 255): void { const o = px(x, y); i[o] = c[0]; i[o + 1] = c[1]; i[o + 2] = c[2]; i[o + 3] = a; }
const get = (i: Img, x: number, y: number): RGB => { const o = px(x, y); return [i[o], i[o + 1], i[o + 2]]; };
const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const blank = (): Img => new Uint8ClampedArray(TS * TS * 4);
function each(i: Img, f: (x: number, y: number) => RGB | null): Img {
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const c = f(x, y); if (c) put(i, x, y, c); }
  return i;
}
/** Six shades around one colour. */
const family = (c: RGB, spread = 1): RGB[] => [0.68, 0.84, 0.95, 1.05, 1.16, 1.3].map(f => shade(c, 1 + (f - 1) * spread));

/** Soft tileable noise, 0..1. */
function soft(r: Rng, n: number): (x: number, y: number) => number {
  const g = Array.from({ length: n * n }, () => r.next()), s = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = (x + .5) * n / TS, v = (y + .5) * n / TS, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
    const at = (p: number, q: number): number => g[(q % n) * n + p % n];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
/** The heart of style E: mostly middle shades in soft patches, plus clusters of 1-3 dark or light pixels. */
function speckle(name: string, pal: readonly RGB[], base = 2.45, patch = 1.3, clusters = 20, grain = 0.55): Img {
  const r = new Rng(name), n = soft(r, 4), last = pal.length - 1;
  const idx = Array.from({ length: 256 }, (_, i) => Math.max(1, Math.min(last - 1, Math.round(base + (n(i & 15, i >> 4) - .5) * patch + r.normal() * grain))));
  for (let k = 0; k < clusters; k++) {
    let x = r.int(16), y = r.int(16); const c = r.next() < .55 ? 0 : last;
    for (let m = 1 + r.int(3); m > 0; m--) { idx[(y & 15) * 16 + (x & 15)] = c; x += r.int(3) - 1; y += r.int(2); }
  }
  return each(blank(), (x, y) => pal[idx[y * 16 + x]]);
}
/** Rows of bricks with darker joints. */
function bricks(name: string, c: RGB, joint: RGB, bw: number, bh: number, cracks = 0): Img {
  const r = new Rng(name), tone = Array.from({ length: 64 }, () => r.between(.92, 1.08));
  const img = each(blank(), (x, y) => {
    const row = Math.floor(y / bh), xo = (x + (row & 1 ? bw >> 1 : 0)) & 15;
    if (y % bh === bh - 1 || xo % bw === bw - 1) return shade(joint, r.between(.94, 1.06));
    const lit = y % bh === 0 || xo % bw === 0 ? 1.09 : 1;
    return shade(c, tone[(row * 4 + Math.floor(xo / bw)) & 63] * lit * r.between(.95, 1.05));
  });
  for (let k = 0; k < cracks; k++) { let x = r.int(16), y = r.int(16); for (let m = 0; m < 6; m++) { put(img, x, y, shade(joint, .8)); x += r.int(3) - 1; y += 1; } }
  return img;
}
/** Rounded stones (cobblestone, gravel): the nearest of a few random points. */
function stones(name: string, c: RGB, count: number, gap: number, tones: number[]): Img {
  const r = new Rng(name), pts = Array.from({ length: count }, () => [r.next() * 16, r.next() * 16, tones[r.int(tones.length)]]);
  return each(blank(), (x, y) => {
    const d = pts.map(p => { const a = Math.abs(x + .5 - p[0]), b = Math.abs(y + .5 - p[1]); return [Math.hypot(Math.min(a, 16 - a), Math.min(b, 16 - b)), p[2], p[1]]; }).sort((a, b) => a[0] - b[0]);
    const edge = d[1][0] - d[0][0] < gap;
    return shade(c, (edge ? .62 : d[0][1] * (((y + .5 - d[0][2] + 24) % 16) - 8 < -1 ? 1.08 : 1)) * r.between(.96, 1.04));
  });
}
function planks(name: string, c: RGB): Img {
  const r = new Rng(name), cut = [r.int(16), r.int(16), r.int(16), r.int(16)], tone = cut.map(() => r.between(.93, 1.07));
  const grain = Array.from({ length: 16 }, () => r.between(.95, 1.05));
  return each(blank(), (x, y) => {
    const b = y >> 2;
    if ((y & 3) === 3) return shade(c, .7);
    if (x === cut[b]) return shade(c, .76);
    return shade(c, tone[b] * grain[y] * (r.next() < .12 ? .9 : 1) * r.between(.98, 1.02));
  });
}
function logSide(name: string, c: RGB, marks?: RGB): Img {
  const r = new Rng(name), col = Array.from({ length: 16 }, () => [.76, .9, 1, 1.08][r.int(4)]);
  const img = each(blank(), (x) => shade(c, col[x] * r.between(.93, 1.07)));
  for (let k = 0; k < 9; k++) { const x = r.int(16), y = r.int(16), n = 2 + r.int(3); for (let m = 0; m < n; m++) marks ? put(img, x + m, y, marks) : put(img, x, y + m, shade(c, .66)); }
  return img;
}
function logTop(name: string, inside: RGB, bark: RGB): Img {
  const r = new Rng(name);
  return each(blank(), (x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    return d > 7 ? shade(bark, r.between(.85, 1.05)) : shade(inside, (Math.floor(d) & 1 ? .84 : 1.03) * r.between(.96, 1.04));
  });
}
function leaves(name: string, c: RGB): Img {
  const img = speckle(name, family(c, 1.25), 2.4, 2, 34, .8), r = new Rng(name + '-holes');
  for (let k = 0; k < 30; k++) { let x = r.int(16), y = r.int(16); for (let m = 1 + r.int(3); m > 0; m--) { put(img, x, y, shade(c, .7), 0); x += r.int(3) - 1; y += r.int(3) - 1; } }
  return img;
}
/** Which points of a picture are polished: all of a metal block, the metal in an ore. The renderer lets them mirror the sky and the sun. Coal and sulphur stay dull. */
const polish = new Map<string, Set<number>>();
const whiter = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
function polished(name: string, c: RGB): Img {
  const r = new Rng(name); polish.set(name, new Set(Array.from({ length: 256 }, (_, i) => i)));
  return each(blank(), (x, y) => {
    if (x === 0 || y === 0) return whiter(c, .55);
    if (x === 15 || y === 15) return shade(c, .55);
    if (x === 1 || y === 1) return shade(c, 1.06);
    if (x === 14 || y === 14) return shade(c, .78);
    return shade(c, (1.04 - y * .012) * r.between(.985, 1.015));
  });
}
function ore(name: string, c: RGB): Img {
  const img = drawn(STONE_ART, STONE), r = new Rng(name), spots: [number, number][] = [], shiny = new Set<number>(), matt = name === 'coal_ore' || name === 'sulphur_ore'; if (!matt) polish.set(name, shiny);
  for (let tries = 0; spots.length < 4 && tries < 500; tries++) {
    const p: [number, number] = [r.int(16), r.int(16)];
    if (spots.every(q => { const a = Math.abs(p[0] - q[0]), b = Math.abs(p[1] - q[1]); return Math.hypot(Math.min(a, 16 - a), Math.min(b, 16 - b)) > 6; })) spots.push(p);
  }
  for (const [x, y] of spots) {
    const shape = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [1, -1], [0, 2], [2, 1], [-1, 0]].filter((_, k) => k < 4 || r.next() < .55);
    for (const [a, b] of shape) put(img, x + a + 1, y + b + 1, shade(STONE[0], .85));
    for (const [a, b] of shape) {
      const k = a + b <= 0 ? 1.22 : a + b >= 2 ? .74 : 1; if (matt) { put(img, x + a, y + b, shade(c, k)); if (name === 'sulphur_ore' && a + b > 1) put(img, x + a + 2, y + b + (a & 1), shade(c, .82)); continue; }           // sulphur crumbles
      put(img, x + a, y + b, a === 0 && b === 0 ? whiter(c, .75) : shade(c, k === 1 ? 1.1 : k)); shiny.add(((y + b) & 15) * 16 + ((x + a) & 15));
    }
  }
  return img;
}
function dull(name: string, c: RGB): Img {
  const r = new Rng(name);
  return each(blank(), (x, y) => {
    if (x === 0 || y === 0) return shade(c, 1.18);
    if (x === 15 || y === 15) return shade(c, .68);
    if (((x === 3 || x === 12) && (y === 3 || y === 12))) return shade(c, .72);
    return shade(c, (y === 5 || y === 10 ? .92 : 1) * r.between(.97, 1.03));
  });
}
/** Wood without its bark: long smooth grain, two darker streaks and an eye where a branch was. */
function bareSide(name: string, c: RGB): Img {
  const r = new Rng(name), col = Array.from({ length: 16 }, () => [.93, .98, 1.02, 1.07][r.int(4)]), streaks = [2 + r.int(5), 9 + r.int(5)], ex = 4 + r.int(8), ey = 4 + r.int(8);
  return each(blank(), (x, y) => {
    const d = Math.hypot((x - ex) * 1.5, (y - ey) * .8), split = streaks.some((s, i) => x === s && (y + i * 7) % 16 < 10);
    return shade(c, (d < 1 ? .66 : d < 2.2 ? 1.1 : d < 3 ? .86 : split ? .82 : col[x]) * r.between(.98, 1.02));
  });
}
/** One half of an iron door: riveted plates in a frame, above a window with bars, below a round handle that nobody can turn. */
function ironDoor(upper: boolean): Img {
  const r = new Rng(`iron_door${upper}`), c: RGB = [176, 180, 188], img = blank();
  each(img, (x, y) => {
    const rim = x < 2 || x > 13 || (upper ? y < 2 : y > 13), k = x === 0 || (upper && y === 0) ? 1.2 : x === 15 || (!upper && y === 15) ? .55 : x === 2 || (upper && y === 2) ? .62 : x === 13 ? 1.12 : rim ? 1 : .86;
    return shade(c, k * (!rim && y % 8 === (upper ? 7 : 5) ? .72 : 1) * r.between(.97, 1.03));
  });
  for (const x of [1, 14]) for (const y of [2, 7, 12]) { put(img, x, y, shade(c, 1.35)); put(img, x, y + 1, shade(c, .6)); }
  if (upper) { for (let y = 4; y < 10; y++) for (let x = 4; x < 12; x++) if (x === 4 || y === 4) put(img, x, y, shade(c, .5)); else if (x === 11 || y === 9) put(img, x, y, shade(c, 1.2)); else if (x === 6 || x === 9) put(img, x, y, shade(c, x === 6 ? .95 : .8)); else put(img, x, y, [0, 0, 0], 0); }
  else { for (const [x, y, k] of [[11, 1, 1.3], [12, 1, 1.1], [11, 2, .8], [12, 2, .6]]) put(img, x, y, shade([120, 124, 134], k)); for (let x = 4; x < 12; x++) { put(img, x, 9, shade(c, .66)); put(img, x, 10, shade(c, 1.1)); } }
  return img;
}
/** One half of a door: a frame of thick boards, a window above, a sunken panel below, iron hinges on the left and a brass handle on the right. */
function door(name: string, c: RGB, upper: boolean): Img {
  const img = planks(name, shade(c, .93)), r = new Rng(name + upper), iron: RGB = [62, 62, 68], brass: RGB = [222, 178, 84];
  const box = (x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => RGB | null): void => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = f(x, y); if (q) put(img, x, y, q); else put(img, x, y, [0, 0, 0], 0); } };
  const frame = (x: number, y: number): RGB => shade(c, (x === 0 || (upper && y === 0) ? 1.16 : x === 15 || (!upper && y === 15) ? .6 : x === 2 || x === 13 ? .86 : 1.02) * r.between(.95, 1.04));
  box(0, 0, 15, 15, frame);
  /** A field inside the frame: dark above and left, light below and right, so it looks sunken. */
  const field = (y0: number, y1: number, inside: (x: number, y: number) => RGB | null): void => box(3, y0, 12, y1, (x, y) => y === y0 || x === 3 ? shade(c, .52) : y === y1 || x === 12 ? shade(c, 1.24) : inside(x, y));
  if (upper) { field(2, 10, (x, y) => x === 7 || x === 8 || y === 6 ? shade(c, x === 8 ? .74 : .9) : null); box(0, 13, 15, 13, (x, y) => shade(frame(x, y), .72)); }
  else field(4, 12, (x, y) => shade(c, (x === 6 || x === 9 ? .62 : .8) * r.between(.94, 1.05)));
  for (const y of upper ? [4] : [10]) { box(0, y, 3, y + 1, (_, q) => shade(iron, q === y ? 1.25 : .8)); put(img, 1, y, shade(iron, 1.9)); }
  if (!upper) { box(13, 0, 14, 3, (x, y) => shade(iron, x === 13 ? 1.2 : y === 3 ? .7 : .9)); put(img, 13, 1, shade(brass, 1.2)); put(img, 12, 1, brass); put(img, 11, 1, shade(brass, .8)); put(img, 12, 2, shade(brass, .5)); put(img, 11, 2, shade(brass, .45)); }
  return img;
}

const DIRT: RGB[] = [[84, 57, 38], [106, 73, 49], [128, 90, 62], [146, 105, 73], [166, 121, 85], [186, 138, 98]];
const GRASS: RGB[] = [[64, 112, 40], [82, 134, 50], [98, 152, 58], [114, 168, 66], [132, 184, 78], [152, 200, 94]];
const STONE: RGB[] = [[96, 96, 98], [110, 110, 112], [122, 122, 124], [134, 134, 136], [146, 146, 148], [160, 160, 162]];

// The exact speckles of the chosen style E sample (../texture-ideas): one digit per pixel = which shade of the block's six.
const drawn = (rows: string, pal: readonly RGB[]): Img => { const d = rows.replace(/\s/g, ''); return each(blank(), (x, y) => pal[+d[y * TS + x]]); };
const DIRT_ART = `
  2003223255001220 2232335522312112 2235333122102222 0253323222030220
  2523422123012232 2333232221232133 4322342222222330 3312320333002200
  3332122332203402 3333055222230333 2222231552223022 3222131221335333
  3232321233235331 2221123323213323 2012223323333233 2033323232132102`;
const GRASS_TOP_ART = `
  2330132303400333 3200322000002303 2303222213403233 2432322312203023
  3334323120432213 4333233320223233 2323232333333243 3322230343355355
  3242323440235250 3322235340332003 3325534333333320 3525252343432323
  2531332423232134 2322002300442433 4333332232003245 3332223320033335`;
const STONE_ART = `
  3232230002222202 0422332223223300 2453331322023332 3052124333030332
  0533334334330333 2032232232320333 2223233334253332 3122322543532122
  3324333502323222 2303232352233212 2223332330330333 3322323343323323
  3232323222433323 2325322233321222 3322333423223333 3214332231233330`;
const FRINGE = [4, 3, 4, 4, 4, 5, 3, 4, 3, 5, 4, 3, 3, 3, 6, 4];                // how far the green hangs down a grass block's side

/** Marble is one big picture of 4 x 4 blocks: its veins run on from block to block. The mesher takes the piece that belongs to a place. */
export const WIDE = 4;
function marble(): Img[] {
  const N = TS * WIDE, r = new Rng('marble a'), noise = (n: number): ((x: number, y: number) => number) => { const f = soft(r, n); return (x, y) => f((x + .5) / WIDE - .5, (y + .5) / WIDE - .5); };
  const cloud = noise(4), fade = noise(9), bend = noise(7), k = new Float32Array(N * N), wrap = (v: number): number => (Math.floor(v) % N + N) % N;
  const dot = (x: number, y: number, v: number): void => { const i = wrap(y) * N + wrap(x); k[i] = Math.max(k[i], v); };
  const walk = (x: number, y: number, way: number, long: number, strong: number, deep: number): void => {
    for (let q = 0; q < long; q += .5) {
      const a = way + (bend(wrap(x), wrap(y)) - .5) * 2.6, v = strong * Math.min(1, (1 - q / long) * (deep ? 1.6 : 5), deep ? 1 : q / 4) * (.55 + fade(wrap(x), wrap(y)) * .8);
      x += Math.cos(a) * .5; y += Math.sin(a) * .5; dot(x, y, v); if (strong > .7) { dot(x + 1, y, v * .38); dot(x, y + 1, v * .38); dot(x - 1, y, v * .2); }
      if (deep < 2 && r.next() < .016) walk(x, y, way + (r.next() < .5 ? -1 : 1) * r.between(.5, 1.1), long * r.between(.15, .35), strong * .55, deep + 1);      // a thinner one leaves it
    }
  };
  for (const [x, y, way, long, strong] of [[0, 6, .75, 84, 1], [30, 2, .7, 66, .8], [4, 40, .85, 50, .62], [44, 30, .6, 40, .5]]) walk(x, y, way, long, strong, 0);
  const all: RGB[] = Array.from({ length: N * N }, (_, i) => shade(mix([235, 234, 231], [128, 133, 146], Math.min(1, k[i]) * .62), (1 + (cloud(i % N, Math.floor(i / N)) - .5) * .07) * r.between(.99, 1.01)));
  return Array.from({ length: WIDE * WIDE }, (_, n) => each(blank(), (x, y) => all[(Math.floor(n / WIDE) * TS + y) * N + ((n % WIDE + 1) * TS + x) % N]));       // begins one block further, where a vein is: that piece is also the picture in the bag
}

function makeAll(): Map<string, Img> {
  const T = new Map<string, Img>();
  T.set('dirt', drawn(DIRT_ART, DIRT));
  T.set('grass_top', drawn(GRASS_TOP_ART, GRASS));
  T.set('stone', drawn(STONE_ART, STONE));
  { // grass side: dirt with an uneven green edge, a few strands hanging lower
    const img = T.get('dirt')!.slice(), top = T.get('grass_top')!;
    for (let x = 0; x < 16; x++) { const d = FRINGE[x]; for (let y = 0; y < d; y++) put(img, x, y, y === d - 1 ? GRASS[0] : get(top, x, y)); }
    T.set('grass_side', img);
  }
  T.set('path', speckle('path', family([160, 134, 88]), 2.5, 1, 16));
  T.set('sand', speckle('sand', family([219, 205, 156], .42), 2.6, 1.2, 14));
  T.set('sandstone_top', speckle('sandstone_top', family([216, 200, 150], .35), 2.6, .9, 8));
  T.set('clay', speckle('clay', family([158, 164, 176], .5), 2.5, 1.5, 8, .4));
  T.set('snow', speckle('snow', family([238, 243, 248], .2), 2.7, 1.2, 8));
  T.set('ice', speckle('ice', family([150, 188, 232], .35), 2.7, 2.4, 9, .35));
  T.set('deep_rock', speckle('deep_rock', family([58, 58, 66], 1.3), 2.5, 2.4, 26, .8));
  T.set('obsidian', speckle('obsidian', family([44, 36, 62], 1.5), 2.2, 2.2, 14));
  marble().forEach((img, k) => T.set(k ? `marble_${k}` : 'marble', img));
  T.set('plaster', speckle('plaster', family([232, 226, 210], .2), 2.6, 1, 8, .5));
  T.set('plaster_ochre', speckle('plaster_ochre', family([214, 170, 104], .3), 2.6, 1, 8, .5));
  T.set('water', speckle('water', family([52, 104, 190], .4), 2.5, 2.2, 8, .3));
  T.set('lava', speckle('lava', [[170, 48, 12], [206, 76, 16], [228, 104, 22], [240, 134, 32], [250, 170, 56], [255, 214, 110]], 2.5, 2.8, 16));
  T.set('gravel', stones('gravel', [136, 130, 127], 20, .55, [.78, .9, 1, 1.12]));
  T.set('cobblestone', stones('cobblestone', [132, 132, 134], 10, 1, [.88, 1, 1.1]));
  {
    const img = T.get('cobblestone')!.slice(), r = new Rng('moss');
    for (let k = 0; k < 9; k++) { let x = r.int(16), y = r.int(16); for (let m = 0; m < 9; m++) { put(img, x, y, shade(GRASS[1], r.between(.8, 1.05))); x += r.int(3) - 1; y += r.int(3) - 1; } }
    T.set('mossy_cobblestone', img);
  }
  T.set('stone_bricks', bricks('stone_bricks', [128, 128, 130], [86, 86, 88], 8, 8));
  T.set('cracked_stone_bricks', bricks('cracked_stone_bricks', [122, 122, 124], [82, 82, 84], 8, 8, 5));
  T.set('sandstone_bricks', bricks('sandstone_bricks', [217, 200, 150], [168, 150, 104], 8, 4));
  T.set('bricks', bricks('bricks', [156, 82, 64], [186, 174, 162], 8, 4));
  {
    const r = new Rng('sandstone'), c: RGB = [216, 200, 150];
    T.set('sandstone', each(blank(), (_, y) => shade(c, (y < 2 ? 1.05 : y === 2 || y === 11 ? .82 : y > 13 ? .9 : y > 6 && y < 9 ? .95 : 1) * r.between(.97, 1.03))));
  }
  const wood: [string, RGB, RGB, RGB, RGB?][] = [
    ['oak', [172, 136, 84], [104, 80, 50], [78, 122, 44]],
    ['birch', [206, 188, 138], [216, 214, 204], [116, 150, 66], [62, 60, 56]],
    ['spruce', [118, 84, 52], [70, 50, 34], [48, 86, 58]],
    ['maple', [178, 104, 72], [120, 108, 98], [186, 82, 44], [84, 74, 68]]];
  for (const [w, plank, bark, leaf, marks] of wood) {
    T.set(`${w}_planks`, planks(`${w}_planks`, plank));
    T.set(`${w}_log`, logSide(`${w}_log`, bark, marks));
    T.set(`${w}_log_top`, logTop(`${w}_log_top`, plank, bark)); T.set(`bare_${w}_log`, bareSide(`bare_${w}_log`, whiter(plank, .12)));
    T.set(`${w}_leaves`, leaves(`${w}_leaves`, leaf));
    T.set(`${w}_door_upper`, door(`${w}_door`, plank, true));
    T.set(`${w}_door_lower`, door(`${w}_door`, plank, false));
  }
  {
    const r = new Rng('roof_tiles'), c: RGB = [172, 78, 56], tone = Array.from({ length: 16 }, () => r.between(.88, 1.1));
    T.set('roof_tiles', each(blank(), (x, y) => {
      const row = y >> 2, xo = (x + (row & 1) * 2) & 15, t = tone[(row * 4 + (xo >> 2)) & 15], e = y & 3;
      return shade(c, t * (e === 3 ? ((xo & 3) === 0 ? .55 : .7) : (xo & 3) === 0 ? .74 : e === 0 ? 1.1 : 1) * r.between(.97, 1.03));
    }));
    const s = new Rng('thatch'), straw: RGB = [196, 164, 88];
    T.set('thatch', each(blank(), (x, y) => shade(straw, ((y + (x * 7 % 3)) % 6 === 5 ? .72 : 1) * [.84, .94, 1.02, 1.12][s.int(4)])));
    const b = new Rng('bookshelf'), books: RGB[] = [[150, 50, 44], [52, 88, 142], [66, 118, 62], [178, 142, 60], [104, 66, 122]], shelf: RGB = [172, 136, 84];
    const pick = Array.from({ length: 32 }, () => books[b.int(5)]), high = Array.from({ length: 32 }, () => b.int(2));
    T.set('bookshelf', each(blank(), (x, y) => {
      const v = y & 7, i = (y >> 3) * 16 + (x >> 1);
      if (v === 0 || v === 7 || x === 0 || x === 15) return shade(shelf, v === 7 ? .74 : .95);
      return v <= high[i] ? [56, 40, 26] : shade(pick[i], x & 1 ? .8 : 1.05);
    }));
    const pl = planks('crate', [160, 122, 74]);
    T.set('crate', each(blank(), (x, y) => {
      const e = Math.min(x, y, 15 - x, 15 - y), g = get(pl, x, y);
      return e === 0 ? [92, 66, 38] : e === 1 ? [142, 106, 64] : e === 2 ? [100, 74, 44] : Math.abs(x - y) < 2 ? shade(g, 1.14) : Math.abs(x - y) === 2 ? shade(g, .7) : shade(g, .9);
    }));
  }
  { // see-through ones: alpha 0 = hole
    const g = blank(), edge: RGB = [196, 220, 228], shine: RGB = [226, 240, 244];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const rim = x === 0 || y === 0 || x === 15 || y === 15, s = (x + y === 9 && x > 2 && y > 2) || (x + y === 21 && x > 8 && y > 8 && x < 13);
      put(g, x, y, rim ? edge : shine, rim || s ? 255 : 0);
    }
    T.set('glass', g);
    const b = blank();
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const bar = (x + 2) % 5 < 2, rail = y === 1 || y === 14; put(b, x, y, bar && (x + 2) % 5 === 0 ? [128, 128, 132] : [92, 92, 96], bar || rail ? 255 : 0); }
    T.set('iron_bars', b);
    const l = blank(), w: RGB = [158, 120, 72];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const side = x === 2 || x === 3 || x === 12 || x === 13, rung = (y & 3) === 1 && x > 1 && x < 14; put(l, x, y, shade(w, side ? (x & 1 ? .8 : 1) : 1.12), side || rung ? 255 : 0); }
    T.set('ladder', l);
    const t = blank();
    each(t, (x, y) => y < 6 ? [255, 210, 90] : y < 7 ? [236, 134, 40] : shade([124, 90, 54], x & 1 ? .85 : 1));
    for (let x = 0; x < 16; x++) { put(t, x, 7, [255, 236, 150]); put(t, x, 8, [252, 190, 70]); put(t, x, 6, [255, 226, 130]); }
    T.set('torch', t);
  }
  { // maple leaves are not all red: some have turned only half
    const i = T.get('maple_leaves')!, r = new Rng('autumn');
    for (let k = 0; k < 26; k++) { let x = r.int(16), y = r.int(16); const c: RGB = r.next() < .6 ? [216, 138, 52] : [150, 50, 38]; for (let m = 0; m < 1 + r.int(3); m++) { if (i[px(x, y) + 3]) put(i, x, y, shade(c, r.between(.88, 1.1))); x += r.int(3) - 1; y += r.int(2); } }
  }
  // ---------- milestone 2: the wild world ----------
  T.set('granite', speckle('granite', [[104, 78, 70], [128, 96, 86], [146, 112, 100], [160, 126, 113], [178, 146, 132], [204, 180, 168]], 2.5, 1.2, 26, .8));
  T.set('limestone', (() => { const i = speckle('limestone', family([186, 178, 154], .5), 2.5, 1.6, 10, .4); return each(i, (x, y) => shade(get(i, x, y), y % 5 === 4 && (x * 7 + y * 3) % 11 > 2 ? .9 : 1)); })());
  T.set('basalt', speckle('basalt', family([74, 74, 82], .9), 2.4, 1.8, 18));
  T.set('quartz', speckle('quartz', family([226, 218, 222], .3), 2.6, 2.4, 14, .5));
  T.set('amethyst', speckle('amethyst', [[74, 44, 122], [98, 62, 152], [122, 82, 178], [146, 104, 200], [174, 136, 222], [214, 188, 244]], 2.5, 3, 22, .7));
  T.set('meteorite', speckle('meteorite', [[34, 30, 32], [50, 44, 46], [66, 58, 58], [82, 72, 70], [104, 90, 84], [150, 110, 80]], 2.2, 2.4, 20, .7));
  T.set('scorched_earth', speckle('scorched_earth', [[30, 24, 22], [44, 35, 31], [58, 46, 39], [72, 57, 47], [90, 70, 56], [122, 92, 68]], 2.2, 1.6, 22));
  T.set('fossil', (() => { const i = speckle('fossil', family([222, 212, 184], .4), 2.6, 1.4, 10, .4); return each(i, (x, y) => shade(get(i, x, y), x === 0 || x === 15 ? .74 : x === 5 || x === 10 ? .88 : 1)); })());
  T.set('fossil_end', (() => { const i = speckle('fossil_end', family([222, 212, 184], .4), 2.6, 1, 8, .4); return each(i, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return shade(get(i, x, y), d > 7 ? .74 : d < 3 ? .6 : d < 4 ? .84 : 1); }); })());
  const green = family([96, 150, 60]);
  T.set('cactus', each(blank(), (x, y) => shade([84, 138, 62], x % 4 === 1 ? .7 : x % 4 === 3 ? 1.14 : (x * 5 + y * 7) % 13 === 0 ? 1.7 : 1)));
  T.set('cactus_top', each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return shade([98, 154, 72], d > 6 ? .8 : (x + y) % 5 === 0 ? 1.18 : 1); }));
  const blades = (name: string, n: number, low: number, high: number, pal: RGB[]): Img => {
    const img = blank(), r = new Rng(name);
    for (let k = 0; k < n; k++) {
      let x = 1 + r.int(14); const h = low + r.int(high - low + 1), lean = r.next() < .5 ? -1 : 1, c = 1 + r.int(4);
      for (let y = 0; y < h; y++) { if (y > h * .55 && r.next() < .45) x += lean; if (x < 0 || x > 15) break; put(img, x, 15 - y, pal[Math.min(5, c + (y > h * .7 ? 1 : 0))]); }
    }
    return img;
  };
  T.set('tall_grass', blades('tall_grass', 15, 5, 13, green));
  T.set('dry_bush', blades('dry_bush', 9, 5, 11, family([146, 108, 62])));
  { // fern: a stem with side leaves that get shorter towards the top
    const f = blank(), pal = family([74, 128, 62]);
    for (const [sx, top] of [[8, 1], [4, 6], [12, 5]]) for (let y = 15; y >= top; y--) {
      put(f, sx, y, pal[1]); const n = Math.round((y - top) * .38 + 1);
      if ((y & 1) === 0) for (let k = 1; k <= n; k++) for (const q of [-1, 1]) { const x = sx + q * k; if (x >= 0 && x < 16) put(f, x, Math.min(15, y + (k >> 1)), pal[2 + (k & 1)]); }
    }
    T.set('fern', f);
  }
  const flower = (name: string, petal: RGB, heart: RGB, at: [number, number][]): void => {
    const f = blades(name, 5, 2, 5, green);
    for (const [x, y] of at) {
      for (let k = y; k < 16; k++) put(f, x, k, green[1]);
      for (const [a, b, q] of [[0, -2, 1.1], [-1, -1, 1], [1, -1, 1], [-2, 0, .9], [2, 0, .9], [-1, 0, 1.1], [1, 0, 1.1], [0, 1, .8], [-1, 1, .85], [1, 1, .85], [0, -1, 1.15]] as const) put(f, x + a, y + b, shade(petal, q));
      put(f, x, y, heart);
    }
    T.set(name, f);
  };
  flower('white_flower', [236, 236, 230], [232, 186, 48], [[4, 9], [11, 7]]);
  flower('orange_flower', [236, 132, 34], [160, 74, 22], [[7, 7], [12, 10], [3, 11]]);
  { // foxglove: a tall stalk with bells down one side and the other; lavender: a bunch of thin stalks with purple tips
    const f = blades('pink_flower', 7, 2, 5, green), pink = family([206, 96, 150]);
    for (let y = 1; y < 16; y++) put(f, 8, y, green[y < 4 ? 3 : 1]);
    for (let y = 2, k = 0; y < 12; y += 2, k++) { const w = y < 5 ? 1 : 2; for (const q of [-1, 1]) for (let a = 1; a <= w; a++) { put(f, 8 + q * a, y + (q > 0 ? 1 : 0), pink[a === 1 ? 2 : 4]); if (y > 4) put(f, 8 + q * a, y + 1 + (q > 0 ? 1 : 0), pink[a === 1 ? 1 : 3]); } }
    T.set('pink_flower', f);
    const l = blank(), r = new Rng('lavender'), stalk = family([112, 146, 96]), violet = family([136, 104, 196]);
    for (const [x0, top, lean] of [[2, 5, 0], [4, 2, 0], [7, 4, 0], [9, 1, 0], [11, 5, 1], [13, 3, 0], [6, 7, -1]]) for (let y = 15; y >= top; y--) {
      const x = x0 + (y < 9 ? lean : 0), tip = y < top + 6; put(l, x, y, tip ? violet[1 + r.int(4)] : stalk[1 + r.int(3)]); if (tip && y > top && (y - top) % 2) put(l, x + ((y >> 1) & 1 ? 1 : -1), y, violet[2 + r.int(3)]);
    }
    T.set('purple_flower', l);
  }
  { // mushrooms: a few caps on short stalks
    const cap = (i: Img, x: number, y: number, w: number, c: RGB, spots: boolean): void => {
      for (let k = y; k < 16; k++) { put(i, x, k, [226, 214, 190]); put(i, x + 1, k, [186, 172, 146]); }
      for (let b = 0; b <= Math.ceil(w * .8); b++) { const q = Math.round(w * Math.sqrt(1 - (1 - (b + .6) / (w * .8 + 1)) ** 2)); for (let a = -q; a <= q + 1; a++) put(i, x + a, y - Math.ceil(w * .8) + b, spots && (a * 3 + b * 5 + 40) % 7 === 0 ? [244, 238, 226] : shade(c, b === 0 ? 1.18 : a < 0 ? 1.04 : a > w - 1 ? .72 : .9)); }
    };
    const b = blank(), r = blank(); cap(b, 5, 10, 3, [150, 106, 68], false); cap(b, 11, 13, 2, [164, 120, 80], false); T.set('brown_mushroom', b);
    cap(r, 7, 9, 4, [200, 44, 34], true); cap(r, 12, 14, 1, [208, 56, 40], false); T.set('red_mushroom', r);
  }
  { // reeds: stalks that run through from block to block; on top brown heads and leaves
    const stalk = family([134, 158, 82]), stems: [number, number][] = [[2, 0], [5, 5], [8, 2], [11, 7], [14, 3]], mid = blank(), top = blank(), brown = family([112, 74, 44]);
    for (const [x, o] of stems) for (let y = 0; y < 16; y++) {
      const joint = (y + o) % 8 === 0, c = stalk[joint ? 0 : 2 + ((y + o) >> 2) % 3]; put(mid, x, y, c); if (joint) put(mid, x + (o & 1 ? 1 : -1), (y + 15) % 16, stalk[4]);
      const from = [6, 3, 1, 4, 7][stems.findIndex(s => s[0] === x)]; if (y < from) continue;
      if (y < from + 5) { put(top, x, y, brown[y === from ? 1 : 3]); if (y > from) put(top, x - 1, y, brown[4]); } else put(top, x, y, c);
    }
    for (const [x0, y0, way] of [[2, 12, 1], [8, 11, -1], [11, 13, 1], [14, 14, -1], [5, 14, 1]]) for (let k = 0; k < 6; k++) put(top, Math.max(0, Math.min(15, x0 + way * (k >> 1))), y0 - k, stalk[4]);
    T.set('reeds', mid); T.set('reeds_top', top);
  }
  { // a water lily: a round leaf with a slit, and a white blossom on it
    const leaf = family([70, 126, 66]), i = blank(), r = new Rng('water_lily');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const a = x - 7.5, b = y - 7.5, d = Math.hypot(a, b); if (d > 6.9 || (b > .5 && Math.abs(a - .5) < b * .22)) continue;
      put(i, x, y, d > 6 ? leaf[1] : Math.abs(Math.sin(Math.atan2(b, a) * 4.5)) < .22 && d > 1.5 ? leaf[4] : leaf[2 + r.int(2)]);
    }
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]]) put(i, 4 + a, 5 + b, (a === 0 || a === 1) && (b === 0 || b === 1) ? [244, 206, 84] : (a + b) & 1 ? [250, 240, 244] : [240, 206, 222]);
    T.set('water_lily', i);
  }
  { // seagrass: blades that bend, all from the ground up
    const leaf = family([64, 142, 82]), i = blank(), r = new Rng('seagrass');
    for (const [x, h, bend] of [[1, 9, 1], [3, 13, -1], [5, 10, 1], [7, 15, 1], [9, 11, -1], [11, 14, -1], [13, 9, 1], [14, 12, -1]]) for (let k = 0; k < h; k++) { const a = x + Math.round(Math.sin(k / h * 2.4) * bend * 1.6); put(i, a, 15 - k, leaf[k < 2 ? 0 : k > h - 3 ? 5 : 2 + r.int(2)]); if (k < h * .6) put(i, a + 1, 15 - k, leaf[1]); }
    T.set('seagrass', i);
  }
  { // kelp: one stalk that runs through from block to block, and long leaves with a light rim on both sides
    const leaf = family([116, 124, 48]), i = blank();
    for (let y = 0; y < 16; y++) { put(i, 7, y, leaf[1]); put(i, 8, y, leaf[3]); }
    for (const [y0, way] of [[3, 1], [7, -1], [11, 1], [15, -1]]) for (let k = 1; k < 7; k++) for (let t = 0; t < (k < 2 || k > 5 ? 1 : 3); t++) { const x = way > 0 ? 8 + k : 7 - k, y = y0 - Math.round(k * .7) + t; put(i, x, (y + 16) % 16, leaf[t === 0 ? 5 : t === 2 ? 1 : (k & 1) + 2]); }
    T.set('kelp', i);
  }
  for (const [n, c, tip] of [['pink_coral', [214, 92, 138], [250, 196, 214]], ['orange_coral', [226, 122, 48], [254, 214, 132]]] as [string, RGB, RGB][]) {      // one like a small tree, one like tubes
    const i = blank(), r = new Rng(n), dot = (x: number, y: number, q: RGB): void => { if (x >= 0 && x < 16 && y >= 0 && y < 16) put(i, x, y, q); };
    if (n === 'pink_coral') {
      const arm = (x: number, y: number, a: number, long: number, thick: number): void => { for (let k = 0; k < long; k++) { for (let t = 0; t < thick; t++) dot(Math.round(x) + t, Math.round(y), shade(c, t ? .76 : r.between(.94, 1.14))); x += Math.sin(a); y -= Math.cos(a); if (thick > 1 && k > 1 && k % 2 === 0) arm(x, y, a + (k % 4 ? -.85 : .85), long * .55, 1); } dot(Math.round(x), Math.round(y), tip); dot(Math.round(x) + 1, Math.round(y), shade(tip, .86)); };
      arm(7, 15, 0, 9, 2); arm(6, 14, -.7, 8, 2); arm(8, 14, .7, 8, 2);
    } else for (const [x, h] of [[1, 6], [4, 11], [7, 14], [10, 9], [13, 12]]) for (let k = 0; k < h; k++) { const q = k === h - 1 ? tip : shade(c, k & 1 ? .9 : 1.04); dot(x, 15 - k, k === h - 1 ? shade(tip, .9) : shade(q, 1.12)); dot(x + 1, 15 - k, k === h - 2 ? [96, 44, 26] : q); dot(x + 2, 15 - k, k === h - 1 ? shade(tip, .8) : shade(q, .72)); }
    T.set(n, i);
  }
  { // the pumpkin: ribs from top to bottom, a stem on top, and the face of the lamp
    const c: RGB = [222, 126, 38], r = new Rng('pumpkin'), rib = [.66, .9, 1.06, 1.14, 1.02, .84];
    const side = each(blank(), (x, y) => shade(c, rib[(x + 1) % 6] * (y === 0 || y === 15 ? .8 : 1) * r.between(.95, 1.05))); T.set('pumpkin', side);
    T.set('pumpkin_top', each(blank(), (x, y) => { const a = x - 7.5, b = y - 7.5, d = Math.hypot(a, b), k = Math.abs(Math.sin(Math.atan2(b, a) * 4)); if (d < 2) return shade([104, 122, 52], d < 1 ? 1.2 : r.between(.8, .95)); return shade(c, (k < .3 ? .7 : .92 + k * .16) * (d < 3.2 ? .78 : 1) * r.between(.95, 1.05)); }));
    const rows = ['................', '................', '................', '...#........#...', '..####....####..', '..#####..#####..', '...###....###...', '................', '.......##.......', '................', '.#.##......##.#.', '.##############.', '..###.####.###..', '...##########...', '................', '................'];
    const on = (x: number, y: number): boolean => rows[y]?.[x] === '#';
    T.set('pumpkin_face', each(blank(), (x, y) => on(x, y) ? mix([255, 226, 120], [250, 168, 50], !on(x, y - 1) || !on(x - 1, y) ? .9 : r.next() * .3) : shade(get(side, x, y), .92)));
  }
  { // a wild beehive: paper in wavy bands, grey-brown to straw
    const r = new Rng('beehive'), tone: RGB[] = [[196, 152, 84], [222, 184, 112], [168, 124, 66], [210, 168, 98]];
    T.set('beehive', each(blank(), (x, y) => { const b = y + Math.round(Math.sin(x * .8) * .9) + 16, k = b % 3; return shade(tone[Math.floor(b / 3) % 4], (k === 2 ? .74 : k === 0 ? 1.08 : 1) * r.between(.94, 1.05)); }));
  }
  { // ivy: small pointed leaves on thin runners, open in between
    const i = blank(), r = new Rng('ivy'), pal = family([58, 104, 52]);
    for (const x0 of [3, 8, 13]) for (let y = 0; y < 16; y++) put(i, x0 + Math.round(Math.sin((y + x0) * Math.PI / 8) * 1.4), y, [92, 76, 50]);
    for (let k = 0; k < 24; k++) { const x = r.int(16), y = r.int(16), c = 1 + r.int(3); for (const [a, b, q] of [[0, 0, 1], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 1], [-1, -1, 1]]) if (q || r.next() < .85) put(i, x + a, y + b, pal[c + q]); }
    T.set('ivy', i);
  }
  flower('red_flower', [204, 48, 40], [40, 28, 34], [[8, 6]]);
  flower('yellow_flower', [240, 206, 60], [214, 150, 34], [[5, 8], [11, 6]]);
  flower('blue_flower', [84, 110, 212], [58, 60, 140], [[5, 6], [11, 9]]);
  { // a cluster of crystals standing up
    const f = blank(), pal: RGB[] = [[98, 62, 152], [132, 92, 188], [168, 128, 220], [210, 182, 246]];
    for (const [cx, top, w, lean] of [[8, 1, 2, 0], [4, 6, 1, -1], [12, 5, 1, 1], [6, 9, 1, 0], [10, 10, 1, 1]]) for (let y = 15; y >= top; y--) {
      const x = cx + Math.round(lean * (15 - y) / 7), e = y === top ? 0 : w;
      for (let k = -e; k <= e; k++) if (x + k >= 0 && x + k < 16) put(f, x + k, y, pal[k < 0 ? 3 : k === 0 ? 2 : (y & 3) === 0 ? 0 : 1]);
    }
    T.set('amethyst_crystal', f);
  }
  // ---------- milestone 3: a bed (blanket at the bottom of the picture, pillow at the top) ----------
  {
    const r = new Rng('bed'), wood: RGB = [150, 112, 66], red: RGB = [172, 58, 50], sheet: RGB = [232, 228, 216];
    const cloth = (x: number, y: number): RGB => shade(red, ((x + y) & 3 ? 1 : .86) * r.between(.95, 1.05));
    T.set('bed_head', each(blank(), (x, y) => x === 0 || x === 15 || y === 0 ? shade(wood, .85) : y < 7 && y > 1 && x > 1 && x < 14 ? shade(sheet, y === 6 || x === 2 || x === 13 ? .88 : r.between(.98, 1.04)) : y < 9 ? shade(sheet, .8) : y === 9 ? shade(red, 1.25) : cloth(x, y)));
    T.set('bed_foot', each(blank(), (x, y) => x === 0 || x === 15 || y === 15 ? shade(wood, .85) : cloth(x, y)));
    T.set('bed_side', each(blank(), (x, y) => y < 7 ? wood : y < 11 ? cloth(x, y) : y < 14 ? shade(wood, y === 11 ? 1.1 : .92) : x < 3 || x > 12 ? shade(wood, .8) : [40, 32, 26]));
    T.set('bed_end', each(blank(), (x, y) => y < 7 ? wood : y < 14 ? shade(wood, (x & 3) === 3 ? .78 : 1) : x < 3 || x > 12 ? shade(wood, .8) : [40, 32, 26]));
  }
  // ---------- milestone 4: workbench, furnace, rails, berries ----------
  {
    const pl = T.get('oak_planks')!, lines: RGB = [96, 66, 38], steel: RGB = [150, 154, 160];
    T.set('workbench_top', each(blank(), (x, y) => { const e = Math.min(x, y, 15 - x, 15 - y); return e === 0 ? [104, 74, 44] : e === 1 ? [150, 112, 66] : (x === 6 || x === 10 || y === 5 || y === 9) && x > 1 && x < 14 ? lines : shade(get(pl, x, y), 1.08); }));
    T.set('workbench_side', each(blank(), (x, y) => {
      if (y < 3) return y === 2 ? [96, 68, 40] : [156, 118, 70];
      if (x < 2 || x > 13) return shade([124, 90, 54], x === 0 || x === 15 ? .8 : 1);
      if (x === 4 && y > 4 && y < 12) return y > 8 ? [92, 62, 36] : steel;                  // a chisel and a saw hang on it
      if (x > 6 && x < 13 && y > 4 && y < 5 + (x - 5) * .7) return shade(steel, (x & 1) ? .85 : 1.05); if (x > 10 && x < 13 && y >= 9 && y < 12) return [92, 62, 36];
      return shade(get(pl, x, y), .72);
    }));
    const wall = T.get('cobblestone')!, dark: RGB = [40, 36, 36];
    T.set('furnace', each(blank(), (x, y) => shade(get(wall, x, y), y === 0 || y === 15 ? .72 : .9)));
    T.set('furnace_top', each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d < 2 ? dark : d < 3 ? shade(steel, .6) : shade(get(wall, x, y), d > 7 ? .72 : .95); }));
    const mouth = (lit: boolean): Img => { const r = new Rng('fire'); return each(blank(), (x, y) => {
      const arch = x > 2 && x < 13 && y > 5 && y < 14 && !(y === 6 && (x < 5 || x > 10)), rim = x > 1 && x < 14 && y > 4 && y < 15;
      if (!arch) return rim ? [88, 60, 52] : shade(get(wall, x, y), y === 0 || y === 15 ? .72 : .9);
      const h = 14 - y, f = lit ? 5.5 - Math.abs(x - 7.5) * .55 + r.between(-1, 1.2) : 0;
      return h < f * .45 ? [255, 236, 150] : h < f * .8 ? [250, 170, 56] : h < f ? [206, 76, 16] : h < 2 ? [66, 58, 56] : dark;
    }); };
    T.set('furnace_front', mouth(false)); T.set('furnace_lit', mouth(true));
    T.set('grave', speckle('grave', family([150, 152, 158], .6), 2.4, 1.6, 14));
    const rail = blank(), curve = blank(), wood: RGB = [112, 80, 48], iron: RGB = [168, 172, 178];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (y % 4 === 1 || y % 4 === 2) { if (x > 0 && x < 15) put(rail, x, y, shade(wood, y % 4 === 1 ? 1.1 : .85)); }
      if (x === 3 || x === 12) put(rail, x, y, iron); else if (x === 4 || x === 13) put(rail, x, y, shade(iron, .6));
      const r = Math.hypot(15.5 - x, y + .5), a = Math.atan2(y + .5, 15.5 - x) * 180 / Math.PI;            // around the north-east corner
      if (r > 1.6 && r < 15.4 && a % 22.5 > 6 && a % 22.5 < 15) put(curve, x, y, wood);
      for (const q of [3.4, 12.4]) { if (Math.abs(r - q) < .6) put(curve, x, y, iron); else if (r - q >= .6 && r - q < 1.3) put(curve, x, y, shade(iron, .6)); }
    }
    T.set('rail', rail); T.set('rail_curve', curve);
    const bush = leaves('berry_bush', [70, 116, 52]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, (y - 9.5) * 1.15) > 7.6 || (y > 13 && Math.abs(x - 7.5) > 3)) put(bush, x, y, [70, 116, 52], 0);
    T.set('bare_bush', bush.slice() as Img);
    // saplings: a thin stem with the leaves of the tree it will be; round, slender, or pointed
    for (const [w, leaf, bark, shape] of [['oak', [70, 116, 48], [112, 82, 50], (x: number, y: number) => Math.hypot(x / 5.2, (y - 5.5) / 4.6)], ['birch', [122, 158, 66], [206, 204, 194], (x: number, y: number) => Math.hypot(x / 3.4, (y - 5.5) / 5.4)],
      ['spruce', [48, 86, 58], [88, 62, 40], (x: number, y: number) => y < 1 || y > 12 ? 9 : Math.abs(x) / (.7 + (y - 1) * .36 + (y % 4 === 0 ? 1.1 : 0))], ['maple', [200, 78, 40], [120, 108, 98], (x: number, y: number) => Math.hypot(x / 5.6, (y - 6) / 4.2)]] as [string, RGB, RGB, (x: number, y: number) => number][]) {
      const s = blank(), r = new Rng(`${w}_sapling`), pal = family(leaf);
      for (let y = 8; y < 16; y++) { put(s, 7, y, bark); put(s, 8, y, shade(bark, .74)); }
      for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) { const d = shape(x - 7.5, y); if (d < 1 && !(w !== 'spruce' && r.next() < .16) && !(d > .8 && r.next() < .3)) put(s, x, y, pal[Math.max(0, Math.min(5, 1 + r.int(3) + (x + y < 11 ? 1 : 0) - (d > .75 ? 1 : 0)))]); }
      T.set(`${w}_sapling`, s);
    }
    for (const [x, y] of [[4, 7], [9, 5], [11, 9], [6, 11], [8, 8], [3, 10]]) { put(bush, x, y, [206, 44, 62]); put(bush, x + 1, y, [172, 30, 52]); put(bush, x, y + 1, [150, 24, 46]); put(bush, x + 1, y + 1, [128, 20, 40]); }
    T.set('berry_bush', bush);
  }
  { // glow moss: a soft green cushion that runs on into the next block, and stalks with golden tips
    const m = blank(), st = blank(), r = new Rng('glow_moss'), pal: RGB[] = [[56, 74, 34], [76, 98, 42], [98, 122, 50], [126, 146, 60], [160, 170, 76]];
    const lump = Array.from({ length: 14 }, () => [r.int(16), r.int(16), 2.2 + r.next() * 1.8]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let high = 0; for (const [cx, cy, s] of lump) { const dx = Math.min(Math.abs(x - cx), 16 - Math.abs(x - cx)), dy = Math.min(Math.abs(y - cy), 16 - Math.abs(y - cy)); high = Math.max(high, 1 - Math.hypot(dx, dy) / s); }
      high += r.between(-.13, .13); if (high > .06) put(m, x, y, pal[Math.min(4, Math.floor(high * 5))]);
    }
    for (const [x, y] of [[3, 2], [10, 4], [6, 8], [13, 10], [2, 13], [9, 14]]) if (m[(y * 16 + x) * 4 + 3]) put(m, x, y, [214, 190, 92]);
    for (const [x, n] of [[1, 4], [4, 7], [6, 3], [9, 6], [11, 4], [14, 5]]) for (let y = 0; y < n; y++) put(st, x, 15 - y, y === n - 1 ? [255, 226, 128] : y === n - 2 ? [150, 126, 52] : [58, 66, 28]);
    T.set('glow_moss', m); T.set('glow_moss_stalks', st);
    // glow-worms: points of light on the ceiling, and the threads they hang down to catch flies
    const w = blank(), t = blank(), q = new Rng('glow_worms');
    for (const [x, y, big] of [[2, 3, 1], [6, 1, 0], [11, 2, 1], [14, 6, 0], [8, 6, 1], [4, 8, 0], [1, 12, 1], [6, 13, 0], [10, 10, 0], [13, 13, 1], [9, 14, 0], [3, 5, 0], [12, 8, 0]]) {
      if (big) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + a >= 0 && x + a < 16 && y + b >= 0 && y + b < 16) put(w, x + a, y + b, [38, 132, 158]);
      put(w, x, y, big ? [204, 255, 248] : [92, 214, 224]);
    }
    for (const x of [2, 6, 9, 13]) { const n = 3 + q.int(6); for (let y = 0; y < n; y++) put(t, x, y, y === n - 1 ? [122, 214, 218] : y % 3 === 1 ? [44, 84, 94] : [30, 52, 60]); }
    T.set('glow_worms', w); T.set('glow_worm_threads', t);
  }
  { // ---------- for the villages: bell, lantern, trapdoors, signs ----------
    const bronze: RGB = [190, 138, 58], r = new Rng('bell');
    T.set('bell', each(blank(), (x, y) => shade(bronze, (x < 6 ? 1.1 : x < 7 ? 1.32 : x > 9 ? .8 : 1) * (y === 11 ? 1.2 : y === 12 ? .82 : y === 7 ? .8 : 1) * r.between(.96, 1.04))));      // a bright rim, a groove around the middle
    T.set('lantern_metal', speckle('lantern_metal', family([92, 70, 56], .7), 2.45, .8, 8, .4));
    T.set('lantern', each(blank(), (x, y) => {                                 // four small windows with a flame behind them
      if (x === 5 || x === 10 || y === 7 || y === 13) return [104, 74, 50];
      const d = Math.hypot((x - 7.5) * 1.3, (y - 11) * .75); return d < 1.2 ? [255, 250, 214] : d < 2.4 ? [255, 222, 128] : [246, 178, 78];
    }));
    for (const [w, c] of [['oak', [162, 124, 76]], ['birch', [206, 188, 136]], ['spruce', [104, 74, 44]], ['maple', [166, 94, 64]]] as [string, RGB][]) {
      const boards = planks(`${w}_trapdoor`, c);
      T.set(`${w}_trapdoor`, each(blank(), (x, y) => {
        const rim = x < 2 || x > 13 || y < 2 || y > 13, bar = Math.abs(x - y) < 2;                   // a frame and a slanting brace
        if ((x === 3 || x === 12) && (y === 1 || y === 14)) return [70, 72, 78];
        return rim ? shade(c, x === 0 || y === 0 ? 1.02 : .8) : bar ? shade(c, x > y ? .7 : 1.12) : shade(get(boards, y, x), .9);
      }));
    }
    T.set('iron_door_upper', ironDoor(true)); T.set('iron_door_lower', ironDoor(false));
    { // a hatch: a riveted frame, two crossing bands, four holes one can see through
      const q = new Rng('iron_trapdoor'), c: RGB = [176, 180, 188], i = each(blank(), (x, y) => { const rim = x < 2 || x > 13 || y < 2 || y > 13, band = x === 7 || x === 8 || y === 7 || y === 8; return shade(c, (x === 0 || y === 0 ? 1.2 : x === 15 || y === 15 ? .55 : rim ? 1 : band ? (x === 8 || y === 8 ? .8 : 1.08) : .86) * q.between(.97, 1.03)); });
      for (const x of [1, 14]) for (const y of [1, 14]) put(i, x, y, shade(c, 1.35)); for (const x of [4, 10]) for (const y of [4, 10]) for (const a of [0, 1]) for (const b of [0, 1]) put(i, x + a, y + b, [0, 0, 0], 0);
      T.set('iron_trapdoor', i);
    }
    const ink: Record<string, RGB> = { d: [58, 42, 30], g: [238, 190, 62], G: [178, 128, 34], b: [206, 142, 74], B: [150, 92, 44], s: [206, 210, 218], S: [128, 134, 146], r: [176, 48, 44], w: [240, 238, 230] };
    const SHOWS: Record<string, string[]> = {
      blank: [], coin: ['....gggg....', '...gGGGGg...', '...gGggGg...', '...gGggGg...', '...gGGGGg...', '....gggg....'],
      bread: ['............', '...bbbbbb...', '..bBbbBbbB..', '..bbBbbBbB..', '..bbbbbbbB..', '...BBBBBB...'],
      hammer: ['...ssssss...', '...sSSSSS...', '......B.....', '.....B......', '....B.......', '...B........'],
      sword: ['.........ss.', '........sS..', '...B...sS...', '....B.sS....', '.....BS.....', '....B..B....'],
      bed: ['............', '.B..........', '.Bwwrrrrrr..', '.Bwwrrrrrr..', '.BBBBBBBBB..', '.B.......B..'],
      left: ['....d.......', '...dd.......', '..dddddddd..', '..dddddddd..', '...dd.......', '....d.......'],
      right: ['.......d....', '.......dd...', '..dddddddd..', '..dddddddd..', '.......dd...', '.......d....'] };
    for (const [n, rows] of Object.entries(SHOWS)) {
      const q = new Rng('sign'), i = blank();
      for (let y = 1; y < 10; y++) for (let x = 1; x < 15; x++) put(i, x, y, shade([184, 146, 94], (x === 1 || x === 14 || y === 1 || y === 9 ? .7 : y === 5 ? .93 : 1) * q.between(.96, 1.04)));
      for (let y = 10; y < 16; y++) for (const x of [7, 8]) put(i, x, y, shade([140, 104, 62], x === 7 ? 1 : .8));                          // the post: only in the hand and in the bag
      rows.forEach((l, y) => [...l].forEach((c, x) => { if (c !== '.') put(i, x + 2, y + 2, ink[c]); }));
      T.set(`sign_${n}`, i);
    }
  }
  const metals: [string, RGB][] = [['coal', [48, 48, 52]], ['copper', [208, 118, 74]], ['iron', [212, 186, 166]], ['gold', [244, 202, 66]], ['silver', [238, 244, 252]],
    ['nickel', [186, 180, 142]], ['aluminium', [178, 192, 204]], ['emerald', [44, 182, 96]], ['diamond', [118, 220, 222]]];
  for (const [m, c] of [['steel', [132, 150, 178]], ['nickel_steel', [120, 184, 170]]] as [string, RGB][]) T.set(`${m}_block`, polished(`${m}_block`, c));
  for (const [m, c] of metals) { T.set(`${m}_ore`, ore(`${m}_ore`, c)); T.set(`${m}_block`, (m === 'coal' ? dull : polished)(`${m}_block`, m === 'iron' ? [204, 204, 206] : m === 'nickel' ? [198, 184, 158] : c)); }          // iron and nickel look different in the rock
  T.set('sulphur_ore', ore('sulphur_ore', [218, 226, 112]));
  const cloth: [string, RGB][] = [['white', [232, 232, 230]], ['black', [38, 38, 42]], ['red', [172, 46, 42]], ['orange', [222, 126, 44]], ['yellow', [236, 198, 66]],
    ['green', [84, 134, 56]], ['blue', [54, 84, 158]], ['purple', [118, 62, 146]], ['brown', [112, 76, 48]], ['pink', [226, 142, 172]], ['grey', [128, 130, 136]], ['light_blue', [122, 178, 220]]];
  for (const [n, c] of cloth) {
    const r = new Rng(n);
    T.set(`${n}_cloth`, each(blank(), (x, y) => mix(shade(c, ((x + y) & 1 ? .93 : 1.04) * r.between(.95, 1.05)), [255, 255, 255], n === 'black' ? .03 : 0)));
  }
  // Coloured glass: a dark lead frame, one lead line across, and two shades of glass that one sees through (their alpha; the renderer takes more away).
  for (const [n, c] of cloth) {
    const r = new Rng(`${n} glass`), g = blank(), at = 5 + r.int(6);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const lead = x === 0 || y === 0 || x === 15 || y === 15, k = Math.abs(x - y + at - 8) < 1 ? 1.35 : (x > y + 8 - at ? 1.1 : .94) * r.between(.97, 1.03);
      put(g, x, y, lead ? mix(shade(c, .42), [60, 62, 68], .35) : shade(c, n === 'black' ? k * 1.1 : k * 1.08)); if (!lead) g[px(x, y) + 3] = 190;
    }
    T.set(`${n}_glass`, g);
  }
  { // barrel: staves with two iron hoops, a lid of boards; hay: straw tied with two strings; flower pot
    const wood: RGB = [146, 104, 62], hoop: RGB = [92, 94, 102], q = new Rng('barrel');
    T.set('barrel', each(blank(), (x, y) => { const h = y === 3 || y === 4 || y === 11 || y === 12; return h ? shade(hoop, (y === 3 || y === 11 ? 1.2 : .85) * q.between(.96, 1.04)) : shade(wood, (x % 4 === 3 ? .64 : x % 4 === 0 ? 1.12 : 1) * (y === 0 || y === 15 ? .74 : 1) * q.between(.93, 1.06)); }));
    T.set('barrel_top', each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? shade(wood, .62) : d > 6 ? shade(hoop, x + y < 15 ? 1.2 : .85) : shade(wood, (y % 4 === 1 ? .7 : 1.08) * (x > 5 && x < 10 && y > 5 && y < 10 && (x === 6 || x === 9 || y === 6 || y === 9) ? .72 : 1) * q.between(.93, 1.06)); }));
    const straw = family([206, 170, 70], .8), h = new Rng('hay');
    T.set('hay', each(blank(), (x, y) => x === 3 || x === 12 ? shade([150, 62, 40], y & 1 ? 1.1 : .85) : straw[Math.min(5, Math.max(0, (y * 5 + (x >> 2) * 3) % 5 + h.int(2)))]));
    T.set('hay_top', each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return x === 3 || x === 12 ? shade([150, 62, 40], y & 1 ? 1.1 : .85) : straw[Math.min(5, (Math.floor(d) & 1 ? 1 : 3) + h.int(3))]; }));
    const clay: RGB = [176, 98, 64], p = new Rng('pot');
    T.set('flower_pot', each(blank(), (x, y) => shade(clay, (y === 10 ? 1.22 : y === 12 ? .7 : 1) * (x < 6 ? 1.08 : x > 9 ? .84 : 1) * p.between(.96, 1.04))));
    T.set('flower_pot_top', each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 2.6 ? shade(clay, (d > 3.4 ? 1.18 : .8) * p.between(.96, 1.04)) : shade([92, 66, 46], p.between(.8, 1.15)); }));
  }
  drawRuins(T); drawFields(T); drawItems(T);
  return T;
}

// ---------- vaults, tombs and ruins ----------
/** Pictures for tomb walls. r red, b blue, g green, k black, y gold, w white. */
const PAINTINGS: Record<string, string[]> = {
  sun: ['................', '.......yy.......', '...y..yyyy..y...', '.....yyrryy.....', '....yyrrrryy....', 'bb..yrrrrrry..bb', 'bbb.yrrrrrry.bbb', 'gbbbyyrrrryybbbg', '.ggbb.yrry.bbgg.', '...ggb.yy.bgg...', '.....g....g.....', '................'],
  eye: ['................', '....kkkkkkk.....', '..kk.......kk...', '.k..kkkkkk...k..', '...kwwbbwwk.....', '..kwwbkkbwwkk...', '..kwwbkkbwwk.kk.', '...kwwbbwwk.....', '....kkkkkk......', '......k..k......', '.....kk...kkk...', '....k...........'],
  bird: ['................', '......kk........', '....kkkrk.......', '...y..kkk.......', '......kk........', '......kwkkkk....', '......wwwwwbkk..', '......wwwwbbbkk.', '.......wwwbb....', '.......r..r.....', '.......r..r.....', '......rr.rr.....'],
  boat: ['................', '.......r........', '.......kww......', '.......kwww.....', '.......kwwww....', '.......kwwww....', 'y......kwww....y', '.y.....k......y.', '.yyrrrrrrrrrryy.', '..yyyyyyyyyyyy..', '...yyyyyyyyyy...', 'bb.bb.bb.bb.bb.b'],
};
function drawRuins(T: Map<string, Img>): void {
  /** The same stone, ground smooth: less grain, a lit edge and a dark one. */
  const smooth = (name: string, from: Img, c: RGB): Img => { const r = new Rng(name); return each(blank(), (x, y) => shade(mix(get(from, x, y), c, .62), (x === 0 || y === 0 ? 1.12 : x === 15 || y === 15 ? .78 : 1) * r.between(.985, 1.015))); };
  T.set('polished_granite', smooth('polished_granite', T.get('granite')!, [152, 118, 106])); T.set('polished_basalt', smooth('polished_basalt', T.get('basalt')!, [70, 70, 80])); T.set('polished_limestone', smooth('polished_limestone', T.get('limestone')!, [198, 190, 166]));
  for (const [m, c] of [['stone', [134, 134, 136]], ['limestone', [194, 186, 162]], ['marble', [228, 226, 222]]] as [string, RGB][]) {
    const from = m === 'marble' ? speckle('marble', family([226, 224, 220], .28), 2.8, 2.6, 6, .3) : T.get(m)!, r = new Rng(`${m} pillar`);              // a vein would make rings around it
    T.set(`${m}_pillar`, each(blank(), (x, y) => shade(mix(get(from, x, y), c, .5), (x === 0 || x === 15 ? .7 : [1.1, 1.02, .9, .68][(x + 3) & 3]) * r.between(.98, 1.02))));      // grooves from top to bottom
    T.set(`${m}_pillar_top`, each(blank(), (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return shade(mix(get(from, x, y), c, .6), (d > 7 ? .8 : d > 6 ? 1.08 : d > 5 ? .74 : 1) * r.between(.98, 1.02)); }));
  }
  { const i = T.get('stone_bricks')!.slice(), r = new Rng('mossy bricks'); for (let k = 0; k < 8; k++) { let x = r.int(16), y = r.int(2) * 8 + 4 + r.int(5); for (let m = 0; m < 9; m++) { put(i, x, y, shade([92, 126, 58], r.between(.78, 1.08))); x += r.int(3) - 1; y += r.int(3) - 1; } } T.set('mossy_stone_bricks', i); }
  { // chest: dark boards with two iron bands, which run over the lid from front to back
    const c: RGB = [134, 86, 48], iron: RGB = [86, 90, 100], r = new Rng('chest'), band = (x: number): boolean => x === 3 || x === 4 || x === 11 || x === 12;
    const iron2 = (x: number, y: number): RGB => (x === 3 || x === 11) && y % 5 === 2 ? [168, 172, 182] : shade(iron, x === 3 || x === 11 ? 1.18 : .82);
    T.set('chest_top', each(blank(), (x, y) => band(x) ? iron2(x, y) : shade(c, (y % 4 === 3 ? .72 : 1.08) * r.between(.95, 1.05))));
    T.set('chest_front', each(blank(), (x, y) => band(x) ? iron2(x, y) : y === 7 ? shade(c, .5) : shade(c, (y === 15 || y === 11 ? .7 : y < 7 ? 1.1 : 1) * r.between(.95, 1.05))));
    T.set('chest_side', each(blank(), (x, y) => y === 7 ? shade(c, .5) : x === 1 || x === 14 ? shade(iron, .95) : shade(c, (y === 15 || y === 11 ? .7 : y < 7 ? 1.1 : 1) * r.between(.95, 1.05))));
  }
  { // for the vault ruins. The arrow slit: a dark cross in a frame of stone
    const s = T.get('stone_bricks')!, r = new Rng('slit'); T.set('arrow_slit', each(blank(), (x, y) => {
      const up = (x === 7 || x === 8) && y > 1 && y < 14, over = y > 5 && y < 9 && x > 3 && x < 12, near = x > 1 && x < 14 && y > 0 && y < 15; if (up || over) return shade([26, 26, 30], up && over ? .7 : r.between(.9, 1.2));
      return near ? shade([150, 150, 152], (x === 2 || y === 1 ? 1.12 : x === 13 || y === 14 ? .66 : 1) * r.between(.95, 1.04)) : get(s, x, y);
    }));
    // floors that break: long cracks, and pieces that are missing already
    const worn = (n: string, from: string, dark: RGB): void => {
      const i = T.get(from)!.slice() as Img, q = new Rng(n); for (const [x0, y0, dx] of [[2, 0, 1], [13, 3, -1], [5, 9, 1], [0, 12, 1]]) { let x = x0, y = y0; for (let k = 0; k < 11; k++) { put(i, x, y, shade(dark, q.between(.8, 1.15))); if (q.next() < .35) put(i, x + 1, y, shade(dark, 1.3)); if (q.next() < .72) x += dx; if (q.next() < .62) y++; } }
      for (const [x, y] of [[4, 4], [11, 7], [8, 13]]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]]) put(i, x + a, y + b, shade(dark, a + b > 1 ? 1.2 : .7)); T.set(n, i);
    };
    worn('crumbling_stone', 'stone_bricks', [58, 57, 56]); worn('crumbling_planks', 'oak_planks', [70, 50, 32]);
    // vault chests: grey steel with rivets, and a big round lock of copper or gold in front
    const plate: RGB = [92, 97, 106], steel = (n: string, lock: RGB | null, top = false): void => { const q = new Rng(n); T.set(n, each(blank(), (x, y) => {
      const d = lock ? Math.hypot(x - 7.5, y - 8.5) : 99; if (d < 4.6) return (x === 7 || x === 8) && y > 6 && y < 11 && !(y > 8 && x === 8) ? [22, 20, 20] : shade(lock!, (d > 3.6 ? (x + y < 16 ? 1.2 : .62) : d > 2.7 ? .78 : 1) * q.between(.96, 1.04));
      if (!top && y === 6) return shade(plate, .42);                         // under the lid
      const e = top ? Math.min(x, 15 - x, y, 15 - y) : Math.min(x, 15 - x, y < 6 ? y - 2 : 15 - y); if (e < 3) return e === 1 && (x + (top ? 0 : 2)) % 4 === 2 && (top || y !== 7) ? shade(plate, 1.75) : e === 2 ? shade(plate, .62) : shade(plate, 1.22 * q.between(.96, 1.04));      // the frame and its rivets
      return shade(plate, (1.02 - y * .012) * q.between(.94, 1.05)); })); };
    { // vault stone: dark slate behind a lattice of steel, with a rivet where the bars cross
      const s: RGB = [52, 57, 72], q = new Rng('vault stone'); T.set('vault_stone', each(blank(), (x, y) => {
        const a = (x + y) & 7, b = (x - y) & 7; if (!a && !b) return shade(plate, 1.7); if (!a || !b) return shade(plate, 1.12 * q.between(.95, 1.05));
        return shade(s, (a === 1 || b === 7 ? .62 : 1) * q.between(.9, 1.1)); })); }
    { // flames: three tongues, white-yellow inside, red at the tips; and a keg with a red band and a flame painted on it
      const q = new Rng('flames'), tall = [3, 5, 8, 11, 13, 11, 8, 9, 12, 15, 13, 9, 7, 9, 6, 3], L: RGB[] = [[255, 244, 188], [255, 208, 84], [247, 142, 40], [214, 72, 26]]; const img = blank();
      for (let x = 0; x < 16; x++) for (let y = 0; y < tall[x]; y++) { const k = y / tall[x] + Math.abs(((x + 4) % 6) - 2.5) * .09 + q.between(-.1, .1); if (y > tall[x] - 3 && q.next() < .25) continue; put(img, x, 15 - y, L[k < .3 ? 0 : k < .56 ? 1 : k < .84 ? 2 : 3]); }
      T.set('fire', img);
      const wood: RGB = [128, 88, 54], red: RGB = [176, 44, 34], p = new Rng('keg'), sign = ['...#....', '...##...', '.#.##...', '.####.#.', '.######.', '..####..'];
      T.set('powder_keg', each(blank(), (x, y) => { if (y >= 4 && y <= 11) { const s = sign[y - 5]?.[x - 4]; return s === '#' ? shade([250, 214, 120], p.between(.95, 1.05)) : shade(red, (y === 4 || y === 11 ? .7 : 1) * p.between(.94, 1.06)); } return shade(wood, (x % 4 === 3 ? .64 : x % 4 === 0 ? 1.12 : 1) * p.between(.93, 1.06)); }));
    }
    steel('vault_chest_top', null, true); steel('vault_chest_side', null); steel('copper_vault_chest_front', [206, 116, 74]); steel('gold_vault_chest_front', [240, 196, 66]);
    { const q = new Rng('fire bowl'), n = soft(q, 5); T.set('fire_bowl', each(blank(), (x, y) => { const k = n(x, y) + (15 - y) * .012; return k > .62 ? [255, 236, 150] : k > .46 ? [252, 188, 66] : k > .3 ? [240, 126, 36] : [196, 66, 26]; })); }
    { // the jar: burnt clay with a painted band, dark inside
      const c: RGB = [186, 108, 72], q = new Rng('jar'); T.set('clay_jar', each(blank(), (x, y) => y === 9 || y === 12 ? shade([84, 48, 38], q.between(.9, 1.1)) : y === 10 || y === 11 ? ((x + (y === 10 ? 0 : 2)) & 3) < 2 ? shade([232, 206, 160], q.between(.94, 1.04)) : shade(c, .8) : shade(c, (x < 5 ? 1.14 : x > 10 ? .8 : 1) * q.between(.94, 1.05))));
      T.set('clay_jar_top', each(blank(), (x, y) => x > 5 && x < 10 && y > 5 && y < 10 ? [44, 26, 22] : shade(c, q.between(.98, 1.14))));
    }
  }
  { // cobweb: threads from the middle, and rings that sag between them
    const i = blank(), r = new Rng('web'), dot = (x: number, y: number): void => { if (x >= 0 && y >= 0 && x < 16 && y < 16) put(i, x, y, shade([222, 225, 230], r.between(.86, 1.04))); };
    const ends = [[0, 0], [9, 0], [15, 0], [15, 6], [15, 15], [6, 15], [0, 15], [0, 9]], at = (k: number, t: number): [number, number] => [7.5 + (ends[k & 7][0] - 7.5) * t, 7.5 + (ends[k & 7][1] - 7.5) * t];
    for (let k = 0; k < 8; k++) for (let t = 0; t <= 1; t += .05) { const [x, y] = at(k, t); dot(Math.round(x), Math.round(y)); }
    for (const t of [.42, .8]) for (let k = 0; k < 8; k++) { const [ax, ay] = at(k, t), [bx, by] = at(k + 1, t); for (let q = 0; q <= 1; q += .08) { const sag = 1 - 1.1 * q * (1 - q); dot(Math.round(7.5 + (ax + (bx - ax) * q - 7.5) * sag), Math.round(7.5 + (ay + (by - ay) * q - 7.5) * sag)); } }
    T.set('cobweb', i);
  }
  const ink: Record<string, RGB> = { r: [168, 60, 46], b: [44, 104, 146], g: [72, 128, 90], k: [52, 42, 38], y: [222, 164, 50], w: [244, 238, 220] }, wall: RGB = [218, 200, 158];
  for (const n of [...Object.keys(PAINTINGS), 'border']) {                      // stripes above and below run on into the next wall
    const r = new Rng(`painted ${n}`), rows = PAINTINGS[n];
    T.set(`painted_wall_${n}`, each(blank(), (x, y) => {
      const k = y < 2 || y > 13 ? (y === 0 || y === 15 ? 'r' : 'b') : rows ? rows[y - 2][x] : y === 2 || y === 13 ? 'y' : Math.abs((x & 7) - 3.5) < (y - 2) / 2.6 ? ((x >> 3) & 1 ? 'b' : 'r') : y < 6 && Math.abs(((x + 4) & 7) - 3.5) < 1 ? 'g' : '.';
      return shade(ink[k] ?? wall, r.between(.93, 1.05) * (r.next() < .05 ? .86 : 1));                  // a little worn
    }));
  }
  { // sarcophagus: a painted figure on a slab of stone (head at the top of the picture, as for a bed)
    const stone = T.get('polished_limestone')!, r = new Rng('sarcophagus'), gold = ink.y, blue = ink.b, rim = (x: number, y: number, end: number): RGB => x === 1 || x === 14 || y === end ? shade(gold, .9) : get(stone, 3 + x % 9, 3 + y % 9);
    T.set('sarcophagus_head', each(blank(), (x, y) => {
      if (x < 4 || x > 11 || y < 2) return rim(x, y, 1);
      if (y < 9 && x > 5 && x < 10 && y > 3) return y === 6 && (x === 6 || x === 9) ? ink.k : y === 8 && (x === 7 || x === 8) ? shade(ink.r, .9) : shade([206, 150, 96], y === 4 ? .85 : r.between(.97, 1.04));
      if (y < 10) return shade(y & 1 ? blue : gold, r.between(.94, 1.06)); if (y < 12) return shade(y === 10 ? ink.r : ink.g, r.between(.94, 1.06));
      return Math.abs(Math.abs(x - 7.5) - (y - 11)) < .9 ? shade([206, 150, 96], .95) : shade(gold, r.between(.92, 1.06));      // crossed arms
    }));
    T.set('sarcophagus_foot', each(blank(), (x, y) => x < 4 || x > 11 || y > 12 ? rim(x, y, 14) : x === 4 || x === 11 ? shade(blue, .9) : y > 10 ? shade([206, 150, 96], x === 7 ? .7 : 1) : x > 6 && x < 9 ? (y % 3 === 2 ? ink.r : y % 3 ? blue : ink.w) : shade(gold, (y & 3) === 3 ? .74 : r.between(.94, 1.06))));
    T.set('sarcophagus_side', each(blank(), (x, y) => y < 2 ? shade(gold, 1) : y < 5 ? shade(get(stone, x, y + 3), y === 2 ? 1.08 : .92) : y === 5 || y === 14 ? shade(gold, .85) : y > 14 ? get(stone, x, 9) : shade(ink[['b', 'w', 'r', 'w', 'g', 'w', 'r', 'w'][x >> 1 & 7]], (x & 1 ? .8 : 1) * r.between(.93, 1.05))));
  }
}

// ---------- farming ----------
function drawFields(T: Map<string, Img>): void {
  const soil = T.get('dirt')!, r = new Rng('fields');
  for (const [n, f] of [['farmland', 1], ['wet_farmland', .58]] as const)                                             // furrows: a lit ridge, a dark groove
    T.set(n, each(blank(), (x, y) => { const k = (y + (x > 5 && x < 11 ? 1 : 0)) & 3; return shade(get(soil, x, y), f * [1.16, 1, .66, .84][k] * r.between(.96, 1.04)); }));
  /** One stalk from the ground up. */
  const stalk = (i: Img, x: number, tall: number, c: RGB, lean = 0): void => { for (let k = 0; k < tall; k++) put(i, x + Math.round(lean * k / 8), 15 - k, shade(c, (k & 1 ? .88 : 1.06) * (k < 2 ? .8 : 1))); };
  for (let s = 0; s < 4; s++) {
    const w = blank(), q = new Rng(`wheat${s}`), tall = [4, 8, 12, 13][s], green: RGB = [[96, 158, 58], [104, 160, 56], [146, 162, 62], [208, 166, 70]][s] as unknown as RGB;
    for (let x = 0; x < 16; x += s ? 2 : 3) { const h = tall - q.int(3); stalk(w, x + (x & 2 ? 1 : 0), h, green, q.between(-1, 1));
      if (s > 1) for (let k = 0; k < (s === 3 ? 5 : 3); k++) { const y = 16 - h + k, a = x + (x & 2 ? 1 : 0), ear: RGB = s === 3 ? [234, 194, 92] : [166, 174, 80]; put(w, a, y, shade(ear, k & 1 ? .86 : 1.08)); if (k & 1) { put(w, a + 1, y, shade(ear, .76)); put(w, a - 1, y - 1, ear); } } }
    T.set(`wheat_crop_${s}`, w);
    for (const [n, leaf, root] of [['carrot_crop', [82, 156, 62], [236, 128, 38]], ['potato_crop', [92, 142, 70], [206, 172, 104]]] as [string, RGB, RGB][]) {
      const i = blank(), p = new Rng(`${n}${s}`), high = [3, 5, 8, 9][s], feather = n === 'carrot_crop';
      for (const x of [2, 7, 12]) {
        stalk(i, x, high - 1, shade(leaf, .8));
        for (let k = 1; k < high; k++) { const wide = feather ? Math.min(2, k >> 1) : Math.round(Math.sin(k / high * Math.PI) * (s < 2 ? 1 : 2.4)); for (let a = -wide; a <= wide; a++) if (feather ? (a + k) & 1 || !a : p.next() > .14) put(i, x + a, 15 - k, shade(leaf, p.between(.8, 1.22))); }
        if (s === 3) for (const [a, b] of feather ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[-2, 0], [-1, 0], [2, 0], [3, 0], [2, 1]]) put(i, x + a, 15 - b, shade(root, b ? 1.12 : .92));
        if (s === 3 && !feather) { put(i, x, 16 - high, [240, 236, 246]); put(i, x + 1, 17 - high, [228, 196, 90]); }
      }
      T.set(`${n}_${s}`, i);
    }
  }
}

// ---------- things that are not blocks ----------
function drawItems(T: Map<string, Img>): void {
  const O = 255, line = (i: Img, x0: number, y0: number, x1: number, y1: number, c: (k: number) => RGB, thick = 1): void => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) { const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n); for (let t = 0; t < thick; t++) put(i, x + t, y, shade(c(k), t ? .8 : 1)); }
  };
  /** A dark edge around everything, so it is easy to see on any ground. */
  const edge = (i: Img): Img => {
    const o = i.slice() as Img, on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < 16 && y < 16 && i[px(x, y) + 3] === O;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!on(x, y)) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (on(x + a, y + b)) { put(o, x, y, shade(get(i, x + a, y + b), .42)); break; }
    return o;
  };
  const wood = (k: number): RGB => shade([138, 98, 56], k & 1 ? .9 : 1.08);
  const heads: [string, RGB][] = [['wooden', [172, 136, 84]], ['stone', [142, 142, 146]], ['copper', [212, 122, 78]], ['iron', [214, 216, 222]], ['steel', [122, 144, 178]], ['nickel_steel', [116, 186, 170]], ['diamond', [120, 226, 228]], ['tipped', [92, 150, 140]]];
  const TIP: RGB = [150, 246, 250];
  for (const [n, metal] of heads) {
    const tips = n === 'tipped', c = metal, m = (k: number): RGB => shade(c, [1.12, 1, .9][k % 3]);           // tips: the edge that cuts is diamond
    const pick = blank(); line(pick, 3, 13, 11, 5, wood, 2); for (const [x, y] of [[4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 3], [10, 3], [11, 4], [12, 5], [12, 6], [13, 7], [13, 8], [13, 9], [13, 10]]) { put(pick, x, y, m(x)); put(pick, x - (y > 5 ? 1 : 0), y + (y > 5 ? 0 : 1), shade(c, .8)); }
    if (tips) for (const [x, y] of [[4, 2], [5, 2], [4, 3], [5, 3], [6, 2], [13, 10], [13, 9], [12, 9], [12, 10], [13, 8]]) put(pick, x, y, shade(TIP, x + y > 14 ? .85 : 1));
    const spear = blank(); line(spear, 1, 14, 10, 5, wood, 2); for (const [x, y] of [[9, 5], [10, 6], [9, 6], [10, 5]]) put(spear, x, y, [84, 56, 36]);
    for (const [x, y, k] of [[14, 1, 1.2], [13, 1, 1.12], [13, 2, 1.12], [14, 2, .95], [12, 2, 1.12], [12, 3, 1.05], [13, 3, .86], [11, 3, 1.1], [11, 4, 1], [12, 4, .84], [10, 4, 1], [11, 5, .82], [13, 4, .74], [10, 3, 1.05], [12, 5, .72]]) put(spear, x, y, tips && x > 11 && y < 4 ? shade(TIP, k) : shade(c, k));
    T.set(`item_${n}_spear`, edge(spear));
    T.set(`item_${n}_pickaxe`, edge(pick));
    const axe = blank(); line(axe, 3, 13, 11, 5, wood, 2); for (let y = 1; y < 8; y++) for (let x = 5; x < 13; x++) if (Math.hypot(x - 7, y - 3.5) < 3.6 && x + y < 14) put(axe, x, y, shade(c, x + y < 8 ? 1.12 : x + y > 11 ? .82 : 1)); if (tips) for (let y = 1; y < 8; y++) for (let x = 5; x < 13; x++) if (axe[px(x, y) + 3] && get(axe, x, y)[2] > 100 && Math.hypot(x - 8.4, y - 4.4) > 3.1 && x + y < 11) put(axe, x, y, TIP); T.set(`item_${n}_axe`, edge(axe));
    const dig = blank(); line(dig, 2, 13, 9, 6, wood, 2); for (let y = 1; y < 8; y++) for (let x = 8; x < 15; x++) if (Math.hypot(x - 11.2, y - 4) < 3.1) put(dig, x, y, shade(tips && x - y > 7 ? TIP : c, x - y < 6 ? 1.1 : tips && x - y > 7 ? 1 : .85)); T.set(`item_${n}_shovel`, edge(dig));
    const sword = blank(); line(sword, 2, 13, 5, 10, wood, 2); line(sword, 6, 9, 13, 2, k => tips && k > 3 ? shade(TIP, k % 2 ? 1 : .92) : m(k), 2); line(sword, 4, 7, 8, 11, () => shade(c, .7)); T.set(`item_${n}_sword`, edge(sword));
    const hoe = blank(); line(hoe, 3, 13, 11, 5, wood, 2); for (const [x, y] of [[5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 3], [11, 3], [12, 4], [5, 3], [6, 3], [5, 4]]) { put(hoe, x, y, tips && x < 8 ? TIP : m(x)); if (x > 6) put(hoe, x, y + 1, shade(c, .8)); } T.set(`item_${n}_hoe`, edge(hoe));
  }
  // armour: every piece a shape of rows, brighter on the left; helmets and breasts are each suit's own, as on the body (armour.ts). d dark, h bright, b brass, i ice; r: a rivet
  const ROUND = ['.......xx.......', '.....xxxxxx.....', '....xxxxxxxx....', '...xxxxxxxxxx...', '...xxxxxxxxxx...', '...dddddddddd...', '...xxx....xxx...', '...xxx....xxx...', '...xxx....xxx...', '....xx....xx....'];
  const PLATE = ['...xx......xx...', '..xxxx....xxxx..', '..xxxxx..xxxxx..', '..xxxxxxxxxxxx..', '..dxxxxxxxxxxd..', '....xxxxxxxx....', '....xxxxxxxx....', '....xxxxxxxx....', '....xxxxxxxx....', '....dddddddd....', '....xxxxxxxx....'];
  const over = (rows: string[], more: Record<number, string>): string[] => rows.map((l, y) => [...l].map((q, x) => { const m = more[y]?.[x]; return m && m !== ' ' ? m : q; }).join(''));
  const HEAD: Record<string, string[]> = {
    leather: ['................', '......xxxx......', '....xxxxxxxx....', '...xxxxxxxxxx...', '...xxxxxxxxxx...', '...dddddddddd...', '...xxx....xxx...', '...xxx....xxx...', '...xx......xx...', '...d........d...'], copper: ['.......dd.......', '.....xxxxxx.....', '...xxxxxxxxxx...', '...xxxxxxxxxx...', '...xxxxxxxxxx...', '...dddddddddd...', '...xxx....xxx...', '...xxx....xxx...', '..xxxx....xxxx..', '.xxxx......xxxx.'],
    iron: over(ROUND, { 4: '    r      r    ', 6: '       dd       ', 7: '       hd       ', 8: '       hd       ' }), steel: ['.......hd.......', '.....xxhdxx.....', '....xxxhdxxx....', '...xxxxhdxxxx...', '...xxxxxxxxxx...', '..dddddddddddd..', '...xx......xx...', '...xxxx..xxxx...', '...xxxx..xxxx...', '...xxxx..xxxx...'],
    nickel_steel: ['.h............h.', '.hh..xxxxxx..hh.', '.hhhxxxbbxxxhhh.', '..hhxxxbbxxxhh..', '..hxxxxbbxxxxh..', '...bbbbbbbbbb...', '...xxx....xxx...', '...xxx....xxx...', '...xxx....xxx...', '....bb....bb....'], diamond: ['.......hh.......', '......hhhh......', '....xxxhhxxx....', '...xxxxiixxxx...', '...xxxxiixxxx...', '...dddddddddd...', '...xxx....xxx...', '...xxxx..xxxx...', '...xxxx..xxxx...', '....xx....xx....'] };
  const CHEST: Record<string, string[]> = {
    leather: over(PLATE, { 2: '       dd       ', 3: '      cddc      ', 5: '      cddc      ', 7: '      cddc      ', 9: '       bb       ' }), copper: over(PLATE, { 3: '      hhhh      ', 4: '     hhhhhh     ', 5: '     hhddhh     ', 6: '     hhhhhh     ', 7: '      hhhh      ' }),
    iron: over(PLATE, { 3: '   r        r   ', 5: '    dddddddd    ', 6: '    r      r    ', 7: '    dddddddd    ', 8: '    r      r    ' }), steel: ['.xxxx......xxxx.', '.xxxxx....xxxxx.', '.xxxxxx..xxxxxx.', '.dxxxxxhdxxxxxd.', '..dd.xxhdxx.dd..', '....xxxhdxxx....', '....xxxhdxxx....', '....xxxhdxxx....', '....dddddddd....', '....xxxddxxx....', '....xxx..xxx....'],
    nickel_steel: ['hbbbb......bbbbh', 'hxxxxx....xxxxxh', '.xxxxxx..xxxxxx.', '.bxxxxbbbbxxxxb.', '..bb.xbxxbx.bb..', '....xxbxxbxx....', '....xxbxxbxx....', '....xxbbbbxx....', '....dddddddd....', '....xxxddxxx....', '....bbb..bbb....'], diamond: ['.ixxx......xxxi.', '.xxxxx....xxxxx.', '.xxxxxx..xxxxxx.', '.dxxxxxiixxxxxd.', '..dd.xiiiix.dd..', '....xxxiixxx....', '....xxxhdxxx....', '....xxxhdxxx....', '....dddddddd....', '....xxxddxxx....', '....xxx..xxx....'] };
  for (const [n, c] of [['leather', [150, 96, 56]] as [string, RGB], ...heads.slice(2, 7)]) {
    const own: Record<string, RGB> = { b: [220, 176, 84], i: [214, 255, 255], c: [206, 170, 116] };
    const piece = (name: string, rows: string[]): void => {
      const i = blank(), top = (16 - rows.length) >> 1, r = new Rng(`${n} ${name}`), at = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') !== '.';
      rows.forEach((l, y) => [...l].forEach((q, x) => {
        if (q === '.') return; const rim = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1), side = x < 6 ? 1.14 : x > 10 ? .82 : 1; let k = side * (q === 'd' ? .62 : q === 'h' ? 1.18 : q === 'r' ? 1.3 : 1);
        if (own[q]) { put(i, x, top + y, shade(own[q], side)); return; }
        if (q === 'x') { if (n === 'leather' || n === 'copper') k *= r.between(.86, 1.1); else if (n === 'steel' && rim) k *= 1.12; else if (n === 'diamond') k *= [.86, .96, 1.08, 1.16][(x + y * 2) >> 1 & 3]; else if (n === 'nickel_steel' && rim && (y === rows.length - 1 || !at(x, y - 1))) { put(i, x, top + y, shade(own.b, side)); return; } }
        put(i, x, top + y, shade(c, k));
      })); T.set(`item_${n}_${name}`, edge(i));
    };
    piece('helmet', HEAD[n]); piece('body_armour', CHEST[n]);
    piece('leg_armour', over(['....xxxxxxxx....', '....dddddddd....', '....xxxxxxxx....', '....xxx..xxx....', '....xxx..xxx....', '....ddd..ddd....', '....xxx..xxx....', '....xxx..xxx....', '....xxx..xxx....', '....xxx..xxx....'], n === 'leather' ? {} : n === 'diamond' ? { 4: '     i    i     ', 5: '    iid  dii    ' } : n === 'iron' ? { 3: '     r    r     ', 5: '    hhd  dhh    ' } : { 5: '    hhd  dhh    ', 6: '    hhd  dhh    ' }));
    piece('boots', over(['...xxx...xxx....', '...xxx...xxx....', '...xxx...xxx....', '...ddd...ddd....', '...xxx...xxx....', '...xxxx..xxxx...', '...xxxxx.xxxxx..', '...ddddd.ddddd..'], n === 'leather' ? { 0: '   hhh   hhh    ', 3: '   xxx   xxx    ' } : n === 'nickel_steel' ? { 1: '  h     h       ', 2: '  h     h       ' } : n === 'diamond' ? { 6: '       i     i  ' } : n === 'copper' ? {} : { 6: '      hh    hh  ' }));
  }
  // shields: round, boards across, a rim and a knob in the middle
  for (const [n, rim, board] of [['wooden', [104, 72, 42], [168, 122, 72]], ['iron', [206, 208, 214], [150, 104, 60]], ['steel', [122, 144, 178], [120, 82, 50]]] as [string, RGB, RGB][]) {
    const i = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5), l = x + y < 13 ? 1.14 : x + y > 18 ? .8 : 1; if (d < 7) put(i, x, y, d > 5.6 || d < 2 ? shade(rim, l * (d < 1 ? 1.2 : 1)) : shade(board, (y % 3 === 0 ? .74 : 1) * l * (Math.abs(x - 7.5) < 1 ? .9 : 1))); }
    if (n !== 'wooden') for (const [x, y] of [[7, 3], [8, 3], [7, 12], [8, 12], [3, 7], [3, 8], [12, 7], [12, 8]]) put(i, x, y, shade(rim, .92)); T.set(`item_${n}_shield`, edge(i));
  }
  {                                                                            // the Roman one: tall, red, a brass rim, wings around an iron knob
    const i = blank(), red: RGB = [170, 40, 36], brass: RGB = [214, 172, 78], iron: RGB = [206, 208, 214];
    for (let y = 0; y < 16; y++) for (let x = 2; x < 14; x++) { const rim = x === 2 || x === 13 || y === 0 || y === 15, corner = (x < 3 || x > 12) && (y < 1 || y > 14), l = x < 5 ? 1.14 : x > 10 ? .82 : 1; if (!corner) put(i, x, y, rim ? shade(brass, l * .92) : shade(red, l * (y % 5 === 4 ? .9 : 1))); }
    for (const [x, y] of [[7, 2], [8, 2], [7, 3], [8, 3], [7, 12], [8, 12], [7, 13], [8, 13], [5, 5], [4, 4], [4, 6], [3, 3], [10, 5], [11, 4], [11, 6], [12, 3], [5, 10], [4, 11], [4, 9], [3, 12], [10, 10], [11, 11], [11, 9], [12, 12]]) put(i, x, y, shade(brass, 1.08));
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) { const far = Math.hypot(x - 7.5, y - 7.5); put(i, x, y, shade(iron, far > 2 ? .62 : x + y < 15 ? 1.14 : .84)); }
    T.set('item_roman_shield', i);
  }
  const stick = blank(); line(stick, 3, 13, 12, 4, wood, 2); T.set('item_stick', edge(stick));
  const blob = (name: string, c: RGB, f: (x: number, y: number) => number, spots = 10, lightest = 1.25): Img => { const r = new Rng(name), i = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (f(x - 7.5, y - 7.5) < 1) put(i, x, y, shade(c, (x + y < 12 ? lightest : x + y > 19 ? .78 : 1) * r.between(.93, 1.07))); for (let k = 0; k < spots; k++) { const x = r.int(16), y = r.int(16); if (i[px(x, y) + 3]) put(i, x, y, shade(c, .7)); } return i; };
  const set = (n: string, i: Img): void => { T.set(`item_${n}`, edge(i)); };
  set('coal', blob('coal', [54, 54, 60], (x, y) => Math.hypot(x, y * 1.15) / (5.4 + Math.sin(Math.atan2(y, x) * 5) * .7), 16, 1.6));
  for (const [n, c] of [['copper', [212, 122, 78]], ['iron', [204, 204, 208]], ['gold', [248, 206, 70]], ['silver', [236, 242, 250]], ['nickel', [202, 188, 162]], ['steel', [122, 144, 178]], ['nickel_steel', [116, 186, 170]]] as [string, RGB][]) {
    const i = blank(); for (let y = 5; y < 12; y++) for (let x = 0; x < 16; x++) { const top = y < 8, l = top ? 5 - (y - 5) : 2, r = top ? 14 - (y - 5) : 11; if (x >= l && x <= r + (top ? 0 : Math.max(0, 11 - y))) put(i, x, y, shade(c, top ? 1.15 : x > r ? .62 : y === 8 ? .95 : .82)); } set(`${n}_ingot`, i);
  }
  for (const [n, c, tall] of [['emerald', [44, 190, 100], 1], ['diamond', [120, 226, 228], 0]] as [string, RGB, number][]) {
    const i = blank(); for (let y = 2; y < 14; y++) for (let x = 0; x < 16; x++) { const a = Math.abs(x - 7.5), w = tall ? Math.min(4.5, (y - 1) * 1.4, (14 - y) * 1.4) : y < 6 ? 3 + (y - 2) : (14 - y) * .82; if (a <= w) put(i, x, y, shade(c, (y < 6 ? 1.22 : 1) * (x < 6 ? 1.12 : x > 9 ? .74 : 1) * (tall || y !== 6 ? 1 : .8))); } set(n, i);
  }
  { // honey: a small glass jar with a cloth over it
    const i = blank(); for (let y = 5; y < 15; y++) for (let x = 3; x < 13; x++) { if ((y === 5 || y === 14) && (x === 3 || x === 12)) continue; put(i, x, y, y < 7 ? [206, 226, 232] : shade([238, 166, 36], x < 5 ? 1.16 : x > 10 ? .74 : y > 12 ? .86 : 1)); }
    for (let y = 1; y < 5; y++) for (let x = 3; x < 13; x++) if (y > 1 || (x > 3 && x < 12)) put(i, x, y, y === 4 ? [150, 48, 40] : (x + y) & 1 ? [232, 222, 200] : [196, 70, 58]); put(i, 5, 8, [255, 226, 140]); put(i, 5, 9, [255, 226, 140]); set('honey', i);
  }
  { // the pie: a brown rim, orange inside, a lighter cross on it
    const i = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot((x - 7.5) / 7, (y - 8) / 5); if (d < 1) put(i, x, y, d > .78 ? shade([196, 138, 72], (x & 1 ? 1.1 : .9) * (y > 9 ? .82 : 1)) : (x === 7 || x === 8 || y === 8) ? [224, 176, 104] : shade([222, 124, 40], (x + y) % 5 === 0 ? .86 : 1)); } set('pumpkin_pie', i);
  }
  { const i = blob('apple', [206, 44, 40], (x, y) => Math.hypot(x, y - 1.2) / (5.2 - (Math.abs(x) < 1.2 && y < -2 ? 1.6 : 0)), 0); put(i, 7, 3, [96, 66, 38]); put(i, 8, 2, [96, 66, 38]); for (const [x, y] of [[9, 2], [10, 2], [11, 1], [10, 1]]) put(i, x, y, [92, 160, 60]); put(i, 5, 6, [255, 190, 180]); set('apple', i); }
  { const i = blank(); for (const [a, b, q] of [[5, 9, 1], [10, 10, .9], [8, 6, 1.12]]) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) if (Math.hypot(x, y) < 2.4) put(i, a + x, b + y, shade([204, 40, 62], q * (x + y < -1 ? 1.35 : x + y > 2 ? .7 : 1))); for (const [x, y] of [[8, 3], [9, 2], [10, 3], [11, 2]]) put(i, x, y, [92, 160, 60]); set('berries', i); }
  for (const [n, c] of [['bucket', null], ['water_bucket', [58, 112, 200]], ['lava_bucket', [240, 134, 32]]] as [string, RGB | null][]) {
    const i = blank(), tin: RGB = [172, 178, 186];
    for (let y = 5; y < 14; y++) { const w = 5.4 - (y - 5) * .28; for (let x = 0; x < 16; x++) { const a = x - 7.5; if (Math.abs(a) <= w) put(i, x, y, shade(tin, (a < -w + 2 ? 1.2 : a > w - 2.4 ? .66 : 1) * (y === 9 ? .82 : 1))); } }
    for (let y = 3; y < 7; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot((x - 7.5) / 5.6, (y - 4.9) / 1.9); if (d < 1) put(i, x, y, d > .74 ? shade(tin, 1.24) : c ? shade(c, (x + y) & 3 ? 1 : 1.3) : [70, 74, 82]); }
    for (let k = 0; k <= 16; k++) { const q = Math.PI * k / 16, x = Math.round(7.5 - Math.cos(q) * 5.5), y = Math.round(4 - Math.sin(q) * 3.2); if (y < 4) put(i, x, Math.max(0, y), shade(tin, .7)); }
    set(n, i);
  }
  { // the coin: a plain gold-brown disc with a raised rim and an ingot stamped on it
    const i = blank(), c: RGB = [226, 172, 66];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 6.4) put(i, x, y, shade(c, d > 5 ? (x + y < 15 ? 1.22 : .8) : d > 4.1 ? .74 : 1)); }
    for (let y = 6; y < 10; y++) for (let x = 5; x < 11; x++) if (!((y === 6) && (x === 5 || x === 10))) put(i, x, y, shade(c, y === 6 ? 1.32 : y === 9 ? .6 : .82)); set('coin', i);
  }
  for (const [n, c] of [['copper_key', [212, 122, 78]], ['gold_key', [248, 206, 70]]] as [string, RGB][]) {      // a ring, a shaft across, and its teeth
    const i = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 4.5, y - 4.5); if (d < 4 && d > 1.6) put(i, x, y, shade(c, x + y < 9 ? 1.2 : .82)); }
    line(i, 7, 7, 13, 13, k => shade(c, k & 1 ? .95 : 1.08), 2); for (const [x, y] of [[13, 10], [14, 10], [14, 11], [10, 13], [11, 13], [10, 12]]) put(i, x, y, shade(c, .84)); set(n, i);
  }
  { // the telescope: three brass tubes, each wider than the one before, and glass at the end
    const i = blank(); for (let k = 0; k <= 44; k++) { const q = k / 44, x = 2.5 + 10 * q, y = 13 - 10 * q, w = q < .3 ? 1.1 : q < .62 ? 1.8 : 2.5, ring = [.0, .3, .62, .94].some(r => Math.abs(q - r) < .035); for (let a = -w; a <= w; a += .5) put(i, Math.round(x + a * .72), Math.round(y + a * .72), shade(ring ? [236, 178, 96] : [196, 112, 66], a < -w * .3 ? 1.25 : a > w * .4 ? .7 : 1)); }
    for (const a of [-2, -1, 0, 1, 2]) put(i, Math.round(13.2 + a * .72), Math.round(2.4 + a * .72), [176, 216, 232]); set('telescope', i);
  }
  { // sulphur: a heap of pale yellow crystals
    const i = blank(); for (const [x0, y0, w, h] of [[4, 8, 4, 5], [8, 5, 4, 8], [6, 3, 3, 6], [11, 9, 3, 4]]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!(y === 0 && (x === 0 || x === w - 1) && w > 3)) put(i, x0 + x, y0 + y, shade([222, 218, 92], y === 0 ? 1.3 : x === 0 ? 1.12 : x === w - 1 ? .7 : .94)); set('sulphur', i);
  }
  { // a flint: a dark chipped stone with bright edges; and with a bow of steel to strike it on
    const l: Record<string, RGB> = { a: [150, 152, 160], b: [92, 94, 104], c: [58, 60, 70], d: [38, 40, 48], s: [222, 226, 234], t: [158, 164, 176], y: [255, 214, 96] };
    const draw = (rows: string[], n: string): void => { const i = blank(); rows.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') put(i, x, y, l[q]); })); set(n, i); };
    draw(['................', '................', '........aa......', '.......abba.....', '......abbcba....', '.....abbccbb....', '.....abccccb....', '....abbccdcc....', '....abccddc.....', '...abbccddc.....', '...abcccdc......', '...bbccddc......', '....bccdd.......', '.....ddd........', '................', '................'], 'flint');
    draw(['................', '..ssssssss......', '.ssttttttss.....', '.st......tt.....', '.st.............', '.st......y......', '.st....y........', '.st......aa.....', '.sst..y.abba....', '..ttt..abbcba...', '.......abccbb...', '......abbccdc...', '......abccddc...', '.......bccdd....', '........ddd.....', '................'], 'flint_and_steel');
  }
  { // a minecart from the side: boards, iron bands and two wheels
    const i = blank(), q = new Rng('minecart'), wood: RGB = [146, 104, 62], iron: RGB = [124, 128, 138];
    for (let y = 4; y < 12; y++) for (let x = 1 + (y > 9 ? 1 : 0); x < 15 - (y > 9 ? 1 : 0); x++) put(i, x, y, y === 4 ? shade(iron, 1.25) : x === 3 || x === 12 || y === 11 ? shade(iron, .8) : shade(wood, ((y - 5) % 3 === 2 ? .7 : 1) * q.between(.92, 1.08)));
    for (const m of [4, 11]) for (let y = -2; y < 2; y++) for (let x = -2; x < 2; x++) if (Math.hypot(x + .5, y + .5) < 2) put(i, m + x + 1, 13 + y, shade(iron, Math.hypot(x + .5, y + .5) < 1 ? 1.2 : .55));
    set('minecart', i);
  }
  { // a boat seen from a little above: planks, a light rim, a bench and an oar
    const l: Record<string, RGB> = { a: [206, 160, 102], b: [158, 112, 66], c: [124, 86, 50], d: [88, 60, 36], e: [66, 44, 28], o: [222, 188, 132], p: [178, 138, 88] }, i = blank();
    ['................', '............oo..', '...........oop..', '..........op....', 'aa.......op...aa', 'baaa....op..aaab', 'bdeaaaaaaaaaaedb', 'bbdeeeopeeeeedbb', 'cbbddopddddddbbc', 'cbbbbbbbbbbbbbbc', '.cccccccccccccc.', '.dbbbbbbbbbbbbd.', '..dccccccccccd..', '...dddddddddd...', '................', '................'].forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') put(i, x, y, l[q]); })); set('boat', i);
  }
  { // a saddle from the side: the seat, its flap, a strap and an iron stirrup; and a coil of rope
    const l: Record<string, RGB> = { a: [186, 112, 62], b: [150, 84, 44], c: [112, 60, 32], d: [84, 44, 24], r: [168, 52, 44], s: [196, 200, 210], t: [140, 146, 158], x: [214, 178, 116], y: [180, 142, 84], z: [138, 104, 60] };
    const draw = (rows: string[], n: string): void => { const i = blank(); rows.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') put(i, x, y, l[q]); })); set(n, i); };
    draw(['................', '..aa.........a..', '..aba.......aab.', '..abba.....aabb.', '..abbbaaaaaabbc.', '..cbbbbbbbbbbcc.', '..rcbbbbbbbbccr.', '..rrccbbbbbccrr.', '..rrrcabbbcdrrr.', '...rrcabbbcdrr..', '.....cabbbcd....', '.....ccbbccd....', '.......cd.......', '......ssst......', '......s..t......', '......tttt......'], 'saddle');
    draw(['................', '.....xxxxxx.....', '...xxyyyyyyxx...', '..xyzz....zzyx..', '..xy..xxxx..yz..', '.xyz.xyyyyx.zyz.', '.xy.xyz..zyx.yz.', '.xy.xy....yz.yz.', '.xy.xyz..zyz.yz.', '.xyz.yyyyyz.zyz.', '..xy..zzzz..yz..', '..xyyz....zyyz..', '...yyyyyyyyyz...', '....zzzzzzzxyz..', '............xyz.', '.............yx.'], 'rope');
  }
  { // shears, open: two broad blades on a pin, and round grips wound with leather
    const i = blank(), l: Record<string, RGB> = { a: [240, 243, 248], b: [204, 209, 217], c: [150, 156, 168], p: [92, 96, 106], h: [176, 106, 58], k: [122, 70, 38] };
    ['................', '........a.......', '........ab......', '........abc.....', '........abc.....', '........abc.....', '.......abbc.....', '...hh..abb..aaa.', '..h..h.bpbbbbbb.', '..h...hbbbcccc..', '..k..kk.hc......', '...kk...h.h.....', '.......h...h....', '.......k...k....', '........kkk.....', '................'].forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') put(i, x, y, l[q]); })); set('shears', i);
  }
  // the crossbow from above, its front at the top: the bow across, the string straight, half back, or caught at the back with an arrow before it
  for (const [n, back] of [['crossbow', 0], ['crossbow_1', 2], ['loaded_crossbow', 4]] as const) {
    const i = blank(); for (let y = 2; y < 16; y++) for (const x of [7, 8]) put(i, x, y, shade([132, 88, 50], (x === 7 ? 1.1 : .86) * (y & 3 ? 1 : .92))); for (const y of [10, 11]) for (const x of [6, 9]) put(i, x, y, [92, 60, 36]);
    for (let x = 1; x < 15; x++) { const a = Math.abs(x - 7.5), y = Math.round(2.6 + a * a * (.075 + back * .006)); for (const t of [0, 1]) put(i, x, y + t, shade([188, 192, 200], t ? .72 : a < 2 ? 1.12 : 1)); }
    const o = edge(i); for (let x = 1; x < 15; x++) { const a = Math.abs(x - 7.5), end = 2.6 + 42.25 * (.075 + back * .006) + 1; put(o, x, Math.round(end + back * 1.05 * (1 - a / 6.5)), [232, 226, 208]); }
    if (back > 3) { for (let y = 1; y < 11; y++) put(o, 7, y, y < 3 ? [150, 150, 156] : shade([214, 176, 116], y & 1 ? .94 : 1.08)); put(o, 8, 2, [128, 128, 134]); for (const y of [8, 9, 10]) { put(o, 6, y, [240, 240, 244]); put(o, 8, y, [220, 220, 226]); } }
    T.set(`item_${n}`, o);
  }
  const steak = (n: string, c: RGB, fat: RGB): void => { const i = blob(n, c, (x, y) => Math.hypot(x * .8 + y * .2, y * 1.15 - x * .1) / 4.9, 6); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (i[px(x, y) + 3] && (!i[px(x - 1, y) + 3] || !i[px(x, y - 1) + 3])) put(i, x, y, fat); put(i, 9, 8, fat); put(i, 10, 8, fat); put(i, 9, 9, fat); set(n, i); };
  steak('beef', [190, 50, 48], [240, 206, 190]); steak('cooked_beef', [128, 74, 42], [172, 118, 72]); steak('mutton', [206, 92, 84], [244, 220, 200]); steak('cooked_mutton', [152, 96, 56], [196, 146, 92]);
  const leg = (n: string, c: RGB): void => { const i = blob(n, c, (x, y) => Math.hypot(x + 1.6, y + 1.4) / 4.6, 3); line(i, 10, 10, 13, 13, () => [236, 230, 214], 2); put(i, 14, 12, [236, 230, 214]); set(n, i); };
  leg('chicken', [236, 178, 160]); leg('cooked_chicken', [184, 116, 54]);
  { const i = blank(); for (const [x, y, w] of [[4, 6, 3], [9, 4, 3], [7, 10, 4]]) { for (let b = 0; b < 3; b++) for (let a = -w + (b === 0 ? 1 : 0); a <= w - (b === 0 ? 1 : 0); a++) put(i, x + a, y + b, shade([168, 106, 56], b === 0 ? 1.3 : b === 2 ? .7 : 1)); for (const b of [3, 4]) for (const a of [-1, 0, 1]) put(i, x + a, y + b, shade([226, 190, 140], a > 0 ? .75 : 1)); } set('cooked_mushroom', i); }
  steak('pork', [214, 112, 104], [248, 224, 206]); steak('cooked_pork', [166, 100, 58], [208, 158, 100]);
  // a fish from the side, and the same from the fire
  for (const [n, top, low, fin] of [['fish', [92, 124, 156], [214, 224, 230], [70, 96, 128]], ['cooked_fish', [150, 96, 48], [214, 162, 92], [112, 68, 34]]] as [string, RGB, RGB, RGB][]) {
    const i = blank(), q = new Rng(n);
    ['................', '................', '......ff........', '.....ffff.......', '...ttttttt....f.', '..ttttttttt..ff.', '.tettttttttttff.', '.ttttgtttttttf..', '.llllglllllllf..', '..lllllllllllff.', '...lllllll...ff.', '.....llll.....f.', '......ff........', '................', '................', '................'].forEach((r, y) => [...r].forEach((k, x) => {
      if (k !== '.') put(i, x, y + 1, k === 'e' ? [26, 24, 30] : k === 'f' ? shade(fin, q.between(.9, 1.1)) : k === 'g' ? shade(fin, .8) : shade(k === 't' ? top : low, q.between(.92, 1.06) * (k === 't' && (x + y) % 3 === 0 ? 1.14 : 1))); }));
    if (n === 'cooked_fish') for (const x of [4, 7, 10]) for (const y of [6, 7, 8, 9]) put(i, x + (y >> 1) - 3, y, [84, 48, 24]); set(n, i);
  }
  { // a shark's tooth: a white point with fine saw edges on a grey root
    const i = blank(); for (let y = 2; y < 14; y++) { const w = y < 5 ? 5.2 : (14 - y) * .58; for (let x = 0; x < 16; x++) { const a = x - 7.5 - (y - 5) * .12; if (Math.abs(a) <= w && !(y < 3 && Math.abs(a) < 1.6)) put(i, x, y, y < 5 ? shade([150, 142, 132], x < 7 ? 1.14 : .88) : shade([240, 240, 234], Math.abs(a) > w - 1 && y & 1 ? .78 : a < 0 ? 1.04 : .88)); } } set('shark_tooth', i);
  }
  { // silk: a skein of pale thread, tied in the middle, with one loose end
    const i = blank(); for (let y = 2; y < 13; y++) for (let x = 1; x < 15; x++) { const a = (x - 7.5) / (3 + Math.abs(y - 7) * .68), d = Math.abs(a); if (d < 1) put(i, x, y, y === 7 || y === 8 ? [150, 146, 158] : shade([232, 232, 240], (x + (y < 7 ? y : -y) + 32) % 3 === 0 ? .76 : a < 0 ? 1.06 : .93)); }
    for (const [x, y] of [[9, 9], [10, 10], [11, 11], [11, 12], [12, 13], [13, 13], [14, 14]]) put(i, x, y, [214, 214, 226]); set('silk', i);
  }
  set('fur', blob('fur', [118, 98, 82], (x, y) => Math.max(Math.abs(x) / (Math.abs(y) > 3 ? 6.8 : 5), Math.abs(y + Math.sin(x * 2.1)) / 5.8), 34, 1.35));
  { const i = blank(); for (let k = 0; k <= 24; k++) { const q = k / 24, x = 4 + 8 * q, y = 12 - 9 * q * q - 1.5 * q, w = 2.3 * (1 - q) + .5; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= w) put(i, Math.round(x + a), Math.round(y + b), shade([240, 232, 208], k < 5 ? .72 : a + b < 0 ? 1.08 : .9)); } set('tusk', i); }
  { const i = blank(); line(i, 4, 12, 11, 5, wood); for (const [x, y] of [[11, 4], [12, 4], [12, 3], [13, 3], [13, 2], [11, 3], [12, 5]]) put(i, x, y, [150, 150, 156]); for (const [x, y] of [[2, 12], [3, 11], [3, 12], [4, 13], [3, 13], [2, 13], [4, 11], [5, 12]]) put(i, x, y, [238, 238, 242]); set('arrow', i); }
  // the bow, and drawn in three steps: the string goes back with an arrow on it, the ends of the wood bend after it
  for (const [n, back] of [['bow', 0], ['bow_1', 1], ['bow_2', 2.4], ['bow_3', 4]] as const) {
    const i = blank(), mid = 4 - back, high = 6.6 - back * .16;
    for (let k = 0; k <= 60; k++) { const q = (k / 60 - .5) * 2.7, x = 12.2 - Math.cos(q) - (1 - Math.cos(q)) * (7.5 + back * .3), y = 7.5 + Math.sin(q) * high; for (const t of [0, 1]) put(i, Math.round(x) - t, Math.round(y), shade([150, 102, 58], t ? .8 : 1.1)); }
    for (let y = 6; y < 10; y++) for (const x of [10, 11, 12]) if (i[px(x, y) + 3]) put(i, x, y, [104, 66, 40]);
    const o = edge(i), wood = i;                                          // string and arrow are thin: no dark rim around them
    const first = Math.ceil(7.5 - high); for (let y = first; y < 16 - first; y++) { const x = Math.round(4 - back * (1 - Math.abs(y - 7.5) / high)); if (!wood[px(x + 1, y) + 3] && !wood[px(x, y) + 3]) put(o, x, y, [226, 220, 204]); }
    if (back) {
      const a = Math.round(mid); for (let k = 0; k < 14 && a + k < 16; k++) put(o, a + k, 7, k > 11 ? [150, 150, 156] : shade([176, 134, 84], k & 1 ? .92 : 1.08));
      for (const k of [1, 2, 3]) for (const y of [6, 8]) put(o, a + k, y, [238, 238, 242]); if (a + 12 < 16) for (const y of [6, 8]) put(o, a + 12, y, [128, 128, 134]);
    }
    T.set(`item_${n}`, o);
  }
  // farming
  { const i = blank(), q = new Rng('seeds'); for (const [x, y] of [[4, 5], [8, 3], [11, 6], [6, 9], [10, 10], [4, 12], [8, 13], [12, 12]]) { const c = shade([172, 150, 78], q.between(.9, 1.15)); put(i, x, y, shade(c, 1.2)); put(i, x + 1, y, c); put(i, x, y + 1, c); put(i, x + 1, y + 1, shade(c, .72)); } set('wheat_seeds', i); }
  { const i = blank(); for (const [x0, x1] of [[4, 2], [6, 5], [8, 8], [10, 11], [12, 14]]) { line(i, 8 + ((x0 - 8) >> 2), 14, x0, 6, k => shade([206, 164, 74], k & 1 ? .9 : 1.05)); for (let k = 0; k < 5; k++) { const x = x0 + Math.round((x1 - x0) * k / 4), y = 6 - k; put(i, x, y, shade([238, 200, 98], k & 1 ? .86 : 1.1)); put(i, x + 1, y, shade([220, 176, 78], k & 1 ? 1 : .8)); } } for (let x = 5; x < 12; x++) if (i[px(x, 10) + 3]) put(i, x, 10, [150, 74, 46]); for (const x of [7, 8, 9]) put(i, x, 10, [150, 74, 46]); set('wheat', i); }
  { const i = blob('bread', [196, 132, 66], (x, y) => Math.hypot((x + y) * .52, (x - y) * .98) / 4.6, 5, 1.24); for (const [x, y] of [[5, 8], [6, 9], [7, 6], [8, 7], [9, 4], [10, 5]]) if (i[px(x, y) + 3]) { put(i, x, y, [240, 206, 146]); put(i, x + 1, y, [226, 180, 114]); } set('bread', i); }
  { const i = blank(); for (let k = 0; k < 11; k++) { const x = 11 - k * .8, y = 4 + k * .85, w = 2.5 * (1 - k / 12); for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= w) put(i, Math.round(x + a), Math.round(y + b), shade([238, 128, 36], (k % 4 === 2 ? .82 : 1) * (a + b < 0 ? 1.12 : .88))); } for (const [x, y] of [[12, 3], [13, 2], [14, 2], [12, 2], [12, 1], [13, 3], [14, 4], [11, 1]]) put(i, x, y, [92, 166, 64]); set('carrot', i); }
  const tuber = (n: string, c: RGB): Img => blob(n, c, (x, y) => Math.hypot(x * .82 + y * .3, y * 1.12 - x * .22) / 5, 9, 1.18); set('potato', tuber('potato', [200, 162, 98]));
  { const i = tuber('baked_potato', [176, 116, 58]); for (let k = 0; k < 7; k++) { put(i, 5 + k, 9 - (k >> 1), [248, 226, 158]); if (k > 0 && k < 6) put(i, 5 + k, 8 - (k >> 1), [255, 242, 190]); } set('baked_potato', i); }
  set('leather', blob('leather', [166, 104, 58], (x, y) => Math.max(Math.abs(x) / (Math.abs(y) > 3.4 ? 6.4 : 4.6), Math.abs(y) / 5.6), 12));
  { const i = blank(); for (let k = 0; k < 11; k++) { const x = 3 + k, y = 13 - k, w = k < 3 ? 0 : k < 8 ? 2 : 11 - k; for (let q = -w; q <= w; q++) put(i, x + (q > 0 ? q : 0), y + (q < 0 ? -q : 0) - (q > 0 ? 0 : 0), shade([238, 238, 240], q === 0 ? .72 : (k + q) % 3 ? 1 : .88)); } set('feather', i); }
}

// Pictures of blocks and pictures of things that are no blocks go to the graphics card as two separate piles: each may have
// 256 at most, that is all WebGL2 promises.
const all = makeAll(), isThing = (name: string): boolean => name.startsWith('item_'), piles = [[...all.keys()].filter(n => !isThing(n)), [...all.keys()].filter(isThing)];
const places = new Map(piles.flatMap(l => l.map((n, i): [string, number] => [n, i])));
export const LAYERS = piles[0].length, THING_LAYERS = piles[1].length;
export const textureImage = (name: string): Img => all.get(name)!;
/** Which pile a picture is in: 0 blocks, 1 things. */
export const pileOf = (name: string): 0 | 1 => isThing(name) ? 1 : 0;
/** Its place in its pile. */
export function layerOf(name: string): number { const i = places.get(name); if (i === undefined) throw new Error(`Unknown texture: ${name}`); return i; }
/** All pictures of a pile after each other, ready for the graphics card. Polished points have a lower alpha there (SHINE), only there: a block's own picture is solid. */
export function texturePixels(pile: 0 | 1): Uint8Array {
  const out = new Uint8Array(piles[pile].length * TS * TS * 4); piles[pile].forEach((n, i) => { out.set(all.get(n)!, i * TS * TS * 4); for (const q of polish.get(n) ?? []) out[(i * TS * TS + q) * 4 + 3] = SHINE; }); return out;
}
const SHINE = 140;
/** One bit for every picture of the first pile: may its alpha mean polish? Not leaves and the like, whose edges are half clear from far away. */
export function shinyLayers(): Uint32Array { const m = new Uint32Array(8); for (const n of polish.keys()) { const l = layerOf(n); m[l >> 5] |= 1 << (l & 31); } return m; }
