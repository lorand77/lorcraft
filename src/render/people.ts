// The other players: simple figures made of boxes, in our own look. Every name gets its own colours.
import type { Mat4 } from './math.ts';

// Until players can choose their look, everybody has the same skin; hair and clothes come from the name.
export interface Person { x: number; y: number; z: number; yaw: number; pitch: number; stride: number; sneaking: boolean; light: number; name: string; /** On a bench, on the ground asleep. */ sitting?: boolean; lying?: boolean; /** Villagers: a straw hat, and where they look (compared with their body). */ hat?: boolean; look?: number; /** Just hit: red for a moment. */ hurt?: boolean;
  /** What is in the right hand; swing: a blow, from 0 to 1; draw: how far the arms are up with a bow or a crossbow, or a spear is raised; nock: how far its string is drawn, if there is an arrow on it; guard: how far a shield is up. worn: the armour on head, body, legs and feet ('' for none). */ held?: string; swing?: number; draw?: number; nock?: number; guard?: number; /** Running, 0 to 1: a spear is held level. */ run?: number; worn?: readonly string[]; /** A shield in the left hand, and how far that one is up. */ off?: string; offGuard?: number }
/** An arrow, flying or stuck. */
export interface Dart { x: number; y: number; z: number; yaw: number; pitch: number; light: number; /** Not an arrow but a spear, and of what. */ spear?: string }
/** An animal (src/sim/animals.ts). */
export interface Beast { kind: number; x: number; y: number; z: number; yaw: number; stride: number; light: number; hurt: boolean; seed: number; /** 1, or less for the young. */ size?: number; /** A sheep without its wool. */ bare?: boolean }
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
precision highp float; in vec3 vP, vL; uniform vec3 uColor, uSun; uniform float uLight, uHead; out vec4 o;
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), c = uColor;
  if (uHead > 0.5 && vL.z < -0.215) {                                         // the face: two eyes and a mouth
    float x = abs(vL.x), y = vL.y;
    if (y > 0.20 && y < 0.28 && x > 0.05 && x < 0.15) c = x < 0.10 ? vec3(0.13, 0.12, 0.16) : vec3(0.95);
    if (y > 0.08 && y < 0.115 && x < 0.07) c *= 0.6;
  }
  o = vec4(c * uLight * (0.80 + 0.10 * n.y + 0.22 * max(dot(n, uSun), 0.0)), 1.0);
}`;
type RGB = readonly [number, number, number];
const SKIN: RGB = [.84, .65, .5], HAIR: RGB[] = [[.2, .14, .1], [.42, .27, .15], [.72, .52, .26], [.12, .12, .14], [.55, .22, .12]];
const SHIRT: RGB[] = [[.78, .25, .22], [.2, .45, .75], [.3, .6, .32], [.88, .62, .2], [.5, .32, .68], [.2, .62, .62], [.85, .45, .6], [.55, .58, .62]], TROUSERS: RGB[] = [[.22, .26, .4], [.32, .27, .22], [.25, .25, .27], [.36, .4, .28]];
function looks(name: string): { skin: RGB; hair: RGB; shirt: RGB; legs: RGB } {
  let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h = (h ^ h >>> 13) >>> 0;
  return { skin: SKIN, hair: HAIR[(h >>> 3) % 5], shirt: SHIRT[(h >>> 6) % 8], legs: TROUSERS[(h >>> 10) % 4] };
}
const red = (c: RGB): RGB => [Math.min(1, c[0] * .6 + .5), c[1] * .45, c[2] * .45];
export const shirtOf = (name: string): string => `rgb(${looks(name).shirt.map(v => Math.round(v * 255 * 1.1)).join()})`;

const METAL: Record<string, RGB> = { leather: [.5, .32, .19], copper: [.8, .47, .3], iron: [.78, .79, .82], steel: [.45, .54, .69], nickel_steel: [.42, .7, .63], diamond: [.44, .86, .88] };
/** The colour of a piece of armour, from its name. */
const metalOf = (id: string | undefined): RGB | null => { const k = id && id.replace(/_(helmet|body_armour|leg_armour|boots)$/, ''); return k ? METAL[k] ?? null : null; };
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
  const l = looks(p.name), sit = p.sitting ? .42 : 0, down = p.sneaking ? .14 : 0;
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), p.light); gl.uniform2f(u('uTurn'), Math.cos(p.yaw), Math.sin(p.yaw));
  const turn = (q: number): void => gl.uniform2f(u('uTurn'), Math.cos(p.yaw + q), Math.sin(p.yaw + q));
  const part = (joint: number, side: number, bend: number, lo: RGB, size: RGB, color: RGB, head = 0): void => {
    gl.uniform3f(u('uAt'), p.x, p.y + joint - sit * .55, p.z); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), lo[0] + side, lo[1], lo[2]); gl.uniform3f(u('uSize'), ...size); gl.uniform3f(u('uColor'), ...(p.hurt ? red(color) : color)); gl.uniform1f(u('uHead'), head); box();
  };
  const s = p.stride, [right, left] = arms(p), [helm, plate, shins, boots] = [0, 1, 2, 3].map(i => metalOf(p.worn?.[i]));
  for (const q of [-1, 1]) {
    const arm = q > 0 ? right : left, leg = sit ? 1.45 : s * q * .8;
    part(.74 - down, q * .12, leg, [-.1, -.74 + down, -.1], [.2, .74 - down, .2], l.legs);
    part(1.34 - down, q * .31, arm, [-.075, -.26, -.09], [.15, .3, .18], l.shirt); part(1.34 - down, q * .31, arm, [-.065, -.62, -.08], [.13, .36, .16], l.skin);
    if (shins) { part(.74 - down, q * .12, leg, [-.118, -.44, -.118], [.236, .42, .236], shins); part(.74 - down, q * .12, leg, [-.125, -.47 + down, -.13], [.25, .08, .06], dim(shins, .72)); }
    if (boots) { part(.74 - down, q * .12, leg, [-.12, -.74 + down, -.17], [.24, .1, .29], dim(boots, .8)); part(.74 - down, q * .12, leg, [-.118, -.74 + down, -.118], [.236, .24, .236], boots); }
    if (plate) { part(1.34 - down, q * .31, arm, [-.105, -.13, -.125], [.21, .2, .25], plate); part(1.34 - down, q * .31, arm, [-.112, -.15, -.132], [.224, .05, .264], dim(plate, .72)); }
  }
  part(.74 - down, 0, 0, [-.23, 0, -.125], [.46, .64, .25], l.shirt);
  if (plate) {                                                                // a plate with a ridge in front, darker straps at the waist and the neck
    part(.74 - down, 0, 0, [-.255, .1, -.155], [.51, .53, .31], plate); part(.74 - down, 0, 0, [-.262, .08, -.162], [.524, .07, .324], dim(plate, .66)); part(.74 - down, 0, 0, [-.035, .16, -.185], [.07, .42, .05], dim(plate, 1.14)); part(.74 - down, 0, 0, [-.17, .59, -.162], [.34, .05, .324], dim(plate, .8));
  }
  if (p.look) turn(p.look);
  part(1.38 - down, 0, p.pitch * .8, [-.22, 0, -.22], [.44, .4, .44], l.skin, 1);
  part(1.38 - down, 0, p.pitch * .8, [-.235, .33, -.235], [.47, .11, .47], l.hair); part(1.38 - down, 0, p.pitch * .8, [-.235, .1, .06], [.47, .24, .175], l.hair);
  if (helm) {                                                                 // open in front, a rim, and a comb on top
    const t = p.pitch * .8, h = 1.38 - down; part(h, 0, t, [-.255, .3, -.255], [.51, .16, .51], helm); part(h, 0, t, [-.255, .02, -.06], [.51, .3, .315], helm); for (const q of [-1, 1]) part(h, q * .2375, t, [-.0175, .04, -.24], [.035, .3, .2], helm);
    part(h, 0, t, [-.265, .285, -.275], [.53, .05, .54], dim(helm, .7)); part(h, 0, t, [-.03, .44, -.2], [.06, .06, .42], dim(helm, .8));
  }
  if (p.hat) { part(1.38 - down, 0, p.pitch * .8, [-.36, .36, -.36], [.72, .05, .72], [.84, .7, .4]); part(1.38 - down, 0, p.pitch * .8, [-.2, .4, -.2], [.4, .14, .4], [.8, .66, .36]); }
}
/** Asleep: flat on the bed, seen from the side it is a low box with a head. */
function drawLying(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], p: Person, box: () => void): void {
  const l = looks(p.name), part = boxes(gl, u, mvp, sun, p.x, p.y, p.z, p.yaw + Math.PI, p.light, box);
  part(0, 0, 0, [-.23, .02, -.1], [.46, .22, .62], l.shirt); part(0, 0, 0, [-.22, .02, .5], [.44, .2, .75], l.legs); part(0, 0, 0, [-.2, .02, -.5], [.4, .36, .4], l.skin); part(0, 0, 0, [-.21, .02, -.55], [.42, .38, .12], l.hair);
}
type Part = (joint: number, front: number, bend: number, lo: RGB, size: RGB, color: RGB) => void;
/** Draws boxes of one creature. joint: how high they turn; front: how far before its middle. */
function boxes(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], x: number, y: number, z: number, yaw: number, light: number, box: () => void, k = 1): Part {
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), light); gl.uniform1f(u('uHead'), 0);
  return (joint, front, bend, lo, size, color) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    gl.uniform3f(u('uAt'), x + s * front * k, y + joint * k, z - c * front * k); gl.uniform2f(u('uTurn'), c, s); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), lo[0] * k, lo[1] * k, lo[2] * k); gl.uniform3f(u('uSize'), size[0] * k, size[1] * k, size[2] * k); gl.uniform3f(u('uColor'), ...color); box();
  };
}
const redder = red;
const POINTS: Record<string, RGB> = { ...METAL, wooden: [.62, .5, .32], stone: [.56, .56, .58], tipped: [.56, .94, .96] };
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
  } else {
    const f: RGB = [[.94, .93, .9], [.62, .36, .2], [.93, .8, .55]][a.seed % 3] as unknown as RGB, leg: RGB = [.9, .65, .2];
    for (const q of [-1, 1]) part(.26, 0, s * q * 1.3, [q * .07 - .025, -.26, -.02], [.05, .26, .05], red(leg));
    part(.24, 0, 0, [-.14, 0, -.2], [.28, .27, .4], red(f)); for (const q of [-1, 1]) part(.3, 0, 0, [q * .155 - .02, 0, -.13], [.04, .18, .28], red([f[0] * .9, f[1] * .9, f[2] * .9])); part(.4, -.2, 0, [-.08, 0, -.02], [.16, .2, .12], red(f));
    part(.45, .18, 0, [-.08, 0, -.1], [.16, .24, .15], red(f)); part(.45, .18, 0, [-.04, .08, -.18], [.08, .06, .09], red(leg)); part(.45, .18, 0, [-.025, .23, -.09], [.05, .07, .12], red([.82, .16, .14])); eyes(.45, .18, .07, .14, -.115);
  }
}
