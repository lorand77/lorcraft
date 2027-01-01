// What breaking, placing and using do to the blocks. Every function returns the edits; the caller applies them.
import { AIR, BARE_LOG, blockId, byHand, defOf, DX, DZ, idOf, isCrop, isFarmland, isWater, leaves, makeCell, OPAQUE, POTTED, prop, SIGNS, withProp, WOOD_IDS } from './blocks.ts';
import { FLAME, fuelOf } from './burns.ts';
import type { Hit } from './raycast.ts';
import { halfOf, solidBoxesOf } from './shapes.ts';
import type { Edit } from './world.ts';

/** The blocks, in the browser or on the server. */
export interface Cells { get(x: number, y: number, z: number): number; inside(x: number, y: number, z: number): boolean }
export interface Body { x: number; y: number; z: number; half: number; tall: number }      // feet in the middle of the bottom

const CHEST = blockId('chest'), CACTUS = blockId('cactus'), WORMS = blockId('glow_worms');
const KELP = blockId('kelp');
const REEDS = blockId('reeds'), REED_SOIL = new Set(['grass', 'dirt', 'sand', 'gravel', 'clay'].map(blockId));
const FARMLAND = blockId('farmland'), HOED = new Set(['grass', 'dirt', 'path'].map(blockId));
/** Plants that nothing can be built into: they have to be dug out first. */
const stays = (c: number): boolean => idOf(c) === REEDS || isCrop(c);
const SAPLINGS = new Set(WOOD_IDS.map(w => blockId(`${w}_sapling`))), SOIL = new Set([blockId('grass'), blockId('dirt')]);
const edit = (w: Cells, x: number, y: number, z: number, to: number): Edit => ({ x, y, z, from: w.get(x, y, z), to });
/** The compass side the player looks towards: 0 north, 1 east, 2 south, 3 west. */
export const facingOf = (yaw: number): number => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
const free = (w: Cells, x: number, y: number, z: number): boolean => { const c = w.get(x, y, z); return c === AIR || defOf(c).kind === 'liquid' || (defOf(c).kind === 'plant' && !stays(c)) || defOf(c).kind === 'weed' || defOf(c).kind === 'moss' || c === FLAME; };
/** All the reeds that stand on this place. */
function reedsOn(w: Cells, x: number, y: number, z: number, out: Edit[]): void { for (let u = y + 1; idOf(w.get(x, u, z)) === REEDS; u++) out.push(edit(w, x, u, z, AIR)); }

/** All the kelp that stands on this place. */
function kelpOn(w: Cells, x: number, y: number, z: number, out: Edit[]): void { for (let u = y + 1; idOf(w.get(x, u, z)) === KELP; u++) out.push(edit(w, x, u, z, WATER)); }

/** The other half of a door, if it is there. */
function doorOther(w: Cells, x: number, y: number, z: number): number | null {
  const c = w.get(x, y, z), y2 = prop(c, 'part') ? y - 1 : y + 1, o = w.get(x, y2, z);
  return idOf(o) === idOf(c) && prop(o, 'part') !== prop(c, 'part') ? y2 : null;
}

/** The other half of a bed or a sarcophagus, if it is there. */
function bedOther(w: Cells, x: number, y: number, z: number): [number, number] | null {
  const c = w.get(x, y, z), f = prop(c, 'facing'), way = prop(c, 'part') ? -1 : 1, a = x + DX[f] * way, b = z + DZ[f] * way, o = w.get(a, y, b);
  return idOf(o) === idOf(c) && prop(o, 'facing') === f && prop(o, 'part') !== prop(c, 'part') ? [a, b] : null;
}

