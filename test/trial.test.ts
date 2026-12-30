// Trying out a design from the designer: a flat place, the building on it, and everything back as new.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { WebSocket } from 'ws';
import { Trial, wayIn } from '../server/trial.ts';
import type { ToBrowser, ToServer } from '../src/net/protocol.ts';
import { AIR, blockId, defOf, idOf, prop, textToCell } from '../src/world/blocks.ts';
import { fileToDesign, pack, type DesignFile } from '../src/world/design.ts';
import { boxesOf } from '../src/world/shapes.ts';

const load = (n: string): DesignFile => JSON.parse(readFileSync(new URL(`../designs/${n}.json`, import.meta.url), 'utf8')) as DesignFile;
const ends: (() => void)[] = []; after(() => { for (const f of ends) f(); });
const make = (read: () => DesignFile, deep: number | null = null): Trial => { const dir = mkdtempSync(join(tmpdir(), 'lorcraft-trytest-')), t = new Trial(dir, 'x', read, deep); ends.push(() => { t.stop(); rmSync(dir, { recursive: true, force: true }); }); return t; };
/** A browser without a browser. */
function guest(t: Trial, key: string, free = false) {
  const got: ToBrowser[] = [], on = new Map<string, (d?: unknown, b?: boolean) => void>(), ws = { readyState: 1, send: (s: string) => { got.push(JSON.parse(s) as ToBrowser); }, on: (e: string, f: () => void) => { on.set(e, f); }, close: () => { on.get('close')?.(); }, terminate: () => {}, ping: () => {} };
  t.live.join(ws as unknown as WebSocket, t.player(key), '', -1, free); const hello = got.find(m => m.t === 'welcome')! as Extract<ToBrowser, { t: 'welcome' }>;
  return { got, hello, say: (m: ToServer): void => { on.get('message')!(JSON.stringify(m), false); }, at: (): readonly number[] => t.live.life!.host.place(hello.you)!, leave: (): void => { ws.close(); } };
}
const small = (f: (x: number, y: number, z: number) => string, w = 5, h = 5, l = 5, site = 'other'): DesignFile => { const c = new Uint16Array(w * h * l); let i = 0; for (let y = 0; y < h; y++) for (let z = 0; z < l; z++) for (let x = 0; x < w; x++) { const s = f(x, y, z); c[i++] = s ? textToCell(s) : AIR; } return { format: 1, name: 'small', site, size: [w, h, l], ...pack(c) }; };

