// The first thing an online player sees: log in, or join with the invite code.
import { account, type Me } from '../store.ts';
import { el } from './el.ts';

export function login(): Promise<Me> {
  return new Promise(ok => {
    let fresh = false;
    const name = el('input', { placeholder: 'Player name', maxLength: 16, autocomplete: 'username', spellcheck: false, name: 'username', autocapitalize: 'none' });
    const pass = el('input', { placeholder: 'Password', type: 'password', maxLength: 128, name: 'password', autocomplete: 'current-password' });
    const invite = el('input', { placeholder: 'Invite code (from a friend)', maxLength: 20, autocomplete: 'off', spellcheck: false, autocapitalize: 'characters', hidden: true });
    const text = el('p', { textContent: 'Log in to play.' }), go = el('button', { textContent: 'Log in', className: 'main big' }), other = el('button', { type: 'button', textContent: 'I am new here' });
    other.onclick = () => {
      fresh = !fresh; invite.hidden = !fresh; pass.autocomplete = fresh ? 'new-password' : 'current-password'; text.className = '';
      go.textContent = fresh ? 'Join' : 'Log in'; other.textContent = fresh ? 'I already have a name' : 'I am new here';
      text.textContent = fresh ? 'Choose a name and a password (at least 6 characters). Don\'t use a password from another site.' : 'Log in to play.';
    };
    const form = el('form', { className: 'panel login', onsubmit: e => {
      e.preventDefault(); go.disabled = true;
      account(fresh ? 'join' : 'login', { name: name.value.trim(), password: pass.value, ...(fresh ? { invite: invite.value.trim() } : {}) })
        .then(me => { (document.activeElement as HTMLElement | null)?.blur(); screen.remove(); ok(me); }, (x: Error) => { text.textContent = x.message; text.className = 'bad'; go.disabled = false; });
    } }, el('h1', { textContent: 'LorCraft' }), text, name, pass, invite, el('div', { className: 'row' }, go, other));
    const screen = el('div', { className: 'screen', id: 'login' }, form);
    document.body.append(screen);
  });
}
