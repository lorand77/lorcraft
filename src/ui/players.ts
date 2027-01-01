// In the settings, only for whoever runs the server: the code for joining, and everybody who has an account, to ban them or let them back in.
import type { People } from '../net/protocol.ts';
import { people } from '../store.ts';
import { el } from './el.ts';

export function playersPanel(): { root: HTMLElement; show(): void } {
  const code = el('input', { readOnly: true, id: 'invite', title: 'The code for joining' }), list = el('div', { className: 'people' }), said = el('p');
  const tell = (text: string, bad = false): void => { said.textContent = text; said.className = bad ? 'bad' : ''; };
  const draw = (p: People): void => { code.value = p.invite; list.replaceChildren(...p.players.flatMap(q => row(q))); };
  const ask = (change: Parameters<typeof people>[0], then: string): void => { void people(change).then(p => { draw(p); tell(then); }, (e: Error) => tell(e.message, true)); };
  const row = (q: People['players'][number]): HTMLElement[] => {
    const b = el('button', { textContent: q.banned ? 'Let back in' : 'Ban' }); let sure = q.banned, timer = 0;
    b.onclick = () => {
      if (!sure) { sure = true; b.textContent = `Really ban ${q.name}?`; b.className = 'danger'; timer = window.setTimeout(() => { sure = false; b.textContent = 'Ban'; b.className = ''; }, 5000); return; }
      clearTimeout(timer); b.disabled = true;
      ask({ ban: q.id, on: !q.banned }, q.banned ? `${q.name} can log in again.` : `${q.name} is banned. ${q.name} knew the old code, so there is a new one.`);
    };
    return [el('b', { textContent: q.name }), el('span', { textContent: q.admin ? 'you, in charge' : q.banned ? 'banned' : q.here ? 'playing now' : 'not here' }), q.admin ? el('i') : b];
  };
  const copy = el('button', { textContent: 'Copy', onclick: () => {
    code.select(); const old = (): void => tell(document.execCommand('copy') ? 'Copied.' : 'Hold your finger on the code to copy it.');      // without https a page may not use the clipboard the new way
    if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(() => tell('Copied.'), old); else old();
  } });
  const root = el('div', { id: 'players' }, el('h2', { textContent: 'Players' }), el('p', { textContent: 'Only you see this.' }),
    el('h3', { textContent: 'Code for joining' }), el('div', { className: 'row' }, code, copy, el('button', { textContent: 'New code', onclick: () => ask('invite', 'The old code no longer works. Who has an account doesn\'t need one.') })),
    el('p', { textContent: 'A new player types it once. Only give it to friends.' }), el('h3', { textContent: 'Everybody' }), list, said);
  return { root, show: () => ask(undefined, '') };
}