/** The other half of a double chest, or null: it is a single one. */
export function chestOther(w: Cells, x: number, y: number, z: number): [number, number, number] | null { const q = halfOf(w.get(x, y, z), (a, b, c) => w.get(x + a, y + b, z + c)); return q === null ? null : [x + DX[q], y, z + DZ[q]]; }
/** A chest beside another that looks the same way becomes a double one with it. Whoever sneaks joins it only to the very chest they click on the side of, whichever way they look; otherwise it stays single. */
function chestEdits(w: Cells, h: Hit, x: number, y: number, z: number, face: number, sneaking: boolean): Edit[] {
  const single = (q: number): number | null => { const a = x + DX[q], b = z + DZ[q], c = w.get(a, y, b); return idOf(c) === CHEST && !chestOther(w, a, y, b) ? c : null; };
  const pair = (f: number, q: number): Edit[] => { const j = q === (f + 1 & 3) ? 1 : 2, one = withProp(makeCell(CHEST), 'facing', f); return [edit(w, x, y, z, withProp(one, 'joins', j)), edit(w, x + DX[q], y, z + DZ[q], withProp(one, 'joins', 3 - j))]; };
  if (!sneaking) for (const q of [face + 1 & 3, face + 3 & 3]) { const c = single(q); if (c !== null && prop(c, 'facing') === face) return pair(face, q); }
  if (sneaking && !h.ny && x === h.x + h.nx && z === h.z + h.nz) { const q = [0, 1, 2, 3].find(k => x + DX[k] === h.x && z + DZ[k] === h.z)!, c = single(q); if (c !== null && (prop(c, 'facing') ^ q) & 1) return pair(prop(c, 'facing'), q); }
  return [edit(w, x, y, z, withProp(makeCell(CHEST), 'facing', face))];
}

export function breakEdits(w: Cells, h: Hit): Edit[] {
  if (!defOf(h.cell).breakable) return [];
  const out = [edit(w, h.x, h.y, h.z, leaves(h.cell))];
  if (defOf(h.cell).kind === 'door') { const y2 = doorOther(w, h.x, h.y, h.z); if (y2 !== null) out.push(edit(w, h.x, y2, h.z, AIR)); }
  if (defOf(h.cell).kind === 'bed' || defOf(h.cell).kind === 'sarcophagus') { const o = bedOther(w, h.x, h.y, h.z); if (o) out.push(edit(w, o[0], h.y, o[1], AIR)); }
  const half = chestOther(w, h.x, h.y, h.z); if (half) out.push(edit(w, ...half, withProp(w.get(...half), 'joins', 0)));      // the other half stays, as a small chest
  if (!free(w, h.x, h.y, h.z)) {                                            // lanterns, bells and signs hold on to anything, also fences and stairs
    const hangs = (y: number, on: number): boolean => { const c = w.get(h.x, y, h.z), k = defOf(c).kind; return k === 'lantern' || k === 'bell' ? prop(c, 'hang') === on : k === 'sign' && !on && prop(c, 'stand') === 1; };
    if (hangs(h.y + 1, 0)) out.push(edit(w, h.x, h.y + 1, h.z, AIR));
    if (hangs(h.y - 1, 1)) out.push(edit(w, h.x, h.y - 1, h.z, AIR));
    if (defOf(w.get(h.x, h.y + 1, h.z)).kind === 'carpet') out.push(edit(w, h.x, h.y + 1, h.z, AIR));
    for (let q = 0; q < 4; q++) { const x = h.x + DX[q], z = h.z + DZ[q], c = w.get(x, h.y, z); if (defOf(c).kind === 'sign' && !prop(c, 'stand') && prop(c, 'facing') === q) out.push(edit(w, x, h.y, z, AIR)); }
  }
  if (defOf(h.cell).kind !== 'door') {                                       // a door stands on something, a cactus too
    const above = w.get(h.x, h.y + 1, h.z), y2 = defOf(above).kind === 'door' && !prop(above, 'part') ? doorOther(w, h.x, h.y + 1, h.z) : null;
    if (defOf(above).kind === 'door' && !prop(above, 'part')) { out.push(edit(w, h.x, h.y + 1, h.z, AIR)); if (y2 !== null) out.push(edit(w, h.x, y2, h.z, AIR)); }
    if (idOf(above) === CACTUS && idOf(h.cell) !== CACTUS && !free(w, h.x, h.y, h.z)) for (let y = h.y + 1; idOf(w.get(h.x, y, h.z)) === CACTUS; y++) out.push(edit(w, h.x, y, h.z, AIR));
  }
  if (OPAQUE[h.cell]) {                                                     // whatever stood or hung on it comes down too
    const above = w.get(h.x, h.y + 1, h.z), k = defOf(above).kind, below = w.get(h.x, h.y - 1, h.z);
    if (idOf(above) === REEDS) reedsOn(w, h.x, h.y, h.z, out); else if (idOf(above) === KELP) kelpOn(w, h.x, h.y, h.z, out); else if (k === 'weed') out.push(edit(w, h.x, h.y + 1, h.z, WATER));
    else if (k === 'plant' || k === 'lily' || k === 'rail' || k === 'plate' || k === 'spikes' || ((k === 'torch' || k === 'lever' || k === 'button') && prop(above, 'wall') === 0) || (k === 'moss' && prop(above, 'on') === 0)) out.push(edit(w, h.x, h.y + 1, h.z, AIR));
    if (defOf(below).kind === 'moss' && prop(below, 'on') === 1) out.push(edit(w, h.x, h.y - 1, h.z, AIR));
    for (let q = 0; q < 4; q++) {                                           // q: the side of the neighbour where the broken block was
      const x = h.x - DX[q], z = h.z - DZ[q], c = w.get(x, h.y, z), kind = defOf(c).kind;
      if (((kind === 'torch' || kind === 'lever' || kind === 'button') && prop(c, 'wall') === q + 1) || (kind === 'ladder' && prop(c, 'wall') === q) || (kind === 'moss' && prop(c, 'on') === q + 2)) out.push(edit(w, x, h.y, z, AIR));
    }
  } else if (idOf(h.cell) === KELP) kelpOn(w, h.x, h.y, h.z, out);
  else if (idOf(h.cell) === REEDS) reedsOn(w, h.x, h.y, h.z, out);
  else if (idOf(h.cell) === CACTUS) for (let y = h.y + 1; idOf(w.get(h.x, y, h.z)) === CACTUS; y++) out.push(edit(w, h.x, y, h.z, AIR));
  return out;
}

