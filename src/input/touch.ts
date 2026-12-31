// Controls for phones: a stick for your left thumb, buttons for the right one, and the picture itself.
// Drag = look around. Tap and hold = break and place, at the spot you touch (which is which: the button on the right).
type Child = Node | string;
const el = (cls: string, ...kids: Child[]): HTMLElement => { const e = document.createElement('button'); e.type = 'button'; e.className = cls; e.append(...kids); return e; };
/** A button that also answers to a second finger, while the first one walks: browsers make a click only of a finger that is alone on the glass. */
export function tapped(e: HTMLElement, f: () => void): HTMLElement {
  e.onpointerdown = q => q.preventDefault(); e.onclick = f;                    // the mouse
  e.onpointerup = q => { const r = e.getBoundingClientRect(); if (q.pointerType === 'touch' && q.clientX >= r.left && q.clientX <= r.right && q.clientY >= r.top && q.clientY <= r.bottom) f(); };
  e.addEventListener('touchend', q => q.preventDefault(), { passive: false }); return e;      // no click after it: it would hit what opened under the finger
}
export interface TouchActions {
  look(dx: number, dy: number): void;
  /** Quick tap, or finger held still. nx, ny: the spot, -1..1 from the middle of the picture, up is positive. */
  tap(nx: number, ny: number, long: boolean, again: boolean): void;
  press(what: 'menu' | 'blocks' | 'undo' | 'mark' | 'designs' | 'fly' | 'mode' | 'place' | 'turn' | 'higher' | 'lower' | 'away' | 'bigger' | 'smaller' | 'bag' | 'chat'): void;
}
const STILL = 12, HOLD = 330, REPEAT = 260;

export class Touch {
  /** The stick: right and forward, -1..1. */
  x = 0; y = 0; up = false; down = false;
  /** Where a finger is resting, to show what it would hit. */
  finger: [number, number] | null = null;
  /** Survival: a finger that stays keeps digging, also while it moves. */
  mining = false;
  /** Where such a finger is now. */
  dig: [number, number] | null = null;
  /** The shield button: held down now; it only shows while you have a shield. */
  guard = false; readonly shield = el('round shield');
  readonly root = document.createElement('div');
  private readonly knob = document.createElement('i'); private readonly mode: HTMLElement; private readonly fly: HTMLElement;
  private readonly holding = document.createElement('div'); private readonly pushing = document.createElement('div');

