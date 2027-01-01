// Turns one section (16 x 16 x 16 blocks) into the faces you can see. Runs again for a section when a block changes.
//
// Every face is 4 corners of 2 numbers each:
//   a: x | y << 9 | z << 18 (1/16 block inside the section, 0..256) | direction << 27 | corner brightness << 30
//   b: texture | u << 10 | v << 15 (1/16 of the texture, 0..16) | glow << 20 | daylight << 21 | lamp light << 26 (both 0..30)
import { BLOCKS, blockId, climbOf, CROPS, defOf, idOf, isBare, isCrop, lockOf, OPAQUE, POTTED, SIGNS } from '../world/blocks.ts';
import { DAY, STOPS } from '../world/light.ts';
import { boxesOf, drawnBoxes, LIQUID_HIGH, type Box } from '../world/shapes.ts';
import { cellIndex, type World } from '../world/world.ts';
import { layerOf, WIDE } from './textures.ts';

/** dark: a cave. No daylight reaches any of its faces. */
export interface SectionMesh { solid: Uint32Array; blend: Uint32Array; dark: boolean }

const P = 18, at = (x: number, y: number, z: number): number => (x + 1) + (z + 1) * P + (y + 1) * P * P;
let pad: Uint16Array = new Uint16Array(0), lit: Uint8Array = new Uint8Array(0);
const BOTTOM = blockId('deep_rock'), WATER = blockId('water'), ICE = blockId('ice'), WORMS = blockId('glow_worms'), MOSS = blockId('glow_moss'), REEDS = blockId('reeds');
/** The section plus one block around it: cells and light. */
export function copyPadded(w: World, sx: number, sy: number, sz: number, pad: Uint16Array, lit: Uint8Array): void {
  for (let y = -1; y <= 16; y++) for (let z = -1; z <= 16; z++) {
    const s = w.section(sx, sy + (y >> 4), sz + (z >> 4));
    const o = at(0, y, z);
    if (s) { const i = cellIndex(0, y, z); pad.set(s.subarray(i, i + 16), o); } else pad.fill(0, o, o + 16);
    pad[o - 1] = w.section(sx - 1, sy + (y >> 4), sz + (z >> 4))?.[cellIndex(15, y, z)] ?? 0;
    pad[o + 16] = w.section(sx + 1, sy + (y >> 4), sz + (z >> 4))?.[cellIndex(0, y, z)] ?? 0;
    const l = w.lightSection(sx, sy + (y >> 4), sz + (z >> 4));
    if (l) { const i = cellIndex(0, y, z); lit.set(l.subarray(i, i + 16), o); } else lit.fill(DAY, o, o + 16);
    lit[o - 1] = w.lightSection(sx - 1, sy + (y >> 4), sz + (z >> 4))?.[cellIndex(15, y, z)] ?? DAY;
    lit[o + 16] = w.lightSection(sx + 1, sy + (y >> 4), sz + (z >> 4))?.[cellIndex(0, y, z)] ?? DAY;
  }
  if (sy * 16 === w.minY) pad.fill(BOTTOM, 0, P * P);                    // nobody sees the underside of the world
}

// Directions: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z. Corners go around counter-clockwise seen from outside.
const DIR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const CORNERS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]];
const STEP = [1, -1, P * P, -P * P, P, -P];

