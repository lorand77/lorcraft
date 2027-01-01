// The game server: the page itself, accounts, saved designs, and the live connection. Behind Caddy on the real machine.
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { MAX_MESSAGE, type Mode, type People, type Pvp } from '../src/net/protocol.ts';
import { CITY_DESIGNS } from '../src/gen/city.ts';
import { inWorld, WORLD_DESIGNS } from '../src/gen/generate.ts';
import { fileToDesign, type DesignFile } from '../src/world/design.ts';
import { Accounts, draw, Limiter, Refused } from './accounts.ts';
import { Build, unwell } from './health.ts';
import { Live } from './live.ts';
import { checkLand } from './sameLand.ts';
import { Store, type PlayerRow } from './store.ts';
import { ServerWorld } from './world.ts';

export interface Options { data: string; designs: string; dist: string; port: number; host: string; world?: string; quiet?: boolean; mode?: Mode; death?: 'grave' | 'keep'; test?: boolean; /** Where players may hurt each other, until whoever runs the server chooses in the settings. */ pvp?: Pvp; /** Compare the land with its fingerprints (sameLand.ts), and refuse to start if it has changed. */ land?: boolean }
/** The server would show other land than the one people built on. */
export class LandChanged extends Error {}
export interface Running { port: number; invite: string; store: Store; world: ServerWorld; live: Live; stop(): Promise<void> }
const NAME = /^[a-z0-9][a-z0-9-]{0,48}$/, COOKIE = 'lorcraft';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const cookie = (req: IncomingMessage): string | undefined => req.headers.cookie?.split(/; */).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
/** Caddy runs on the same machine and says who is really asking; from anybody else that header means nothing. */
const near = (req: IncomingMessage): boolean => /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? '');
const ipOf = (req: IncomingMessage): string => (near(req) && String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim()) || req.socket.remoteAddress || '?';
const secure = (req: IncomingMessage): boolean => near(req) && req.headers['x-forwarded-proto'] === 'https';
/** Requests that change something must come from our own page. */
const ours = (req: IncomingMessage): boolean => { try { return new URL(req.headers.origin ?? '').host === req.headers.host; } catch { return false; } };

async function body(req: IncomingMessage, max: number): Promise<Record<string, unknown>> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new Refused('Not understood.');
  const parts: Buffer[] = []; let n = 0;
  for await (const c of req) { n += (c as Buffer).length; if (n > max) throw new Refused('That is too big.'); parts.push(c as Buffer); }
  const v = JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
  if (!v || typeof v !== 'object') throw new Refused('Not understood.');
  return v as Record<string, unknown>;
}