  constructor(canvas: HTMLCanvasElement, a: TouchActions) {
    this.root.id = 'touch';
    const stick = document.createElement('div'); stick.id = 'stick'; stick.append(this.knob);
    const hold = (e: HTMLElement, set: (on: boolean) => void): HTMLElement => {
      this.holds.push(() => { set(false); e.classList.remove('on'); });
      e.onpointerdown = q => { q.preventDefault(); e.setPointerCapture(q.pointerId); set(true); e.classList.add('on'); };
      e.onpointerup = e.onpointercancel = () => { set(false); e.classList.remove('on'); };
      return e;
    };
    const click = (e: HTMLElement, what: Parameters<TouchActions['press']>[0]): HTMLElement => tapped(e, () => a.press(what));
    let lastUp = -1000;
    const jump = hold(el('round big', '▲'), on => { this.up = on; if (on) { const t = performance.now(); if (t - lastUp < 300) a.press('fly'); lastUp = t; } });
    jump.title = 'Jump, swim or fly up'; const low = hold(el('round', '▼'), on => { this.down = on; }); low.title = 'Sneak or fly down';
    this.fly = click(el('round fly', 'Fly'), 'fly'); this.mode = click(el('round mode'), 'mode');
    const right = document.createElement('div'); right.id = 'thumb'; right.append(this.shield, this.mode, this.fly, low, jump);
    let lx = 0, ly = 0; hold(this.shield, on => { this.guard = on; }); this.shield.title = 'Hold: hide behind your shield'; this.shield.hidden = true; const down = this.shield.onpointerdown!;
    this.shield.onpointerdown = e => { lx = e.clientX; ly = e.clientY; down.call(this.shield, e); };                       // the same finger also turns you
    this.shield.onpointermove = e => { if (!this.guard || !this.active) return; a.look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; };
    const top = document.createElement('div'); top.id = 'top';
    top.append(...([['Menu', 'menu'], ['Bag', 'bag'], ['Chat', 'chat'], ['Blocks', 'blocks'], ['Undo', 'undo'], ['Mark', 'mark'], ['Designs', 'designs']] as const).map(([t, w]) => click(el(`pill ${w}`, t), w)));
    this.holding.id = 'holding'; this.holding.hidden = true;
    this.holding.append(...([['Place here', 'place'], ['Turn', 'turn'], ['Higher', 'higher'], ['Lower', 'lower'], ['Put away', 'away']] as const).map(([t, w]) => click(el('pill', t), w)));
    this.pushing.id = 'pushing'; this.pushing.hidden = true;
    this.pushing.append(...([['Bigger', 'bigger'], ['Smaller', 'smaller']] as const).map(([t, w]) => click(el('pill', t), w)));
    this.root.append(stick, right, top, this.holding, this.pushing); document.body.append(this.root);

    const move = (e: PointerEvent): void => {
      const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .72), y = (e.clientY - r.top - R) / (R * .72);
      const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; }
      this.knob.style.transform = `translate(${x * R * .55}px, ${y * R * .55}px)`;
      const dead = n < .16 ? 0 : 1; this.x = x * dead; this.y = -y * dead;
    };
    let thumb = -1; const freeStick = (): void => { thumb = -1; this.x = this.y = 0; this.knob.style.transform = ''; };
    stick.onpointerdown = e => { e.preventDefault(); if (thumb >= 0) return; thumb = e.pointerId; stick.setPointerCapture(thumb); move(e); };
    stick.onpointermove = e => { if (e.pointerId === thumb) move(e); };
    stick.onpointerup = stick.onpointercancel = e => { if (e.pointerId === thumb) freeStick(); };

    // The picture itself: every finger on its own, so you can walk, look and build together.
    const fingers = new Map<number, { x: number; y: number; far: boolean; timer: number; acted: boolean }>();
    let digger = -1;                                                        // the finger that digs: another one may look around or tap meanwhile
    this.holds.push(freeStick, () => { for (const f of fingers.values()) clearTimeout(f.timer); fingers.clear(); digger = -1; this.finger = this.dig = null; });
    const spot = (x: number, y: number): [number, number] => { const r = canvas.getBoundingClientRect(); return [(x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2]; };
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch' || !this.active) return;
      e.preventDefault(); canvas.setPointerCapture(e.pointerId);
      const f = { x: e.clientX, y: e.clientY, far: false, timer: 0, acted: false }; fingers.set(e.pointerId, f); this.finger = spot(f.x, f.y);
      const fire = (): void => { if (!this.active) return; if (this.mining) { f.acted = true; if (digger >= 0) return; digger = e.pointerId; this.finger = this.dig = spot(f.x, f.y); a.tap(...this.dig, true, false); return; } a.tap(...spot(f.x, f.y), true, f.acted); f.acted = true; if (fingers.get(e.pointerId) === f) f.timer = window.setTimeout(fire, REPEAT); };
      f.timer = window.setTimeout(fire, HOLD);
    });
    canvas.addEventListener('pointermove', e => {
      const f = fingers.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (!f.far && !f.acted && Math.hypot(dx, dy) < STILL) return;
      if (this.mining && f.acted) { f.x = e.clientX; f.y = e.clientY; if (digger === e.pointerId) this.finger = this.dig = spot(f.x, f.y); if (this.active) a.look(dx, dy); return; }
      if (!f.far) { f.far = true; clearTimeout(f.timer); this.finger = null; f.x = e.clientX; f.y = e.clientY; return; }        // no jump when a drag begins
      f.x = e.clientX; f.y = e.clientY; if (this.active) a.look(dx, dy);
    });
    const end = (e: PointerEvent, tap: boolean): void => {
      const f = fingers.get(e.pointerId); if (!f) return;
      fingers.delete(e.pointerId); clearTimeout(f.timer); if (digger === e.pointerId) { digger = -1; this.dig = null; } this.finger = this.dig;
      if (tap && !f.far && !f.acted && this.active) a.tap(...spot(f.x, f.y), false, false);
    };
    canvas.addEventListener('pointerup', e => end(e, true)); canvas.addEventListener('pointercancel', e => end(e, false));
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) document.addEventListener(t, e => { if (this.active && !(e.target as Element).closest?.('.screen, button')) e.preventDefault(); }, { passive: false });
  }
  active = false;
  /** Everything that a finger can hold down. */ private readonly holds: (() => void)[] = [];
  /** Lets go of everything: when the buttons go away, or somebody turns to another app, some browsers never say that the fingers were lifted. */
  free(): void { for (const f of this.holds) f(); }
  show(on: boolean): void { this.active = on; if (!on) this.free(); }
  private letGo(): void { this.guard = false; this.shield.classList.remove('on'); }
  /** Shows the button for the shield, or takes it away. */
  shielded(on: boolean): void { if (this.shield.hidden === !on) return; this.shield.hidden = !on; if (!on) this.letGo(); }
  state(tapPlaces: boolean, flying: boolean, holding: boolean, marked: boolean): void {
    const t = tapPlaces ? 'Tap: place' : 'Tap: break'; if (this.mode.textContent !== t) this.mode.textContent = t;
    this.fly.classList.toggle('on', flying); this.holding.hidden = !holding; this.pushing.hidden = !marked;
  }
}
