// The first thing an online player sees: log in, or join with the invite code.
import { account, type Me } from '../store.ts';
import { usual, type Clothes } from '../sim/clothes.ts';
import { el } from './el.ts';
import { wardrobe } from './wardrobe.ts';

/** Why this page was thrown out (net.ts), once. */
const reason = (): string | null => { try { const w = sessionStorage.getItem('lorcraft-why'); sessionStorage.removeItem('lorcraft-why'); return w; } catch { return null; } };
export function login(): Promise<Me> {
  return new Promise(ok => {
    let fresh = false;
    const name = el('input', { placeholder: 'Player name', maxLength: 16, autocomplete: 'username', spellcheck: false, name: 'username', autocapitalize: 'none' });
    const pass = el('input', { placeholder: 'Password', type: 'password', maxLength: 128, name: 'password', autocomplete: 'current-password' });
    const invite = el('input', { placeholder: 'Invite code (from a friend)', maxLength: 20, autocomplete: 'off', spellcheck: false, autocapitalize: 'characters', hidden: true });
    let clothes: Clothes | null = null;                                       // until somebody chooses, the name decides
    const closet = wardrobe(() => clothes ?? usual(name.value.trim()), c => { clothes = c; }); closet.root.hidden = true; name.addEventListener('input', closet.show);
    const text = el('p', { textContent: 'Log in to play.' }), why = reason(), go = el('button', { textContent: 'Log in', className: 'main big' }), other = el('button', { type: 'button', textContent: 'I am new here' });
    if (why) { text.textContent = why; text.className = 'bad'; }
    other.onclick = () => {
      fresh = !fresh; invite.hidden = closet.root.hidden = !fresh; closet.show(); pass.autocomplete = fresh ? 'new-password' : 'current-password'; text.className = '';
      go.textContent = fresh ? 'Join' : 'Log in'; other.textContent = fresh ? 'I already have a name' : 'I am new here';
      text.textContent = fresh ? 'Choose a name and a password (at least 6 characters). Don\'t use a password from another site.' : 'Log in to play.';
    };
    const form = el('form', { className: 'panel login', onsubmit: e => {
      e.preventDefault(); go.disabled = true;
      account(fresh ? 'join' : 'login', { name: name.value.trim(), password: pass.value, ...(fresh ? { invite: invite.value.trim(), ...(clothes ? { clothes } : {}) } : {}) })
        .then(me => { (document.activeElement as HTMLElement | null)?.blur(); screen.remove(); ok(me); }, (x: Error) => { text.textContent = x.message; text.className = 'bad'; go.disabled = false; });
    } }, el('h1', { textContent: 'LorCraft' }), text, name, pass, invite, closet.root, el('div', { className: 'row' }, go, other));
    const screen = el('div', { className: 'screen', id: 'login' }, form);
    document.body.append(screen);
  });
}