test('the way in: a door first, else an opening, and how deep the building stands for it', () => {
  const box = (door: (x: number, y: number, z: number) => string | null): DesignFile => small((x, y, z) => door(x, y, z) ?? (x % 4 && z % 4 && y % 4 ? '' : 'stone'));
  assert.deepEqual(wayIn(fileToDesign(box(() => null))), { way: 2, deep: 0, at: 2 }, 'no way in at all');
  assert.deepEqual(wayIn(fileToDesign(box((x, y, z) => x === 2 && z === 0 && (y === 1 || y === 2) ? '' : null))), { way: 0, deep: 0, at: 2 }); assert.deepEqual(wayIn(fileToDesign(box((x, y, z) => z === 2 && x === 4 && (y === 2 || y === 3) ? '' : null))), { way: 1, deep: 1, at: 2 });
  assert.equal(wayIn(fileToDesign(load('example-vault'))).deep, 3); assert.equal(wayIn(fileToDesign(load('example-vault'))).way, 2);
  assert.deepEqual(wayIn(fileToDesign(small((x, y, z) => y === 0 ? 'farmland' : x === 1 && z === 0 ? 'oak_gate[facing=south,open=yes]' : x % 4 && z % 4 ? '' : 'oak_fence', 5, 2, 5))), { way: 0, deep: 0, at: 1 }, 'a gate in a fence');
  for (const n of ['long-house', 'square-house', 'churchwithbell']) { const d = fileToDesign(load(n)), q = wayIn(d), door = [...d.cells.keys()].find(i => defOf(d.cells[i]).kind === 'door')!, x = door % d.w, z = Math.floor(door / d.w) % d.l; assert.equal(q.deep, 0, n); assert.deepEqual([q.way % 2 ? z : x, Math.abs([z, d.w - 1 - x, d.l - 1 - z, x][q.way]) < 2], [q.at, true], `${n}: in front of its door`); } assert.equal(wayIn(fileToDesign(small((x, y, z) => x % 4 || z % 4 ? '' : 'oak_planks', 5, 5, 5, 'stall'))).deep, -1);
});
test('a vault on flat ground, taken apart and put back as new', () => {
  const t = make(() => load('example-vault')), w = t.world, d = fileToDesign(load('example-vault')), x0 = t.x - (d.w >> 1), z0 = t.z - (d.l >> 1), y0 = t.y - 3, a = guest(t, 'aaaaaa'), [sx, sy, sz] = a.at();
  const same = (): boolean => { let i = 0; for (let y = 0; y < d.h; y++) for (let z = 0; z < d.l; z++) for (let x = 0; x < d.w; x++) { const c = d.cells[i++]; if ((c !== AIR || y) && w.get(x0 + x, y0 + y, z0 + z) !== c) return false; } return true; }; assert.ok(same(), 'every block as in the design');
  assert.equal(a.hello.life!.rules.tp, 'anywhere'); assert.equal(Math.floor(sx), t.x); assert.equal(sy, t.y + 1); assert.equal(Math.floor(sz), z0 + d.l + 6); for (let z = z0 + d.l; z < sz + 6; z++) assert.ok(defOf(w.get(t.x, t.y, z)).name === 'grass' && w.get(t.x, t.y + 1, z) === AIR && w.get(t.x, t.y + 2, z) === AIR, 'you can walk up to it');
  const life = t.live.life!, slit = [...Array(d.cells.length).keys()].find(i => defOf(d.cells[i]).name === 'arrow_slit')!, at = [x0 + slit % d.w, y0 + Math.floor(slit / (d.w * d.l)), z0 + Math.floor(slit / d.w) % d.l] as const; life.stock(...at).fill(null); life.animals.add(0, t.x, t.y + 1, t.z);
  for (let z = z0; z < z0 + d.l; z += 3) for (let y = y0; y < y0 + d.h; y++) { const c = w.get(t.x, y, z); if (c !== AIR && defOf(c).breakable) life.commit(0, 0, [t.x, y, z, c, AIR]); } life.pop(t.x, t.y + 1, t.z, ['dirt', 3]); assert.ok(!same() && life.things.size && life.ground.size);
  a.say({ t: 'say', text: '/again' }); assert.ok(same()); assert.equal(life.things.size, 0); assert.equal(life.ground.size, 0); assert.ok(![...life.animals.all.values()].some(q => q.kind === 0 && Math.abs(q.x - t.x) < 9)); assert.ok(life.stock(...at).some(s => s?.[0] === 'arrow'), 'the slit has arrows again');
  a.say({ t: 'say', text: '/kit' }); const bag = life.bodies.get(a.hello.you)!.bag.s; assert.equal(bag[0]![0], 'iron_sword'); assert.equal(bag[48]![0], 'iron_leg_armour'); assert.ok(bag.every(s => !s || s[1] > 0));
  life.bodies.get(a.hello.you)!.safe = 0; a.say({ t: 'say', text: '/tp 0 0' }); a.say({ t: 'say', text: '/hurt 99' }); a.say({ t: 'respawn' }); assert.deepEqual([...a.at()], [sx, sy, sz, 0, 0, 0], 'who dies begins in front of the building');
});
test('deeper and higher, a new save, and nothing left of the old one', () => {
  let file = small((x, y, z) => y === 0 ? 'stone' : x % 4 && z % 4 ? '' : y < 4 && !(x === 2 && z === 4 && y < 3) ? 'oak_planks' : ''); const t = make(() => file), w = t.world, text = (how: string): string => { a.got.length = 0; a.say({ t: 'say', text: `/again ${how}` }); return a.got.flatMap(m => m.t === 'tell' ? [m.text] : []).join(); };
  let a = guest(t, 'aaaaaa'); const floor = (y: number): string => defOf(w.get(t.x, y, t.z)).name; assert.equal(floor(t.y), 'stone'); assert.match(text('deeper'), /1 block deep/); assert.equal(floor(t.y - 1), 'stone'); assert.equal(floor(t.y), 'air'); assert.match(text('higher'), /level/); assert.match(text('higher'), /On the ground/); assert.equal(floor(t.y + 1), 'stone'); assert.equal(floor(t.y), 'grass'); assert.equal(t.deep, -1); text('higher'); assert.equal(t.deep, -1);
  a.leave(); file = small(() => 'marble', 1, 1, 1); t.again(); assert.equal(guest(t, 'aaaaaa').at()[2], t.z + 7.5, 'whoever comes back stands in front of the new one'); a = guest(t, 'aaaaaa'); assert.equal(floor(t.y + 1), 'marble'); for (const [x, z] of [[2, 2], [-2, 0], [2, -2]]) for (let y = 1; y < 6; y++) assert.equal(w.get(t.x + x, t.y + y, t.z + z), AIR, 'the old walls are gone');
  assert.equal(make(() => file, 1).deep, 1, 'the depth chosen before'); file = { ...file, runs: [7, 0] }; assert.match(text(''), /./); assert.equal(floor(t.y + 1), 'marble', 'a damaged file changes nothing');
});
test('somebody builds freely while somebody else lives there', () => {
  const t = make(() => load('long-house')), w = t.world, a = guest(t, 'aaaaaa'), b = guest(t, 'bbbbbb', true); assert.equal(b.hello.life, null); assert.equal(b.hello.mode, 'build'); assert.equal(a.hello.mode, 'survival'); assert.notEqual(a.hello.you, b.hello.you); assert.equal(b.hello.name, 'Tester 2');
  const [x, y, z] = [t.x + 9, t.y + 1, t.z], stone = textToCell('stone'); b.say({ t: 'edit', seq: 1, e: [x, y, z, AIR, stone] }); assert.equal(w.get(x, y, z), stone); a.say({ t: 'edit', seq: 1, e: [x, y, z, stone, AIR] }); assert.equal(w.get(x, y, z), stone, 'but not whoever lives there');
  const crate = textToCell('crate'); b.say({ t: 'edit', seq: 2, e: [x, y + 1, z, AIR, crate] }); t.live.life!.stock(x, y + 1, z); b.say({ t: 'edit', seq: 3, e: [x, y + 1, z, crate, AIR] }); assert.equal(t.live.life!.things.size, 0);
  b.say({ t: 'say', text: '/again' }); assert.equal(w.get(x, y, z), AIR); assert.ok(b.got.some(m => m.t === 'go')); b.say({ t: 'say', text: 'hello' });
  const here = b.at(); b.say({ t: 'at', p: [here[0], here[1] + 20, here[2], 0, 0, 1] }); b.leave(); const c = guest(t, 'bbbbbb'); assert.equal(c.hello.you, b.hello.you); assert.ok(c.hello.life); assert.equal(c.at()[1], t.y + 1, 'who flew stands on the ground again'); assert.equal(idOf(w.get(t.x, t.y, z)) !== blockId('air'), true); assert.equal(prop(stone, 'open'), 0); assert.ok(boxesOf(stone, () => AIR).length);
});
