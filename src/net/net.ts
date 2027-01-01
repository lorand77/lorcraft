// The browser's side of the live connection. Your own changes show at once; the server says yes or no a moment later.
// If the connection is lost it comes back by itself, and everything you missed or built meanwhile is made up for.
import type { Clothes } from '../sim/clothes.ts';
import { hello } from '../store.ts';
import { BANNED, VERSION, type ColumnData, type Edited, type Place, type ToBrowser, type ToServer } from './protocol.ts';
import type { Edit } from '../world/world.ts';

type Welcome = Extract<ToBrowser, { t: 'welcome' }>;
export interface Other { id: number; name: string; from: Place | null; to: Place | null; when: number; step: number; /** For the drawing: where they were in the last picture, how far they walked, how much their legs swing. */ x: number; z: number; walked: number; /** Blocks a second, smoothed. */ pace: number; swing: number }
export interface NetEvents {
  /** Blocks changed by somebody (or put right by the server): x, y, z, cell, ... */
  blocks(e: number[]): void;
  note(text: string, bad?: boolean): void;
  /** Is the connection there? */
  state(on: boolean): void;
  go(p: Place, why: string): void;
  /** Everything about survival. */
  life(m: ToBrowser): void;
}
const cellKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export class Net {
  world!: Welcome;
  readonly others = new Map<number, Other>();
  /** What everybody wears who chose it, by name. */
  readonly clothes = new Map<string, Clothes>();
  /** Columns somebody changed: they must be asked for. */
  readonly changed = new Set<string>();
  on: NetEvents = { blocks: () => {}, note: () => {}, state: () => {}, go: () => {}, life: () => {} };
  connected = false;
  private ws: WebSocket | null = null;
  private rev = 0; private seq = Date.now(); private heard = 0; private tries = 0; private sentAt = ''; private sentWhen = 0; private ended = false;
  /** Sent, but not answered yet. */
  private readonly open = new Map<number, number[]>();
  private readonly mine = new Map<string, number>();
  private readonly waiting = new Map<string, (s: ColumnData) => void>();

  private readonly extra: string;
  /** extra: goes into the address, for trying out a design. */
  constructor(extra = '') {
    this.extra = extra;
    setInterval(() => { if (this.connected && performance.now() - this.heard > 14000) this.lost(this.ws!, 0); }, 2000);
    addEventListener('online', () => this.again(0));
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !this.connected) this.again(0); });
  }
  /** Resolves when the server has said hello. */
  connect(): Promise<void> {
    return new Promise((ok, no) => {
      const u = new URL('live', document.baseURI); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; u.search = [this.extra, this.world ? `epoch=${this.world.epoch}&rev=${this.rev}` : ''].filter(q => q).join('&');
      const ws = this.ws = new WebSocket(u);
      const slow = setTimeout(() => this.lost(ws, 0), 10000);
      this.refuse = () => { clearTimeout(slow); no(new Error('No connection to the server.')); };
      ws.onmessage = e => {
        this.heard = performance.now();
        const m = JSON.parse(e.data as string) as ToBrowser;
        if (m.t === 'welcome' || m.t === 'resume') { clearTimeout(slow); this.start(m); ok(); } else this.hear(m);
      };
      ws.onclose = e => this.lost(ws, e.code);
    });
  }
  private refuse: () => void = () => {};
  private lost(ws: WebSocket, code: number): void {
    if (ws !== this.ws) return;
    const was = this.connected; this.connected = false; this.ws = null; ws.onmessage = null; ws.close(); this.refuse();
    if (code === 4001) { this.ended = true; this.on.note('You opened LorCraft somewhere else. This one has stopped.', true); this.on.state(false); return; }
    if (code === BANNED) { this.ended = true; try { sessionStorage.setItem('lorcraft-why', 'You are banned from this world.'); } catch { /* private window */ } location.reload(); return; }
    if (was) this.on.state(false);
    else if (this.world && !this.extra) void hello().then(h => { if (h && !h.me && !this.connected) location.reload(); });      // the server is there, but it doesn't know us any more: log in again
    if (this.world) this.again(Math.min(8000, 500 * 2 ** this.tries++));
  }
  private timer = 0;
  private again(ms: number): void {
    if (this.ended || this.connected || !this.world || this.ws) return;
    clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.ws) void this.connect().catch(() => {}); }, ms);
  }
  private start(m: Extract<ToBrowser, { t: 'welcome' | 'resume' }>): void {
    if (m.t === 'welcome') {
      if (this.world || m.v !== VERSION) {                                       // the server restarted, or there is a newer game
        try { if (this.open.size) sessionStorage.setItem('lorcraft-open', JSON.stringify([...this.open])); } catch { /* private window */ }
        location.reload(); return;
      }
      this.world = m; this.rev = m.rev;
      for (let i = 0; i < m.columns.length; i += 2) this.changed.add(`${m.columns[i]},${m.columns[i + 1]}`);
    }
    this.connected = true; this.tries = 0; this.sentAt = '';
    for (const [name, c] of m.clothes) this.clothes.set(name, c);
    const now = new Set(m.players.map(p => p[0]));
    for (const id of this.others.keys()) if (!now.has(id)) this.others.delete(id);
    for (const [id, name] of m.players) this.arrive(id, name);
    if (m.t === 'resume') {
      for (const e of m.missed) this.hear(e);
      this.rev = m.rev;
      for (const [seq, e] of this.open) this.say({ t: 'edit', seq, e });          // built while the connection was gone
      for (const k of this.waiting.keys()) { const [cx, cz] = k.split(',').map(Number); this.say({ t: 'col', cx, cz }); }
    }
    else try {                                                                   // built just before the server restarted: send it now
      const left = JSON.parse(sessionStorage.getItem('lorcraft-open') ?? '[]') as [number, number[]][]; sessionStorage.removeItem('lorcraft-open');
      for (const [seq, e] of left) { this.open.set(seq, e); this.say({ t: 'edit', seq, e }); }
    } catch { /* nothing left */ }
    if (m.t === 'resume') { this.on.life(m); this.on.state(true); }
  }
  /** To the server, if it is there. */
  say(m: ToServer): void { if (this.connected && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  private arrive(id: number, name: string): void { if (id !== this.world.you && !this.others.has(id)) this.others.set(id, { id, name, from: null, to: null, when: 0, step: 100, x: 0, z: 0, walked: 0, pace: 0, swing: 0 }); }

  private hear(m: ToBrowser): void {
    if (m.t === 'edit') this.edited(m);
    else if (m.t === 'no') {
      this.open.delete(m.seq); const e = this.unlocked(m.e, m.seq); if (e.length) this.on.blocks(e);
      this.on.note(m.why, true);
    } else if (m.t === 'col') { const k = `${m.cx},${m.cz}`, f = this.waiting.get(k); this.waiting.delete(k); f?.(m.s); }
    else if (m.t === 'at') {
      const now = performance.now();
      for (const [id, ...p] of m.l) { const o = this.others.get(id); if (!o) continue; o.from = o.to ? this.where(o, now) : p; o.step = o.to ? Math.max(80, Math.min(250, now - o.when)) : 100; o.to = p; o.when = now; }
    } else if (m.t === 'in') { this.arrive(m.id, m.name); this.on.note(`${m.name} is here`); }
    else if (m.t === 'out') { const o = this.others.get(m.id); this.others.delete(m.id); if (o) this.on.note(`${o.name} left`); }
    else if (m.t === 'dressed') this.clothes.set(m.name, m.c);
    else if (m.t === 'go') this.on.go(m.p, m.why);
    else if (m.t === 'tell') this.on.note(m.text, m.bad);
    else if (m.t !== 'tick') this.on.life(m);
  }
  private edited(m: Edited): void {
    this.rev = m.rev;
    for (let i = 0; i < m.e.length; i += 4) this.changed.add(`${m.e[i] >> 4},${m.e[i + 2] >> 4}`);
    const own = m.by === this.world.you && this.open.delete(m.seq), e = this.unlocked(m.e, own ? m.seq : -1);
    if (e.length) this.on.blocks(e);
  }
  /** Leaves out the places where a newer change of your own is still on its way. */
  private unlocked(e: number[], seq: number): number[] {
    if (!this.mine.size) return e;
    const out: number[] = [];
    for (let i = 0; i < e.length; i += 4) { const k = cellKey(e[i], e[i + 1], e[i + 2]), s = this.mine.get(k); if (s === seq) this.mine.delete(k); if (s === undefined || s === seq) out.push(e[i], e[i + 1], e[i + 2], e[i + 3]); }
    return out;
  }

  /** Tell the server what you changed. */
  send(edits: readonly Edit[], act: Omit<Extract<ToServer, { t: 'act' }>, 't' | 'seq' | 'e'> | null = null): void {
    const seq = ++this.seq, e: number[] = [];
    for (const q of edits) { e.push(q.x, q.y, q.z, q.from, q.to); this.mine.set(cellKey(q.x, q.y, q.z), seq); this.changed.add(`${q.x >> 4},${q.z >> 4}`); }
    this.open.set(seq, e); this.say(act ? { t: 'act', seq, e, ...act } : { t: 'edit', seq, e });
  }
  /** What people changed in a column. null: nothing. */
  column(cx: number, cz: number): Promise<ColumnData> | null {
    const k = `${cx},${cz}`; if (!this.changed.has(k)) return null;
    return new Promise(ok => { this.waiting.set(k, ok); this.say({ t: 'col', cx, cz }); });
  }
  /** Where you are, at most 12 times a second and only when you moved. now: before a blow, for the server looks whether you fall. */
  place(p: Place, atOnce = false): void {
    const now = performance.now(); if (!atOnce && now - this.sentWhen < 80) return;
    const q = p.map(v => Math.round(v * 1000) / 1000) as Place, s = q.join(); if (s === this.sentAt) return;
    this.sentWhen = now; this.sentAt = this.connected ? s : ''; this.say({ t: 'at', p: q });
  }
  /** Where to draw somebody: between the last two places that were heard of. */
  where(o: Other, now: number): Place {
    const a = o.from!, b = o.to!, f = Math.min(1, (now - o.when) / o.step), m = (i: number): number => a[i] + (b[i] - a[i]) * f;
    if ((a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 > 400) return b;                 // jumped far away
    let turn = b[3] - a[3]; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    return [m(0), m(1), m(2), a[3] + turn * f, m(4), b[5]];
  }
}
