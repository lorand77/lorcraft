// Everybody who is playing right now: who is where, who changes what. The server decides; browsers only ask.
import { randomBytes } from 'node:crypto';
import { WebSocket } from 'ws';
import { MAX_Y, MIN_Y } from '../src/gen/land.ts';
import { isClothes } from '../src/sim/clothes.ts';
import { BANNED, MAX_EDIT, VERSION, type Dressed, type Edited, type Mode, type Place, type ToBrowser, type ToServer } from '../src/net/protocol.ts';
import { idOf } from '../src/world/blocks.ts';
import { Trouble } from './health.ts';
import type { PlayerRow, Store } from './store.ts';
import { Survival, type Rules } from './survival.ts';
import { HALF, type ServerWorld } from './world.ts';

const SPEED = 45, ON_FOOT = 9;                    // blocks a second; flying fast is 24, running 5.8
const FAR = 220;                                  // how far away you may change blocks. In survival: survival.ts, an arm's length.
const KEEP = 20000;                               // this many changes are remembered for browsers that lost the connection
/** Something our own browser code would never send. */
class Nonsense extends Error {}
interface Player { id: number; name: string; ws: WebSocket; at: Place | null; when: number; moved: boolean; saved: boolean; alive: boolean; budget: number; talk: number; refilled: number; slack: number; /** Trying out a design (trial.ts): builds freely while the others live. */ free: boolean; /** Just moved by the server: what the browser says is old until it is there. */ sentTo: number }

export class Live {
  readonly epoch = randomBytes(6).toString('hex');
  private rev = 0;
  private readonly recent: Edited[] = []; private recentSize = 0;
  private readonly players = new Map<number, Player>();
  private readonly world: ServerWorld; private readonly store: Store; private readonly timers: NodeJS.Timeout[];

  /** For /api/health: do saving and the game itself keep failing? */
  readonly saving = new Trouble(); readonly ticking = new Trouble();
  /** null: everybody builds freely. */
  readonly life: Survival | null;