const LAYER = BLOCKS.map(b => b.name === 'air' ? [0, 0, 0] : [layerOf(b.top), layerOf(b.side), layerOf(b.bottom)]);
const FIRE = layerOf('furnace_front'), FIRE_LIT = layerOf('furnace_lit'), CURVE = layerOf('rail_curve');
const SLIT = layerOf('arrow_slit');
const COFFIN_FOOT = layerOf('sarcophagus_foot');
/** The 4 x 4 pieces of marble. */
const MARBLE = Array.from({ length: WIDE * WIDE }, (_, k) => layerOf(k ? `marble_${k}` : 'marble'));
const WEED = BLOCKS.map(b => b.kind === 'weed'), weeds = new Map<number, number>(), PUMPKIN_FACE = layerOf('pumpkin_face');
const WEB = [[0, 0, 16, 16], [16, 16, 0, 0], [0, 16, 16, 0], [16, 0, 0, 16]];
const BED_FOOT = layerOf('bed_foot'), BED_END = layerOf('bed_end');
const PARTS = BLOCKS.map(b => b.parts?.map(t => t ? layerOf(t) : -1)), SIGN_LAYERS = SIGNS.map(s => layerOf(`sign_${s}`)), SIGN_WOOD = layerOf('oak_planks');
const GLOWS = BLOCKS.map(b => b.name === 'lava' || b.name === 'torch' || b.name === 'lantern' || b.name === 'fire_bowl' || b.name === 'fire' || b.name === 'amethyst_crystal' || b.kind === 'moss' ? 1 : 0);
/** The crossing pictures of a plant: x and z where they begin and end, both ways round. */
const CROSS = [[2, 2, 14, 14], [14, 14, 2, 2], [2, 14, 14, 2], [14, 2, 2, 14]];
/** Crops stand in rows: two and two pictures that cross like a #. */
const ROWS = [[0, 4, 16, 4], [16, 4, 0, 4], [0, 12, 16, 12], [16, 12, 0, 12], [4, 0, 4, 16], [4, 16, 4, 0], [12, 0, 12, 16], [12, 16, 12, 0]];
/** The picture of every age of a crop. */
const AGES = new Map(CROPS.map(n => [blockId(n), [0, 0, 1, 1, 2, 2, 2, 3].map(s => layerOf(`${n}_${s}`))]));
const IS_LEAF = BLOCKS.map(b => b.name.endsWith('_leaves'));
// Ice is drawn solid: see-through faces are not sorted within a section, and its dark underside showed through the top.
const IS_BLEND = BLOCKS.map(b => b.name === 'water' || /_glass(_pane)?$/.test(b.name));
/** Flames, wider than a plant; and the embers of a campfire that burns. */
const FLAMES = [[1, 1, 15, 15], [15, 15, 1, 1], [1, 15, 15, 1], [15, 1, 1, 15]], BURNING = layerOf('fire'), EMBERS = layerOf('fire_bowl');
/** A fire on the ground: four leaning sheets around the block and two across it. Each: where its foot begins and ends, where its head does (x, z), and how high it is. */
const BLAZE: readonly (readonly number[])[] = [[0, 3, 16, 3, 0, 7, 16, 7, 15], [16, 13, 0, 13, 16, 9, 0, 9, 16], [3, 16, 3, 0, 7, 16, 7, 0, 16], [13, 0, 13, 16, 9, 0, 9, 16, 14], [1, 1, 15, 15, 1, 1, 15, 15, 13], [15, 1, 1, 15, 15, 1, 1, 15, 13]];
/** And up the walls beside it: which way the wall is, and the sheet before it. */
const UP_WALL: readonly (readonly [number, number, readonly number[]])[] = [[0, -1, [0, 1, 16, 1, 0, 1, 16, 1, 16]], [0, 1, [16, 15, 0, 15, 16, 15, 0, 15, 16]], [-1, 0, [1, 16, 1, 0, 1, 16, 1, 0, 16]], [1, 0, [15, 0, 15, 16, 15, 0, 15, 16, 16]]];
/** What stands in a flower pot, smaller. */
const POT_CROSS = [[3, 3, 13, 13], [13, 13, 3, 3], [3, 13, 13, 3], [13, 3, 3, 13]], IN_POT = POTTED.map(n => n === 'none' ? 0 : layerOf(n));
/** Things that don't fill their cell and are no wall of a tank: under water nobody sees the water end at them. */
const SOAKS = BLOCKS.map(b => !['cube', 'log', 'liquid', 'pane', 'door'].includes(b.kind));