/** How far from it a lever, a button or a pressure plate moves doors, gates and trapdoors. */
export const DOOR_FAR = 2;
/** Everything near this place that a lever, a button or a plate opens or closes. */
export function swings(w: Cells, x: number, y: number, z: number, on: boolean): Edit[] {
  const out: Edit[] = [], open = on ? 1 : 0;
  for (let a = x - DOOR_FAR; a <= x + DOOR_FAR; a++) for (let b = y - DOOR_FAR; b <= y + DOOR_FAR; b++) for (let c = z - DOOR_FAR; c <= z + DOOR_FAR; c++) {
    const cell = w.get(a, b, c), kind = defOf(cell).kind; if ((kind !== 'door' && kind !== 'gate' && kind !== 'trapdoor') || prop(cell, 'open') === open) continue;
    for (const v of kind === 'door' ? [b, doorOther(w, a, b, c)] : [b]) if (v !== null && !out.some(e => e.x === a && e.y === v && e.z === c)) { const at = w.get(a, v, c); if (prop(at, 'open') !== open) out.push(edit(w, a, v, c, withProp(at, 'open', open))); }
  }
  return out;
}

/** Right-click on something that reacts (doors, gates, trapdoors, levers, buttons, bells, signs, a flower in a pot). Empty if it doesn't. */
export function useEdits(w: Cells, h: Hit): Edit[] {
  const kind = defOf(h.cell).kind;
  if (kind === 'bell') return [edit(w, h.x, h.y, h.z, withProp(h.cell, 'swung', prop(h.cell, 'swung') ^ 1))];
  if (kind === 'sign') return [edit(w, h.x, h.y, h.z, withProp(h.cell, 'shows', (prop(h.cell, 'shows') + 1) % SIGNS.length))];
  if (kind === 'pot') return prop(h.cell, 'holds') ? [edit(w, h.x, h.y, h.z, withProp(h.cell, 'holds', 0))] : [];           // whoever does it has the flower
  if (kind === 'lever' || kind === 'button') { const on = prop(h.cell, 'on') ^ 1; return [edit(w, h.x, h.y, h.z, withProp(h.cell, 'on', on)), ...swings(w, h.x, h.y, h.z, on === 1)]; }
    if ((kind !== 'door' && kind !== 'gate' && kind !== 'trapdoor') || !byHand(h.cell)) return [];
  const open = prop(h.cell, 'open') ? 0 : 1, out = [edit(w, h.x, h.y, h.z, withProp(h.cell, 'open', open))];
  if (kind === 'door') {
    const y2 = doorOther(w, h.x, h.y, h.z);
    if (y2 !== null) out.push(edit(w, h.x, y2, h.z, withProp(w.get(h.x, y2, h.z), 'open', open)));
  }
  return out;
}

