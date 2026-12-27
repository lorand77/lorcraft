// For a player who forgot the password: npm run password -- NAME NEWPASSWORD
import { fileURLToPath } from 'node:url';
import { Accounts } from './accounts.ts';
import { Store } from './store.ts';

const [name, pass] = process.argv.slice(2);
if (!name || !pass) { console.log('npm run password -- NAME NEWPASSWORD'); process.exit(1); }
const store = new Store(process.env.LORCRAFT_DATA ?? fileURLToPath(new URL('../data/online', import.meta.url)));
try { await new Accounts(store, '').setPassword(name, pass); console.log(`${name} has a new password.`); } catch (e) { console.log((e as Error).message); process.exitCode = 1; }
store.close();
