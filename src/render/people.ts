// The other players: simple figures made of boxes, in our own look. Every name gets its own colours.
import { neckOf } from '../sim/horse.ts';
import { HAIRS, SHIRTS, TROUSERS, usual, type Clothes, type RGB } from '../sim/clothes.ts';
import { ARMOUR, plates, suitOf } from './armour.ts';
import type { Mat4 } from './math.ts';

export interface Person { x: number; y: number; z: number; yaw: number; pitch: number; stride: number; sneaking: boolean; light: number; name: string; /** What they chose to wear; without it their name decides. */ clothes?: Clothes; /** On a bench, on the ground asleep. */ sitting?: boolean; /** In a minecart, with the feet drawn in. */ cart?: boolean; /** On a horse. */ horse?: boolean; lying?: boolean; /** Villagers: a straw hat, and where they look (compared with their body). */ hat?: boolean; look?: number; /** Just hit: red for a moment. */ hurt?: boolean;
  /** What is in the right hand; swing: a blow, from 0 to 1; draw: how far the arms are up with a bow or a crossbow, or a spear is raised; nock: how far its string is drawn, if there is an arrow on it; guard: how far a shield is up. worn: the armour on head, body, legs and feet ('' for none). */ held?: string; swing?: number; draw?: number; nock?: number; guard?: number; /** Running, 0 to 1: a spear is held level. */ run?: number; worn?: readonly string[]; /** A shield in the left hand, and how far that one is up. */ off?: string; offGuard?: number }
/** An arrow, flying or stuck. */
export interface Dart { x: number; y: number; z: number; yaw: number; pitch: number; light: number; /** Not an arrow but a spear, and of what. */ spear?: string }
/** An animal (src/sim/animals.ts). */
export interface Beast { kind: number; x: number; y: number; z: number; yaw: number; stride: number; light: number; hurt: boolean; seed: number; /** 1, or less for the young. */ size?: number; /** A sheep without its wool. */ bare?: boolean; /** A bat's wings, -1 to 1; its stride says whether it flies (1) or hangs (0). */ beat?: number; /** What kind of horse, and its saddle. */ horse?: { coat: number; saddle: boolean }; /** How a horse holds its head (neckOf in sim/horse.ts), and how far its rider sees through it. */ neck?: { lift: number; low: number; clear: number }; /** Only this part of a horse. */ only?: 'body' | 'neck' }
/** A rope that hangs between two places. */
export interface Line { from: readonly number[]; to: readonly number[]; light: number }
export const PEOPLE_VS = `#version 300 es
layout(location = 0) in vec3 aP; uniform mat4 uMVP; uniform vec3 uAt, uLo, uSize; uniform vec2 uTurn, uBend; out vec3 vP; out vec3 vL;
void main() {
  vec3 p = uLo + aP * uSize; vL = p;
  p = vec3(p.x, uBend.x * p.y - uBend.y * p.z, uBend.y * p.y + uBend.x * p.z);
  p.y += uAt.y;
  p = vec3(uTurn.x * p.x - uTurn.y * p.z, p.y, uTurn.y * p.x + uTurn.x * p.z);
  vP = p + vec3(uAt.x, 0.0, uAt.z); gl_Position = uMVP * vec4(vP, 1.0);
}`;
export const PEOPLE_FS = `#version 300 es
precision highp float; in vec3 vP, vL; uniform vec3 uColor, uSun, uLo, uSize; uniform float uLight, uHead, uClear; uniform int uPlate; out vec4 o;
float dice(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
/** The surface of armour, in little squares: leather with a seam, hammered copper, riveted iron, polished steel, nickel steel edged with brass, cut diamond. */
vec3 plated(vec3 c, vec3 n) {
  const float S = 0.0225; vec3 a = vL - uLo, d = min(a, uSize - a); float lo = min(d.x, min(d.y, d.z)), hi = max(d.x, max(d.y, d.z)), e = d.x + d.y + d.z - lo - hi;      // e, hi: how far from the edges of this face
  vec3 q = floor(a / S + 0.001) * step(vec3(lo + 0.0004), d); float in1 = floor(e / S), in2 = floor(hi / S), r = dice(q + 7.0), k = 1.0, gloss = 0.35; vec3 was = c; bool wide = max(uSize.x, uSize.z) > 0.12 && uSize.y > 0.1;
  if (uPlate == 1) { k = 0.88 + 0.2 * r; gloss = 0.0; if (wide && in1 == 1.0 && mod(q.x + q.y + q.z, 3.0) < 2.0) c = vec3(0.74, 0.58, 0.38); else if (in1 == 0.0) k *= 0.82; }
  else if (uPlate == 2) { k = 0.84 + 0.3 * dice(floor(q / 2.0) + 3.0); if (r > 0.95) c = mix(c, vec3(0.36, 0.62, 0.5), 0.7); if (in1 == 0.0) k *= 0.8; }
  else if (uPlate == 3) { k = 0.93 + 0.1 * dice(vec3(q.y, 1.0, 2.0)); if (in1 == 0.0) k = 0.74; if (wide && in1 == 1.0 && (in2 == 1.0 || in2 == 6.0)) k = 1.28; }
  else if (uPlate == 4) { gloss = 0.8; k = 0.94 + 0.16 * a.y / uSize.y; if (in1 == 0.0) k = 1.17; else if (in1 == 1.0) k = 0.84; }
  else if (uPlate == 5) { gloss = 0.6; k = 0.95 + 0.08 * r; if (wide && in1 == 0.0) c = vec3(0.86, 0.68, 0.32); else if (wide && in1 == 1.0) k = 0.7; }
  else { gloss = 1.0; float f = floor(mod(q.x + q.y + q.z, 8.0) / 2.0) + floor(mod(q.x - q.y + q.z + 64.0, 10.0) / 5.0); k = 0.84 + 0.075 * f; if (in1 == 0.0) k = 1.14; else if (r > 0.97) k = 1.4; }
  c = mix(was, c * k, clamp(1.7 - length(vP) / 14.0, 0.0, 1.0));                // far away the squares would only flicker
  return c + gloss * pow(max(dot(reflect(normalize(vP), n), uSun), 0.0), 12.0) * 0.5;
}
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), c = uColor;
  if (uHead > 0.5 && vL.z < -0.215) {                                         // the face: two eyes and a mouth
    float x = abs(vL.x), y = vL.y;
    if (y > 0.20 && y < 0.28 && x > 0.05 && x < 0.15) c = x < 0.10 ? vec3(0.13, 0.12, 0.16) : vec3(0.95);
    if (y > 0.08 && y < 0.115 && x < 0.07) c *= 0.6;
  }
  if (uPlate > 0) c = plated(c, n);
  o = vec4(c * uLight * (0.80 + 0.10 * n.y + 0.22 * max(dot(n, uSun), 0.0)), 1.0 - uClear);
}`;
const SKIN: RGB = [.84, .65, .5];
function looks(name: string, c: Clothes = usual(name)): { skin: RGB; hair: RGB; shirt: RGB; legs: RGB } { return { skin: SKIN, shirt: SHIRTS[c[0]][1], legs: TROUSERS[c[1]][1], hair: HAIRS[c[2]][1] }; }
const red = (c: RGB): RGB => [Math.min(1, c[0] * .6 + .5), c[1] * .45, c[2] * .45];
/** The colour of somebody's name: their shirt, but never too dark to read. */
export function shirtOf(name: string, c?: Clothes): string { const q = looks(name, c).shirt, dark = Math.max(0, .46 - (q[0] * .3 + q[1] * .59 + q[2] * .11)); return `rgb(${q.map(v => Math.round(Math.min(1, (v + dark) * 1.1) * 255)).join()})`; }

const dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
/** How far the right and the left arm are lifted: 0 hanging, a quarter turn straight ahead. */
export function arms(p: Person): [right: number, left: number] {
  const s = p.stride * .8, up = Math.PI / 2 + p.pitch, d = p.draw ?? 0, g = p.guard ?? 0, w = p.swing ?? 1, blow = w < 1 ? Math.sin(w * Math.PI) : 0, rest = p.held ? .32 - s * .5 : -s, left = p.off ? .32 + s * .5 : s;
  if (p.held === 'telescope') return [rest + (up + .42 - rest) * d + blow * (1.55 + p.pitch * .6), left + (1.15 - left) * (p.offGuard ?? 0)];                    // at the eye
  if (p.held?.endsWith('_spear')) return [rest + (2.7 + p.pitch * .5 - rest) * d + (1.15 - rest) * g + blow * (1.55 + p.pitch * .6), left + (.9 - left) * d * .6 + (1.15 - left) * (p.offGuard ?? 0)];         // over the shoulder
  return [rest + (up - rest) * d + (1.15 - rest) * g + blow * (1.55 + p.pitch * .6), left + (up - .12 - left) * d + (1.15 - left) * (p.offGuard ?? 0)];
}
/** Where the right (1) or the left hand (-1) is, for the thing in it. */
export function handOf(p: Person, q: 1 | -1 = 1): { at: [number, number, number]; bend: number } {
  const b = arms(p)[q > 0 ? 0 : 1], down = p.sneaking ? .14 : 0, side = .31 * q, front = .6 * Math.sin(b), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return { at: [p.x + side * c + front * s, p.y + 1.34 - down - .6 * Math.cos(b), p.z + side * s - front * c], bend: b };
}