// ---------- rails: they join up by themselves ----------
const isRail = (w: Cells, x: number, y: number, z: number): boolean => defOf(w.get(x, y, z)).kind === 'rail';
/** Which sides a shape leads to: ns, ew, ne, se, sw, nw. */
export const ENDS = [[0, 2], [1, 3], [0, 1], [1, 2], [2, 3], [3, 0]];
/** How high the rail beside this place lies: level with it, a block higher or a block lower. */
const railAt = (w: Cells, x: number, y: number, z: number): number | null => [y, y + 1, y - 1].find(u => isRail(w, x, u, z)) ?? null;
function railEdits(w: Cells, x: number, y: number, z: number, id: number, face: number): Edit[] {
  /** The rail that leads to these sides; it goes up where the next one lies higher. */
  const made = (a: number, u: number, c: number, s: number[], usual: number, high: (q: number) => number | null): number => {
    const i = s.length === 2 ? ENDS.findIndex(e => s.includes(e[0]) && s.includes(e[1])) : -1, shape = i >= 0 ? i : s.length ? s[0] & 1 : usual, up = shape < 2 ? s.find(q => high(q) === u + 1) : undefined;
    return withProp(withProp(makeCell(id), 'shape', shape), 'climb', up === undefined ? 0 : up + 1);
  };
  const next = (q: number): number | null => railAt(w, x + DX[q], y, z + DZ[q]);
  let open = [0, 1, 2, 3].filter(q => {                                     // a neighbour that already joins two others stays as it is
    const u = next(q); if (u === null) return false; const a = x + DX[q], c = z + DZ[q], e = ENDS[prop(w.get(a, u, c), 'shape')]; return e.includes((q + 2) & 3) || !e.every(k => railAt(w, a + DX[k], u, c + DZ[k]) !== null);
  });
  const up = open.find(q => next(q) === y + 1); if (up !== undefined) open = open.filter(q => (q & 1) === (up & 1)); open = open.slice(0, 2);                       // a slope is always straight
  const out = [edit(w, x, y, z, made(x, y, z, open, face & 1, next))];
  for (const q of open) {
    const a = x + DX[q], c = z + DZ[q], u = next(q)!, old = w.get(a, u, c), back = (q + 2) & 3, e = ENDS[prop(old, 'shape')], high = (k: number): number | null => k === back ? y : railAt(w, a + DX[k], u, c + DZ[k]);
    let kept = e.includes(back) ? e.find(k => k !== back && high(k) !== null) : e.find(k => high(k) !== null); if (u < y && kept !== undefined && (kept & 1) !== (back & 1)) kept = undefined;
    const to = made(a, u, c, kept === undefined ? [back] : [kept, back], 0, high); if (to !== old) out.push(edit(w, a, u, c, to));
  }
  return out;
}

function hitsBody(w: Cells, x: number, y: number, z: number, cell: number, b: Body): boolean {
  for (const q of solidBoxesOf(cell, (dx, dy, dz) => w.get(x + dx, y + dy, z + dz)))
    if (x + q[0] / 16 < b.x + b.half && x + q[3] / 16 > b.x - b.half && y + q[1] / 16 < b.y + b.tall && y + q[4] / 16 > b.y &&
        z + q[2] / 16 < b.z + b.half && z + q[5] / 16 > b.z - b.half) return true;
  return false;
}

