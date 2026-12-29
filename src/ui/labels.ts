// Names over heads and texts over things. Also through walls and far away, so friends find each other.
import { multiply, perspective, viewRotation } from '../render/math.ts';
import type { Camera } from '../render/renderer.ts';
import { el } from './el.ts';

export interface Label { key: string; x: number; y: number; z: number; text: string; color: string }
export class Labels {
  private readonly root = el('div', { id: 'names' }); private readonly all = new Map<string, HTMLElement>();
  constructor() { document.body.append(this.root); }
  show(labels: readonly Label[], cam: Camera): void {
    if (!labels.length && !this.all.size) return;
    const w = innerWidth, h = innerHeight, m = multiply(perspective(cam.fov, w / h, .05, 600), viewRotation(cam.yaw, cam.pitch)), seen = new Set<string>();
    for (const p of labels) {
      const x = p.x - cam.x, y = p.y - cam.y, z = p.z - cam.z, k = m[3] * x + m[7] * y + m[11] * z;
      if (k < .1) continue;                                                 // behind you
      const sx = (m[0] * x + m[4] * y + m[8] * z) / k, sy = (m[1] * x + m[5] * y + m[9] * z) / k; if (Math.abs(sx) > 1.1 || Math.abs(sy) > 1.1) continue;
      let e = this.all.get(p.key); if (!e) { this.all.set(p.key, e = el('div')); e.style.borderColor = p.color; e.classList.toggle('heart', p.text === '♥'); this.root.append(e); }
      const far = Math.hypot(x, y, z), text = far > 40 ? `${p.text}  ${Math.round(far)} m` : p.text;
      if (e.textContent !== text) e.textContent = text;
      e.style.transform = `translate(-50%, -100%) translate(${((sx + 1) / 2 * w).toFixed(1)}px, ${((1 - sy) / 2 * h).toFixed(1)}px)`; seen.add(p.key);
    }
    for (const [n, e] of this.all) if (!seen.has(n)) { e.remove(); this.all.delete(n); }
  }
}
