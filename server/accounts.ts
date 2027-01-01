// Names and passwords. Same rules as LorChess and LorCiv, but with Node's own scrypt instead of the argon2 package.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { isClothes } from '../src/sim/clothes.ts';
import type { PlayerRow, Store } from './store.ts';

const DAYS = 60, N = 1 << 15;
const hashPass = (pass: string, salt: Buffer): Promise<Buffer> => new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N, r: 8, p: 1, maxmem: 64 << 20 }, (e, k) => e ? no(e) : ok(k)));
const tokenHash = (t: string): string => createHash('sha256').update(t).digest('hex');
/** Two names are the same if they only differ in capitals. */
export const nameKey = (n: string): string => n.normalize('NFKC').toLowerCase();
export class Refused extends Error {}
const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** That many letters by lot, none that look alike. */
export const draw = (n: number): string => Array.from({ length: n }, () => L[randomInt(L.length)]).join('');
/** One line in the list of players that whoever runs the server sees. */
export interface Listed { id: number; name: string; admin: boolean; banned: boolean }

/** Counts events per key in the last `ms` milliseconds. */
export class Limiter {
  private readonly hits = new Map<string, number[]>();
  private readonly max: number; private readonly ms: number;
  constructor(max: number, ms: number) { this.max = max; this.ms = ms; }
  private recent(k: string): number[] { const now = Date.now(), l = (this.hits.get(k) ?? []).filter(t => now - t < this.ms); if (l.length) this.hits.set(k, l); else this.hits.delete(k); return l; }
  blocked(k: string): boolean { return this.recent(k).length >= this.max; }
  hit(k: string): void { this.hits.set(k, [...this.recent(k), Date.now()]); }
  sweep(): void { for (const k of [...this.hits.keys()]) this.recent(k); }
}

export class Accounts {
  private readonly store: Store; private code: string;
  readonly failures = new Limiter(10, 15 * 60e3); readonly joins = new Limiter(6, 60 * 60e3);
  private hashing = 0;
  constructor(store: Store, invite: string) { this.store = store; this.code = invite; }
  /** What a new player has to know. */
  get invite(): string { return this.code; }
  /** Another code: the old one stops working at once. Who has an account never needs it again. */
  newInvite(): void { const c = draw(8); this.store.setMeta('invite', c); this.code = c; }
  private knows(invite: unknown): boolean { return timingSafeEqual(Buffer.from(tokenHash(String(invite ?? '').trim().toUpperCase())), Buffer.from(tokenHash(this.code))); }