class Out {
  a = new Uint32Array(1 << 14); n = 0;
  push(p: number, q: number): void { if (this.n + 2 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = p; this.a[this.n++] = q; }
}
const solid = new Out(), blend = new Out();
const ao = [0, 0, 0, 0], pa = [0, 0, 0, 0], pb = [0, 0, 0, 0];

export function meshSection(w: World, sx: number, sy: number, sz: number): SectionMesh {
  copyPadded(w, sx, sy, sz, own, ownLight);
  return meshPadded(own, ownLight, sx, sy, sz);
}
const own = new Uint16Array(P * P * P), ownLight = new Uint8Array(P * P * P);
export const PADDED = P * P * P;
/** Do these boxes fill this whole side of their block? (Boxes of one block never overlap.) */
function closed(boxes: readonly Box[], d: number): boolean {
  const a = d >> 1, u = a === 0 ? 1 : 0, v = a === 2 ? 1 : 2; let area = 0;
  for (const b of boxes) if (d & 1 ? b[a] === 0 : b[a + 3] === 16) area += (b[u + 3] - b[u]) * (b[v + 3] - b[v]);
  return area >= 256;
}
/** Does another box of the same block lie against this whole side? Then nobody may see it through coloured glass. */
function between(boxes: readonly Box[], b: Box, d: number): boolean {
  const a = d >> 1, u = a === 0 ? 1 : 0, v = a === 2 ? 1 : 2;
  return boxes.some(o => o !== b && (d & 1 ? o[a + 3] === b[a] : o[a] === b[a + 3]) && o[u] <= b[u] && o[u + 3] >= b[u + 3] && o[v] <= b[v] && o[v + 3] >= b[v + 3]);
}
/** Which face of moss is drawn: the one away from what it grows on (floor, ceiling, north, east, south, west). */
const MOSS_FACE = [2, 3, 4, 1, 5, 0];
const wave = [0, 0, 0, 0];
/** How high a liquid stands at the four corners of its cell (x + z * 2): the highest of the cells that meet there, so it runs down smoothly. */
function corners(here: number, id: number): void {
  for (let q = 0; q < 4; q++) {
    let h = 0;
    for (const dx of [(q & 1) - 1, q & 1]) for (const dz of [(q >> 1) - 1, q >> 1]) {
      const j = here + dx + dz * P, c = pad[j]; if (idOf(c) === id) h = Math.max(h, idOf(pad[j + P * P]) === id ? 16 : LIQUID_HIGH[c >> 10 & 15]);
    }
    wave[q] = h;
  }
}
/** Is this water under a beam, a slab or a ceiling down in the sea, so that no air can be there? Then it has no surface. Yes if the water beside it goes on
 *  above, or if everything around it lies under whole blocks too; no at the edge of a lake, where the bank or a bridge only reaches over the water. */
function drowned(here: number): boolean {
  const over = pad[here + P * P], k = defOf(over).kind; if (over === 0 || over === WATER || k === 'plant' || k === 'lily') return false;
  let covered = OPAQUE[over] !== 0;
  for (let dz = -P; dz <= P; dz += P) for (let dx = -1; dx <= 1; dx++) {
    const j = here + dx + dz; if (pad[j] !== WATER) { if (idOf(pad[j]) === WATER) covered = false; continue; }
    if (pad[j + P * P] === WATER) return true; if (!OPAQUE[pad[j + P * P]]) covered = false;
  }
  return covered;
}
const WHOLE: readonly Box[] = [[0, 0, 0, 16, 16, 16]];
const sky = [0, 0, 0, 0], lamp = [0, 0, 0, 0];
export function meshPadded(cells: Uint16Array, light: Uint8Array, sx: number, sy: number, sz: number): SectionMesh {
  pad = cells; lit = light;
  solid.n = blend.n = 0;
  let dark = true;
  let here = 0;
  const near = (dx: number, dy: number, dz: number): number => pad[here + dx + dz * P + dy * P * P];
  // What grows in water: remembered apart, and its place is water to everything that is drawn.
  weeds.clear(); for (let i = 0; i < pad.length; i++) if (WEED[idOf(pad[i])]) { weeds.set(i, pad[i]); pad[i] = WATER; }
  // Stairs and slabs let no light through, but are open on some sides: they borrow the light there. Never through a closed side, or a torch in a
  // house would shine on the outside of its roof.
  for (let i = P * P; i < P * P * (P - 1); i++) if (STOPS[pad[i]] === 15 && !OPAQUE[pad[i]]) {
    let s = 0, l = 0; here = i; const boxes = boxesOf(pad[i], near);
    for (let d = 0; d < 6; d++) { if (closed(boxes, d)) continue; const j = i + STEP[d]; if (STOPS[pad[j]] < 15) { s = Math.max(s, lit[j] >> 4); l = Math.max(l, lit[j] & 15); } }
    lit[i] = s << 4 | l;
  }
  for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    here = at(x, y, z);
    const cell = pad[here];
    if (cell === 0) continue;
    if (OPAQUE[cell] && OPAQUE[pad[here + 1]] && OPAQUE[pad[here - 1]] && OPAQUE[pad[here + P]] && OPAQUE[pad[here - P]] && OPAQUE[pad[here + P * P]] && OPAQUE[pad[here - P * P]]) continue;
    if (cell === WATER && weeds.has(here)) {
      const l = lit[here], b = LAYER[idOf(weeds.get(here)!)][1] | (l >> 4) << 22 | (l & 15) << 27;
      for (const [x0, z0, x1, z1] of CROSS) for (const [q, r, u, v] of [[x0, z0, 0, 16], [x1, z1, 16, 16], [x1, z1, 16, 0], [x0, z0, 0, 0]])
        solid.push((x * 16 + q | (y * 16 + 16 - v) << 9 | (z * 16 + r) << 18 | 2 << 27 | 3 << 30) >>> 0, (b | u << 10 | v << 15) >>> 0);
      dark = false;
    }
    if (defOf(cell).kind === 'plant' || defOf(cell).kind === 'web' || idOf(cell) === WORMS || (idOf(cell) === MOSS && !(cell >> 10 & 7))) {         // two crossing pictures, seen from both sides
      const l = lit[here], crop = isCrop(cell), b = (crop ? AGES.get(idOf(cell))![cell >> 10 & 7] : LAYER[idOf(cell)][idOf(cell) === REEDS && idOf(pad[here + P * P]) !== REEDS ? 0 : 1]) | GLOWS[idOf(cell)] << 20 | (l >> 4) << 22 | (l & 15) << 27;
      if (l >> 4) dark = false;
      for (const [x0, z0, x1, z1] of crop ? ROWS : defOf(cell).kind === 'web' ? WEB : CROSS) for (const [q, r, u, v] of [[x0, z0, 0, 16], [x1, z1, 16, 16], [x1, z1, 16, 0], [x0, z0, 0, 0]])
        solid.push((x * 16 + q | (y * 16 + 16 - v) << 9 | (z * 16 + r) << 18 | 2 << 27 | 3 << 30) >>> 0, (b | u << 10 | v << 15) >>> 0);
      if (defOf(cell).kind === 'plant' || defOf(cell).kind === 'web') continue;                       // worms and moss also lie flat: only threads and stalks stand out like this
    }
    if (defOf(cell).kind === 'fire' || ((defOf(cell).kind === 'camp' || defOf(cell).kind === 'keg') && cell >> 10 & 1)) {      // flames: how high they begin, how high they are, and how thick
      const k = defOf(cell).kind, low = k === 'fire' ? 0 : k === 'camp' ? 3 : 14, tall = k === 'fire' ? 16 : k === 'camp' ? 15 : 7, thick = k === 'keg' ? .4 : k === 'camp' ? .75 : 1, own = (x * 37 + z * 91 + y * 13) % 97, e = (BURNING | 1 << 20 | own << 21) >>> 0;      // every flame has a number of its own, so that no two look alike
      if (k === 'fire') {
        const l = UP_WALL.filter(([a, b]) => OPAQUE[near(a, 0, b)]).map(q => q[2]); if (OPAQUE[near(0, -1, 0)] || !l.length) l.push(...BLAZE);
        l.forEach(([a0, c0, a1, c1, A0, C0, A1, C1, hi], i) => { const b = (BURNING | 1 << 20 | (own + i * 17) % 97 << 21) >>> 0; for (const back of [0, 1]) { const f = [[a0, 0, c0, 0, 16], [a1, 0, c1, 16, 16], [A1, hi, C1, 16, 0], [A0, hi, C0, 0, 0]]; if (back) f.reverse(); for (const [q, v, r, u, w] of f) solid.push((x * 16 + q | (y * 16 + v) << 9 | (z * 16 + r) << 18 | 2 << 27 | 3 << 30) >>> 0, (b | u << 10 | w << 15) >>> 0); } });
        continue;
      }
      for (const [x0, z0, x1, z1] of FLAMES) for (const [q, r, u, v] of [[x0, z0, 0, 16], [x1, z1, 16, 16], [x1, z1, 16, 0], [x0, z0, 0, 0]])
        solid.push((x * 16 + Math.round(8 + (q - 8) * thick) | (y * 16 + low + (v ? 0 : tall)) << 9 | (z * 16 + Math.round(8 + (r - 8) * thick)) << 18 | 2 << 27 | 3 << 30) >>> 0, (e | u << 10 | v << 15) >>> 0);
    }
    const id = idOf(cell), def = defOf(cell), out = IS_BLEND[id] ? blend : solid, layers = LAYER[id];
    if (def.kind === 'pot' && cell >> 10) {
      const l = lit[here], e = IN_POT[cell >> 10 & 15] | (l >> 4) << 22 | (l & 15) << 27;
      for (const [x0, z0, x1, z1] of POT_CROSS) for (const [q, r, u, v] of [[x0, z0, 0, 16], [x1, z1, 16, 16], [x1, z1, 16, 0], [x0, z0, 0, 0]])
        solid.push((x * 16 + q | (y * 16 + 16 - v * 3 / 4) << 9 | (z * 16 + r) << 18 | 2 << 27 | 3 << 30) >>> 0, (e | u << 10 | v << 15) >>> 0);
    }
    const deep = cell === WATER && drowned(here), boxes: readonly Box[] = deep ? WHOLE : drawnBoxes(cell, near), clear = def.kind === 'pane' && IS_BLEND[id], full = boxes.length === 1 && def.kind !== 'liquid' && isFull(boxes[0]);
    const wx = sx * 16 + x, wy = sy * 16 + y, wz = sz * 16 + z;
    let shut = 0; if (STOPS[cell] === 15 && !OPAQUE[cell]) for (let d = 0; d < 6; d++) if (closed(boxes, d)) shut |= 1 << d;       // stairs and slabs: no light from behind these sides
    const slope = def.kind === 'liquid' && boxes[0][4] < 16; if (slope) corners(here, id);
    const climb = def.kind === 'rail' ? climbOf(cell) : 0, logAxis = def.kind === 'log' || def.kind === 'column' ? cell >> 10 & 3 : 0;
    for (let i = 0; i < boxes.length; i++) for (let b = boxes[i], part = PARTS[id]?.[i] ?? -1, d = 0; d < 6; d++) {
      if (def.kind === 'rail' && d !== 2) continue;                       // flat: only its picture from above
      if (def.kind === 'lily' && d >> 1 !== 1) continue;                  // from above, and from under water
      if (def.kind === 'moss' && d !== MOSS_FACE[cell >> 10 & 7]) continue;
      const n = DIR[d], axis = d >> 1, up = !(d & 1);
      const flush = up ? b[axis + 3] === 16 : b[axis] === 0;             // on the block's outside: the neighbour may hide it
      if (flush) {
        const c = pad[here + STEP[d]];
        if (OPAQUE[c]) continue;
        if (idOf(c) === id && (full ? !IS_LEAF[id] && !OPAQUE[cell] : def.kind === 'liquid')) continue;   // no walls inside glass, ice and water; but two slabs in one place show theirs beside a single one
        if ((clear || def.kind === 'carpet' || def.kind === 'chest') && idOf(c) === id) continue;      // chests: where the halves of a double one meet
        if (def.kind === 'column' && c === cell && axis === [1, 0, 2][cell >> 10 & 3]) continue;      // the shaft goes on there
        if (id === WATER && idOf(c) === ICE) continue;                      // the ice shows its own side
        if (deep && d === 2) continue;
        if (id === WATER && SOAKS[idOf(c)] && (deep || idOf(pad[here + P * P]) === WATER || idOf(pad[here + STEP[d] + P * P]) === WATER)) continue;      // deep under water there is no air around stairs and chairs
      }
      if ((clear || def.kind === 'column') && between(boxes, b, d)) continue;
      // corner darkening: blocks around the corner, in front of the face (or beside it for faces inside the block)
      const base = here + (flush ? STEP[d] : 0), u = axis === 0 ? 2 : 0, v = axis === 1 ? 2 : 1;   // the two axes along the face
      const su = u === 0 ? 1 : P, sv = v === 1 ? P * P : P;
      const h = hash(wx, wy, wz, d), turn = def.turn === 'all' || (axis === 1 && def.turn === 'mirror') ? h & 3 : 0, mirror = def.turn !== 'none' && (h & 4) !== 0;
      let layer = axis === 1 ? (d === 2 ? layers[0] : layers[2]) : layers[1], spin = 0, shine = GLOWS[id];
      if (part >= 0) { layer = part; shine = 0; if (def.kind === 'camp' && cell >> 10 & 1) { layer = EMBERS; shine = 1; } }
      else if (def.kind === 'sign') layer = d === [5, 0, 4, 1][cell >> 10 & 3] ? SIGN_LAYERS[cell >> 13 & 7] : SIGN_WOOD;     // the picture only in front
      if (def.kind === 'door' && axis !== 1 && cell >> 12 & 1) layer = layers[0];              // the half with the window
      let flip = mirror;
      if (def.kind === 'door' && axis !== 1) {                          // the picture has its handle on the right: turn it over where the hinge is on that side
        const f = cell >> 10 & 3, handle = cell >> 13 & 1 ? f : f + (cell >> 14 & 1 ? 3 : 1) & 3, right = axis === 2 ? (up ? 1 : 3) : up ? 0 : 2;
        if ((right ^ handle) & 1) {                                     // the narrow edges: hinges on one, the lock on the other
          const k = axis === 0 ? 2 : 0, mid = (b[k] + b[k + 3]) / 2, tu = (axis === 0) === up ? 16 - mid : mid;
          flip = (tu > 8) !== ([1, 3, 0, 0, 2, 0][d] === handle);
        } else flip = (handle ^ right) === 2;
      }
      if (def.kind === 'moss') { layer = layers[0]; if (id === MOSS) shine = 0; }              // the cushion is lit like stone, only its stalks shine
      if (def.kind === 'bed') {
        const f = cell >> 10 & 3, head = cell >> 12 & 1;
        if (d === 2) { layer = head ? layers[0] : BED_FOOT; spin = f; }
        else if (d !== 3 && d === [4, 1, 5, 0][f] && !head) layer = BED_END;
      }
      if (def.kind === 'sarcophagus' && d === 2) { layer = cell >> 12 & 1 ? layers[0] : COFFIN_FOOT; spin = cell >> 10 & 3; }
      if (def.kind === 'chest' && part < 0) { const f = cell >> 10 & 1; if (d === 2) spin = f; else if (axis === (f ? 2 : 0) || (lockOf(cell) && d !== [5, 0, 4, 1][cell >> 10 & 3])) layer = layers[2]; }      // the bands run over it from front to back; a vault chest has its lock only in front
      if (def.kind === 'furnace' && d === [5, 0, 4, 1][cell >> 10 & 3]) { layer = cell >> 12 & 1 ? FIRE_LIT : FIRE; shine = cell >> 12 & 1; }
      if (def.kind === 'lamp' && d === [5, 0, 4, 1][cell >> 10 & 3]) { layer = PUMPKIN_FACE; shine = 1; }
      if (def.kind === 'slit' && d === [5, 0, 4, 1][cell >> 10 & 3]) layer = SLIT;
      if (def.kind === 'rail') { const s = cell >> 10 & 7; if (s > 1) { layer = CURVE; spin = s - 2; } else spin = s; }
      if (logAxis) {                                                    // lying logs: rings at the ends, bark along the trunk
        const la = logAxis === 1 ? 0 : 2;
        if (part < 0) layer = axis === la ? layers[0] : layers[1];
        if (axis !== la && !(axis === 1 && la === 2)) spin = 1;
      }
      const peeled = def.kind === 'log' && layer === layers[0] && isBare(cell);                 // the end of a log, without the ring of bark around it
      if (layer === MARBLE[0]) layer = MARBLE[((axis === 1 ? (up ? wz : -1 - wz) : -1 - wy) & 3) * WIDE + ((axis === 1 ? wx : axis === 0 ? (up ? -1 - wz : wz) : up ? wx : -1 - wx) & 3)];
      for (let k = 0; k < 4; k++) {
        const c = CORNERS[d][k], q = [c[0] ? b[3] : b[0], c[1] ? b[4] : b[1], c[2] ? b[5] : b[2]]; if (slope && c[1]) q[1] = wave[c[0] + c[2] * 2]; if (climb && (climb === 1 ? !c[2] : climb === 2 ? c[0] : climb === 3 ? c[2] : !c[0])) q[1] = 17;
        const eu = q[u] === 16 ? su : q[u] === 0 ? -su : 0, ev = q[v] === 16 ? sv : q[v] === 0 ? -sv : 0;
        const s1 = eu ? OPAQUE[pad[base + eu]] : 0, s2 = ev ? OPAQUE[pad[base + ev]] : 0;
        ao[k] = s1 && s2 ? 0 : 3 - s1 - s2 - (eu && ev ? OPAQUE[pad[base + eu + ev]] : 0);
        // soft light: the average of the open cells that touch this corner
        let s = lit[base] >> 4, l = lit[base] & 15, n = 1;
        const more = (j: number): void => { if (!OPAQUE[pad[j]]) { s += lit[j] >> 4; l += lit[j] & 15; n++; } };
        const nu = !flush && eu !== 0 && (shut >> (u * 2 + (eu < 0 ? 1 : 0)) & 1) !== 0, nv = !flush && ev !== 0 && (shut >> (v * 2 + (ev < 0 ? 1 : 0)) & 1) !== 0;
        if (eu && !nu) more(base + eu);
        if (ev && !nv) more(base + ev);
        if (eu && ev && !(s1 && s2) && !nu && !nv) more(base + eu + ev);
        sky[k] = Math.round(s * 2 / n); lamp[k] = Math.round(l * 2 / n);
        if (s || idOf(pad[base]) === WATER) dark = false;                  // the sea floor is no cave: it shows from afar
        let tu: number, tv: number;
        if (axis === 1) { tu = q[0]; tv = up ? q[2] : 16 - q[2]; }
        else { tu = axis === 0 ? (up ? 16 - q[2] : q[2]) : up ? q[0] : 16 - q[0]; tv = 16 - q[1]; }
        for (let r = 0; r < turn + spin; r++) [tu, tv] = [tv, 16 - tu];
        if (flip) tu = 16 - tu; if (peeled) { tu = Math.max(1, Math.min(15, tu)); tv = Math.max(1, Math.min(15, tv)); }
        pa[k] = (x * 16 + q[0]) | (y * 16 + q[1]) << 9 | (z * 16 + q[2]) << 18 | d << 27;
        pb[k] = layer | tu << 10 | tv << 15 | shine << 20 | sky[k] << 21;
      }
      const bright = (k: number): number => ao[k] * 8 + sky[k] + lamp[k], start = bright(0) + bright(2) < bright(1) + bright(3) ? 1 : 0;               // cut the face along the brighter diagonal: no lopsided corners
      for (let k = 0; k < 4; k++) { const j = (k + start) & 3; out.push((pa[j] | ao[j] << 30) >>> 0, (pb[j] | lamp[j] << 26) >>> 0); }
    }
  }
  return { solid: solid.a.slice(0, solid.n), blend: blend.a.slice(0, blend.n), dark };
}
const isFull = (b: Box): boolean => b[0] === 0 && b[1] === 0 && b[2] === 0 && b[3] === 16 && b[4] === 16 && b[5] === 16;
/** Random but fixed number for one face of one block. */
function hash(x: number, y: number, z: number, d: number): number {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(d + 1, 2654435761);
  h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917);
  return (h ^ h >>> 16) >>> 0;
}