/** One person, relative to the eye. `box` draws the unit box. */
export function drawPerson(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], p: Person, box: () => void): void {
  if (p.lying) { drawLying(gl, u, mvp, sun, p, box); return; }
  const l = looks(p.name, p.clothes), sit = p.sitting ? .42 : 0, down = p.sneaking ? .14 : 0;
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), p.light); gl.uniform2f(u('uTurn'), Math.cos(p.yaw), Math.sin(p.yaw));
  const turn = (q: number): void => gl.uniform2f(u('uTurn'), Math.cos(p.yaw + q), Math.sin(p.yaw + q));
  const part = (joint: number, side: number, bend: number, lo: RGB, size: RGB, color: RGB, head = 0, plate = 0): void => {
    gl.uniform3f(u('uAt'), p.x, p.y + joint - sit * .55, p.z); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), lo[0] + side, lo[1], lo[2]); gl.uniform3f(u('uSize'), ...size); gl.uniform3f(u('uColor'), ...(p.hurt ? red(color) : color)); gl.uniform1f(u('uHead'), head); gl.uniform1i(u('uPlate'), plate); box();
  };
  const s = p.stride, [right, left] = arms(p), [helm, plate, shins, boots] = [0, 1, 2, 3].map(i => suitOf(p.worn?.[i]));
  for (const q of [-1, 1]) {
    const arm = q > 0 ? right : left, leg = p.horse ? .22 : sit ? 1.45 : s * q * .8, apart = p.horse ? .37 : .12;
    part(.74 - down, q * apart, leg, [-.1, p.cart ? -.4 : -.74 + down, -.1], [.2, p.cart ? .4 : .74 - down, .2], l.legs);
    part(1.34 - down, q * .31, arm, [-.075, -.26, -.09], [.15, .3, .18], l.shirt); part(1.34 - down, q * .31, arm, [-.065, -.62, -.08], [.13, .36, .16], l.skin);
    if (shins && !p.cart) plates(shins, shins.leg, q, (lo, size, c, k) => part(.74 - down, q * apart, leg, lo, size, c, 0, k));
    if (boots && !p.cart) plates(boots, boots.foot, q, (lo, size, c, k) => part(.74 - down, q * apart, leg, [lo[0], lo[1] + down, lo[2]], size, c, 0, k));
    if (plate) { plates(plate, plate.shoulder, q, (lo, size, c, k) => part(1.34 - down, q * .31, arm, lo, size, c, 0, k)); plates(plate, plate.hips, q, (lo, size, c, k) => part(.74 - down, 0, 0, lo, size, c, 0, k)); }
  }
  part(.74 - down, 0, 0, [-.23, 0, -.125], [.46, .64, .25], l.shirt);
  if (plate) plates(plate, plate.chest, 1, (lo, size, c, k) => part(.74 - down, 0, 0, lo, size, c, 0, k));
  if (p.look) turn(p.look);
  part(1.38 - down, 0, p.pitch * .8, [-.22, 0, -.22], [.44, .4, .44], l.skin, 1);
  part(1.38 - down, 0, p.pitch * .8, [-.235, .33, -.235], [.47, .11, .47], l.hair); part(1.38 - down, 0, p.pitch * .8, [-.235, .1, .06], [.47, .24, .175], l.hair);
  if (helm) for (const q of [0, 1, -1]) plates(helm, q ? helm.ears : helm.head, q || 1, (lo, size, c, k) => part(1.38 - down, 0, p.pitch * .8, lo, size, c, 0, k));
  if (p.hat) { part(1.38 - down, 0, p.pitch * .8, [-.36, .36, -.36], [.72, .05, .72], [.84, .7, .4]); part(1.38 - down, 0, p.pitch * .8, [-.2, .4, -.2], [.4, .14, .4], [.8, .66, .36]); }
}
/** Asleep: flat on the bed, seen from the side it is a low box with a head. */
function drawLying(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], p: Person, box: () => void): void {
  const l = looks(p.name, p.clothes), part = boxes(gl, u, mvp, sun, p.x, p.y, p.z, p.yaw + Math.PI, p.light, box);
  part(0, 0, 0, [-.23, .02, -.1], [.46, .22, .62], l.shirt); part(0, 0, 0, [-.22, .02, .5], [.44, .2, .75], l.legs); part(0, 0, 0, [-.2, .02, -.5], [.4, .36, .4], l.skin); part(0, 0, 0, [-.21, .02, -.55], [.42, .38, .12], l.hair);
}
type Part = (joint: number, front: number, bend: number, lo: RGB, size: RGB, color: RGB) => void;
/** Draws boxes of one creature. joint: how high they turn; front: how far before its middle. */
function boxes(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], x: number, y: number, z: number, yaw: number, light: number, box: () => void, k = 1): Part {
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), light); gl.uniform1f(u('uHead'), 0); gl.uniform1i(u('uPlate'), 0);
  return (joint, front, bend, lo, size, color) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    gl.uniform3f(u('uAt'), x + s * front * k, y + joint * k, z - c * front * k); gl.uniform2f(u('uTurn'), c, s); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), lo[0] * k, lo[1] * k, lo[2] * k); gl.uniform3f(u('uSize'), size[0] * k, size[1] * k, size[2] * k); gl.uniform3f(u('uColor'), ...color); box();
  };
}
const redder = red;
/** Fish by their number: back, belly and fins. Herring, cod, perch and a red one. */
const FISHES: [RGB, RGB, RGB][] = [[[.36, .5, .64], [.86, .9, .93], [.3, .4, .5]], [[.52, .46, .32], [.86, .82, .68], [.44, .38, .26]], [[.36, .52, .3], [.9, .8, .45], [.86, .42, .18]], [[.82, .36, .22], [.95, .74, .5], [.66, .22, .16]]];
const POINTS: Record<string, RGB> = { ...Object.fromEntries(Object.entries(ARMOUR).map(([k, s]) => [k, s.colour])), wooden: [.62, .5, .32], stone: [.56, .56, .58], tipped: [.56, .94, .96] };
/** A shaft with a stone point and feathers; or a spear: longer, with its own point and a dark binding. */
export function drawArrow(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], a: Dart, box: () => void): void {
  const part = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw, a.light, box), b = a.pitch;
  if (a.spear) {
    const c = POINTS[a.spear] ?? POINTS.iron; part(0, 0, b, [-.028, -.028, .1], [.056, .056, 1.3], [.5, .35, .2]); part(0, 0, b, [-.04, -.04, .06], [.08, .08, .14], [.26, .18, .12]);
    part(0, 0, b, [-.075, -.02, -.16], [.15, .04, .24], c); part(0, 0, b, [-.045, -.018, -.28], [.09, .036, .13], dim(c, 1.1)); part(0, 0, b, [-.018, -.016, -.36], [.036, .032, .09], dim(c, 1.2)); return;
  }
  part(0, 0, b, [-.018, -.018, -.1], [.036, .036, .72], [.6, .44, .26]); part(0, 0, b, [-.035, -.035, -.2], [.07, .07, .12], [.42, .42, .45]);
  part(0, 0, b, [-.07, -.01, .46], [.14, .02, .16], [.93, .93, .95]); part(0, 0, b, [-.01, -.07, .46], [.02, .14, .16], [.93, .93, .95]);
}
/** A minecart: a tub of boards with iron bands on four wheels. pitch: how far it goes up in front. */
export interface Barrow { x: number; y: number; z: number; yaw: number; pitch: number; light: number; hurt: boolean; seed: number; /** A boat and not a cart: how far its oars have gone round; null: they lie in it. */ oars?: number | null }
/** A boat of planks: a flat deck above the water, a pointed bow, two benches and two oars. */
function drawBoat(part: ReturnType<typeof boxes>, a: Barrow): void {
  const t = (c: RGB): RGB => a.hurt ? red(c) : c, k = .94 + a.seed % 4 * .04, wood: RGB = [.56 * k, .4 * k, .23 * k], dark = dim(wood, .68), rim = dim(wood, 1.22), pale: RGB = [.72, .56, .36];
  part(0, 0, 0, [-.46, 0, -.66], [.92, .27, 1.34], t(dark)); part(0, 0, 0, [-.28, .02, -.9], [.56, .25, .26], t(dark));
  for (const q of [-1, 1]) {
    for (const [y, m] of [[.1, .86], [.24, 1.02], [.38, .94]]) { part(0, 0, 0, [q * .5 - .045, y, -.66], [.09, .135, 1.34], t(dim(wood, m))); part(0, 0, 0, [q * .34 - .1, y, -.84], [.2, .135, .2], t(dim(wood, m * .96))); }
    part(0, 0, 0, [q * .5 - .055, .5, -.68], [.11, .05, 1.38], t(rim)); part(0, 0, 0, [q * .34 - .11, .5, -.86], [.22, .05, .2], t(rim));
    part(0, 0, 0, [q * .5 - .03, .54, -.12], [.06, .07, .05], t(dark)); part(0, 0, 0, [q * .5 - .03, .54, .0], [.06, .07, .05], t(dark));
  }
  for (const [y, m] of [[.1, .84], [.24, 1], [.38, .92]]) { part(0, 0, 0, [-.5, y, .64], [1, .135, .09], t(dim(wood, m))); part(0, 0, 0, [-.27, y, -.98], [.54, .135, .1], t(dim(wood, m))); }
  part(0, 0, 0, [-.5, .5, .63], [1, .05, .11], t(rim)); part(0, 0, 0, [-.28, .5, -1], [.56, .05, .13], t(rim)); part(0, 0, 0, [-.06, .3, -1.05], [.12, .36, .1], t(dark));
  for (const z of [.0, .42]) part(0, 0, 0, [-.46, .3, z], [.92, .05, .2], t(dim(wood, 1.1)));
  const o = a.oars; for (const q of [-1, 1]) {                                  // an oar goes round: forward through the air, back through the water
    if (o === null || o === undefined) { part(0, 0, 0, [q * .3 - .025, .36, -.6], [.05, .05, 1.2], t(pale)); part(0, 0, 0, [q * .3 - .07, .365, .42], [.14, .04, .26], t(pale)); continue; }
    const z = Math.cos(o) * .34, y = Math.sin(o) * .16; for (let n = 0; n < 7; n++) { const f = n / 6, out = .3 + f * .95, last = n > 4; part(0, 0, 0, [q * out - .09, .62 - f * .46 + y * f - (last ? .09 : .025), -.04 + z * f - .025], [.18, last ? .2 : .055, .05], t(last ? dim(pale, .9) : pale)); }
  }
}
export function drawCart(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], a: Barrow, box: () => void): void {
  const part = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw, a.light, box); if (a.oars !== undefined) { drawBoat(part, a); return; }
  const t = (c: RGB): RGB => a.hurt ? red(c) : c, b = a.pitch, k = .94 + a.seed % 4 * .04, wood: RGB = [.5 * k, .35 * k, .2 * k], iron: RGB = [.4, .42, .47], dark: RGB = [.2, .2, .23];
  part(0, 0, b, [-.36, .2, -.47], [.72, .06, .94], t(dim(wood, .6)));
  for (const q of [-1, 1]) {
    for (const [y, m] of [[.26, .9], [.4, 1.05], [.54, .95]]) { part(0, 0, b, [q * .39 - .03, y, -.47], [.06, .135, .94], t(dim(wood, m))); part(0, 0, b, [-.36, y, q * .44 - .03], [.72, .135, .06], t(dim(wood, m * .92))); }      // three boards on every side
    part(0, 0, b, [q * .4 - .04, .68, -.49], [.08, .06, .98], t(dim(iron, 1.25))); part(0, 0, b, [-.36, .68, q * .45 - .04], [.72, .06, .08], t(dim(iron, 1.2)));
    for (const f of [-1, 1]) { part(0, 0, b, [q * .4 - .035, .18, f * .45 - .04], [.07, .5, .08], t(iron)); part(0, 0, b, [q * .32 - .04, 0, f * .27 - .11], [.08, .2, .22], t(dark)); part(0, 0, b, [q * .32 - .05, .07, f * .27 - .035], [.1, .07, .07], t(dim(iron, 1.3))); }
  }
}
export function drawRope(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], a: Line, box: () => void): void {
  const [f, t] = [a.from, a.to], d = [0, 1, 2].map(i => t[i] - f[i]), flat = Math.hypot(d[0], d[2]), sag = Math.max(0, .7 - flat * .06), n = 10, yaw = Math.atan2(d[0], -d[2]), at = (k: number): number[] => { const q = k / n; return [f[0] + d[0] * q, f[1] + d[1] * q - sag * 4 * q * (1 - q), f[2] + d[2] * q]; };
  for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1), w = Math.hypot(q[0] - p[0], q[2] - p[2]), l = Math.hypot(w, q[1] - p[1]); boxes(gl, u, mvp, sun, p[0], p[1], p[2], yaw, a.light, box)(0, 0, Math.atan2(q[1] - p[1], w), [-.022, -.022, -l - .01], [.044, .044, l + .02], k & 1 ? [.72, .58, .38] : [.62, .48, .3]); }
}
/** Coat, and mane with tail; the same order as COATS in src/sim/horse.ts. */
const HORSES: [RGB, RGB][] = [[[.9, .88, .84], [.78, .75, .7]], [[.86, .72, .48], [.95, .9, .8]], [[.6, .31, .15], [.68, .4, .2]], [[.42, .26, .15], [.13, .1, .09]], [[.17, .15, .16], [.09, .08, .09]], [[.56, .56, .58], [.34, .34, .37]], [[.28, .18, .12], [.1, .08, .08]]];
const COWS: [RGB, RGB][] = [[[.45, .29, .18], [.9, .87, .8]], [[.2, .18, .18], [.92, .92, .9]], [[.68, .45, .27], [.93, .88, .78]]];
export function drawAnimal(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], a: Beast, box: () => void): void {
  const part = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw, a.light, box, a.size), red = (c: RGB): RGB => a.hurt ? redder(c) : c, s = a.stride * .7, dark: RGB = [.13, .11, .12];
  const legs = (h: number, w: number, side: number, front: number, c: RGB): void => { for (const q of [-1, 1]) for (const f of [-1, 1]) part(h, f * front, s * q * f, [q * side - w / 2, -h, -w / 2], [w, h, w], red(c)); };
  const eyes = (joint: number, front: number, wide: number, y: number, z: number): void => { for (const q of [-1, 1]) part(joint, front, 0, [q * wide - .035, y, z], [.07, .07, .05], dark); };
  if (a.kind === 0) {
    const [c, w] = COWS[a.seed % 3];
    legs(.62, .2, .2, .42, c); part(.62, 0, 0, [-.32, 0, -.62], [.64, .56, 1.24], red(c)); part(.62, 0, 0, [-.335, .12, -.25], [.67, .46, .42], red(w)); part(.62, 0, 0, [-.18, -.08, .2], [.36, .1, .3], red([.88, .62, .58]));
    part(1.05, .62, 0, [-.2, -.1, -.34], [.4, .4, .36], red(c)); part(1.05, .62, 0, [-.15, -.09, -.42], [.3, .2, .1], red([.86, .68, .6])); for (const q of [-1, 1]) part(1.05, .62, 0, [q * .23 - .04, .24, -.14], [.08, .16, .08], red([.86, .82, .7]));
    eyes(1.05, .62, .15, .14, -.355); part(1.12, -.62, 0, [-.03, -.5, 0], [.06, .55, .05], red(c));
  } else if (a.kind === 1) {
    const wool: RGB = a.seed % 9 === 0 ? [.36, .33, .31] : [.9, .88, .83], skin: RGB = [.3, .26, .24];
    if (a.bare) { const c: RGB = [.86, .72, .64]; legs(.5, .13, .15, .3, skin); part(.46, 0, 0, [-.22, 0, -.43], [.44, .42, .86], red(c)); part(.46, 0, 0, [-.225, .3, -.44], [.45, .13, .88], red(dim(c, 1.06))); }
    else { legs(.5, .15, .17, .32, skin); part(.42, 0, 0, [-.33, 0, -.5], [.66, .6, 1], red(wool)); }
    part(.9, .5, 0, [-.15, -.12, -.32], [.3, .32, .34], red(skin)); if (!a.bare) part(.9, .5, 0, [-.18, .12, -.24], [.36, .16, .32], red(wool)); for (const q of [-1, 1]) part(.9, .5, 0, [q * .2 - .05, .02, -.12], [.1, .06, .08], red(skin)); eyes(.9, .5, .1, .04, -.335);
  } else if (a.kind === 3) {                                                  // wolf: lean, pointed ears, a bushy tail
    const c: RGB = [[.47, .46, .46], [.36, .34, .34], [.58, .54, .49]][a.seed % 3] as unknown as RGB, pale: RGB = [c[0] * 1.35, c[1] * 1.35, c[2] * 1.33];
    legs(.46, .11, .12, .32, pale); part(.42, 0, 0, [-.17, 0, -.46], [.34, .34, .92], red(c)); part(.42, 0, 0, [-.21, .02, -.5], [.42, .38, .36], red([c[0] * .88, c[1] * .88, c[2] * .88])); part(.42, 0, 0, [-.12, -.03, -.3], [.24, .06, .6], red(pale));
    part(.78, .5, 0, [-.14, -.08, -.24], [.28, .26, .28], red(c)); part(.78, .5, 0, [-.07, -.07, -.44], [.14, .13, .22], red(pale)); part(.78, .5, 0, [-.035, .02, -.46], [.07, .05, .04], dark);
    for (const q of [-1, 1]) part(.78, .5, 0, [q * .09 - .04, .17, -.1], [.08, .13, .05], red(c)); for (const q of [-1, 1]) part(.78, .5, 0, [q * .08 - .025, .08, -.255], [.05, .045, .04], [.93, .76, .25]);
    part(.7, -.44, .75, [-.06, -.06, 0], [.12, .12, .46], red(c)); part(.7, -.44, .75, [-.05, -.05, .44], [.1, .1, .1], red(pale));
  } else if (a.kind === 4) {                                                  // bear: heavy, a hump over the shoulders, round ears
    const c: RGB = [[.36, .24, .15], [.27, .18, .12], [.43, .3, .19]][a.seed % 3] as unknown as RGB, snout: RGB = [.62, .47, .33];
    legs(.58, .27, .3, .5, [c[0] * .8, c[1] * .8, c[2] * .8]); part(.5, 0, 0, [-.46, 0, -.78], [.92, .74, 1.56], red(c)); part(.5, 0, 0, [-.38, .7, -.66], [.76, .16, .7], red(c)); part(.5, 0, 0, [-.4, -.06, -.6], [.8, .1, 1.2], red([c[0] * .75, c[1] * .75, c[2] * .75]));
    part(1.08, .82, 0, [-.25, -.2, -.38], [.5, .46, .44], red(c)); part(1.08, .82, 0, [-.13, -.18, -.6], [.26, .22, .24], red(snout)); part(1.08, .82, 0, [-.06, -.03, -.62], [.12, .08, .04], dark);
    for (const q of [-1, 1]) part(1.08, .82, 0, [q * .19 - .07, .22, -.12], [.14, .13, .08], red(c)); eyes(1.08, .82, .13, .06, -.395);
  } else if (a.kind === 5) {                                                  // boar: a wedge with a dark mane and tusks
    const c: RGB = [[.36, .28, .22], [.29, .24, .2], [.43, .33, .25]][a.seed % 3] as unknown as RGB, bristle: RGB = [.17, .14, .13], tusk: RGB = [.94, .91, .82];
    legs(.36, .12, .16, .32, bristle); part(.32, 0, 0, [-.25, 0, -.52], [.5, .5, 1], red(c)); part(.32, 0, 0, [-.27, .04, -.5], [.54, .52, .44], red(c)); part(.32, 0, 0, [-.05, .5, -.5], [.1, .13, .8], red(bristle));
    part(.58, .5, 0, [-.18, -.2, -.24], [.36, .38, .3], red(c)); part(.58, .5, 0, [-.11, -.19, -.48], [.22, .2, .26], red([c[0] * .85, c[1] * .85, c[2] * .85])); part(.58, .5, 0, [-.09, -.15, -.505], [.18, .13, .04], red([.72, .5, .44]));
    for (const q of [-1, 1]) { part(.58, .5, 0, [q * .13 - .025, -.16, -.44], [.05, .16, .05], tusk); part(.58, .5, 0, [q * .15 - .05, .15, -.1], [.1, .14, .05], red(bristle)); } eyes(.58, .5, .11, .04, -.255); part(.7, -.5, 0, [-.025, -.3, 0], [.05, .3, .04], red(bristle));
  } else if (a.kind === 6) {                                                  // horse: long legs, an arched neck, mane and tail
    const [c, m] = HORSES[a.horse?.coat ?? 3], hoof: RGB = [.2, .17, .15], socks = a.seed % 3 === 0, white: RGB = [.92, .9, .87], g = a.stride * .62, nod = a.stride * .05;
    const k = neckOf(a.neck?.lift ?? 0, a.neck?.low ?? 0, nod), n = k.lean, e = k.nose, h = [k.up, k.front];
    if (a.only !== 'body') {
      part(1.16, k.base, n, [-.13, -.1, -.17], [.26, .74, .34], red(c)); part(1.16, k.base, n, [-.045, .02, .15], [.09, .66, .09], red(m));             // neck, and the mane along it
      part(h[0], h[1], e, [-.125, -.13, -.2], [.25, .3, .3], red(c)); part(h[0], h[1], e, [-.1, -.12, -.5], [.2, .22, .34], red(dim(c, .95))); part(h[0], h[1], e, [-.105, -.125, -.55], [.21, .19, .08], red(dim(c, .62)));
      if (a.seed % 2) part(h[0], h[1], e, [-.04, .1, -.49], [.08, .012, .3], red(white)); for (const q of [-1, 1]) { part(h[0], h[1], e, [q * .08 - .035, .16, -.02], [.07, .14, .05], red(c)); part(h[0], h[1], e, [q * .118 - .012, .02, -.16], [.024, .06, .07], dark); }
      part(h[0], h[1], e, [-.05, .16, -.12], [.1, .07, .2], red(m));
      if (a.horse?.saddle) { const l: RGB = [.42, .23, .12]; part(h[0], h[1], e, [-.13, -.13, -.33], [.26, .25, .035], l); part(h[0], h[1], e, [-.132, .07, -.33], [.264, .035, .34], l); }
    }
    if (a.only === 'neck') return;
    for (const q of [-1, 1]) for (const f of [-1, 1]) { const b = g * q * f, x = q * .18; part(.88, f * .47, b, [x - .085, -.44, -.09], [.17, .5, .18], red(c)); part(.88, f * .47, b, [x - .065, -.78, -.065], [.13, .36, .13], red(socks ? white : dim(c, .84))); part(.88, f * .47, b, [x - .08, -.88, -.09], [.16, .11, .17], hoof); }
    part(.84, 0, 0, [-.27, 0, -.66], [.54, .52, 1.32], red(c)); part(.84, 0, 0, [-.23, -.05, -.42], [.46, .06, .84], red(dim(c, .88)));
    part(1.32, -.62, -.24 - nod * 2, [-.07, -.72, 0], [.14, .78, .13], red(m));
    if (a.horse?.saddle) {
      const l: RGB = [.42, .23, .12], cloth: RGB = [.62, .16, .14]; part(1.36, 0, 0, [-.285, -.3, -.3], [.57, .31, .56], cloth); part(1.36, 0, 0, [-.22, 0, -.25], [.44, .06, .46], l); part(1.36, 0, 0, [-.17, .04, -.27], [.34, .08, .09], dim(l, 1.25)); part(1.36, 0, 0, [-.2, .04, .15], [.4, .12, .08], dim(l, 1.2)); part(.84, 0, 0, [-.28, -.06, -.04], [.56, .56, .08], dim(l, .75));
      for (const q of [-1, 1]) { part(1.36, 0, 0, [q * .3 - .015, -.42, -.04], [.03, .44, .05], l); part(1.36, 0, 0, [q * .3 - .03, -.48, -.08], [.06, .05, .13], [.62, .63, .67]); }
    }
  } else if (a.kind === 7) {                                                  // spider: a round belly behind, eight legs that go up and down again, each on its own way out
    const k = a.size ?? 1, c: RGB = [[.24, .19, .17], [.17, .15, .18], [.32, .24, .17]][a.seed % 3] as unknown as RGB, mark: RGB = [.62, .3, .16], leg = dim(c, .8);
    for (const q of [-1, 1]) for (let n = 0; n < 4; n++) {
      const w = a.yaw + q * (.62 + n * .62) + a.stride * .3 * (n & 1 ? 1 : -1) * q, out = boxes(gl, u, mvp, sun, a.x, a.y, a.z, w, a.light, box, k), up = Math.max(0, a.stride * (n & 1 ? 1 : -1) * q) * .1;
      out(.34, .1, .62, [-.035, -.03, -.5], [.07, .07, .52], red(leg)); out(.64 + up, .5, -.98, [-.03, -.03, -.76], [.06, .06, .78], red(dim(leg, .85)));
    }
    part(.3, 0, 0, [-.17, -.08, -.28], [.34, .24, .42], red(c)); part(.34, -.1, .12, [-.27, -.12, .1], [.54, .42, .56], red(dim(c, 1.12))); part(.34, -.1, .12, [-.2, .28, .18], [.4, .06, .4], red(dim(c, 1.3))); part(.34, -.1, .12, [-.06, .335, .22], [.12, .02, .3], red(mark));
    part(.34, .26, 0, [-.14, -.1, -.14], [.28, .2, .2], red(dim(c, .9))); for (const q of [-1, 1]) { part(.34, .26, 0, [q * .07 - .03, -.2, -.19], [.06, .16, .07], red(dim(c, .6))); for (const [x, y] of [[.045, .03], [.1, .05], [.05, -.03]]) part(.34, .26, 0, [q * x - .02, y, -.155], [.04, .04, .03], [.95, .74, .26]); }
  } else if (a.kind === 8) {                                                  // bat: flying with its wings out, or hanging upside down, wrapped in them
    const c: RGB = [[.3, .22, .17], [.24, .2, .2]][a.seed & 1] as unknown as RGB, skin = dim(c, .7), k = a.size ?? 1;
    if (a.stride < .3) {
      part(.5, 0, 0, [-.02, -.06, -.02], [.04, .06, .04], red(skin)); part(.5, 0, 0, [-.08, -.34, -.07], [.16, .29, .14], red(c)); for (const q of [-1, 1]) part(.5, 0, 0, [q * .075 - .035, -.36, -.085], [.07, .31, .17], red(skin));
      part(.5, 0, 0, [-.065, -.45, -.07], [.13, .12, .13], red(c)); for (const q of [-1, 1]) part(.5, 0, 0, [q * .05 - .025, -.53, -.02], [.05, .09, .03], red(skin)); return;
    }
    const f = (a.beat ?? 0) * .6 + .15; part(.25, 0, 0, [-.08, -.07, -.1], [.16, .15, .28], red(c)); part(.27, .14, 0, [-.07, -.05, -.1], [.14, .13, .13], red(dim(c, 1.1))); for (const q of [-1, 1]) { part(.27, .14, 0, [q * .05 - .03, .07, -.04], [.06, .11, .03], red(skin)); part(.27, .14, 0, [q * .035 - .012, .02, -.11], [.024, .024, .02], dark); }
    for (const q of [-1, 1]) { const wing = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw + q * Math.PI / 2, a.light, box, k), e = .26 + Math.sin(f) * .3; wing(.28, .05, f, [-.12, -.012, -.3], [.26, .024, .3], red(skin)); wing(e + .02, .05 + Math.cos(f) * .28, f * .3 - .1, [-.08, -.01, -.3], [.18, .02, .3], red(dim(skin, 1.15))); }
  } else if (a.kind === 9) {                                                  // fish: its tail goes from side to side
    const [c, low, fin] = FISHES[a.seed % FISHES.length], k = (a.size ?? 1) * (.85 + a.seed % 5 * .08), fish = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw, a.light, box, k), tail = boxes(gl, u, mvp, sun, a.x - Math.sin(a.yaw) * .17 * k, a.y, a.z + Math.cos(a.yaw) * .17 * k, a.yaw + a.stride * .55, a.light, box, k);
    fish(.15, 0, 0, [-.05, 0, -.17], [.1, .09, .34], red(c)); fish(.15, 0, 0, [-.045, -.08, -.16], [.09, .08, .32], red(low)); fish(.15, 0, 0, [-.04, -.05, -.25], [.08, .11, .08], red(dim(c, .94))); fish(.15, 0, 0, [-.01, .09, -.08], [.02, .06, .18], red(fin)); fish(.15, 0, 0, [-.01, -.12, -.02], [.02, .05, .1], red(fin));
    for (const q of [-1, 1]) { fish(.15, 0, 0, [q * .043 - .008, .01, -.21], [.016, .03, .03], dark); fish(.15, 0, 0, [q * .07 - .03, -.05, -.06], [.06, .012, .08], red(fin)); }
    tail(.15, 0, 0, [-.03, -.045, 0], [.06, .1, .09], red(c)); tail(.15, 0, 0, [-.01, -.09, .08], [.02, .19, .1], red(fin));
  } else if (a.kind === 10) {                                                 // shark: a long wedge, grey above and white below, with its fin on the back
    const c: RGB = [[.4, .46, .53], [.34, .4, .46]][a.seed & 1] as unknown as RGB, low: RGB = [.87, .89, .9], k = a.size ?? 1, back = (n: number): [number, number, number] => [a.x - Math.sin(a.yaw) * n * k, a.y, a.z + Math.cos(a.yaw) * n * k], sway = a.stride * .32;
    const [x1, y1, z1] = back(.62), yaw1 = a.yaw + sway, t1 = boxes(gl, u, mvp, sun, x1, y1, z1, yaw1, a.light, box, k), t2 = boxes(gl, u, mvp, sun, x1 - Math.sin(yaw1) * .6 * k, y1, z1 + Math.cos(yaw1) * .6 * k, yaw1 + sway * 1.3, a.light, box, k);
    part(.4, 0, 0, [-.27, -.02, -.78], [.54, .3, 1.44], red(c)); part(.4, 0, 0, [-.25, -.24, -.76], [.5, .22, 1.4], red(low)); part(.4, 0, 0, [-.2, .28, -.5], [.4, .06, .9], red(dim(c, .93)));
    part(.4, .78, 0, [-.22, -.02, -.28], [.44, .23, .3], red(c)); part(.4, .78, 0, [-.15, 0, -.5], [.3, .17, .24], red(dim(c, 1.05))); part(.4, .78, 0, [-.19, -.18, -.2], [.38, .16, .22], red(low)); part(.4, .78, 0, [-.16, -.07, -.29], [.32, .05, .1], [.3, .1, .12]); part(.4, .78, 0, [-.15, -.045, -.3], [.3, .025, .03], [.95, .95, .92]);
    for (const q of [-1, 1]) { part(.4, .78, 0, [q * .222 - .012, .06, -.14], [.024, .06, .07], dark); for (const g of [0, 1, 2]) part(.4, 0, 0, [q * .271 - .006, -.08, -.56 + g * .09], [.012, .2, .03], red(dim(c, .6))); }
    for (let n = 0; n < 4; n++) part(.4, 0, 0, [-.035, .3 + n * .09, -.18 + n * .08], [.07, .1, .4 - n * .085], red(dim(c, .9)));
    for (const q of [-1, 1]) { const fin = boxes(gl, u, mvp, sun, ...back(-.28), a.yaw + q * 2.05, a.light, box, k); fin(.24, .2, -.3, [-.14, -.03, -.5], [.28, .05, .52], red(dim(c, .86))); }
    t1(.4, 0, 0, [-.18, -.14, -.08], [.36, .36, .7], red(c)); t1(.4, 0, 0, [-.16, -.17, -.06], [.32, .06, .6], red(low)); t2(.4, 0, 0, [-.09, -.06, -.04], [.18, .2, .34], red(c));
    for (let n = 0; n < 4; n++) { t2(.4, 0, 0, [-.03, .04 + n * .12, .2 + n * .075], [.06, .14, .26 - n * .035], red(dim(c, .9))); if (n < 2) t2(.4, 0, 0, [-.03, -.1 - n * .1, .2 + n * .06], [.06, .12, .2 - n * .04], red(dim(c, .9))); }
  } else {
    const f: RGB = [[.94, .93, .9], [.62, .36, .2], [.93, .8, .55]][a.seed % 3] as unknown as RGB, leg: RGB = [.9, .65, .2];
    for (const q of [-1, 1]) part(.26, 0, s * q * 1.3, [q * .07 - .025, -.26, -.02], [.05, .26, .05], red(leg));
    part(.24, 0, 0, [-.14, 0, -.2], [.28, .27, .4], red(f)); for (const q of [-1, 1]) part(.3, 0, 0, [q * .155 - .02, 0, -.13], [.04, .18, .28], red([f[0] * .9, f[1] * .9, f[2] * .9])); part(.4, -.2, 0, [-.08, 0, -.02], [.16, .2, .12], red(f));
    part(.45, .18, 0, [-.08, 0, -.1], [.16, .24, .15], red(f)); part(.45, .18, 0, [-.04, .08, -.18], [.08, .06, .09], red(leg)); part(.45, .18, 0, [-.025, .23, -.09], [.05, .07, .12], red([.82, .16, .14])); eyes(.45, .18, .07, .14, -.115);
  }
}
