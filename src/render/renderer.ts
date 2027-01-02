// Draws the world with WebGL2: sky, solid faces, lines and boxes, then see-through faces.
// Daylight and lamp light come with every corner (mesher); the sun's sharp shadows from a picture taken from the sun.
import type { World } from '../world/world.ts';
import { boxVisible, eyeOf, frustum, inHand, multiply, perspective, placed, viewRotation, type Mat4 } from './math.ts';
import type { Pool } from '../stream.ts';
import { copyPadded, meshSection, PADDED, type SectionMesh } from './mesher.ts';
import { crackPixels, MOST, type Chips } from './chips.ts';
import { HANDS, WIDE, type HandLights } from './handLight.ts';
import { board, READS, WORDS_FS, WORDS_VS, WordPictures, type Words } from './words.ts';
import { drawAnimal, drawArrow, drawCart, drawPerson, drawRope, handOf, PEOPLE_FS, PEOPLE_VS, type Barrow, type Beast, type Dart, type Line, type Person } from './people.ts';
import { skyAt } from './sky.ts';
import { bowDrawn, bowLoaded, flatPicture, itemFaces } from './itemMesh.ts';
import { itemOf } from '../sim/items.ts';
import { LAYERS, layerOf, pileOf, shinyLayers, texturePixels, THING_LAYERS, TS } from './textures.ts';