/** Things that go on water are aimed at it: which cells they see that hands otherwise reach through. */
export const placeSees = (id: number): ((cell: number) => boolean) | null => defOf(id).kind === 'lily' ? cell => idOf(cell) === WATER && prop(cell, 'level') === 0 : null;
/** Reeds stand on reeds, or on earth, sand or clay with water beside it. */
function reedEdits(w: Cells, h: Hit): Edit[] {
  let x = h.x, y = h.y, z = h.z;
  if (idOf(h.cell) === REEDS) while (idOf(w.get(x, y, z)) === REEDS) y++;            // clicked on reeds: one more on top
  else if (defOf(h.cell).kind !== 'plant') { x += h.nx; y += h.ny; z += h.nz; }
  const under = idOf(w.get(x, y - 1, z)); if (!w.inside(x, y, z) || !free(w, x, y, z) || defOf(w.get(x, y, z)).kind === 'liquid') return [];
  const wet = [0, 1, 2, 3].some(q => isWater(w.get(x + DX[q], y - 1, z + DZ[q])));
  return under === REEDS || (REED_SOIL.has(under) && wet) ? [edit(w, x, y, z, REEDS)] : [];
}

/** Plants of the sea: in still water, on the ground, kelp also on kelp. Whoever clicks on kelp puts one more on top. */
function weedEdits(w: Cells, h: Hit, id: number): Edit[] {
  let x = h.x, y = h.y, z = h.z;
  if (id === KELP && idOf(h.cell) === KELP) while (idOf(w.get(x, y, z)) === KELP) y++; else if (defOf(h.cell).kind !== 'weed') { x += h.nx; y += h.ny; z += h.nz; }
  const c = w.get(x, y, z), under = w.get(x, y - 1, z); if (!w.inside(x, y, z) || c === id || !isWater(c) || prop(c, 'level')) return [];
  return OPAQUE[under] || (id === KELP && idOf(under) === KELP) ? [edit(w, x, y, z, id)] : [];
}

/** A hoe makes farmland of earth with nothing on it. */
export function hoeEdits(w: Cells, h: Hit): Edit[] { return h.ny !== -1 && HOED.has(idOf(h.cell)) && w.inside(h.x, h.y + 1, h.z) && w.get(h.x, h.y + 1, h.z) === AIR ? [edit(w, h.x, h.y, h.z, FARMLAND)] : []; }
/** An axe takes the bark off a log. */
export function peelEdits(w: Cells, h: Hit): Edit[] { const to = BARE_LOG.get(idOf(h.cell)); return to === undefined ? [] : [edit(w, h.x, h.y, h.z, withProp(makeCell(to), 'axis', prop(h.cell, 'axis')))]; }
/** Could a flame stand here: on something solid, or beside something that burns? */
export const kindles = (w: Cells, x: number, y: number, z: number): boolean => OPAQUE[w.get(x, y - 1, z)] === 1 || fuelOf(w.get(x, y - 1, z)) || fuelOf(w.get(x, y + 1, z)) || [0, 1, 2, 3].some(q => fuelOf(w.get(x + DX[q], y, z + DZ[q])));
/** Flint and steel lights a campfire or a powder keg, or makes a fire on the side you aim at; grass and flowers burn where they stand. */
export function lightEdits(w: Cells, h: Hit): Edit[] {
  const d = defOf(h.cell); if (d.kind === 'camp' || d.kind === 'keg') return prop(h.cell, 'lit') ? [] : [edit(w, h.x, h.y, h.z, withProp(h.cell, 'lit', 1))];
  if (d.kind === 'plant' && fuelOf(h.cell)) return kindles(w, h.x, h.y, h.z) ? [edit(w, h.x, h.y, h.z, FLAME)] : [];
  const x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz; return w.inside(x, y, z) && w.get(x, y, z) === AIR && kindles(w, x, y, z) ? [edit(w, x, y, z, FLAME)] : [];
}
/** A shovel of earth puts a campfire out. */
export const douseEdits = (w: Cells, h: Hit): Edit[] => defOf(h.cell).kind === 'camp' && prop(h.cell, 'lit') ? [edit(w, h.x, h.y, h.z, withProp(h.cell, 'lit', 0))] : [];
/** Seeds go on farmland, whichever side of it you aim at. */
function sowEdits(w: Cells, h: Hit, id: number): Edit[] { return isFarmland(h.cell) && w.inside(h.x, h.y + 1, h.z) && w.get(h.x, h.y + 1, h.z) === AIR ? [edit(w, h.x, h.y + 1, h.z, id)] : []; }

