// The other players: simple figures made of boxes, in our own look. Every name gets its own colours.
import type { Mat4 } from './math.ts';

// Until players can choose their look, everybody has the same skin; hair and clothes come from the name.
export interface Person { x: number; y: number; z: number; yaw: number; pitch: number; stride: number; sneaking: boolean; light: number; name: string; /** On a bench, on the ground asleep. */ sitting?: boolean; lying?: boolean; /** Villagers: a straw hat, and where they look (compared with their body). */ hat?: boolean; look?: number }
/** A cow, sheep or chicken (src/sim/animals.ts). */
export interface Beast { kind: number; x: number; y: number; z: number; yaw: number; stride: number; light: number; hurt: boolean; seed: number }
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
export const shirtOf = (name: string): string => `rgb(${looks(name).shirt.map(v => Math.round(v * 255 * 1.1)).join()})`;

/** One person, relative to the eye. `box` draws the unit box. */
export function drawPerson(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], p: Person, box: () => void): void {
  if (p.lying) { drawLying(gl, u, mvp, sun, p, box); return; }
  const l = looks(p.name), sit = p.sitting ? .42 : 0, down = p.sneaking ? .14 : 0;
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), p.light); gl.uniform2f(u('uTurn'), Math.cos(p.yaw), Math.sin(p.yaw));
  const turn = (q: number): void => gl.uniform2f(u('uTurn'), Math.cos(p.yaw + q), Math.sin(p.yaw + q));
  const part = (joint: number, side: number, bend: number, lo: RGB, size: RGB, color: RGB, head = 0): void => {
    gl.uniform3f(u('uAt'), p.x, p.y + joint - sit * .55, p.z); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), lo[0] + side, lo[1], lo[2]); gl.uniform3f(u('uSize'), ...size); gl.uniform3f(u('uColor'), ...color); gl.uniform1f(u('uHead'), head); box();
  };
  const s = p.stride;
  for (const q of [-1, 1]) {
    part(.74 - down, q * .12, sit ? 1.45 : s * q * .8, [-.1, -.74 + down, -.1], [.2, .74 - down, .2], l.legs);
    part(1.34 - down, q * .31, -s * q * .8, [-.075, -.26, -.09], [.15, .3, .18], l.shirt); part(1.34 - down, q * .31, -s * q * .8, [-.065, -.62, -.08], [.13, .36, .16], l.skin);
  }
  part(.74 - down, 0, 0, [-.23, 0, -.125], [.46, .64, .25], l.shirt);
  if (p.look) turn(p.look);
  part(1.38 - down, 0, p.pitch * .8, [-.22, 0, -.22], [.44, .4, .44], l.skin, 1);
  part(1.38 - down, 0, p.pitch * .8, [-.235, .33, -.235], [.47, .11, .47], l.hair); part(1.38 - down, 0, p.pitch * .8, [-.235, .1, .06], [.47, .24, .175], l.hair);
  if (p.hat) { part(1.38 - down, 0, p.pitch * .8, [-.36, .36, -.36], [.72, .05, .72], [.84, .7, .4]); part(1.38 - down, 0, p.pitch * .8, [-.2, .4, -.2], [.4, .14, .4], [.8, .66, .36]); }
}
/** Asleep: flat on the bed, seen from the side it is a low box with a head. */
function drawLying(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], p: Person, box: () => void): void {
  const l = looks(p.name), part = boxes(gl, u, mvp, sun, p.x, p.y, p.z, p.yaw + Math.PI, p.light, box);
  part(0, 0, 0, [-.23, .02, -.1], [.46, .22, .62], l.shirt); part(0, 0, 0, [-.22, .02, .5], [.44, .2, .75], l.legs); part(0, 0, 0, [-.2, .02, -.5], [.4, .36, .4], l.skin); part(0, 0, 0, [-.21, .02, -.55], [.42, .38, .12], l.hair);
}
type Part = (joint: number, front: number, bend: number, lo: RGB, size: RGB, color: RGB) => void;
/** Draws boxes of one creature. joint: how high they turn; front: how far before its middle. */
function boxes(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], x: number, y: number, z: number, yaw: number, light: number, box: () => void): Part {
  gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform3fv(u('uSun'), sun); gl.uniform1f(u('uLight'), light); gl.uniform1f(u('uHead'), 0);
  return (joint, front, bend, lo, size, color) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    gl.uniform3f(u('uAt'), x + s * front, y + joint, z - c * front); gl.uniform2f(u('uTurn'), c, s); gl.uniform2f(u('uBend'), Math.cos(bend), Math.sin(bend));
    gl.uniform3f(u('uLo'), ...lo); gl.uniform3f(u('uSize'), ...size); gl.uniform3f(u('uColor'), ...color); box();
  };
}
const COWS: [RGB, RGB][] = [[[.45, .29, .18], [.9, .87, .8]], [[.2, .18, .18], [.92, .92, .9]], [[.68, .45, .27], [.93, .88, .78]]];
export function drawAnimal(gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, mvp: Mat4, sun: readonly number[], a: Beast, box: () => void): void {
  const part = boxes(gl, u, mvp, sun, a.x, a.y, a.z, a.yaw, a.light, box), red = (c: RGB): RGB => a.hurt ? [Math.min(1, c[0] * .6 + .5), c[1] * .45, c[2] * .45] : c, s = a.stride * .7, dark: RGB = [.13, .11, .12];
  const legs = (h: number, w: number, side: number, front: number, c: RGB): void => { for (const q of [-1, 1]) for (const f of [-1, 1]) part(h, f * front, s * q * f, [q * side - w / 2, -h, -w / 2], [w, h, w], red(c)); };
  const eyes = (joint: number, front: number, wide: number, y: number, z: number): void => { for (const q of [-1, 1]) part(joint, front, 0, [q * wide - .035, y, z], [.07, .07, .05], dark); };
  if (a.kind === 0) {
    const [c, w] = COWS[a.seed % 3];
    legs(.62, .2, .2, .42, c); part(.62, 0, 0, [-.32, 0, -.62], [.64, .56, 1.24], red(c)); part(.62, 0, 0, [-.335, .12, -.25], [.67, .46, .42], red(w)); part(.62, 0, 0, [-.18, -.08, .2], [.36, .1, .3], red([.88, .62, .58]));
    part(1.05, .62, 0, [-.2, -.1, -.34], [.4, .4, .36], red(c)); part(1.05, .62, 0, [-.15, -.09, -.42], [.3, .2, .1], red([.86, .68, .6])); for (const q of [-1, 1]) part(1.05, .62, 0, [q * .23 - .04, .24, -.14], [.08, .16, .08], red([.86, .82, .7]));
    eyes(1.05, .62, .15, .14, -.355); part(1.12, -.62, 0, [-.03, -.5, 0], [.06, .55, .05], red(c));
  } else if (a.kind === 1) {
    const wool: RGB = a.seed % 9 === 0 ? [.36, .33, .31] : [.9, .88, .83], skin: RGB = [.3, .26, .24];
    legs(.5, .15, .17, .32, skin); part(.42, 0, 0, [-.33, 0, -.5], [.66, .6, 1], red(wool));
    part(.9, .5, 0, [-.15, -.12, -.32], [.3, .32, .34], red(skin)); part(.9, .5, 0, [-.18, .12, -.24], [.36, .16, .32], red(wool)); for (const q of [-1, 1]) part(.9, .5, 0, [q * .2 - .05, .02, -.12], [.1, .06, .08], red(skin)); eyes(.9, .5, .1, .04, -.335);
  } else {
    const f: RGB = [[.94, .93, .9], [.62, .36, .2], [.93, .8, .55]][a.seed % 3] as unknown as RGB, leg: RGB = [.9, .65, .2];
    for (const q of [-1, 1]) part(.26, 0, s * q * 1.3, [q * .07 - .025, -.26, -.02], [.05, .26, .05], red(leg));
    part(.24, 0, 0, [-.14, 0, -.2], [.28, .27, .4], red(f)); for (const q of [-1, 1]) part(.3, 0, 0, [q * .155 - .02, 0, -.13], [.04, .18, .28], red([f[0] * .9, f[1] * .9, f[2] * .9])); part(.4, -.2, 0, [-.08, 0, -.02], [.16, .2, .12], red(f));
    part(.45, .18, 0, [-.08, 0, -.1], [.16, .24, .15], red(f)); part(.45, .18, 0, [-.04, .08, -.18], [.08, .06, .09], red(leg)); part(.45, .18, 0, [-.025, .23, -.09], [.05, .07, .12], red([.82, .16, .14])); eyes(.45, .18, .07, .14, -.115);
  }
}