export async function startServer(o: Options): Promise<Running> {
  mkdirSync(o.data, { recursive: true });
  const say = (s: string): void => { if (!o.quiet) console.log(s); };
  const store = new Store(o.data);
  let invite = store.meta('invite'); if (!invite) store.setMeta('invite', invite = draw(8));
  const readDesign = (n: string): DesignFile & { by?: string } => JSON.parse(readFileSync(join(o.designs, `${n}.json`), 'utf8')) as DesignFile;
  const designNames = (): string[] => existsSync(o.designs) ? readdirSync(o.designs).filter(f => f.endsWith('.json') && NAME.test(f.slice(0, -5))).map(f => f.slice(0, -5)).sort() : [];
  const houses = designNames().flatMap(n => { try { const d = readDesign(n); fileToDesign(d); return inWorld(n, d.site) ? [d] : []; } catch { say(`Skipped a damaged design: ${n}`); return []; } });
  const fresh = !store.meta('world');
  const world = new ServerWorld(store, o.world || draw(24), houses);
  // Before anything else is written, and before anybody can build in the wrong place.
  const other = o.land ? checkLand(store, world.maker) : null;
  if (other) { store.close(); throw new LandChanged(`NOT STARTED. The land of this world is no longer the same: ${other}. What to do: docs/operations.md, "When the land has changed".`); }
  const live = new Live(world, store, o.mode ?? 'survival', { death: o.death ?? 'grave', test: o.test ?? false, pvp: o.pvp ?? 'on', design: n => { try { return NAME.test(n) ? readDesign(n) : null; } catch { return null; } } }), accounts = new Accounts(store, invite), saves = new Limiter(60, 10 * 60e3);
  // A world keeps the designs of its first start for good, so a forgotten one can never be added.
  const lacks = WORLD_DESIGNS.filter(n => !world.houses.some(d => d.name === n));
  if (lacks.length) say(`WARNING: this world ${fresh ? 'begins' : 'began'} without ${lacks.join(', ')}, so they will never appear in it${CITY_DESIGNS.some(n => lacks.includes(n)) ? ' (a lost city without pyramids)' : ''}. Only a new world can have them: see "Trying a new world" in docs/operations.md.`);

  const build = new Build(o.dist);
  /** What whoever runs the server sees of the others. */
  const people = (): People => ({ invite: accounts.invite, players: accounts.players().map(p => ({ ...p, here: live.here(p.id) })) });
  const api = async (path: string, req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = (code: number, v: unknown, more: Record<string, string> = {}): void => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...more }); res.end(JSON.stringify(v)); };
    if (req.method === 'GET' && path === '/health') {
      const why = unwell(store, live, build, o.data); if (why) console.error(`${new Date().toISOString()} ERROR health.failed ${why}`);
      return send(why ? 503 : 200, { ok: !why });
    }
    const me = accounts.who(cookie(req)), about = (p: PlayerRow | null): unknown => p && { name: p.name, admin: p.admin === 1 };
    const keep = (t: string, age: number): Record<string, string> => ({ 'set-cookie': `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure(req) ? '; Secure' : ''}` });
    if (req.method === 'GET') {
      if (path === '/hello') return send(200, { online: true, me: about(me) });
      if (!me) return send(401, { error: 'Log in first.' });
      if (path === '/players') return me.admin ? send(200, people()) : send(403, { error: 'Only for whoever runs the server.' });
      if (path === '/designs') return send(200, designNames().flatMap(n => { try { const d = readDesign(n); return [{ name: n, site: d.site, size: d.size, by: d.by }]; } catch { return []; } }));
      if (path.startsWith('/designs/') && NAME.test(path.slice(9)) && existsSync(join(o.designs, `${path.slice(9)}.json`))) return send(200, readDesign(path.slice(9)));
      return send(404, { error: 'Not found.' });
    }
    if (!ours(req)) return send(403, { error: 'Not from here.' });
    if (req.method === 'POST' && (path === '/login' || path === '/join')) {
      const b = await body(req, 4096), p = path === '/login' ? await accounts.login(b.name, b.password, ipOf(req)) : await accounts.join(b.name, b.password, b.invite, ipOf(req), b.clothes);
      return send(200, { me: about(p) }, keep(accounts.open(p), Accounts.seconds));
    }
    if (req.method === 'POST' && path === '/logout') { accounts.shut(cookie(req)); return send(200, {}, keep('', 0)); }
    if (!me) return send(401, { error: 'Log in first.' });
    if (req.method === 'POST' && (path === '/ban' || path === '/invite')) {
      if (!me.admin) return send(403, { error: 'Only for whoever runs the server.' });
      const b = await body(req, 1024); if (path === '/invite') accounts.newInvite(); else { accounts.ban(b.id, b.on); if (b.on) live.ban(b.id as number); }
      return send(200, people());
    }
    if (req.method === 'PUT' && path.startsWith('/designs/') && NAME.test(path.slice(9))) {
      const n = path.slice(9), file = join(o.designs, `${n}.json`), b = await body(req, 2 << 20) as unknown as DesignFile;
      if (saves.blocked(me.key)) throw new Refused('You saved a lot just now. Wait a few minutes.');
      try { fileToDesign(b); } catch { throw new Refused('That is not a design.'); }
      if (existsSync(file)) { const by = readDesign(n).by; if (by !== me.name && !me.admin) throw new Refused(`"${n}" belongs to ${by ?? 'the server'}. Choose another name.`); }
      else if (designNames().length >= 500) throw new Refused('There are too many designs.');
      saves.hit(me.key);
      const by = existsSync(file) ? readDesign(n).by ?? undefined : me.name;
      mkdirSync(o.designs, { recursive: true });
      writeFileSync(`${file}.tmp`, JSON.stringify({ format: 1, name: n, site: String(b.site).slice(0, 20), size: b.size, palette: b.palette, runs: b.runs, by })); renameSync(`${file}.tmp`, file);
      return send(200, {});
    }
    send(404, { error: 'Not found.' });
  };

  const root = resolve(o.dist);
  const page = (path: string, req: IncomingMessage, res: ServerResponse): void => {
    const file = resolve(root, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(root + sep) || !TYPES[extname(file)] || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
    const host = req.headers.host ?? '';
    res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-security-policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' ws://${host} wss://${host}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` });
    if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
  };

  const server = createServer((req, res) => {
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    let path = '/'; try { path = decodeURIComponent((req.url ?? '/').split('?')[0]); } catch { /* the start page */ }
    if (path.startsWith('/api/')) api(path.slice(4), req, res).catch((e: unknown) => {
      if (!(e instanceof Refused) && !(e instanceof SyntaxError)) console.error(e);
      if (!res.headersSent) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: e instanceof Refused ? e.message : 'Something went wrong on the server.' })); } else res.end();
    });
    else if (req.method === 'GET' || req.method === 'HEAD') page(path, req, res);
    else { res.writeHead(405); res.end(); }
  });
  server.requestTimeout = 30000; server.headersTimeout = 15000;
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const url = new URL(req.url ?? '/', 'http://x'), me = accounts.who(cookie(req));
    if (url.pathname !== '/live' || !ours(req) || !me) { socket.end(`HTTP/1.1 ${me ? 403 : 401} No\r\nConnection: close\r\n\r\n`); return; }
    sockets.handleUpgrade(req, socket, head, ws => live.join(ws, me, url.searchParams.get('epoch') ?? '', Number(url.searchParams.get('rev') ?? -1)));
  });

  const guard = (what: string, f: () => void) => (): void => { try { f(); } catch (e) { console.error(`${what} failed, trying again:`, e); } };
  const timers = [setInterval(guard('Saving', () => live.save()), 1000),
    setInterval(guard('Backup', () => { live.save(true); const n = store.backup(); if (n) say(`Backup: ${n}`); }), 60 * 60e3),
    setInterval(() => { accounts.failures.sweep(); accounts.joins.sweep(); saves.sweep(); }, 60e3)];
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(o.port, o.host, ok); });
  const port = (server.address() as AddressInfo).port;
  return { port, get invite() { return accounts.invite; }, store, world, live, stop: async () => {
    for (const t of timers) clearInterval(t);
    guard('Saving', () => live.stop())(); guard('Saving', () => world.save())();                     // if bags or animals can't be saved, at least the blocks
    guard('Backup', () => { store.backup(); })();
    sockets.close(); await new Promise<void>(ok => { server.close(() => ok()); setTimeout(() => server.closeAllConnections(), 300); });
    store.close();
  } };
}