export function placeEdits(w: Cells, h: Hit, id: number, yaw: number, body: Body, sneaking = false): Edit[] {
  const kind = defOf(id).kind, face = facingOf(yaw);
  if (defOf(h.cell).kind === 'pot' && !prop(h.cell, 'holds')) { const i = (POTTED as readonly string[]).indexOf(defOf(id).name); if (i > 0) return [edit(w, h.x, h.y, h.z, withProp(h.cell, 'holds', i))]; }
  if (!defOf(id).breakable) return [];                                       // deep rock: nobody could take it away again
  if (id === REEDS) return reedEdits(w, h); if (kind === 'weed') return weedEdits(w, h, id);
  if (isCrop(id)) return sowEdits(w, h, id);
  if (kind === 'lily') return h.ny === 1 && placeSees(id)!(h.cell) && w.inside(h.x, h.y + 1, h.z) && w.get(h.x, h.y + 1, h.z) === AIR && !hitsBody(w, h.x, h.y + 1, h.z, id, body) ? [edit(w, h.x, h.y + 1, h.z, id)] : [];
  const isHalf = (c: number, part: number): boolean => idOf(c) === id && prop(c, 'part') === part;
  const double = withProp(makeCell(id), 'part', 2);
  // A slab clicked with the same slab on its open side becomes a full block.
  if (kind === 'slab' && ((h.ny === 1 && isHalf(h.cell, 0)) || (h.ny === -1 && isHalf(h.cell, 1))))
    return hitsBody(w, h.x, h.y, h.z, double, body) ? [] : [edit(w, h.x, h.y, h.z, double)];

  const onMoss = defOf(h.cell).kind === 'moss', inPlant = (defOf(h.cell).kind === 'plant' && !stays(h.cell)) || defOf(h.cell).kind === 'weed' || onMoss;       // clicked on grass: build in its place
  const behind = onMoss ? w.get(h.x - h.nx, h.y - h.ny, h.z - h.nz) : h.cell;
  const x = inPlant ? h.x : h.x + h.nx, y = inPlant ? h.y : h.y + h.ny, z = inPlant ? h.z : h.z + h.nz, there = w.get(x, y, z);
  if (!w.inside(x, y, z)) return [];
  const upper = h.ny === -1 || (h.ny === 0 && h.fy > 0.5) ? 1 : 0;
  if (kind === 'slab' && (isHalf(there, 0) || isHalf(there, 1))) return hitsBody(w, x, y, z, double, body) ? [] : [edit(w, x, y, z, double)];
  if (!free(w, x, y, z)) return [];

  if ((kind === 'plant' || kind === 'rail' || kind === 'plate' || kind === 'spikes') && !OPAQUE[w.get(x, y - 1, z)]) return [];
  if (kind === 'carpet' && free(w, x, y - 1, z)) return [];                      // it lies on something
  if (SAPLINGS.has(id) && !SOIL.has(idOf(w.get(x, y - 1, z)))) return [];        // a tree needs earth
  if (kind === 'rail') return railEdits(w, x, y, z, id, face);
  if (id === CHEST) return hitsBody(w, x, y, z, id, body) ? [] : chestEdits(w, h, x, y, z, (face + 2) & 3, sneaking);
  let cell = defOf(id).name.endsWith('_leaves') ? withProp(makeCell(id), 'placed', 1) : makeCell(id);
  const ground = (inPlant && !onMoss) || h.ny !== 0;
  const wall = h.nz === 1 ? 0 : h.nx === -1 ? 1 : h.nz === -1 ? 2 : 3;       // the side of the new cell where the clicked block is
  switch (kind) {
    case 'log': case 'chain': case 'column': cell = withProp(cell, 'axis', ground ? 0 : h.nx ? 1 : 2); break;
    case 'slab': cell = withProp(cell, 'part', upper); break;
    case 'stairs': cell = withProp(withProp(cell, 'facing', face), 'half', upper); break;
    case 'gate': cell = withProp(cell, 'facing', face); break;
    case 'chair': cell = withProp(cell, 'facing', (face + 2) & 3); break;
    case 'trapdoor': cell = withProp(withProp(cell, 'facing', ground ? face : wall), 'half', upper); break;
    case 'sign': if (h.ny === -1 && (!inPlant || onMoss)) return []; cell = withProp(withProp(cell, 'facing', ground ? (face + 2) & 3 : (wall + 2) & 3), 'stand', ground ? 1 : 0); break;
    case 'bell': case 'lantern': {                                          // stands on something or hangs from something
      const under = !free(w, x, y - 1, z), over = !free(w, x, y + 1, z), hang = h.ny === -1 && !inPlant ? 1 : under ? 0 : 1;
      if (hang ? !over : !under) return [];
      cell = withProp(withProp(cell, 'hang', hang), 'facing', face); break;
    }
    case 'furnace': case 'chest': case 'slit': case 'lamp': case 'hive': cell = withProp(cell, 'facing', (face + 2) & 3); break;
    case 'torch': case 'lever': case 'button': if (h.ny === -1 && (!inPlant || onMoss)) return []; cell = withProp(cell, 'wall', ground ? 0 : wall + 1); break;
    case 'ladder': if (h.ny || !OPAQUE[behind]) return []; cell = withProp(cell, 'wall', wall); break;
    case 'moss': if (!OPAQUE[behind] || (id === WORMS && h.ny !== -1)) return []; cell = withProp(cell, 'on', h.ny === 1 ? 0 : h.ny === -1 ? 1 : 2 + wall); if (cell === there) return []; break;
    case 'bed': case 'sarcophagus': {                                                          // its foot is where you click, the head behind it
      const a = x + DX[face], b = z + DZ[face], head = withProp(cell = withProp(cell, 'facing', face), 'part', 1);
      if (!w.inside(a, y, b) || !free(w, a, y, b) || hitsBody(w, x, y, z, cell, body) || hitsBody(w, a, y, b, head, body)) return [];
      return [edit(w, x, y, z, cell), edit(w, a, y, b, head)];
    }
    case 'door': {
      if (!w.inside(x, y + 1, z) || !free(w, x, y + 1, z)) return [];
      const left = (face + 3) & 3, beside = w.get(x + DX[left], y, z + DZ[left]);
      cell = withProp(cell, 'facing', face);
      if (idOf(beside) === id && prop(beside, 'hinge') === 0 && prop(beside, 'facing') === face) cell = withProp(cell, 'hinge', 1);  // double doors
      const top = withProp(cell, 'part', 1);
      return hitsBody(w, x, y, z, cell, body) || hitsBody(w, x, y + 1, z, top, body) ? [] : [edit(w, x, y, z, cell), edit(w, x, y + 1, z, top)];
    }
  }
  return hitsBody(w, x, y, z, cell, body) ? [] : [edit(w, x, y, z, cell)];
}

