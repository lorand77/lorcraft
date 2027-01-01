// How much work and how much data are N players? Starts a real server on temporary data, lets N players walk, dig and talk,
// and measures. Run: npm run load -- 3 (players) 30 (seconds). The numbers in docs/setup.md come from here.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import type { ToBrowser } from '../src/net/protocol.ts';

const N = Math.min(50, Number(process.argv[2] ?? 3)), S = Number(process.argv[3] ?? 30), root = join(import.meta.dirname, '..'), dir = mkdtempSync(join(tmpdir(), 'lorcraft-load-')), port = 5192, base = `http://127.0.0.1:${port}`;
mkdirSync(join(dir, 'dist')); writeFileSync(join(dir, 'dist', 'index.html'), 'x');
const server = spawn('node', ['server/main.ts', '--test'], { cwd: root, env: { ...process.env, PORT: String(port), LORCRAFT_WORLD: 'lorcraft', LORCRAFT_DATA: join(dir, 'data'), LORCRAFT_DIST: join(dir, 'dist') } }); let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
const wait = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
try {
  while (!/new players: \w+/.test(log)) await wait(50);
  const invite = /new players: (\w+)/.exec(log)![1], tick = Number(execFileSync('getconf', ['CLK_TCK'])), cpu = (): number => { const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (Number(f[11]) + Number(f[12])) / tick; };
  const memory = (): number => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))![1]) / 1024;
  let down = 0, up = 0, first = 0; const by = new Map<string, number>(), idle = memory(), all: WebSocket[] = [];
  for (let i = 0; i < N; i++) {
    const r = await fetch(`${base}/api/join`, { method: 'POST', body: JSON.stringify({ name: `P${i}`, password: 'secret1', invite }), headers: { 'content-type': 'application/json', origin: base, 'x-forwarded-for': `10.0.0.${i + 1}` } }); if (!r.ok) throw new Error(await r.text());
    const ws = new WebSocket(`ws://127.0.0.1:${port}/live`, { headers: { cookie: r.headers.get('set-cookie')!.split(';')[0], origin: base } }); all.push(ws);
    ws.on('message', d => { const n = (d as Buffer).length, t = (JSON.parse(d.toString()) as ToBrowser).t; down += n; by.set(t, (by.get(t) ?? 0) + n); if (t === 'welcome') first = Math.max(first, n); });
    await new Promise<void>((ok, no) => { ws.on('open', () => ok()); ws.on('error', no); });
  }
  await wait(1500);
  const { WorldMaker } = await import('../src/gen/generate.ts'), { seedOf } = await import('../src/gen/noise.ts'), maker = new WorldMaker(seedOf('lorcraft')), s = maker.sites.spawn();
  down = 0; by.clear(); const c0 = cpu(), t0 = performance.now(); let seq = 0;
  while (performance.now() - t0 < S * 1000) {                                 // 12 places a second each, as the browser sends them, at walking speed; a dig every second
    const t = (performance.now() - t0) / 1000;
    all.forEach((ws, i) => {
      const say = (m: object): void => { const q = JSON.stringify(m); up += q.length; ws.send(q); }, a = i * 2.4 + t * .12, r = 12 + t * .5, x = s.x + Math.round((Math.cos(a) * r) * 1000) / 1000, z = s.z + 8 + Math.round((Math.sin(a) * r) * 1000) / 1000, g = maker.ground(Math.floor(x), Math.floor(z));
      say({ t: 'at', p: [x, g + 1, z, Math.round(a * 1000) / 1000, -.3, 0] });
      if (seq % 12 === i % 12) say({ t: 'act', seq, n: seq, what: 'dig', h: [Math.floor(x), g, Math.floor(z), 0, 1, 0], fy: 1, yaw: 0, slot: 0, e: [] });
    });
    seq++; await wait(80);
  }
  const sec = (performance.now() - t0) / 1000, kb = (n: number): string => (n / 1024).toFixed(1), use = (cpu() - c0) / sec * 100, data = join(dir, 'data');
  console.log(`${N} players, ${sec.toFixed(0)} s: processor ${use.toFixed(1)} % of one core, memory ${memory().toFixed(0)} MB (${idle.toFixed(0)} with nobody)`);
  console.log(`each player: ${kb(down / N / sec)} KB a second down, ${kb(up / N / sec)} up, so ${(((down + up) / N / sec) * 3600 / 1048576).toFixed(0)} MB an hour; the first message ${kb(first)} KB`);
  console.log(`whole server: ${((down + up) * 8 / sec / 1e6).toFixed(2)} Mbit/s; down by kind, KB a second each: ${[...by].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${kb(v / N / sec)}`).join(', ')}`);
  console.log(`world on disk: ${kb(readdirSync(data).filter(f => f.startsWith('lorcraft.db')).reduce((n, f) => n + statSync(join(data, f)).size, 0))} KB`);
  if (/rror/.test(log)) console.log(log);
  for (const ws of all) ws.close();
} finally { server.kill(); await new Promise(r => server.on('exit', r)); rmSync(dir, { recursive: true, force: true }); }
