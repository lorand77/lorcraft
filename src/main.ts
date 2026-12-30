import { Game } from './game.ts';
import { BIOMES } from './gen/land.ts';
import { Net } from './net/net.ts';
import { isPhone } from './settings.ts';
import { fileName, hello, tryOut } from './store.ts';
import { login } from './ui/login.ts';

function fail(e: unknown): void {
  const d = document.createElement('div');
  d.className = 'screen'; d.style.zIndex = '9';
  const p = document.createElement('div'); p.className = 'panel'; p.textContent = `LorCraft stopped: ${e instanceof Error ? e.message : String(e)} `;
  const b = document.createElement('button'); b.textContent = 'Load it again'; b.onclick = () => location.reload(); p.append(b);
  d.append(p); document.body.append(d); document.exitPointerLock?.();
  document.documentElement.dataset.ready = 'error';
  console.error(e);
}
/** Who this browser is while a design is tried out: your phone is somebody else than your PC. */
function tester(): string {
  const n = Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  try { const old = localStorage.getItem('lorcraft-tester'); if (old) return old; localStorage.setItem('lorcraft-tester', n); } catch { /* private window */ }
  return n;
}
try {
  document.body.classList.toggle('touch', isPhone());
  const server = await hello();
  let net: Net | null = null;
  const q = new URLSearchParams(location.search), trial = server ? '' : fileName(q.get('try') ?? ''), free = q.has('free');
  if (trial) {                                        // a saved design in a throwaway world (server/trial.ts)
    document.title = `${trial} - LorCraft`; await tryOut(trial); net = new Net(`try=${trial}&who=${tester()}${free ? '&free=1' : ''}`); await net.connect();
  }
  if (server) {                                       // the real, shared world
    if (!server.me) { document.documentElement.dataset.ready = 'login'; await login(); }
    net = new Net(); await net.connect();
  }
  // Without a game server, ?world=name is a generated world of your own, and nothing at all is the flat building ground.
  const name = net ? net.world.world : fileName(q.get('world') ?? '');
  const game = new Game(document.getElementById('view') as HTMLCanvasElement, fail, name, net, trial ? { name: trial, free } : null);
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') Object.assign(window, { game, lm: { BIOMES } });      // for tests and for trying things in the browser console
  await game.start();
  document.documentElement.dataset.ready = '1';
} catch (e) { fail(e); }
