// Talks to the server: the design store (tools/designStore.ts) while designing, the game server (server/) when playing online.
import type { People } from './net/protocol.ts';
import type { DesignFile, WorldFile } from './world/design.ts';

export interface Me { name: string; admin: boolean }
let online = false;
const problem = async (r: Response): Promise<string> => { try { return (await r.json() as { error: string }).error; } catch { return 'The server did not answer.'; } };
/** Is there a game server behind this page, and who are we there? null: no server, just the design tool. */
export async function hello(): Promise<{ me: Me | null } | null> {
  const r = await fetch('api/hello', { cache: 'no-store' }).catch(() => null);
  if (!r?.ok || !r.headers.get('content-type')?.includes('json')) return null;
  const v = await r.json() as { online?: boolean; me: Me | null }; online = v.online === true;
  return online ? v : null;
}
/** Trying out a saved design (server/trial.ts): resolves when its world is ready. */
export async function tryOut(name: string): Promise<void> {
  const r = await fetch(`api/try/${name}`, { method: 'POST' }).catch(() => { throw new Error('No connection to the design server.'); }); if (!r.ok) throw new Error(await problem(r));
}
/** login, join or logout */
export async function account(what: 'login' | 'join' | 'logout', data: Record<string, unknown> = {}): Promise<Me> {
  const r = await fetch(`api/${what}`, { method: 'POST', body: JSON.stringify(data), headers: { 'content-type': 'application/json' } }).catch(() => { throw new Error('No connection to the server.'); });
  if (!r.ok) throw new Error(await problem(r));
  return (await r.json() as { me: Me }).me;
}
/** Only for whoever runs the server: who has an account, and the code for joining. Every change answers with the new list. */
export async function people(change?: { ban: number; on: boolean } | 'invite'): Promise<People> {
  const r = await fetch(change === undefined ? 'api/players' : change === 'invite' ? 'api/invite' : 'api/ban', change === undefined ? { cache: 'no-store' } : { method: 'POST', body: JSON.stringify(change === 'invite' ? {} : { id: change.ban, on: change.on }), headers: { 'content-type': 'application/json' } }).catch(() => { throw new Error('No connection to the server.'); });
  if (!r.ok) throw new Error(await problem(r)); return await r.json() as People;
}
let version = '0';
async function ask(path: string, data?: unknown): Promise<Response> {
  const r = await fetch(`api${path}`, data === undefined ? {} : { method: 'PUT', body: JSON.stringify(data), headers: { 'content-type': 'application/json', 'x-version': version } });
  if (online && !r.ok) throw new Error(await problem(r));
  if (r.status === 409) throw new Error('This ground was changed in another window. Reload this page to continue from there.');
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error('Saving only works while the server (npm run design) is running.');
  return r;
}
/** name '': the building ground. */
export async function loadWorld(name = ''): Promise<WorldFile | null> { const r = await ask(name ? `/world/${name}` : '/world'), f = await r.json() as WorldFile | null; version = r.headers.get('x-version') ?? '0'; return f; }
export async function saveWorld(f: WorldFile, name = ''): Promise<void> { version = (await ask(name ? `/world/${name}` : '/world', f)).headers.get('x-version') ?? '0'; }
export interface DesignInfo { name: string; site: string; size: [number, number, number]; by?: string }
export const listDesigns = async (): Promise<DesignInfo[]> => (await ask('/designs')).json() as Promise<DesignInfo[]>;
export const loadDesign = async (name: string): Promise<DesignFile> => (await ask(`/designs/${name}`)).json() as Promise<DesignFile>;
export const saveDesign = async (f: DesignFile): Promise<void> => { await ask(`/designs/${f.name}`, f); };
/** "Zoë's big house" -> "zoes-big-house" */
export const fileName = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