// ---------- buckets ----------
const WATER = blockId('water'), LAVA = blockId('lava');
/** What a bucket turns into when it is used, and what it pours (nothing: it scoops). */
export const BUCKETS: Record<string, { pours: number; becomes: (scooped: number) => string }> = {
  bucket: { pours: AIR, becomes: c => idOf(c) === LAVA ? 'lava_bucket' : 'water_bucket' },
  water_bucket: { pours: WATER, becomes: () => 'bucket' }, lava_bucket: { pours: LAVA, becomes: () => 'bucket' },
};
/** What a bucket reacts to when you aim: an empty one to springs, a full one to the other liquid. It looks through the rest. */
export const bucketSees = (item: string) => (cell: number): boolean => { const p = BUCKETS[item].pours; return p === AIR ? prop(cell, 'level') === 0 : idOf(cell) !== p; };
export function bucketEdits(w: Cells, h: Hit, item: string): Edit[] {
  const { pours } = BUCKETS[item], k = defOf(h.cell).kind;
  if (pours === AIR) return k !== 'liquid' || prop(h.cell, 'level') !== 0 ? [] : [edit(w, h.x, h.y, h.z, AIR), ...(defOf(w.get(h.x, h.y + 1, h.z)).kind === 'lily' ? [edit(w, h.x, h.y + 1, h.z, AIR)] : [])];
  const here = (k === 'plant' && !stays(h.cell)) || k === 'moss', x = here ? h.x : h.x + h.nx, y = here ? h.y : h.y + h.ny, z = here ? h.z : h.z + h.nz;
  return w.inside(x, y, z) && free(w, x, y, z) && w.get(x, y, z) !== pours ? [edit(w, x, y, z, pours)] : [];
}