  constructor(world: ServerWorld, store: Store, mode: Mode = 'build', rules: Rules = { death: 'grave', test: false }) {
    this.world = world; this.store = store;
    this.life = mode === 'survival' ? new Survival(world, store, {
      send: (id, m) => { const p = this.players.get(id); if (p) this.send(p, m); }, tell: m => this.tell(m),
      commit: (by, seq, e, log) => this.commit(by, seq, e, log), refuse: (id, seq, e, why) => { const p = this.players.get(id); if (p) this.refuse(p, seq, e, why); },
      place: id => this.players.get(id)?.at ?? null, move: (id, q, why) => { const p = this.players.get(id); if (p) this.put(p, q, why); },
    }, rules) : null;
    let last = performance.now();
    this.timers = [setInterval(() => { const now = performance.now(), dt = Math.min(1, (now - last) / 1000); last = now; try { this.life?.tick(dt); } catch (e) { this.ticking.failed(); console.error(e); } }, 100), setInterval(() => this.tellPlaces(), 100), setInterval(() => this.heartbeat(), 5000)];
  }
  get online(): number { return this.players.size; }
  /** Writes blocks, bags and animals, all together. */
  save(all = false): void { const l = this.life; let wrote = false;
    try { this.world.save(l && (l.due() || all) ? () => { wrote = true; l.write(all); } : null); } catch (e) { this.saving.failed(); if (wrote) l!.unwrite(); throw e; } }
  private send(p: Player, m: ToBrowser): void { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(m)); }
  private tell(m: ToBrowser, not?: Player): void { const s = JSON.stringify(m); for (const p of this.players.values()) if (p !== not && p.ws.readyState === WebSocket.OPEN) p.ws.send(s); }
  private list(): [number, string][] { return [...this.players.values()].map(p => [p.id, p.name]); }

  /** Who chose what to wear. */
  private clothes(): Dressed[] { return this.store.all<{ name: string; look: string }>('SELECT name, look FROM players WHERE look IS NOT NULL').flatMap(p => { const c: unknown = JSON.parse(p.look); return isClothes(c) ? [[p.name, c]] : []; }); }

  /** epoch and rev: what the browser already has, after a lost connection. */
  join(ws: WebSocket, row: PlayerRow, epoch: string, rev: number, free = false): void {
    if (free && this.life?.bodies.has(row.id)) this.life.leave(row.id, () => this.save(true));      // the old window is still there: while it counts, what is in the hand can fall on the ground
    const old = this.players.get(row.id);
    if (old) { this.players.delete(row.id); old.ws.close(4001, 'opened somewhere else'); }
    const p: Player = { id: row.id, name: row.name, ws, at: old?.at ?? (row.at ? JSON.parse(row.at) as Place : null), when: Date.now(), moved: true, saved: true, alive: true, budget: MAX_EDIT * 2, talk: 400, refilled: Date.now(), slack: 30, free, sentTo: 0 }, start = this.life?.rules.trial?.start; if (start && !free && p.at && p.at[5] & 1) p.at = start();      // back on their feet
    this.players.set(p.id, p); const life = free ? null : this.life?.join(p.id, p.name, row.admin === 1, row.life) ?? null;
    const first = this.recent[0]?.rev ?? this.rev + 1;
    if (epoch === this.epoch && rev <= this.rev && rev >= first - 1) this.send(p, { t: 'resume', rev: this.rev, you: p.id, players: this.list(), clothes: this.clothes(), missed: this.recent.filter(e => e.rev > rev), life });
    else this.send(p, { t: 'welcome', v: VERSION, epoch: this.epoch, rev: this.rev, you: p.id, name: p.name, admin: row.admin === 1, world: this.world.name, houses: this.world.houses, at: p.at, columns: this.world.changedList(), players: this.list(), clothes: this.clothes(), mode: this.life && !free ? 'survival' : 'build', life });
    if (!old) { this.tell({ t: 'in', id: p.id, name: p.name }, p); const c = this.clothes().find(q => q[0] === p.name); if (c) this.tell({ t: 'dressed', name: c[0], c: c[1] }, p); }
    for (const o of this.players.values()) o.moved = true;                      // so the new one hears where everybody is
    ws.on('pong', () => { p.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('message', (d, binary) => { try { if (binary) throw new Nonsense('binary'); this.hear(p, JSON.parse(d.toString()) as ToServer); } catch (e) { if (!(e instanceof Nonsense || e instanceof SyntaxError)) console.error(e); ws.close(4002, 'nonsense'); } });
    ws.on('close', () => { if (this.stopped) return; this.out(p); });
  }
  private out(p: Player): void { this.savePlace(p); if (this.players.get(p.id) === p) { try { this.life?.leave(p.id, () => this.save(true)); } catch (e) { console.error(e); } this.players.delete(p.id); this.tell({ t: 'out', id: p.id }); } }
  here(id: number): boolean { return this.players.has(id); }
  /** Out of the game at once, not when their browser agrees: until then it could go on sending. */
  ban(id: number): void { const p = this.players.get(id); if (p) { this.out(p); p.ws.close(BANNED, 'banned'); } }

  private hear(p: Player, m: ToServer): void {
    const now = Date.now(), dt = (now - p.refilled) / 1000; p.refilled = now; p.alive = true;
    p.budget = Math.min(MAX_EDIT * 2, p.budget + dt * 1500); p.talk = Math.min(400, p.talk + dt * 200);
    if (--p.talk < 0) { p.ws.close(4003, 'too fast'); return; }
    if (this.players.get(p.id) !== p) return;                                   // replaced by a newer window
    if (m.t === 'edit') this.edit(p, m.seq, m.e);
    else if (m.t === 'at') this.move(p, m.p, now);
    else if (m.t === 'col') {
      if (!Number.isInteger(m.cx) || !Number.isInteger(m.cz) || Math.abs(m.cx) > HALF >> 4 || Math.abs(m.cz) > HALF >> 4) throw new Nonsense('col');
      this.send(p, { t: 'col', cx: m.cx, cz: m.cz, s: this.world.sections(m.cx, m.cz) });
    } else if (m.t === 'dress') {
      if (!isClothes(m.c)) throw new Nonsense('dress');
      p.talk -= 5; this.store.run('UPDATE players SET look = ? WHERE id = ?', JSON.stringify(m.c), p.id); this.tell({ t: 'dressed', name: p.name, c: m.c });
    } else if (p.free) { const w = m.t === 'say' ? String(m.text).split(' ') : []; if (w[0] === '/again') this.life?.again(p.id, w[1]); }
    else if (!this.life?.hear(p.id, m)) throw new Nonsense('unknown');
  }
  private move(p: Player, q: Place, now: number): void {
    if (!Array.isArray(q) || q.length !== 6 || !q.every(Number.isFinite) || Math.abs(q[0]) > HALF || Math.abs(q[2]) > HALF || q[1] < MIN_Y - 10 || q[1] > MAX_Y + 400) throw new Nonsense('at');
    const s = (now - p.when) / 1000; p.when = now;
    if (p.at && p.sentTo) {                                                       // on its way to where the server put it
      const far = Math.hypot(q[0] - p.at[0], q[1] - p.at[1], q[2] - p.at[2]); if (far > .5 && now - p.sentTo < 1000) return;      // sent before the browser heard of it: it would wake whoever just lay down
      if (far < 6) p.sentTo = 0; else { if (now - p.sentTo > 2000) this.put(p, p.at, ''); return; }
    }
    if (p.at) {
      const d = Math.sqrt((q[0] - p.at[0]) ** 2 + (q[2] - p.at[2]) ** 2);
      const foot = this.life && !p.free; p.slack = Math.min(foot ? 40 : 90, p.slack + s * (foot ? this.life!.horses.pace(p.id) ?? this.life!.boats.pace(p.id) ?? ON_FOOT : SPEED)) - d;                          // room for a slow connection that sends in bursts
      if (p.slack < 0) { p.slack = 0; this.put(p, p.at, 'The server put you back: that was too far, too fast.'); return; }
      this.life?.moved(p.id, d);
    }
    p.at = [q[0], q[1], q[2], q[3], q[4], q[5] & 3]; p.moved = true; p.saved = false;
  }
  /** Puts everybody somewhere: 0, 1, 2... are the players. */
  bring(to: (k: number) => Place): void { let k = 0; for (const p of this.players.values()) this.put(p, to(k++), ''); }
  private put(p: Player, at: Place, why: string): void { p.at = at; p.sentTo = Date.now(); p.slack = 30; p.moved = true; p.saved = false; this.send(p, { t: 'go', p: at, why }); }
  private edit(p: Player, seq: number, e: number[]): void {
    if (!Number.isInteger(seq) || !Array.isArray(e) || !e.length || e.length % 5 || e.length > MAX_EDIT * 5 || !e.every(Number.isInteger)) throw new Nonsense('edit');
    p.budget -= e.length / 5;
    let why = this.life && !p.free ? 'The connection was gone, so that did not count' : p.budget < 0 ? 'Too many blocks at once. Wait a little.' : null;
    if (p.budget < 0) p.budget = 0;
    if (!why && !p.at) why = 'Where are you?';
    for (let i = 0; i < e.length && !why; i += 5) if (Math.abs(e[i] - p.at![0]) > FAR || Math.abs(e[i + 2] - p.at![2]) > FAR) why = 'Too far away';
    why ??= this.life ? this.life.commit(p.id, seq, e) : this.commit(p.id, seq, e);
    if (why) this.refuse(p, seq, e, why);
    else if (p.free) for (let i = 0; i < e.length; i += 5) if (idOf(e[i + 3]) !== idOf(e[i + 4])) this.life?.forget(e[i], e[i + 1], e[i + 2], e[i + 3]);
  }
  private refuse(p: Player, seq: number, e: number[], why: string): void {
    const real: number[] = [];
    for (let i = 0; i < e.length; i += 5) if (this.world.inside(e[i], e[i + 1], e[i + 2]) && p.at && Math.abs(e[i] - p.at[0]) <= FAR + 200 && Math.abs(e[i + 2] - p.at[2]) <= FAR + 200) real.push(e[i], e[i + 1], e[i + 2], this.world.get(e[i], e[i + 1], e[i + 2]));
    this.send(p, { t: 'no', seq, e: real, why });
  }
  /** Changes blocks and tells everybody. Returns why not. */
  commit(by: number, seq: number, e: number[], log = true): string | null {
    const why = this.world.change(e, by, log); if (why) return why;
    const out: number[] = []; for (let i = 0; i < e.length; i += 5) out.push(e[i], e[i + 1], e[i + 2], e[i + 4]);
    const m: Edited = { t: 'edit', rev: ++this.rev, by, seq, e: out };
    this.recent.push(m); this.recentSize += out.length / 4;
    while (this.recentSize > KEEP && this.recent.length > 1) this.recentSize -= this.recent.shift()!.e.length / 4;
    this.tell(m);                                                               // also to the sender: that is the "yes"
    return null;
  }

  private tellPlaces(): void {
    const l = [...this.players.values()].filter(p => p.moved && p.at);
    for (const p of l) p.moved = false;
    if (l.length && this.players.size > 1) this.tell({ t: 'at', l: l.map(p => { const q = p.at!.map(v => Math.round(v * 1000) / 1000) as Place; q[5] |= this.life?.flags(p.id) ?? 0; return [p.id, ...q]; }) });
  }
  private stopped = false; private beats = 0;
  private heartbeat(): void {
    this.tell({ t: 'tick' });
    if (++this.beats % 3) return;                                               // every 15 seconds
    for (const p of [...this.players.values()]) { if (!p.alive) p.ws.terminate(); else { p.alive = false; p.ws.ping(); } this.savePlace(p); }
  }
  private savePlace(p: Player): void { if (!p.saved && p.at) try { this.store.run('UPDATE players SET at = ? WHERE id = ?', JSON.stringify(p.at), p.id); p.saved = true; } catch (e) { console.error(e); } }      // later again
  stop(): void { for (const t of this.timers) clearInterval(t); this.stopped = true;
    try { this.life?.closeAll(); this.save(true); } finally { for (const p of this.players.values()) { this.savePlace(p); p.ws.close(1012, 'the server restarts'); } } }
}
