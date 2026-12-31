// The words on signs: every text is drawn once on a small picture, and that is put on the board. Only near ones: from further away nobody can read them.
import { DX, DZ, prop } from '../world/blocks.ts';

export interface Words { x: number; y: number; z: number; cell: number; l: readonly string[]; light: number }
export const READS = 26;
const WIDE = 256, HIGH = 152, KEEP = 96;
export const WORDS_VS = `#version 300 es
uniform mat4 uMVP; uniform vec3 uAt, uRight; out highp vec2 vAt;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vAt = vec2(c.x, 1.0 - c.y); gl_Position = uMVP * vec4(uAt + uRight * (c.x - 0.5) + vec3(0.0, (c.y - 0.5) * 0.445, 0.0), 1.0); }`;
export const WORDS_FS = `#version 300 es
precision mediump float; uniform mediump sampler2D uText; uniform float uLight, uClear; in highp vec2 vAt; out vec4 o;
void main() { o = vec4(vec3(0.17, 0.11, 0.07) * uLight, texture(uText, vAt).a * uClear); }`;
/** Where the middle of the writing is, and the way it runs (as long as the board is wide inside). */
export function board(w: Words): { at: [number, number, number]; right: [number, number, number] } {
  const f = prop(w.cell, 'facing'), out = (prop(w.cell, 'stand') ? 1 : -6) / 16 + .012; return { at: [w.x + .5 + DX[f] * out, w.y + 10.5 / 16, w.z + .5 + DZ[f] * out], right: [DZ[f] * .75, 0, -DX[f] * .75] };
}
export class WordPictures {
  private readonly gl: WebGL2RenderingContext; private readonly all = new Map<string, WebGLTexture>();
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; }
  /** Binds the picture of this text to the texture unit that is active. */
  bind(l: readonly string[]): void {
    const gl = this.gl, k = l.join('\n'); let t = this.all.get(k); if (t) { this.all.delete(k); this.all.set(k, t); gl.bindTexture(gl.TEXTURE_2D, t); return; }
    if (this.all.size >= KEEP) { const [old, q] = this.all.entries().next().value!; gl.deleteTexture(q); this.all.delete(old); }
    this.all.set(k, t = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t); const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = WIDE; c.height = HIGH; g.textAlign = 'center'; g.textBaseline = 'middle';
    l.forEach((s, i) => { g.font = '600 35px system-ui, sans-serif'; g.fillText(s, WIDE / 2, HIGH * (i + .5 + (4 - l.length) / 2) / 4 + 1, WIDE - 6); });          // too wide: it gets narrower; fewer lines stand in the middle
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
  }
}
