// Keyboard and mouse; the fingers of phone players come in through touch.ts. Movement goes by key position (works on every layout); letters like Z for undo by what is printed on the key.
import type { Intent } from '../sim/player.ts';

export interface Actions {
  key(code: string, letter: string): void;           // one press, while playing
  menuKey(code: string, e: KeyboardEvent): void;     // one press, while a window is open
  flyToggle(): void;
  wheel(steps: number): void;
  pick(): void;
  lockChange(locked: boolean): void;
}
export class Controls {
  yaw = 0; pitch = 0;
  /** 1 = normal. */
  mouse = 1; finger = 1; /** Less than 1: the picture turns slower, while you look through the telescope. */ calm = 1;
  /** Mouse buttons held down now, and presses since the last look. */
  readonly held = { left: false, right: false }; readonly pressed = { left: 0, right: 0 };
  /** Hold this key to run. */
  runKey = 'KeyQ';
  private readonly down = new Set<string>();
  private lastSpace = -1; private lastW = -1; private runTap = false; private wheelSum = 0;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, a: Actions) {
    this.canvas = canvas;
    addEventListener('keydown', e => {
      if (!this.locked) { if (!e.repeat) a.menuKey(e.code, e); return; }
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Space') { if (e.timeStamp - this.lastSpace < 280) { a.flyToggle(); this.lastSpace = -1; } else this.lastSpace = e.timeStamp; }
      if (e.code === 'KeyW') { this.runTap = e.timeStamp - this.lastW < 280; this.lastW = e.timeStamp; }
      this.down.add(e.code);
      a.key(e.code, e.key.toLowerCase());
    });
    addEventListener('keyup', e => { this.down.delete(e.code); if (e.code === 'KeyW') this.runTap = false; });
    addEventListener('blur', () => this.release());
    let fresh = false;                                                      // the mouse was just taken: its first movement can be a jump from where it was before
    document.addEventListener('pointerlockchange', () => { if (this.touching) return; this.release(); fresh = true; a.lockChange(this.locked); });
    this.lockChange = a.lockChange;
    document.addEventListener('mousemove', e => {
      if (!this.locked || this.touching || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;     // some browsers send one wild jump
      if (fresh) { fresh = false; return; }
      const k = this.mouse * this.calm * 0.0022; this.turn(e.movementX * k, e.movementY * k);
    });
    document.addEventListener('mousedown', e => {
      if (!this.locked || this.touching) return;
      e.preventDefault();
      if (e.button === 1) a.pick();
      else if (e.button === 0) { this.held.left = true; this.pressed.left++; } else if (e.button === 2) { this.held.right = true; this.pressed.right++; }
    });
    document.addEventListener('mouseup', e => { if (e.button === 0) this.held.left = false; if (e.button === 2) this.held.right = false; });
    document.addEventListener('contextmenu', e => { if (this.locked || e.target === canvas) e.preventDefault(); });
    addEventListener('wheel', e => {
      if (!this.locked) return;
      e.preventDefault();
      this.wheelSum += e.deltaMode ? Math.sign(e.deltaY) * 100 : e.deltaY;                         // touchpads send many small steps
      const n = Math.trunc(this.wheelSum / 60);
      if (n) { this.wheelSum = 0; a.wheel(Math.sign(n)); }
    }, { passive: false });
  }
  private readonly lockChange: (locked: boolean) => void;
  /** Playing with fingers: there is no mouse to take. */
  touching = false;
  turn(dx: number, dy: number): void { this.yaw += dx; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy)); }
  /** Is somebody playing (no window open)? */
  get locked(): boolean { return this.touching || document.pointerLockElement === this.canvas; }
  lockTouch(): void { if (!this.touching) { this.touching = true; this.lockChange(true); } }
  /** Take the mouse. Browsers may refuse, for example just after Esc. */
  async lock(): Promise<boolean> { try { await (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined); } catch { return false; } return true; }
  unlock(): void { if (this.touching) { this.touching = false; this.release(); this.lockChange(false); } else if (this.locked) document.exitPointerLock(); }
  private release(): void { this.down.clear(); this.held.left = this.held.right = false; this.pressed.left = this.pressed.right = 0; this.runTap = false; }

  intent(): Intent {
    const k = (...c: string[]): number => c.some(q => this.down.has(q)) ? 1 : 0;
    return { forward: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), side: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
      jump: !!k('Space'), down: !!k('ShiftLeft', 'ShiftRight'), sprint: this.runTap || !!k(this.runKey), yaw: this.yaw };
  }
}
