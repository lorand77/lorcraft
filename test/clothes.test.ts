import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { WebSocket } from 'ws';
import { Accounts } from '../server/accounts.ts';
import { Live } from '../server/live.ts';
import { Store } from '../server/store.ts';
import { ServerWorld } from '../server/world.ts';
import type { ToBrowser } from '../src/net/protocol.ts';
import { ARMOUR, plates, suitOf } from '../src/render/armour.ts';
import { shirtOf } from '../src/render/people.ts';
import { isClothes, usual, WARDROBE, type Clothes } from '../src/sim/clothes.ts';
import { PIECES, SUITS } from '../src/sim/items.ts';

const dir = mkdtempSync(join(tmpdir(), 'lorcraft-clothes-')); after(() => rmSync(dir, { recursive: true }));
class Wire extends EventEmitter { readyState = 1; code = 0; got: ToBrowser[] = []; send(s: string): void { this.got.push(JSON.parse(s) as ToBrowser); } close(c = 1000): void { if (this.readyState === 1) { this.readyState = 3; this.code = c; this.emit('close'); } } terminate(): void { this.close(); } ping(): void {} say(m: unknown): void { this.emit('message', Buffer.from(JSON.stringify(m)), false); } }

test('clothes: chosen when joining or later, everybody hears of it, and they are kept', async () => {
  const store = new Store(dir), accounts = new Accounts(store, 'CODE'), live = new Live(new ServerWorld(store, 'clothland', []), store); try {
    const ann = await accounts.join('Ann', 'building', 'CODE', '1', [11, 4, 7]), bob = await accounts.join('Bob', 'building', 'CODE', '1', [99, 0, 0]); assert.equal(ann.look, '[11,4,7]'); assert.equal(bob.look, null, 'no such colour: the name decides');
    const come = (row: typeof ann): Wire => { const w = new Wire(); live.join(w as unknown as WebSocket, row, '', -1); return w; }, of = <T extends ToBrowser['t']>(w: Wire, t: T) => w.got.filter(m => m.t === t) as Extract<ToBrowser, { t: T }>[];
    const b = come(bob); assert.deepEqual(of(b, 'welcome')[0].clothes, [['Ann', [11, 4, 7]]], 'also of who is not here'); const a = come(ann); assert.deepEqual(of(b, 'dressed').at(-1), { t: 'dressed', name: 'Ann', c: [11, 4, 7] });
    b.say({ t: 'dress', c: [8, 1, 2] }); assert.deepEqual([of(a, 'dressed').at(-1), of(b, 'dressed').at(-1)].map(m => m!.c), [[8, 1, 2], [8, 1, 2]]); b.say({ t: 'dress', c: [8, 1, 200] }); assert.equal(b.code, 4002, 'nonsense'); a.close();
    assert.deepEqual(of(come(ann), 'welcome')[0].clothes.sort(), [['Ann', [11, 4, 7]], ['Bob', [8, 1, 2]]]);
  } finally { live.stop(); store.close(); }
});
test('every name has clothes of its own without choosing, and every name can be read in the chat', () => {
  for (const n of ['Ann', 'Bob', 'Zoë', 'x_1']) { const c = usual(n); assert.ok(isClothes(c)); assert.deepEqual(usual(n), c); }
  for (const v of [null, [1, 1], [1, 1, 1, 1], ['1', 1, 1], [-1, 0, 0], [.5, 0, 0], [12, 0, 0]]) assert.ok(!isClothes(v)); assert.deepEqual(WARDROBE.map(q => q[1].length), [12, 8, 8]);
  for (let i = 0; i < 12; i++) { const [r, g, b] = shirtOf('Ann', [i, 0, 0] as Clothes).match(/\d+/g)!.map(Number); assert.ok(r * .3 + g * .59 + b * .11 > 105, `${WARDROBE[0][1][i][0]} is too dark`); }
});
test('every suit has its own look, the same on both sides', () => {
  assert.deepEqual(Object.keys(ARMOUR).sort(), SUITS.map(s => s.id).sort()); assert.equal(new Set(Object.values(ARMOUR).map(s => s.surface)).size, SUITS.length); assert.equal(suitOf(''), null); assert.equal(suitOf('straw_hat'), null);
  for (const s of SUITS) {
    for (const p of PIECES) assert.equal(suitOf(`${s.id}_${p.id}`), ARMOUR[s.id]);
    const a = ARMOUR[s.id]; for (const l of [a.head, a.chest, a.shoulder, a.leg, a.foot]) assert.ok(l.length > 1, s.id);
    const box = (q: number): number[][] => { const out: number[][] = []; plates(a, a.shoulder, q, (lo, size) => { out.push([lo[0], lo[0] + size[0]]); }); return out; }; box(1).forEach(([l, r], i) => { const [m, n] = box(-1)[i]; assert.ok(Math.abs(l + n) < 1e-9 && Math.abs(r + m) < 1e-9); });
  }
});
