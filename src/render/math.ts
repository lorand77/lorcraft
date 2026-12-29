// 4 x 4 matrices, column by column, as WebGL wants them (from the viewer).
export type Mat4 = Float32Array;
export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const t = 1 / Math.tan(fovY / 2), n = 1 / (near - far);
  return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) * n, -1, 0, 0, 2 * far * near * n, 0]);
}
/** Looking direction. yaw 0 = north (-z), growing towards the east; pitch up is positive. */
export const forward = (yaw: number, pitch: number): [number, number, number] =>
  [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
/** Looking direction through a spot of the picture: nx, ny from -1 to 1, up and right are positive. */
export function through(yaw: number, pitch: number, fov: number, aspect: number, nx: number, ny: number): [number, number, number] {
  const v = viewRotation(yaw, pitch), h = Math.tan(fov / 2) * ny, w = Math.tan(fov / 2) * aspect * nx, d = [0, 4, 8].map(i => v[i] * w + v[i + 1] * h - v[i + 2]), n = Math.hypot(...d);
  return [d[0] / n, d[1] / n, d[2] / n];
}
/** Camera turn only: everything is drawn relative to the eye, which keeps far-away numbers exact. */
export function viewRotation(yaw: number, pitch: number): Mat4 {
  const [fx, fy, fz] = forward(yaw, pitch), rx = Math.cos(yaw), rz = Math.sin(yaw);
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  return new Float32Array([rx, ux, -fx, 0, 0, uy, -fy, 0, rz, uz, -fz, 0, 0, 0, 0, 1]);
}
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
/** Where the eye is, seen from a thing drawn with this matrix: the one point that lands in the middle of nowhere (x, y and w all 0). */
export function eyeOf(m: Mat4): [number, number, number] {
  const [a, b, c] = [0, 1, 3].map(i => [m[i], m[4 + i], m[8 + i], -m[12 + i]]), det = (p: number, q: number, r: number): number => a[p] * (b[q] * c[r] - b[r] * c[q]) - a[q] * (b[p] * c[r] - b[r] * c[p]) + a[r] * (b[p] * c[q] - b[q] * c[p]);
  const d = det(0, 1, 2); return d ? [det(3, 1, 2) / d, det(0, 3, 2) / d, det(0, 1, 3) / d] : [0, 0, 0];
}
/** The six sides of the visible space, for skipping what is out of view. */
export function frustum(m: Mat4): number[][] {
  const row = (i: number): number[] => [m[i], m[4 + i], m[8 + i], m[12 + i]], w = row(3);
  return [0, 1, 2].flatMap(i => { const r = row(i); return [w.map((v, k) => v + r[k]), w.map((v, k) => v - r[k])]; });
}
export function boxVisible(planes: number[][], x: number, y: number, z: number, w: number, h: number, l: number): boolean {
  for (const [a, b, c, d] of planes) if (a * (a > 0 ? x + w : x) + b * (b > 0 ? y + h : y) + c * (c > 0 ? z + l : z) + d < 0) return false;
  return true;
}
/** A small thing at (x, y, z): turned by yaw, then tilted, then made `size` times as big, around its own middle (0.5, 0.5, 0.5). */
/** A flat picture (a sword, a pickaxe) in somebody's hand. at: the hand; yaw: the way they look; lean: how far the picture is turned, 0: its right side points forward;
 *  px, py: the place in the picture, 0 to 1, that lies in the hand. */
export function inHand(at: readonly number[], yaw: number, lean: number, size: number, px: number, py: number): Mat4 {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(lean) * size, b = Math.sin(lean) * size;
  const x = [a * s, b, -a * c], y = [-b * s, a, b * c], z = [c * size, 0, s * size], o = at.map((v, i) => v - x[i] * px - y[i] * py - z[i] * .5);
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...o, 1]);
}
export function placed(x: number, y: number, z: number, size: number, yaw: number, tilt = 0, roll = 0): Mat4 {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(tilt), b = Math.sin(tilt), p = Math.cos(roll), q = Math.sin(roll), k = size;
  const turn = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1]), lean = new Float32Array([1, 0, 0, 0, 0, a, b, 0, 0, -b, a, 0, 0, 0, 0, 1]);
  const spin = new Float32Array([p * k, q * k, 0, 0, -q * k, p * k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]), back = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -.5, -.5, -.5, 1]);
  return multiply(multiply(turn, lean), multiply(spin, back));
}