const BLOCK_VS = `#version 300 es
layout(location = 0) in highp uvec2 aV;
uniform mat4 uMVP; uniform vec3 uOffset;
out highp vec3 vTex; out vec4 vLight; out vec3 vPos; out highp vec3 vSh;        // vLight: daylight, lamp light, corner, facing the sun
flat out vec3 vN; uniform highp mat4 uShadow; uniform highp vec3 uShadowAt;
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
uniform vec3 uSun;
void main() {
  vec3 p = vec3(float(aV.x & 511u), float((aV.x >> 9) & 511u), float((aV.x >> 18) & 511u)) / 16.0 + uOffset;
  vec3 n = N[int((aV.x >> 27) & 7u)];
  float corner = float(aV.x >> 30) / 3.0;
  vTex = vec3(float((aV.y >> 10) & 31u) / 16.0, float((aV.y >> 15) & 31u) / 16.0, float(aV.y & 1023u));
  vLight = vec4(float((aV.y >> 21) & 31u) / 30.0, float((aV.y >> 26) & 31u) / 30.0, 0.5 + 0.5 * corner, max(dot(n, uSun), 0.0));
  if (((aV.y >> 20) & 1u) == 1u) vLight = vec4(-1.0, float((aV.y >> 21) & 127u), -1.0, -1.0);                                  // glows by itself
  vN = n; vSh = (uShadow * vec4(p + uShadowAt + n * 0.07, 1.0)).xyz * 0.5 + 0.5;
  vPos = p; gl_Position = uMVP * vec4(p, 1.0);
}`;
const BLOCK_FS = `#version 300 es
#define HANDS ${HANDS}
#define WIDE ${WIDE}
precision highp float; precision mediump sampler2DArray;
in highp vec3 vTex; in vec4 vLight; in vec3 vPos; in highp vec3 vSh; flat in vec3 vN;
uniform highp sampler2D uSunMap; uniform float uShadowOn;
uniform sampler2DArray uTex; uniform vec3 uFog; uniform float uFogEnd; uniform float uAlpha; uniform vec4 uTint; uniform vec3 uDay, uSunColor, uLeast; uniform float uDeep, uRun, uWater, uFire, uFlicker;
uniform vec3 uSun, uEye; uniform highp uvec4 uShiny[2]; uniform float uShine;                       // which pictures are polished metal (a bit each), and from where one looks
out vec4 o;
float curve(float x) { float c = x / (4.0 - 3.0 * x); return mix(c, 1.0 - pow(1.0 - c, 4.0), 0.55); }        // how bright a light level looks
// The distance from the sun is kept in the colours of a plain picture. Not in a depth texture: only reading one makes the
// VM's graphics driver crash (tried piece by piece on 2026-12-24).
float sunFar(ivec2 i) { return dot(texelFetch(uSunMap, i, 0).rgb, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)); }
float sunny() {
  if (uShadowOn < 0.5) return 1.0;
  vec2 far = abs(vSh.xy - 0.5);
  float edge = smoothstep(0.42, 0.49, max(far.x, far.y));
  if (edge >= 1.0) return 1.0;
  vec2 at = vSh.xy * 2048.0 - 0.5, f = fract(at); ivec2 i = ivec2(floor(at));
  vec4 s = step(vec4(vSh.z - 0.00025 - 0.0003 * (1.0 - vLight.w)), vec4(sunFar(i), sunFar(i + ivec2(1, 0)), sunFar(i + ivec2(0, 1)), sunFar(i + ivec2(1, 1))));
  return mix(mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y), 1.0, edge);
}
// Light from torches in people's hands (handLight.ts): the nearer the brighter, less what the map says the walls take away.
uniform highp sampler3D uHandMap; uniform highp vec4 uHand[HANDS]; uniform highp vec3 uHandAt[HANDS]; uniform int uHands, uHandSlot[HANDS];
float inHands() {
  float l = 0.0;
  for (int i = 0; i < HANDS; i++) {
    if (i >= uHands) break;
    float r = uHand[i].w - distance(vPos, uHand[i].xyz); if (r <= l) continue;
    ivec3 c = ivec3(floor(vPos + vN * 0.05 + uHandAt[i]));
    l = max(l, r - 255.0 * texelFetch(uHandMap, ivec3(c.xy, c.z + uHandSlot[i] * WIDE), 0).r);
  }
  return l / 15.0;
}
// Polished metal mirrors a simple sky, the ground, the sun and lamps. Every block is a little rounded, and the shine comes in whole pixels.
// Sky and ground run softly into each other and the sun's spot is wide: with sharp edges, one pixel after another jumped while you walked.
// The slopes (how much changes from one point of the screen to the next) come from outside: they may not be asked for inside an if.
vec3 polished(vec3 own, float shine, vec3 light, vec3 lamp, float sun, vec2 a, vec2 b, vec3 X, vec3 Y, bool close) {
  float det = a.x * b.y - a.y * b.x; if (abs(det) < 1e-12) return own * light;
  vec3 U = (X * b.y - Y * a.y) / det, W = (Y * a.x - X * b.x) / det;                              // along the picture, one block long
  vec2 at = fract(vTex.xy - 0.0001), q = (floor(at * 16.0) + 0.5) / 16.0, d = close ? q - at : vec2(0.0);
  vec3 eye = normalize(vPos - uEye + U * d.x + W * d.y), n = normalize(vN + (U * (q.x - 0.5) + W * (q.y - 0.5)) * 0.32), r = reflect(eye, n);
  vec3 sky = mix(mix(vec3(0.5, 0.52, 0.42), vec3(0.2, 0.2, 0.16), clamp(-r.y * 1.3, 0.0, 1.0)), mix(vec3(0.9, 0.93, 0.98), vec3(0.52, 0.62, 0.82), clamp(r.y, 0.0, 1.0)), smoothstep(-0.4, 0.4, r.y));
  vec3 bright = mix(own, vec3(1.0), 0.1); float face = pow(max(dot(n, -eye), 0.0), 9.0);
  float dark = dot(uDay, vec3(0.333)), grey = clamp(dark * 1.25, 0.35, 1.0);                          // little to mirror at night
  vec3 c = own * light * mix(0.95, 0.55, grey) + bright * sky * mix(vec3(dark), uDay, 0.5) * curve(max(vLight.x, 0.0)) * 0.5 * grey * vLight.z + bright * lamp * (0.12 + 0.75 * face);
  return mix(own * light, c, shine) + mix(own, vec3(1.0), 0.6) * uSunColor * pow(max(dot(r, uSun), 0.0), 9.0) * sun * 0.5 * shine;
}
// Flames: pixels that rise and lick, hotter and lighter below. seed: every flame its own. In steps of a fourteenth of a second, so that they look drawn.
float dice2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.17); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice2(i), dice2(i + vec2(1, 0)), f.x), mix(dice2(i + vec2(0, 1)), dice2(i + vec2(1, 1)), f.x), f.y); }
vec4 flame(vec2 uv, float seed) {
  vec2 q = floor(uv * 16.0); float h = 15.0 - q.y, t = floor(uFlicker * 1.6) / 1.6, x = q.x + seed * 7.0;
  float n = soft2(vec2(x / 3.6, h / 5.5 - t * 0.17 + seed)) * 0.68 + soft2(vec2(x / 1.7 + 9.0, h / 2.6 - t * 0.36)) * 0.32;
  float side = abs(q.x - 7.5) / 8.0, k = n * 1.25 + 0.2 - h / 15.0 * 1.12 - side * side * side * 0.45; if (k < 0.0) return vec4(0.0);
  return vec4(k < 0.11 ? vec3(0.76, 0.2, 0.07) : k < 0.27 ? vec3(0.94, 0.42, 0.1) : k < 0.47 ? vec3(0.99, 0.66, 0.2) : k < 0.72 ? vec3(1.0, 0.84, 0.42) : vec3(1.0, 0.95, 0.74), 1.0);
}
void main() {
  // Sharp square pixels near you, smooth far away. Done here and not with NEAREST: together with anisotropic
  // filtering, Direct3D (Chrome and Edge on Windows) ignores NEAREST and blurs every block.
  vec2 px = vTex.xy * 16.0, seam = floor(px + 0.5), w = clamp(fwidth(px), 0.0001, 1.0);
  vec2 uv = (seam + clamp((px - seam) / w, -0.5, 0.5)) / 16.0;
  if (uRun > 0.0 && abs(vN.y) < 0.5 && abs(vTex.z - uWater) < 0.5) uv.y = fract(uv.y - floor(uRun * 16.0) / 16.0);           // the sides of water run down
  vec4 t = textureGrad(uTex, vec3(uv, vTex.z), dFdx(vTex.xy), dFdy(vTex.xy));
  if (abs(vTex.z - uFire) < 0.5) t = flame(clamp(vTex.xy, 0.001, 0.999), vLight.y);
  if (t.a < 0.5) discard;
  float shade = 0.50 + 0.10 * (vN.y * 0.5 + 0.5) + (abs(vN.x) > 0.5 ? 0.05 : 0.0);
  float sun = vLight.w > 0.0 && vLight.x > 0.3 ? sunny() * smoothstep(0.3, 0.8, vLight.x) : 0.0, direct = 0.45 * vLight.w * sun;
  vec3 day = curve(vLight.x) * shade * uDay + direct * uSunColor;
  vec3 lamp = curve(uHands > 0 ? max(vLight.y, inHands()) : vLight.y) * vec3(1.0, 0.84, 0.62) * (0.7 + 0.3 * shade);
  vec3 light = vLight.x < 0.0 ? vec3(1.08) : max(max(day, lamp), uLeast) * vLight.z;
  vec3 c = t.rgb * light, X = dFdx(vPos), Y = dFdy(vPos); vec2 a = dFdx(vTex.xy), b = dFdy(vTex.xy); int layer = int(vTex.z + 0.5);
  if (uShine > 0.5 && t.a < 0.98 && ((uShiny[layer >> 7][(layer >> 5) & 3] >> uint(layer & 31)) & 1u) == 1u)
    c = polished(t.rgb, min((1.0 - t.a) * 2.2, 1.0), light, lamp, sun, a, b, X, Y, max(w.x, w.y) < 0.9);
  c = mix(c, uTint.rgb, uTint.a);
  float f = smoothstep(uFogEnd * 0.55, uFogEnd, length(vPos.xz));
  float thick = uRun > 0.0 && abs(vTex.z - uWater) < 0.5 ? max(smoothstep(18.0, 70.0, length(vPos)), vPos.y < 0.0 ? smoothstep(uFogEnd * 0.3, uFogEnd * 0.7, length(vPos.xz) * (1.0 - 11.0 / min(vPos.y, -0.3))) : 0.0) : 0.0;      // from far away nobody looks down into the sea, nor where the line of sight meets its floor (say 11 deep) only beyond the haze: the sky would show through
  vec3 haze = vPos.y < uDeep ? uFog * vec3(0.12, 0.25, 0.48) : uFog;                                            // the floor of the sea ends in dark blue, or it would shine through the water like the sky
  o = vec4(mix(c * (1.0 - 0.25 * thick), haze, f), mix(uRun > 0.0 ? uAlpha * t.a : uAlpha, 1.0, thick));                                // coloured glass is clearer than its frame
}`;
const SKY_VS = `#version 300 es
out vec2 vP; void main() { vP = vec2(float((gl_VertexID & 1) * 4 - 1), float((gl_VertexID >> 1) * 4 - 1)); gl_Position = vec4(vP, 0.0, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 vP; uniform vec3 uRight, uUp, uFwd, uHor, uZen, uSun, uGlow; uniform float uNight; out vec4 o;
float dice(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(uFwd + uRight * vP.x + uUp * vP.y);
  vec3 c = d.y > 0.0 ? mix(uHor, uZen, pow(d.y, 0.55)) : uHor;
  float s = max(dot(d, uSun), 0.0);
  c = mix(c, uGlow, pow(s, 5.0) * 0.55 * (1.0 - smoothstep(0.0, 0.55, d.y)) * step(0.001, dot(uGlow, uGlow)));        // the sky around a low sun
  c += vec3(1.0, 0.93, 0.78) * (smoothstep(0.9993, 0.9996, s) * 0.9 + pow(s, 14.0) * 0.12) * (1.0 - uNight);
  if (uNight > 0.0 && d.y > 0.0) {                                              // stars and a moon
    vec3 g = floor(d * 90.0); float q = dice(g), r = length(fract(d * 90.0) - 0.5);
    c += vec3(0.9, 0.93, 1.0) * step(0.9935, q) * smoothstep(0.42, 0.1, r) * uNight * smoothstep(0.02, 0.3, d.y) * (0.4 + 0.6 * fract(q * 977.0));
    float m = dot(d, normalize(vec3(-uSun.x, -uSun.y, uSun.z))); c = mix(c, vec3(0.86, 0.89, 0.95), smoothstep(0.9988, 0.9991, m) * uNight); c += vec3(0.25, 0.3, 0.42) * pow(max(m, 0.0), 60.0) * 0.5 * uNight;
  }
  o = vec4(c, 1.0);
}`;
// The view from the sun: only how far away everything is.
const SUN_VS = `#version 300 es
layout(location = 0) in highp uvec2 aV; uniform mat4 uMVP; uniform vec3 uOffset; out highp vec3 vTex;
void main() {
  vec3 p = vec3(float(aV.x & 511u), float((aV.x >> 9) & 511u), float((aV.x >> 18) & 511u)) / 16.0 + uOffset;
  vTex = vec3(float((aV.y >> 10) & 31u) / 16.0, float((aV.y >> 15) & 31u) / 16.0, float(aV.y & 1023u));
  gl_Position = uMVP * vec4(p, 1.0);
}`;
const SUN_FS = `#version 300 es
precision highp float; precision mediump sampler2DArray; in highp vec3 vTex; uniform sampler2DArray uTex; out vec4 o;
void main() {
  if (textureLod(uTex, vTex, 0.0).a < 0.5) discard;
  vec3 e = fract(gl_FragCoord.z * vec3(1.0, 255.0, 65025.0)); o = vec4(e - vec3(e.yz / 255.0, 0.0), 1.0);
}`;
const SUN_SIZE = 2048, SUN_REACH = 88;           // the shadow picture: pixels, and blocks from the middle to its edge
const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aP; uniform mat4 uMVP; uniform vec3 uLo, uHi;
void main() { gl_Position = uMVP * vec4(mix(uLo, uHi, aP), 1.0); gl_Position.z -= 0.0004 * gl_Position.w; }`;
const LINE_FS = `#version 300 es
precision mediump float; uniform vec4 uColor; out vec4 o; void main() { o = uColor; }`;

// Cracks: whole points of a 16 x 16 picture on every side, dark, with a lighter edge on one side as if the light fell into them.
const CRACK_VS = `#version 300 es
layout(location = 0) in vec4 aP; uniform mat4 uMVP; uniform vec3 uAt, uLo, uHi; out highp vec2 vAt; flat out int vSide;
void main() {
  vec3 q = mix(uLo, uHi, aP.xyz); int s = int(aP.w + 0.5); vSide = s; vAt = s < 2 ? q.zy : s < 4 ? q.xz : q.xy;
  gl_Position = uMVP * vec4(uAt + q, 1.0); gl_Position.z -= 0.0003 * gl_Position.w;
}`;
const CRACK_FS = `#version 300 es
precision highp float; precision highp int; uniform mediump sampler2D uCrack; uniform float uDone, uLight; in highp vec2 vAt; flat in int vSide; out vec4 o;
float when(ivec2 p) { return p.x < 0 || p.y < 0 || p.x > 15 || p.y > 15 ? 1.0 : texelFetch(uCrack, ivec2(p.x + vSide * 16, p.y), 0).r; }
void main() {
  ivec2 p = clamp(ivec2(floor(vAt * 16.0)), ivec2(0), ivec2(15)); float own = when(p);
  if (own < uDone) o = vec4(0.0, 0.0, 0.0, 0.5 + 0.28 * smoothstep(0.0, 0.3, uDone - own));
  else if (when(p + ivec2(0, 1)) < uDone) o = vec4(vec3(uLight), 0.2);
  else discard;
}`;
const CHIP_VS = `#version 300 es
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aAt; layout(location = 2) in vec4 aColor; uniform mat4 uMVP; out vec3 vN; flat out vec3 vColor;
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0), vec3(0,0,1), vec3(0,0,-1));
vec3 turned(vec3 v, float a) { float c = cos(a), s = sin(a), d = cos(a * 0.7), e = sin(a * 0.7); v = vec3(v.x, v.y * d - v.z * e, v.y * e + v.z * d); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
void main() { vN = turned(N[int(aP.w + 0.5)], aColor.w); vColor = aColor.rgb; gl_Position = uMVP * vec4(aAt.xyz + turned(aP.xyz - 0.5, aColor.w) * aAt.w, 1.0); }`;
const CHIP_FS = `#version 300 es
precision mediump float; in vec3 vN; flat in vec3 vColor; uniform vec3 uSun; out vec4 o;
void main() { o = vec4(vColor * (0.78 + 0.12 * vN.y + 0.22 * max(dot(vN, uSun), 0.0)), 1.0); }`;

interface GpuMesh { vao: WebGLVertexArrayObject; buf: WebGLBuffer; quads: number }
interface GpuSection { x: number; y: number; z: number; solid: GpuMesh | null; blend: GpuMesh | null; dark: boolean }
export interface Camera { x: number; y: number; z: number; yaw: number; pitch: number; fov: number }
export interface WireBox { lo: readonly number[]; hi: readonly number[]; color: readonly [number, number, number, number]; fill?: number; onTop?: boolean }

/** The faces of one world (or of a design held in the hand) on the graphics card. */
export class WorldView {
  readonly sections = new Map<number, GpuSection>();
  /** Goes up with every change, so the shadows know when to be redrawn. */
  version = 0;
  private readonly stamps = new Map<number, number>(); private stamp = 0;
  readonly world: World;
  readonly r: Renderer;
  constructor(r: Renderer, world: World) { this.r = r; this.world = world; }
  /** Rebuild sections whose blocks changed, nearest first, for at most `ms` milliseconds. Returns how many are left. */
  update(ms: number, x = 0, y = 0, z = 0): number {
    const d = this.world.dirty;
    if (!d.size) return 0;
    const list = [...d].map(([k, p]) => ({ k, p, far: Math.hypot(p[0] * 16 + 8 - x, p[1] * 16 + 8 - y, p[2] * 16 + 8 - z) })).sort((a, b) => a.far - b.far);
    const end = performance.now() + ms;
    let done = 0;
    for (const { k, p } of list) {
      if (done >= 8 && performance.now() > end) break;                 // always the block just changed and its neighbours
      d.delete(k); this.world.urgent.delete(k); done++;
      this.put(k, ++this.stamp, p, meshSection(this.world, ...p));
    }
    return d.size;
  }
  /** New faces of a section, unless newer ones came first. */
  put(k: number, stamp: number, p: readonly [number, number, number], m: SectionMesh): void {
    if (stamp < (this.stamps.get(k) ?? 0) || !this.world.section(...p)) return;
    this.stamps.set(k, stamp); this.version++;
    const old = this.sections.get(k);
    const s: GpuSection = { x: p[0] * 16, y: p[1] * 16, z: p[2] * 16, solid: this.r.upload(m.solid, old?.solid), blend: this.r.upload(m.blend, old?.blend), dark: m.dark };
    if (s.solid || s.blend) this.sections.set(k, s); else this.sections.delete(k);
  }
  /** The endless world: what a player just changed is redrawn here and now, everything else by the workers. */
  order(pool: Pool, x: number, y: number, z: number, far: number): void {
    const w = this.world, end = performance.now() + 8;
    let n = 0;
    for (const k of w.urgent) {
      const p = w.dirty.get(k);
      if (p) { if (n++ >= 8 && performance.now() > end) break; w.dirty.delete(k); this.put(k, ++this.stamp, p, meshSection(w, ...p)); }
      w.urgent.delete(k);
    }
    if (!w.dirty.size || !pool.free) return;
    const list: { k: number; p: readonly [number, number, number]; far: number }[] = [];
    for (const [k, p] of w.dirty) {
      const a = p[0] * 16 + 8 - x, b = p[2] * 16 + 8 - z, d = a * a + b * b;
      if (d > (far + 16) * (far + 16)) continue;
      const v = p[1] * 16 + 8 - y; list.push({ k, p, far: d + v * v * 2 });
    }
    list.sort((a, b) => a.far - b.far);
    for (const { k, p } of list) {
      if (!pool.free) break;
      if (![-1, 0, 1].every(a => [-1, 0, 1].every(b => w.ready((p[0] + a) * 16, (p[2] + b) * 16)))) continue;        // not all neighbours are here
      w.dirty.delete(k);
      const pad = new Uint16Array(PADDED), light = new Uint8Array(PADDED);
      copyPadded(w, ...p, pad, light);
      pool.give({ kind: 'mesh', key: k, stamp: ++this.stamp, at: [...p], pad, light }, [pad.buffer, light.buffer]);
    }
  }
  /** Forget a column that is far away. */
  drop(cx: number, cz: number): void {
    for (const [k, s] of this.sections) if (s.x === cx * 16 && s.z === cz * 16) { this.r.free(s.solid); this.r.free(s.blend); this.sections.delete(k); this.stamps.delete(k); }
  }
  dispose(): void { for (const s of this.sections.values()) { this.r.free(s.solid); this.r.free(s.blend); } this.sections.clear(); }
}

/** A thing lying on the ground, or in somebody's hand. */
export interface Lying { item: string; x: number; y: number; z: number; yaw: number; size: number; light: number }
/** Everything in the picture besides blocks. */
export interface Extras { /** Signs with words that are near. */ words: readonly Words[]; beasts: readonly Beast[]; ropes: readonly Line[]; /** Minecarts. */ carts: readonly Barrow[]; arrows: readonly Dart[]; things: readonly Lying[]; /** The block one is digging at, its boxes in sixteenths, and how much is done, 0 to 1. */ crack: { at: readonly number[]; boxes: readonly (readonly number[])[]; done: number; light: number } | null; hand: { item: string; swing: number; /** A bow: how far it is up to aim, how far its string is drawn (0: no arrow on it), and the kick of a shot, 0 to 1. A crossbow or a spear: how far it is being loaded or raised. */ aim?: number; nock?: number; kick?: number; /** A spear: how far it is lowered for a running stab. */ run?: number; /** A shield: how far it is up. */ guard?: number; light: number; /** The shield in the second hand, and how far that one is up. */ off?: string; offGuard?: number } | null }

export class Renderer {
  /** Seconds since sunrise, or null: always a bright morning (while designing). */
  clock: number | null = null;
  /** How bright daylight is now, 0 to 1. */
  dim = 1;
  readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;
  private readonly shiny = shinyLayers();
  private readonly block; private readonly sky; private readonly line; private readonly people; private readonly crackDraw; private readonly chip; private readonly words; private readonly texts;
  private readonly index: WebGLBuffer; private indexQuads = 0;
  private readonly cube: WebGLVertexArrayObject; private readonly empty: WebGLVertexArrayObject;
  faces = 0;
  fogEnd = 110;
  shadows = true;
  /** Is your head under water? Then your eyes see more in the dark, but not far: everything ends in blue haze. */
  under = false; /** The height of the sea, in a world that has one. */ sea = -1e9;
  /** Picture points per screen point, at most. Fewer = faster. */
  sharp = 2;
  private readonly sunCast; private readonly sunMap: WebGLTexture; private readonly sunFrame: WebGLFramebuffer; private sunDrawn = ''; private sunWhen = 0; private sunAt = [0, 0, 0]; private sunMatrix: Mat4 = new Float32Array(16);
  private readonly piles: [blocks: WebGLTexture, things: WebGLTexture];
  /** Pieces of broken blocks in the air. */
  hands: HandLights | null = null; private readonly handMap: WebGLTexture; private shining = 0;
  chips: Chips | null = null;
  private readonly sided: WebGLVertexArrayObject; private readonly pieces: WebGLVertexArrayObject; private readonly pieceBuffer: WebGLBuffer; private readonly pieceData = new Float32Array(MOST * 8); private readonly crackPicture: WebGLTexture; private readonly items = new Map<string, GpuMesh | null>(); private light = skyAt(null);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser has no WebGL2 graphics (or hardware graphics are switched off).');
    this.gl = gl;
    this.block = this.program(BLOCK_VS, BLOCK_FS); this.sky = this.program(SKY_VS, SKY_FS); this.line = this.program(LINE_VS, LINE_FS); this.sunCast = this.program(SUN_VS, SUN_FS); this.people = this.program(PEOPLE_VS, PEOPLE_FS); this.crackDraw = this.program(CRACK_VS, CRACK_FS); this.chip = this.program(CHIP_VS, CHIP_FS); this.words = this.program(WORDS_VS, WORDS_FS); this.texts = new WordPictures(gl);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), pile = (k: 0 | 1): WebGLTexture => {
      const tex = gl.createTexture(), set = (q: number, v: number): void => gl.texParameteri(gl.TEXTURE_2D_ARRAY, q, v);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TS, TS, k ? THING_LAYERS : LAYERS, 0, gl.RGBA, gl.UNSIGNED_BYTE, texturePixels(k));
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);                          // far away: averaged colours instead of flicker
      set(gl.TEXTURE_MAG_FILTER, gl.LINEAR); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return tex;
    };
    const things = pile(1); this.piles = [pile(0), things];              // the pictures of blocks stay in place, those of things only come for a moment (drawItem)
    this.sunMap = gl.createTexture(); this.sunFrame = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sunMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SUN_SIZE, SUN_SIZE);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sunFrame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sunMap, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer()); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, SUN_SIZE, SUN_SIZE);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING) as WebGLRenderbuffer); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
    this.index = gl.createBuffer(); this.empty = gl.createVertexArray(); this.cube = gl.createVertexArray();
    gl.bindVertexArray(this.cube);                                    // a unit box: 24 line ends, then 36 corners of triangles
    const c = (i: number): number[] => [i & 1, i >> 1 & 1, i >> 2 & 1];
    const lines = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
    const quads = [[1, 5, 7, 3], [0, 2, 6, 4], [2, 3, 7, 6], [0, 4, 5, 1], [4, 6, 7, 5], [0, 1, 3, 2]].flatMap(q => [q[0], q[1], q[2], q[0], q[2], q[3]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...lines, ...quads].flatMap(c)), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    // The cracks: a box whose corners know their side, and one small picture for all sides. The flying pieces: the same box, many times.
    const sided = [[1, 5, 7, 3], [0, 2, 6, 4], [2, 3, 7, 6], [0, 4, 5, 1], [4, 6, 7, 5], [0, 1, 3, 2]].flatMap((q, f) => [q[0], q[2], q[1], q[0], q[3], q[2]].flatMap(i => [...c(i), f])), box = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, box); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sided), gl.STATIC_DRAW);
    const corners = (vao: WebGLVertexArrayObject): void => { gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, box); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); };
    this.sided = gl.createVertexArray(); corners(this.sided); this.pieces = gl.createVertexArray(); corners(this.pieces);
    this.pieceBuffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pieceBuffer); gl.bufferData(gl.ARRAY_BUFFER, this.pieceData.byteLength, gl.DYNAMIC_DRAW);
    for (const k of [1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, (k - 1) * 16); gl.vertexAttribDivisor(k, 1); }
    gl.bindVertexArray(null);
    this.crackPicture = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.crackPicture); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, TS * 6, TS, 0, gl.RED, gl.UNSIGNED_BYTE, crackPixels()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.handMap = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_3D, this.handMap); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, WIDE, WIDE, WIDE * HANDS);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0);
  }

  private program(vs: string, fs: string): { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null } {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader program: ${gl.getProgramInfoLog(p)}`);
    const seen = new Map<string, WebGLUniformLocation | null>();
    return { p, u: n => { if (!seen.has(n)) seen.set(n, gl.getUniformLocation(p, n)); return seen.get(n)!; } };
  }

  upload(data: Uint32Array, old: GpuMesh | null | undefined): GpuMesh | null {
    const gl = this.gl, quads = data.length / 8;
    if (!quads) { this.free(old); return null; }
    if (quads > this.indexQuads) {                                    // one shared list: corners 0 1 2, 0 2 3 of every face
      this.indexQuads = Math.max(quads, 8192, this.indexQuads * 2);
      const ix = new Uint32Array(this.indexQuads * 6);
      for (let q = 0; q < this.indexQuads; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
      gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    }
    const m = old ?? { vao: gl.createVertexArray(), buf: gl.createBuffer(), quads: 0 };
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.bindVertexArray(null);
    m.quads = quads;
    return m;
  }
  free(m: GpuMesh | null | undefined): void { if (m) { this.gl.deleteVertexArray(m.vao); this.gl.deleteBuffer(m.buf); } }

  draw(cam: Camera, world: WorldView, held: { view: WorldView; at: readonly number[]; bad: boolean } | null, boxes: readonly WireBox[], people: readonly Person[] = [], extras: Extras | null = null): void {
    const gl = this.gl, cv = this.canvas, dpr = Math.min(this.sharp, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const L = this.light = skyAt(this.clock), SUN = L.sun, shadows = this.shadows && L.direct > 0.02; this.dim = L.dim;
    if (shadows) this.castShadows(cam, world);
    gl.viewport(0, 0, w, h);
    const view = viewRotation(cam.yaw, cam.pitch), mvp = multiply(perspective(cam.fov, w / h, 0.05, 600), view), planes = frustum(mvp);

    const lit = .35 + .65 * L.dim, haze = this.under ? [.13 * lit, .33 * lit, .56 * lit] : L.horizon, far = this.under ? Math.min(this.fogEnd, 46) : this.fogEnd;
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const S = this.sky, th = Math.tan(cam.fov / 2), tw = th * w / h;
    gl.useProgram(S.p); gl.bindVertexArray(this.empty);
    gl.uniform3f(S.u('uRight'), view[0] * tw, view[4] * tw, view[8] * tw); gl.uniform3f(S.u('uUp'), view[1] * th, view[5] * th, view[9] * th);
    gl.uniform3f(S.u('uFwd'), -view[2], -view[6], -view[10]);
    gl.uniform3fv(S.u('uHor'), L.horizon); gl.uniform3fv(S.u('uZen'), L.zenith); gl.uniform3fv(S.u('uSun'), SUN); gl.uniform3fv(S.u('uGlow'), L.glow); gl.uniform1f(S.u('uNight'), L.night);
    if (this.under) { gl.clearColor(haze[0], haze[1], haze[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); } else gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const B = this.block;
    gl.useProgram(B.p); gl.uniformMatrix4fv(B.u('uMVP'), false, mvp); gl.uniform3fv(B.u('uSun'), SUN); gl.uniform1f(B.u('uFire'), layerOf('fire')); gl.uniform1f(B.u('uFlicker'), performance.now() / 110 % 6283.185); gl.uniform3fv(B.u('uFog'), haze); gl.uniform1f(B.u('uDeep'), this.sea > -1e8 && cam.y > this.sea ? this.sea - .1 - cam.y : -1e9); if (this.under) gl.uniform3f(B.u('uLeast'), .56 * lit, .64 * lit, .68 * lit); else gl.uniform3f(B.u('uLeast'), .06, .06, .06); gl.uniform3fv(B.u('uDay'), L.day); gl.uniform3fv(B.u('uSunColor'), L.sunColor);
    gl.uniform1f(B.u('uFogEnd'), far); gl.uniform1f(B.u('uAlpha'), 1); gl.uniform4f(B.u('uTint'), 0, 0, 0, 0);
    gl.uniform4uiv(B.u('uShiny'), this.shiny); gl.uniform1f(B.u('uShine'), 1); gl.uniform3f(B.u('uEye'), 0, 0, 0);
    gl.uniform1i(B.u('uSunMap'), 1); gl.uniform1f(B.u('uShadowOn'), shadows ? 1 : 0); gl.uniformMatrix4fv(B.u('uShadow'), false, this.sunMatrix);
    gl.uniform3f(B.u('uShadowAt'), cam.x - this.sunAt[0], cam.y - this.sunAt[1], cam.z - this.sunAt[2]);
    this.shineHands(cam); this.faces = 0;
    this.drawView(world, cam, planes, 'solid', 0, 0, 0);
    if (held) {                                                        // a design in the hand: lighter blue, or red where it doesn't fit
      gl.uniform4f(B.u('uTint'), held.bad ? 1 : .55, held.bad ? .25 : .8, held.bad ? .2 : 1, .35);
      this.drawView(held.view, cam, planes, 'solid', held.at[0], held.at[1], held.at[2]);
      gl.uniform4f(B.u('uTint'), 0, 0, 0, 0);
    }
    if (people.length || extras?.beasts.length || extras?.arrows.length || extras?.carts.length) {
      const P = this.people; gl.useProgram(P.p); gl.bindVertexArray(this.cube); gl.disable(gl.CULL_FACE);
      for (const p of people) { const q = { ...p, x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z }; if (Math.hypot(q.x, q.z) < this.fogEnd) drawPerson(gl, P.u, mvp, SUN, q, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); }
      for (const a of extras?.arrows ?? []) { const q = { ...a, x: a.x - cam.x, y: a.y - cam.y, z: a.z - cam.z }; if (Math.hypot(q.x, q.z) < this.fogEnd) drawArrow(gl, P.u, mvp, SUN, q, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); }
      for (const a of extras?.carts ?? []) { const q = { ...a, x: a.x - cam.x, y: a.y - cam.y, z: a.z - cam.z }; if (Math.hypot(q.x, q.z) < Math.min(this.fogEnd, 72) && boxVisible(planes, q.x - 1, q.y - .7, q.z - 1, 2, 2.4, 2)) drawCart(gl, P.u, mvp, SUN, q, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); }
      for (const a of extras?.ropes ?? []) if (Math.hypot(a.from[0] - cam.x, a.from[2] - cam.z) < Math.min(this.fogEnd, 48)) { const by = (v: readonly number[]): number[] => [v[0] - cam.x, v[1] - cam.y, v[2] - cam.z]; drawRope(gl, P.u, mvp, SUN, { ...a, from: by(a.from), to: by(a.to) }, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); }
      for (const a of extras?.beasts ?? []) { const q = { ...a, x: a.x - cam.x, y: a.y - cam.y, z: a.z - cam.z }; if (Math.hypot(q.x, q.z) < Math.min(this.fogEnd, 72) && boxVisible(planes, q.x - 1.4, q.y, q.z - 1.4, 2.8, 2.4, 2.8)) drawAnimal(gl, P.u, mvp, SUN, a.neck?.clear ? { ...q, only: 'body' } : q, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); }
      gl.enable(gl.CULL_FACE);
    }
    for (const p of people) if ((p.held || p.off) && !p.lying && Math.hypot(p.x - cam.x, p.z - cam.z) < Math.min(this.fogEnd, 60)) { if (p.held) this.drawHeld(p, p.held, mvp, cam, 1); if (p.off) this.drawHeld(p, p.off, mvp, cam, -1); }
    if (extras?.things.length) for (const t of extras.things) this.drawItem(t.item, multiply(mvp, placed(t.x - cam.x, t.y - cam.y, t.z - cam.z, t.size, t.yaw)), t.light);
    this.drawBoxes(mvp, cam, boxes);
    if (this.chips?.all.length) {
      const C = this.chip, n = this.chips.pack(this.pieceData, cam); gl.useProgram(C.p); gl.uniformMatrix4fv(C.u('uMVP'), false, mvp); gl.uniform3fv(C.u('uSun'), SUN);
      gl.bindVertexArray(this.pieces); gl.bindBuffer(gl.ARRAY_BUFFER, this.pieceBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pieceData, 0, n * 8); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
    }
    if (extras?.words.length) {
      const W = this.words; gl.useProgram(W.p); gl.uniformMatrix4fv(W.u('uMVP'), false, mvp); gl.uniform1i(W.u('uText'), 4); gl.activeTexture(gl.TEXTURE4); gl.bindVertexArray(this.empty); gl.enable(gl.BLEND); gl.depthMask(false);
      for (const q of extras.words) {                                                 // from behind the board hides them (culling)
        const { at, right } = board(q), far = Math.hypot(at[0] - cam.x, at[1] - cam.y, at[2] - cam.z); if (far > READS || !boxVisible(planes, q.x - cam.x, q.y - cam.y, q.z - cam.z, 1, 1, 1)) continue;
        this.texts.bind(q.l); gl.uniform3f(W.u('uAt'), at[0] - cam.x, at[1] - cam.y, at[2] - cam.z); gl.uniform3fv(W.u('uRight'), right); gl.uniform1f(W.u('uLight'), Math.min(1.2, q.light)); gl.uniform1f(W.u('uClear'), Math.min(1, (READS - far) / 6)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.activeTexture(gl.TEXTURE0); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (extras?.crack) {
      const { at, boxes, done, light } = extras.crack, C = this.crackDraw; gl.useProgram(C.p); gl.uniformMatrix4fv(C.u('uMVP'), false, mvp); gl.uniform1i(C.u('uCrack'), 2); gl.uniform1f(C.u('uDone'), done); gl.uniform1f(C.u('uLight'), Math.min(1, light));
      gl.uniform3f(C.u('uAt'), at[0] - cam.x, at[1] - cam.y, at[2] - cam.z); gl.bindVertexArray(this.sided); gl.enable(gl.BLEND); gl.depthMask(false);
      for (const b of boxes) { gl.uniform3f(C.u('uLo'), b[0] / 16, b[1] / 16, b[2] / 16); gl.uniform3f(C.u('uHi'), b[3] / 16, b[4] / 16, b[5] / 16); gl.drawArrays(gl.TRIANGLES, 0, 36); }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.useProgram(B.p); gl.uniformMatrix4fv(B.u('uMVP'), false, mvp); gl.uniform3fv(B.u('uDay'), L.day); gl.uniform3fv(B.u('uSunColor'), L.sunColor); gl.uniform1f(B.u('uAlpha'), 0.68); gl.uniform1f(B.u('uWater'), layerOf('water')); gl.uniform1f(B.u('uRun'), 1 + performance.now() / 700 % 64); gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    this.drawView(world, cam, planes, 'blend', 0, 0, 0);
    if (held) this.drawView(held.view, cam, planes, 'blend', held.at[0], held.at[1], held.at[2]);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.uniform1f(B.u('uRun'), 0);
    for (const a of extras?.beasts ?? []) if (a.neck?.clear) {                      // your horse's neck, and through it what you aim at: first only how far away it is, or its other side would show too
      const P = this.people, q = { ...a, x: a.x - cam.x, y: a.y - cam.y, z: a.z - cam.z, only: 'neck' as const }, all = (): void => drawAnimal(gl, P.u, mvp, SUN, q, () => gl.drawArrays(gl.TRIANGLES, 24, 36));
      gl.useProgram(P.p); gl.bindVertexArray(this.cube); gl.disable(gl.CULL_FACE); gl.colorMask(false, false, false, false); all();
      gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.uniform1f(P.u('uClear'), a.neck.clear); all(); gl.uniform1f(P.u('uClear'), 0); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE);
    }
    if (extras?.hand) {                                                             // what you hold, in front of everything
      const { item, swing, light } = extras.hand, s = Math.sin(swing * Math.PI), wide = w / h; gl.clear(gl.DEPTH_BUFFER_BIT);
      const side = Math.min(.74, .52 * wide), shield = (q: 1 | -1, g: number, s: number): Mat4 => placed(q * (side + (.08 - side) * g - s * .25), (q > 0 ? -.42 : -.5) * (1 - g) - .4 * g, -1, (q > 0 ? .5 : .4) * (1 - g) + .72 * g, -.75 * q * (1 - g), 0, .1 * q * (1 - g)), view = perspective(1.15, wide, .05, 10);
      // the bow: its string is on your side; to aim it comes up in front of you, a shot kicks it forward and up
      const bow = (a: number, k: number, s: number): Mat4 => placed(side - .06 + (.36 - side) * a - s * .25, -.42 + .2 * a + s * .1 + k * .05, -1 + .04 * a - k * .14, .5 + .1 * a, 2.05 - .17 * a, -s * .9 + k * .12, .2 * (1 - a) + .04);
      // the crossbow is drawn from above and lies flat, pointing forward; to load it, it goes down
      const crossbow = (a: number, k: number, s: number): Mat4 => placed(side - .12 - .12 * a - s * .2, -.4 - .02 * a + s * .1 + k * .05, -.95 + k * .16, .74, .14 + .2 * a, -1.32 - .22 * a + k * .2 - s * .5, 0);
      // the spear slants up at your side; a stab pushes it straight ahead, to throw it is lifted over the shoulder and goes back
      const spear = (id: string, q: number, a: number, n: number, s: number, r: number): void => { const f = Math.max(a, s, r); this.drawSpear(id, view, [q * (side - .02 - .08 * f), -.5 + .14 * s + .27 * a, -.72 - .55 * s + .2 * n * a], q * (-.1 - .06 * f), .62 * (1 - f) + .04 * a, light); };
      const off = extras.hand.off; if (off && itemOf(off)?.tool?.kind === 'spear') spear(off, -1, 0, 0, 0, 0); else if (off) this.drawItem(off, multiply(view, itemOf(off)?.tool?.kind === 'shield' ? shield(-1, extras.hand.offGuard ?? 0, 0) : itemFaces(off).flat ? placed(-side, -.5, -1, .4, 1.25, 0, -.25) : placed(-Math.min(.7, .5 * wide), -.54, -1, .32, -.75)), light);
      if (item && itemOf(item)?.tool?.kind === 'spear') spear(item, 1, extras.hand.aim ?? 0, extras.hand.nock ?? 0, s, extras.hand.run ?? 0);
      else if (item) { const flat = itemFaces(item).flat, kind = itemOf(item)?.tool?.kind, m = kind === 'shield' ? shield(1, extras.hand.guard ?? 0, s) : kind === 'bow' ? bow(extras.hand.aim ?? 0, extras.hand.kick ?? 0, s) : kind === 'crossbow' ? crossbow(extras.hand.aim ?? 0, extras.hand.kick ?? 0, s) : flat ? placed(Math.min(.74, .52 * wide) - s * .25, -.46 + s * .1, -1, .44, -1.25 + s * .3, -s * .9, .25) : placed(Math.min(.7, .5 * wide) - s * .22, -.52 + s * .12, -1, .36, .75, -s * .7);
      this.drawItem(kind === 'bow' && extras.hand.nock ? bowDrawn(extras.hand.nock) : kind === 'crossbow' && extras.hand.nock ? bowLoaded(extras.hand.nock) : item, multiply(view, m), light); }
    }
    gl.bindVertexArray(null);
  }
  /** How a spear leans in somebody's hand: carried upright, level for a stab, a throw or a run. */
  private leans(p: Person): number { const w = p.swing ?? 1, f = Math.max(p.draw ?? 0, p.run ?? 0, w < 1 ? Math.sin(w * Math.PI) : 0); return 1.3 * (1 - f) + (p.pitch + .05) * f; }
  /** A spear held around its middle, slim as it flies. yaw, pitch: where it points. */
  private drawSpear(id: string, mvp: Mat4, at: readonly number[], yaw: number, pitch: number, light: number): void {
    const gl = this.gl, P = this.people, k = .72, c = Math.cos(pitch); gl.useProgram(P.p); gl.bindVertexArray(this.cube); gl.disable(gl.CULL_FACE);
    drawArrow(gl, P.u, mvp, this.light.sun, { x: at[0] + Math.sin(yaw) * c * k, y: at[1] + Math.sin(pitch) * k, z: at[2] - Math.cos(yaw) * c * k, yaw, pitch, light, spear: id.replace('_spear', '') }, () => gl.drawArrays(gl.TRIANGLES, 24, 36)); gl.enable(gl.CULL_FACE);
  }
  /** What somebody else has in their right (1) or left hand (-1). */
  private drawHeld(p: Person, id: string, mvp: Mat4, cam: Camera, q: 1 | -1): void {
    const tool = itemOf(id)?.tool?.kind; if (tool === 'shield') { this.drawShield(p, id, mvp, cam, q); return; }
    const { at: [x, y, z], bend } = handOf(p, q), at = [x - cam.x, y - cam.y, z - cam.z];
    if (tool === 'spear') { this.drawSpear(id, mvp, at, p.yaw, q > 0 ? this.leans(p) : 1.3, p.light); return; }
    const scoped = (o: number[], yaw: number, b: number, d: number): Mat4 => inHand(o, yaw, b - Math.PI / 4 + .25 - d * (Math.PI / 2 + .67), .8, .24 + .3 * d, .22 + .3 * d);           // the telescope: at the eye it points where they look
    const m = !itemFaces(id).flat ? placed(at[0] + Math.sin(p.yaw) * .1, at[1] + .02, at[2] - Math.cos(p.yaw) * .1, .27, -p.yaw)
      : id === 'torch' ? inHand(at, p.yaw, bend * .3, .85, .5, .12) : tool === 'bow' ? inHand(at, p.yaw, bend - Math.PI / 2, .85, .74, .53)
      : tool === 'crossbow' ? placed(at[0] + Math.sin(p.yaw) * .22, at[1] + .04 + .22 * Math.sin(Math.max(-.7, bend - Math.PI / 2)), at[2] - Math.cos(p.yaw) * .22, .85, -p.yaw, -Math.PI / 2 + Math.max(-.7, bend - Math.PI / 2)) : id === 'telescope' ? scoped(at, p.yaw, bend, q > 0 ? p.draw ?? 0 : 0) : tool || id === 'stick' || id === 'arrow' ? inHand(at, p.yaw, bend - Math.PI / 4 + .25, .8, .24, .22) : inHand(at, p.yaw, bend * .5, .42, .3, .3);
    this.drawItem(tool === 'bow' && q > 0 && p.nock ? bowDrawn(p.nock) : id, multiply(mvp, m), p.light);
  }
  /** A shield in the right (1) or the left hand (-1): at the side it hangs flat along the leg; raised it stands in front of the chest. */
  private drawShield(p: Person, id: string, mvp: Mat4, cam: Camera, q: 1 | -1): void {
    const { at: [x, y, z], bend } = handOf(p, q), at = [x - cam.x, y - cam.y, z - cam.z], s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = .1 * q, up = [p.x - cam.x + s * .56 + c * k, p.y - cam.y + (p.sneaking ? .92 : 1.06), p.z - cam.z - c * .56 + s * k];
    this.drawItem(id, multiply(mvp, ((q > 0 ? p.guard : p.offGuard) ?? 0) > .5 ? placed(up[0], up[1], up[2], .92, -p.yaw) : inHand([at[0] + c * k, at[1] + .08, at[2] + s * k], p.yaw, bend * .4, .8, .5, .5)), p.light);
  }
  /** Tells the blocks who holds a light, and brings maps that changed to the graphics card. */
  private shineHands(cam: Camera): void {
    const gl = this.gl, B = this.block; let n = 0; gl.uniform1i(B.u('uHandMap'), 3);
    this.hands?.all.forEach((h, i) => {
      if (!h.level) return;
      if (h.fresh) { h.fresh = false; gl.activeTexture(gl.TEXTURE3); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, i * WIDE, WIDE, WIDE, WIDE, gl.RED, gl.UNSIGNED_BYTE, h.map); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0); }
      gl.uniform4f(B.u(`uHand[${n}]`), h.x - cam.x, h.y - cam.y, h.z - cam.z, h.level); gl.uniform3f(B.u(`uHandAt[${n}]`), cam.x - h.corner[0], cam.y - h.corner[1], cam.z - h.corner[2]); gl.uniform1i(B.u(`uHandSlot[${n++}]`), i);
    });
    gl.uniform1i(B.u('uHands'), this.shining = n);
  }
  /** One block or thing, small. */
  private drawItem(item: string, m: Mat4, light: number): void {
    const gl = this.gl, B = this.block; let g = this.items.get(item);
    if (g === undefined) this.items.set(item, g = this.upload(itemFaces(item).faces, null)); if (!g) return;
    gl.useProgram(B.p); gl.disable(gl.CULL_FACE); gl.uniformMatrix4fv(B.u('uMVP'), false, m); gl.uniform1f(B.u('uShadowOn'), 0); gl.uniform1f(B.u('uAlpha'), 1); gl.uniform4f(B.u('uTint'), 0, 0, 0, 0);
    gl.uniform3f(B.u('uOffset'), 0, 0, 0); gl.uniform3f(B.u('uSunColor'), 0, 0, 0); gl.uniform3f(B.u('uDay'), light * 1.65, light * 1.65, light * 1.65);
    const pic = flatPicture(item), thing = pic !== null && pileOf(pic) === 1; if (thing) gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.piles[1]);
    gl.uniform1f(B.u('uShine'), thing ? 0 : 1); gl.uniform1i(B.u('uHands'), 0); gl.uniform3fv(B.u('uEye'), eyeOf(m));
    gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.quads * 6, gl.UNSIGNED_INT, 0); if (thing) gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.piles[0]);
    gl.enable(gl.CULL_FACE); gl.uniform1i(B.u('uHands'), this.shining); gl.uniform1f(B.u('uShine'), 1); gl.uniform3f(B.u('uEye'), 0, 0, 0); gl.uniform1f(B.u('uShadowOn'), this.shadows && this.light.direct > 0.02 ? 1 : 0);
  }

  /** The sun's picture is only taken again when you walked on, something changed, or the sun moved a little (every two seconds or so). */
  private castShadows(cam: Camera, world: WorldView): void {
    const at = [cam.x, cam.y, cam.z].map(v => Math.round(v / 12) * 12), now = performance.now(), place = at.join(), key = `${place}|${world.version}|${this.light.cast[0]}`;
    if (key === this.sunDrawn || (this.sunDrawn.startsWith(`${place}|`) && now - this.sunWhen < 120)) return;       // while land is loading: 8 times a second
    this.sunDrawn = key; this.sunWhen = now; this.sunAt = at;
    const gl = this.gl, [sx, sy, sz] = this.light.cast, l = Math.hypot(sx, sz), rx = sz / l, rz = -sx / l, k = 1 / SUN_REACH, deep = 1 / 220;
    // right = (rx, 0, rz); up = sun x right
    const upx = sy * rz, upy = sz * rx - sx * rz, upz = -sy * rx;
    this.sunMatrix = new Float32Array([rx * k, upx * k, -sx * deep, 0, 0, upy * k, -sy * deep, 0, rz * k, upz * k, -sz * deep, 0, 0, 0, 0, 1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sunFrame); gl.viewport(0, 0, SUN_SIZE, SUN_SIZE);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const C = this.sunCast; gl.useProgram(C.p); gl.uniformMatrix4fv(C.u('uMVP'), false, this.sunMatrix);
    const planes = frustum(this.sunMatrix);
    for (const s of world.sections.values()) {
      if (!s.solid || s.dark) continue;
      const x = s.x - at[0], y = s.y - at[1], z = s.z - at[2];
      if (!boxVisible(planes, x, y, z, 16, 16, 16)) continue;
      gl.uniform3f(C.u('uOffset'), x, y, z); gl.bindVertexArray(s.solid.vao); gl.drawElements(gl.TRIANGLES, s.solid.quads * 6, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Standing in daylight: caves further away than this are not drawn (they would be black specks at most). */
  hideCaves = Infinity;

  private drawView(v: WorldView, cam: Camera, planes: number[][], pass: 'solid' | 'blend', ox: number, oy: number, oz: number): void {
    const gl = this.gl, list: { m: GpuMesh; x: number; y: number; z: number; d: number }[] = [];
    for (const s of v.sections.values()) {
      const m = s[pass]; if (!m) continue;
      if (s.dark && pass === 'solid' && Math.hypot(s.x + 8 - cam.x, s.y + 8 - cam.y, s.z + 8 - cam.z) > this.hideCaves) continue;
      const x = s.x + ox - cam.x, y = s.y + oy - cam.y, z = s.z + oz - cam.z, d = Math.hypot(x + 8, z + 8);
      if (d < this.fogEnd + 12 && boxVisible(planes, x, y, z, 16, 16, 16)) list.push({ m, x, y, z, d: Math.hypot(x + 8, y + 8, z + 8) });
    }
    list.sort((a, b) => pass === 'solid' ? a.d - b.d : b.d - a.d);
    for (const { m, x, y, z } of list) {
      gl.uniform3f(this.block.u('uOffset'), x, y, z); gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.quads * 6, gl.UNSIGNED_INT, 0); this.faces += m.quads;
    }
  }
  private drawBoxes(mvp: Mat4, cam: Camera, boxes: readonly WireBox[]): void {
    if (!boxes.length) return;
    const gl = this.gl, L = this.line;
    gl.useProgram(L.p); gl.uniformMatrix4fv(L.u('uMVP'), false, mvp); gl.bindVertexArray(this.cube);
    gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    for (const b of boxes) {
      const g = 0.003;
      gl.uniform3f(L.u('uLo'), b.lo[0] - cam.x - g, b.lo[1] - cam.y - g, b.lo[2] - cam.z - g);
      gl.uniform3f(L.u('uHi'), b.hi[0] - cam.x + g, b.hi[1] - cam.y + g, b.hi[2] - cam.z + g);
      if (b.fill) { gl.uniform4f(L.u('uColor'), b.color[0], b.color[1], b.color[2], b.fill); gl.drawArrays(gl.TRIANGLES, 24, 36); }
      if (b.onTop) { gl.disable(gl.DEPTH_TEST); gl.uniform4f(L.u('uColor'), b.color[0], b.color[1], b.color[2], b.color[3] * .35); gl.drawArrays(gl.LINES, 0, 24); gl.enable(gl.DEPTH_TEST); }
      gl.uniform4f(L.u('uColor'), ...b.color); gl.drawArrays(gl.LINES, 0, 24);
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  }
}