  /** Working out a password takes a tenth of a second on purpose; never let strangers start many at once. */
  private async slow<T>(f: () => Promise<T>): Promise<T> {
    if (this.hashing >= 3) throw new Refused('The server is busy. Try again in a moment.');
    this.hashing++; try { return await f(); } finally { this.hashing--; }
  }
  private check(name: unknown, pass: unknown): asserts name is string {
    if (typeof name !== 'string' || !/^[\p{L}\p{N}_-]{2,16}$/u.test(name)) throw new Refused('A name has 2 to 16 letters or digits, no spaces.');
    if (typeof pass !== 'string' || pass.length < 6 || pass.length > 128) throw new Refused('A password has at least 6 characters.');
  }
  async join(name: unknown, pass: unknown, invite: unknown, ip: string, clothes?: unknown): Promise<PlayerRow> {
    if (this.joins.blocked(ip) || this.failures.blocked(ip)) throw new Refused('Too many tries. Wait a while.');
    if (!this.knows(invite)) { this.failures.hit(ip); throw new Refused('That invite code is not right.'); }
    this.check(name, pass);
    if (this.store.one('SELECT id FROM players WHERE key = ?', nameKey(name))) throw new Refused('That name is taken.');
    this.joins.hit(ip);
    const salt = randomBytes(16), hash = await this.slow(() => hashPass(pass as string, salt));
    if (!this.knows(invite)) throw new Refused('That invite code is not right.');              // there was a new one just now
    const first = !this.store.one('SELECT id FROM players LIMIT 1');                           // whoever joins first runs the server
    try { this.store.run('INSERT INTO players (name, key, pass, admin, created, look) VALUES (?, ?, ?, ?, ?, ?)', name.normalize('NFC'), nameKey(name), `${salt.toString('hex')}:${hash.toString('hex')}`, first ? 1 : 0, Date.now(), isClothes(clothes) ? JSON.stringify(clothes) : null); }
    catch { throw new Refused('That name is taken.'); }
    return this.store.one<PlayerRow>('SELECT * FROM players WHERE key = ?', nameKey(name))!;
  }
  async login(name: unknown, pass: unknown, ip: string): Promise<PlayerRow> {
    const wrong = new Refused('Wrong name or password.');
    if (typeof name !== 'string' || typeof pass !== 'string' || name.length > 40 || pass.length > 128) throw wrong;
    const who = `name ${nameKey(name)} ${ip}`;
    if (this.failures.blocked(ip) || this.failures.blocked(who)) throw new Refused('Too many wrong tries. Wait 15 minutes.');
    const p = this.store.one<PlayerRow>('SELECT * FROM players WHERE key = ?', nameKey(name)), [salt, hash] = (p?.pass ?? `${'00'.repeat(16)}:${'00'.repeat(32)}`).split(':');
    const got = await this.slow(() => hashPass(pass, Buffer.from(salt, 'hex')));               // also for unknown names: takes the same time
    if (!timingSafeEqual(got, Buffer.from(hash, 'hex')) || !p) { this.failures.hit(ip); this.failures.hit(who); throw wrong; }
    if (this.store.one('SELECT id FROM players WHERE id = ? AND banned = 1', p.id)) throw new Refused('You are banned from this world.');       // only who knows the password hears it
    return p;
  }
  players(): Listed[] { return this.store.all<{ id: number; name: string; admin: number; banned: number }>('SELECT id, name, admin, banned FROM players ORDER BY admin DESC, banned, name COLLATE NOCASE').map(p => ({ id: p.id, name: p.name, admin: p.admin === 1, banned: p.banned === 1 })); }
  /** Their things, their place and what they built stay as they are. They know the invite code, so there is a new one. */
  ban(id: unknown, on: unknown): void {
    const p = typeof id === 'number' ? this.store.one<PlayerRow>('SELECT * FROM players WHERE id = ?', id) : undefined; if (!p || typeof on !== 'boolean') throw new Refused('There is no such player.');
    if (p.admin) throw new Refused('Whoever runs the server can\'t be banned.');
    if (on === (p.banned === 1)) return;
    this.store.together(() => { this.store.run('UPDATE players SET banned = ? WHERE id = ?', on ? 1 : 0, p.id); if (on) this.store.run('DELETE FROM sessions WHERE player = ?', p.id); });
    if (on) this.newInvite();
  }
  /** A new password, by whoever runs the server (npm run password -- NAME NEW). */
  async setPassword(name: string, pass: string): Promise<void> {
    this.check(name, pass); const p = this.store.one<PlayerRow>('SELECT * FROM players WHERE key = ?', nameKey(name)); if (!p) throw new Refused(`Nobody is called ${name}.`);
    const salt = randomBytes(16), hash = await hashPass(pass, salt);
    this.store.run('UPDATE players SET pass = ? WHERE id = ?', `${salt.toString('hex')}:${hash.toString('hex')}`, p.id); this.store.run('DELETE FROM sessions WHERE player = ?', p.id);
  }

  /** The secret for the browser's cookie. The database only has its fingerprint. */
  open(p: PlayerRow): string {
    const t = randomBytes(32).toString('base64url');
    this.store.run('DELETE FROM sessions WHERE expires < ?', Date.now());
    this.store.run('INSERT INTO sessions VALUES (?, ?, ?)', tokenHash(t), p.id, Date.now() + DAYS * 86400e3);
    return t;
  }
  who(token: string | undefined): PlayerRow | null {
    if (!token) return null;
    return this.store.one<PlayerRow>('SELECT p.* FROM sessions s JOIN players p ON p.id = s.player WHERE s.token = ? AND s.expires > ? AND p.banned = 0', tokenHash(token), Date.now()) ?? null;
  }
  shut(token: string | undefined): void { if (token) this.store.run('DELETE FROM sessions WHERE token = ?', tokenHash(token)); }
  static readonly seconds = DAYS * 86400;
}
