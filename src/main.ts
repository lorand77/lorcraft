import { Game } from './game.ts';
import { BIOMES } from './gen/land.ts';
import { Net } from './net/net.ts';
import { isPhone } from './settings.ts';
import { fileName, hello } from './store.ts';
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
try {
  document.body.classList.toggle('touch', isPhone());
  const server = await hello();
  let net: Net | null = null;
  if (server) {                                       // the real, shared world
    if (!server.me) { document.documentElement.dataset.ready = 'login'; await login(); }
    net = new Net(); await net.connect();
  }
  // Without a game server, ?world=name is a generated world of your own, and nothing at all is the flat building ground.
  const name = net ? net.world.world : fileName(new URLSearchParams(location.search).get('world') ?? '');
  const game = new Game(document.getElementById('view') as HTMLCanvasElement, fail, name, net);
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') Object.assign(window, { game, lm: { BIOMES } });      // for tests and for trying things in the browser console
  await game.start();
  document.documentElement.dataset.ready = '1';
} catch (e) { fail(e); }
