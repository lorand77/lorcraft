// Saving for the structure designer, as part of Vite's servers, dev and preview (milestone 1; the game server takes over in
// milestone 3). Designs go to designs/<name>.json, the building ground to data/build-world.json, changes in a generated world
// to data/world-<name>.json.
import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, Server } from 'node:http';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import type { Duplex } from 'node:stream';
import type { Connect, Plugin } from 'vite';

export const NAME = /^[a-z0-9][a-z0-9-]{0,48}$/;
const MAX_BYTES = 32 * 1024 * 1024;

async function body(req: IncomingMessage): Promise<string> {
  const parts: Buffer[] = []; let n = 0;
  for await (const c of req) { n += (c as Buffer).length; if (n > MAX_BYTES) throw new Error('too big'); parts.push(c as Buffer); }
  const text = Buffer.concat(parts).toString('utf8');
  if ((JSON.parse(text) as { format?: number }).format !== 1) throw new Error('not a LorCraft file');
  return text;
}
/** Write beside the old file first, so a crash can't leave half a file. */
async function safeWrite(file: string, text: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
}
/** The file's version: when it was last written ("0" = not there yet). */
const version = async (file: string): Promise<string> => { try { return String((await stat(file)).mtimeMs); } catch { return '0'; } };

/** The throwaway worlds for trying out designs (server/trial.ts): each is a process of its own and ends by itself a minute after the last one left. */
const TRIES = 3;
class Tries {
  private readonly all = new Map<string, { p: ChildProcess; port: Promise<number> }>(); private readonly deep = new Map<string, number>();
  private readonly root: string; private readonly designs: string;
  constructor(root: string, designs: string) { this.root = root; this.designs = designs; process.on('exit', () => { for (const t of this.all.values()) t.p.kill(); }); }
  /** Where the world for this design listens. Starts it, if it isn't there. */
  port(name: string): Promise<number> {
    const old = this.all.get(name), file = join(this.designs, `${name}.json`); if (old) return old.port;
    if (!NAME.test(name) || !existsSync(file)) return Promise.reject(new Error(`There is no saved design called "${name}".`));
    if (this.all.size >= TRIES) return Promise.reject(new Error(`${TRIES} designs are being tried out already. Close one of those windows and wait a minute.`));
    const p = fork(join(this.root, 'server/trial.ts'), [name, file, String(this.deep.get(name) ?? '')], { cwd: this.root, execArgv: [] });
    const port = new Promise<number>((ok, no) => {
      p.on('message', (m: { port?: number; deep?: number | null; error?: string }) => { if (m.port) ok(m.port); if (typeof m.deep === 'number') this.deep.set(name, m.deep); else if (m.deep === null) this.deep.delete(name); if (m.error) no(new Error(`"${name}" can't be tried out: ${m.error}`)); });
      p.on('error', no); p.on('exit', () => { if (this.all.get(name)?.p === p) this.all.delete(name); no(new Error('The test world stopped.')); });
    });
    port.catch(() => {}); this.all.set(name, { p, port }); return port;
  }
}
/** Does this come from our own page? */
const ours = (req: IncomingMessage): boolean => { try { return new URL(req.headers.origin ?? '').host === req.headers.host; } catch { return false; } };

export function designStore(): Plugin {
  const attach = (server: { middlewares: Connect.Server; config: { root: string; logger: { warn(s: string): void } }; httpServer: unknown }): void => {
      const root = process.env.LORCRAFT_DATA ?? server.config.root;             // tests save somewhere else
      const designs = join(root, 'designs'), backedUp = new Set<string>(), tries = new Tries(server.config.root, designs);
      // The live connection of somebody who tries out a design goes on to its world, byte for byte.
      (server.httpServer as Server | null)?.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const url = new URL(req.url ?? '/', 'http://x'); if (url.pathname !== '/live') return; socket.on('error', () => socket.destroy()); if (!ours(req)) { socket.destroy(); return; }
        tries.port(url.searchParams.get('try') ?? '').then(port => {
          const to = connect(port, '127.0.0.1', () => { let h = `GET ${req.url} HTTP/1.1\r\n`; for (let i = 0; i < req.rawHeaders.length; i += 2) h += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`; to.write(`${h}\r\n`); to.write(head); to.pipe(socket); socket.pipe(to); });
          to.on('error', () => socket.destroy()); to.on('close', () => socket.destroy()); socket.on('close', () => to.destroy());
        }, () => socket.destroy());
      });
      server.middlewares.use('/api', async (req, res) => {
        const send = (code: number, text: string, v = ''): void => { res.statusCode = code; res.setHeader('content-type', 'application/json'); if (v) res.setHeader('x-version', v); res.end(text); };
        try {
          const path = (req.url ?? '').split('?')[0], put = req.method === 'PUT';
          const named = path.startsWith('/world/') && NAME.test(path.slice(7)) ? path.slice(7) : '', world = join(root, 'data', named ? `world-${named}.json` : 'build-world.json');
          if ((path === '/world' || named) && !put) {
            const v = await version(world);
            send(200, v === '0' ? 'null' : await readFile(world, 'utf8'), v);
          } else if (path === '/world' || named) {
            const text = await body(req);
            if (req.headers['x-version'] !== await version(world)) return send(409, '{"error":"changed in another window"}');
            if (!backedUp.has(world)) { backedUp.add(world); await copyFile(world, world.replace('.json', '.backup.json')).catch(() => {}); }  // once per start
            await safeWrite(world, text);
            send(200, '{}', await version(world));
          } else if (path === '/designs') {
            const files = (await readdir(designs).catch(() => [])).filter(f => f.endsWith('.json') && NAME.test(f.slice(0, -5))).sort();
            const list = [];
            for (const f of files) try {
              const d = JSON.parse(await readFile(join(designs, f), 'utf8')) as { site: string; size: number[] };
              list.push({ name: f.slice(0, -5), site: d.site, size: d.size });
            } catch { server.config.logger.warn(`Skipped a damaged design: ${f}`); }
            send(200, JSON.stringify(list));
          } else if (path.startsWith('/designs/') && NAME.test(path.slice(9))) {
            const file = join(designs, `${path.slice(9)}.json`);
            if (put) { await safeWrite(file, await body(req)); send(200, '{}'); }
            else send(200, await readFile(file, 'utf8'));
          } else if (path.startsWith('/try/') && req.method === 'POST') {
            if (!ours(req)) return send(403, '{"error":"Not from here."}');
            try { await tries.port(path.slice(5)); send(200, '{}'); } catch (e) { send(400, JSON.stringify({ error: (e as Error).message })); }
          } else if (path === '/hello') send(200, '{"online":false}');                       // no game server here
          else send(404, '{"error":"not found"}');
        } catch (e) { send(400, JSON.stringify({ error: String(e) })); }
      });
  };
  return { name: 'lorcraft-design-store', configureServer: attach, configurePreviewServer: attach };
}
