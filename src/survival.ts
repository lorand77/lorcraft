// Survival in the browser: shows your own moves at once and tells the server, which decides (server/survival.ts).
// Digging, building, bag, health, animals, villagers and day and night all come together here.
import type { Game } from './game.ts';
import type { Site, SiteKind } from './gen/sites.ts';
import { villagersOf, type Villager } from './gen/village.ts';
import { type Does, type WorldRules, DAY_PART, DAY_SECONDS, FULL, isNight, type Health, type Sign, type MobMore, type Survival as Start, type ToBrowser, type ToServer } from './net/protocol.ts';
import { shirtOf, type Barrow, type Beast, type Dart, type Line, type Person } from './render/people.ts';
import type { Extras, Lying } from './render/renderer.ts';
import { READS } from './render/words.ts';
import { ANIMALS, BAT, BEAR, BOAR, FISH, HORSE, SHARK, SHEEP, SMALL, SPIDER, WOLF } from './sim/animals.ts';
import { jumpOf, leapOf, liftOf, LIKES, RIDER_EYE, SEAT, speedOf, steers, WIND_UP } from './sim/horse.ts';
import { arrowAt, arrowWay, CHARGE, DRAW, drawTime, isWeapon, LEAST, reachOf, restOf, solidAt, TOSS, type Flight } from './sim/arrow.ts';
import { standsAt, sits } from './sim/ground.ts';
import { BOAT, ROW, seatOf, TURN } from './sim/boat.ts';
import { CART, cartPose, isRail, stepCart, type Cart } from './sim/cart.ts';
import { isShield, RAISE, shieldAt, stops, wornOf } from './sim/armour.ts';
import { Bag, CRATE, HAND, OFF, PLACES, type Op } from './sim/bag.ts';
import { talk } from './sim/talk.ts';
import { improve } from './sim/smithing.ts';
import { levelAt } from './sim/learn.ts';
import { STOCK, trade, usual, type Market, type Mood, type Trade } from './sim/trade.ts';
import { fallen, isLoose, stopsAt, type Grain } from './sim/falling.ts';
import { digTime, FIRE, gives, inText, itemOf, labelOf, LOADED, MELT, MIX, READY, type Better, type Slot, type Stack } from './sim/items.ts';
import { SEALED, Vaults, type Box } from './sim/vault.ts';
import type { Intent } from './sim/player.ts';
import { TUNE } from './sim/player.ts';
import { BagWindow, showSlot } from './ui/bagWindow.ts';
import { TradeWindow } from './ui/tradeWindow.ts';
import { Hud } from './ui/hud.ts';
import { SignWindow } from './ui/signWindow.ts';
import type { Label } from './ui/labels.ts';
import { play, type Sound } from './ui/sound.ts';
import { glowOf } from './render/handLight.ts';
import { byHand, defOf, idOf, isCrop, isFirm, isWater, lockOf, prop } from './world/blocks.ts';
import { breakEdits, bucketEdits, BUCKETS, bucketSees, douseEdits, hoeEdits, lightEdits, peelEdits, placeEdits, placeSees, useEdits } from './world/placement.ts';
import type { Hit } from './world/raycast.ts';
import { boxesOf, drawnBoxes } from './world/shapes.ts';
import type { Edit } from './world/world.ts';

type Ray = readonly number[];
type Act = Extract<ToServer, { t: 'act' }>;
interface Mob { kind: number; from: number[]; to: number[]; when: number; step: number; hurt: number; growl: number; x: number; z: number; walked: number; swing: number; /** Not grown up yet; looks for another one to have young with. */ young: boolean; love: boolean; /** A sheep without its wool. */ bare: boolean; /** A horse, who sits on it, and its rope. */ more: MobMore; /** How it holds its head. */ neck?: { lift: number; low: number; clear: number } }
/** What you aim at: a block, an animal, another player, or a villager. */
interface Aim { hit: Hit | null; mob: number; man: number; /** A minecart. */ cart: number; boat: number; who: Villager | null }
/** A minecart: off is how far it is drawn from where it is, after the server put it right. */
interface Wagon { c: Cart; off: number[]; hit: number; clicked: string }
/** A boat: where it was and is (x, y, z, which way), and who steers and sits behind. oars: how far they have gone round. */
interface Ship { from: number[]; to: number[]; when: number; riders: number[]; hit: number; oars: number; at: number[] }
/** An arrow in the air, or the spear `item`, or one that is stuck: then `at` is where, `t` how long it had flown, and `gone` when it disappears. */
interface Shot { f: Flight; item?: string; since: number; at: number[] | null; t: number; gone: number }
export const REACH = 5;
const EAT = 1.1, SWING = 0.28;
/** Blocks that do something when you use them; the server knows what. */
const ease = (x: number): number => x * x * (3 - 2 * x);
const USABLE = new Set(['beehive', 'crate', 'barrel', 'chest', 'workbench', 'furnace', 'bed', 'berry_bush', 'grave', 'arrow_slit', 'pedestal', 'copper_vault_chest', 'gold_vault_chest', 'campfire']);
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** So long (ms) villagers talk about what happened. */
const NEWS = 900_000;
const ALARM = ['Fire! Fire!', 'Help, it burns!', 'Water! Bring water!'];
const OUCH = ['Ow! Stop that!', 'Help!', 'What did I do to you?', 'Leave me alone!'];
type Fired = Extract<ToBrowser, { t: 'fire' }> & { since: number };

/** Where a ray meets a standing box, or Infinity. */
function reachBox(e: Ray, d: Ray, x: number, y: number, z: number, half: number, tall: number): number {
  const lo = [x - half, y, z - half], hi = [x + half, y + tall, z + half]; let a = 0, b = Infinity;
  for (let i = 0; i < 3; i++) { const p = (lo[i] - e[i]) / d[i], q = (hi[i] - e[i]) / d[i]; if (d[i] === 0) { if (e[i] < lo[i] || e[i] > hi[i]) return Infinity; continue; } a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
  return a <= b ? a : Infinity;
}

type Shooter = 'bow' | 'crossbow' | 'spear';
const shotBy = (s: Slot): Shooter | null => { const k = s && itemOf(s[0])?.tool?.kind; return k === 'bow' || k === 'crossbow' || k === 'spear' ? k : null; };

export class Life {
  readonly bag = new Bag(); me: Health; readonly hud: Hud; readonly window: BagWindow; readonly stall: TradeWindow;
  private readonly g: Game;
  /** Goes up with everything that changes the bag; an answer with an older number is out of date. */
  private n = 0;
  private clockAt: number; private clockWhen = performance.now();
  private readonly mobs = new Map<number, Mob>(); private readonly things = new Map<number, Lying & { n: number; from: number; born: number; /** Water moves it: where from, and since when. */ was?: number[]; when: number }>(); /** Sand in the air; down: it lies there already, and is drawn until the new faces are ready. */ private readonly grains = new Map<number, Grain & { since: number; /** Where it is drawn now. */ now: number; down: number; /** Where it lies. */ end: number }>(); private caught: (Lying & { when: number })[] = []; private readonly fires = new Map<string, Fired>(); /** The open furnace. */ private openAt = '';
  private wasOpen = false; private askedUp = 0; private askedLife = 0; private named = false;
  // digging, building, eating
  private at = ''; private done = 0; private knock = 0; /** Until the next piece flies off. */ private scratched = 0; private rest = 0; private swing = 1; private eating = 0; private wait = 0; private told = 0;
  private peak = -Infinity; private aim: Aim = { hit: null, mob: 0, man: 0, cart: 0, boat: 0, who: null };
  // fighting
  private readonly arrows = new Map<number, Shot>(); private readonly hurtAt = new Map<number, number>(); /** Drawing the bow, loading the crossbow or raising the spear: seconds, with what, and the way it pointed last. */ private pull = 0; private pulls = ''; /** Seconds of running with a spear, and how far it is lowered for the running stab. */ private ran = 0; private lowered = 0; /** The finger that loaded the crossbow is still there. */ private stays = false; /** The bow is up to aim, and the kick of the last shot, both 0 to 1. */ private raisedBow = 0; private kick = 0; private way: Ray = [0, 0, -1];
  private gone = new Set<string>(); private readonly moods = new Map<number, Mood>(); private goods: ReadonlySet<string> = new Set(); private soldNow = new Map<string, number>(); private soldOn = 0;
  /** What was sold and bought in the villages lately, as the server says it, and what you just did yourself. */
  private readonly markets = new Map<number, Map<string, number>>();
  private market(home: number): Market { let p = this.markets.get(home); if (!p) this.markets.set(home, p = new Map()); return { seed: this.g.maker!.seed, home, p, few: this.few }; }
  private few: ReadonlyMap<string, number> = new Map();
  /** What you sold today; a new day begins with nothing, as on the server. */
  private get sold(): Map<string, number> { const day = Math.floor(this.clock / DAY_SECONDS); if (day !== this.soldOn) this.sold = new Map(); return this.soldNow; }
  private set sold(m: Map<string, number>) { this.soldNow = m; this.soldOn = Math.floor(this.clock / DAY_SECONDS); }
  /** For the villagers' talk: who died last, and what you last sold. */
  private died: { id: number; name: string; how: string; at: number } | null = null; private last: { what: string; n: number; who: Villager; at: number } | null = null; private at2: Villager | null = null; private warned: { who: Villager; at: number } | null = null; private readonly folkHurt = new Map<string, number>();
  /** What whoever runs the server has chosen. */ rules: WorldRules;
  /** May others teleport to you? */ visits = true;
  // signs with words on them, and the one you write on
  private readonly signs = new Map<string, Sign>(); private readonly letters: SignWindow; private writes: [x: number, y: number, z: number] = [0, 0, 0];
  private written(l: readonly Sign[], all = false): void { if (all) this.signs.clear(); for (const s of l) { const k = `${s[0]},${s[1]},${s[2]}`; if (s[3].length) this.signs.set(k, s); else this.signs.delete(k); } }
  /** The window for writing on a sign. */
  private letter(x: number, y: number, z: number): void { this.writes = [x, y, z]; this.g.openScreen('sign'); this.letters.open(prop(this.g.world.get(x, y, z), 'shows'), this.signs.get(`${x},${y},${z}`)?.[3] ?? [], !this.g.phone); }
  /** What the others hold and wear. swing: a blow, 0 to 1; draw: how far their bow is drawn; guard: how far their shield is up. */ private readonly looks = new Map<number, { held: string; does: Does; worn: string[]; off: string; swing: number; draw: number; nock: number; guard: number }>(); /** The shield is up; and how far, for the picture; until when an axe keeps it down. */ private guard = false; private raised = 0; private downUntil = 0; private told2 = ''; private toldAt = 0;
  // villagers
  private looked = -1e9; private readonly heads = new Map<Villager, number>(); private readonly talk = new Map<Villager, { text: string; until: number }>();

  // vault ruins, where nobody breaks or builds
  private sealed: Box[] = []; private made: Vaults | null = null;
  private get vaults(): Vaults { const v = this.made ??= new Vaults(this.g.maker!.sites); v.more = this.sealed; return v; }
  /** Is this forbidden there? Then it says so. */
  private barred(e: readonly Edit[], tell = true): boolean {
    if (!this.vaults.bars(e)) return false;
    if (tell) { this.wave(); this.told = 0; this.note(SEALED); } return true;
  }

  constructor(g: Game, start: Start) {
    this.g = g; this.me = start.me; this.clockAt = start.clock; this.bag.s = start.s; this.rules = start.rules; this.folk(start); this.flee(start.fled);
    this.hud = new Hud(t => g.net!.say({ t: 'say', text: t }), () => g.back(), () => { this.askedLife = performance.now(); g.net!.say({ t: 'respawn' }); g.back(); });
    this.window = new BagWindow(() => this.bag, o => this.op(o), () => g.back(), () => g.phone);
    this.stall = new TradeWindow(() => this.bag, () => this.goods, () => this.sold, () => this.market(this.at2!.home), (what, sell, of) => this.trade(what, sell, of), () => g.back(), (place, what) => this.better(place, what), () => levelAt(this.me.xp));
    this.letters = new SignWindow((shows, l) => { const [x, y, z] = this.writes; g.net!.say({ t: 'sign', x, y, z, shows, l }); }, () => g.back()); g.ui.addScreen('sign', this.letters.root); this.visits = start.visits; this.sealed = start.sealed; this.written(start.signs, true);
    g.ui.addScreen('bag', this.window.root); g.ui.addScreen('trade', this.stall.root); g.ui.addScreen('chat', this.hud.chat); g.ui.addScreen('dead', this.hud.dead);
    for (const [name, text] of start.said) this.hud.say(name, text, name ? shirtOf(name, g.net!.clothes.get(name)) : '');
    this.hud.health(this.me, g.net!.world.name, this.rules.death === 'grave'); g.touch.mining = true; g.controls.runKey = 'KeyR';
  }
  /** How strongly the things in your two hands shine. */
  get shines(): number { return this.me.dead || this.me.asleep ? 0 : Math.max(glowOf(this.held?.[0]), glowOf(this.bag.s[OFF]?.[0])); }
  get held(): Slot { return this.bag.s[this.g.slot]; }
  get clock(): number { return this.clockAt + (performance.now() - this.clockWhen) / 1000; }
  private get online(): boolean { return this.g.net!.connected; }
  private sound(s: Sound, x?: number, y = 0, z = 0): void { const p = this.g.player; play(s, this.g.settings.volume, x === undefined ? 0 : Math.hypot(x - p.x, y - p.y, z - p.z)); }

  /** Villagers who ran from a fire: where they are, and whether they burn. */ private fled = new Map<string, readonly [x: number, y: number, z: number, burns: 0 | 1]>(); private readonly legs = new WeakMap<Villager, { way: number; fast: number }>();
  private flee(l: readonly (readonly [string, number, number, number, 0 | 1])[]): void {
    const was = this.fled; this.fled = new Map(l.map(([k, x, y, z, b]) => [k, [x, y, z, b]] as const));
    for (const v of this.nearby) { const k = `${v.home}/${v.n}`; if (this.fled.has(k) && !was.has(k)) { this.talk.set(v, { text: ALARM[Math.floor(Math.random() * 2)], until: performance.now() + 2500 }); this.sound('hit', v.x, v.y, v.z); } else if (!this.fled.has(k) && was.has(k)) this.talk.delete(v); }
  }
  private folk(l: { gone: string[]; moods: [number, Mood][] }): void { this.gone = new Set(l.gone); this.moods.clear(); for (const [h, m] of l.moods) this.moods.set(h, m); }
  /** Was this player hit just now? */
  struck(id: number): boolean { return performance.now() - (this.hurtAt.get(id) ?? -1e9) < 300; }

  /** How another player looks in this picture: called once for every picture. */
  pose(id: number, dt: number): { held?: string; swing: number; draw: number; nock?: number; guard: number; worn?: string[]; off?: string; offGuard?: number } {
    const o = this.looks.get(id); if (!o) return { swing: 1, draw: 0, guard: 0 };
    if (o.swing >= 1 && o.does === 1) o.swing = 0; else o.swing = Math.min(1, o.swing + dt / SWING);
    o.draw = o.does === 2 || o.held === LOADED ? Math.min(1, o.draw + dt / .25) : Math.max(0, o.draw - dt / .15);
    o.nock = o.does === 2 ? Math.min(1, o.nock + dt / DRAW) : 0;
    o.guard = Math.max(0, Math.min(1, o.guard + (o.does === 3 ? dt : -dt) / .12)); const right = isShield([o.held, 1]);
    return { held: o.held || undefined, swing: o.swing, draw: o.draw, nock: o.nock, guard: right ? o.guard : 0, worn: o.worn, off: o.off || undefined, offGuard: right ? 0 : o.guard };
  }
  /** You look through the telescope now. */
  looking = false;
  /** Tells the server what is in your hand and what your arm does; a blow is kept for a moment, so that nobody misses it. */
  private show(now: number): void {
    const does: Does = this.guard ? 3 : this.pull > 0 || this.looking ? 2 : this.swing < 1 ? 1 : 0, k = `${this.g.slot} ${does}`;
    if (k === this.told2 || !this.online || (now - this.toldAt < 250 && this.told2.startsWith(`${this.g.slot} `) && does === 0)) return;
    this.told2 = k; this.toldAt = now; this.g.net!.say({ t: 'hold', slot: this.g.slot, does });
  }

  // ---------- from the server ----------
  hear(m: ToBrowser): void {
    if (m.t === 'resume') {
      const l = m.life; if (!l) return;
      this.n = 0; this.bag.s = l.s; this.bag.crate = null; this.bag.wide = false; this.me = l.me; this.setClock(l.clock); this.mobs.clear(); this.seated(); this.wagons.clear(); this.sail({ t: 'boats', l: [], gone: [...this.ships.keys()] }); this.things.clear(); this.grains.clear(); this.fires.clear(); this.arrows.clear(); this.rules = l.rules; this.visits = l.visits; this.sealed = l.sealed; this.written(l.signs, true); this.g.ui.rulesChanged(); this.folk(l); this.goods = new Set(l.goods); this.sold = new Map(l.sold); this.markets.clear(); for (const [h, q] of l.markets) this.markets.set(h, new Map(q)); this.few = new Map(l.few); this.told2 = '';
      this.wasOpen = false; if (this.g.ui.screen === 'bag' || this.g.ui.screen === 'trade') this.g.back();                      // the server has closed it too
      this.health(); this.redraw();
    } else if (m.t === 'bag') { if (m.n !== this.n) return; this.bag.s = m.s; this.bag.crate = m.crate; this.redraw(); }
    else if (m.t === 'open') { if (m.what === 'none') { if (this.g.ui.screen === 'bag') this.g.back(); return; } this.bag.wide = m.what === 'bench'; this.openAt = m.at ?? ''; this.window.called = m.name ?? 'Crate'; this.openBag(); }
    else if (m.t === 'me') {
      const was = this.me; this.me = m.me; this.health();
      if (m.hurt && !m.me.dead) { this.hud.hurt(); this.sound('hurt'); } if (m.me.dead && !was.dead) this.sound('death');
      if (levelAt(m.me.xp) > levelAt(was.xp)) this.sound('level'); if (m.me.xp !== was.xp && this.g.ui.screen === 'trade') this.redraw();
      if (was.dead && !m.me.dead) this.peak = -Infinity;
      if (was.asleep && !m.me.asleep) this.hud.sleeping(false, 0, 0);
    } else if (m.t === 'clock') this.setClock(m.at);
    else if (m.t === 'sleep') this.hud.sleeping(this.me.asleep, m.n, m.of);
    else if (m.t === 'mobs') {
      const now = performance.now();
      for (const [id, kind, x, y, z, yaw, hurt, more] of m.l) {
        let o = this.mobs.get(id); if (!o) this.mobs.set(id, o = { kind, from: [x, y, z, yaw], to: [x, y, z, yaw], when: now, step: 200, hurt: 0, growl: -1e9, x, z, walked: 0, swing: 0, young: false, love: false, bare: false, more: {} }); o.more = more ?? {}; o.young = (hurt & 4) > 0; o.love = (hurt & 8) > 0; o.bare = (hurt & 16) > 0;
        o.from = this.where(o, now); o.to = [x, y, z, yaw]; o.step = Math.max(150, Math.min(400, now - o.when)); o.when = now; if (hurt & 1) o.hurt = now;
        if (hurt & 2 && now - o.growl > 1500) { o.growl = now; if (kind !== SHARK) this.sound(kind === BEAR ? 'roar' : kind === BOAR ? 'grunt' : kind === SPIDER ? 'hiss' : 'growl', x, y, z); }
      }
      for (const id of m.gone) this.mobs.delete(id); this.seated();
    } else if (m.t === 'neigh') this.sound('neigh', ...m.at);
    else if (m.t === 'things') {
      const p = this.g.player, now = performance.now();
      for (const [id, x, y, z, item, n, from] of m.l) { const o = this.things.get(id); if (o) { o.was = this.lies(o, now); o.when = now; o.x = x; o.y = y; o.z = z; } else this.things.set(id, { item, x, y, z, yaw: 0, size: itemOf(item)?.tex ? 0.42 : 0.28, light: 1, n, from, born: now, when: now }); }
      let near = false; for (const id of m.gone) { const t = this.things.get(id); if (t && Math.hypot(t.x - p.x, t.z - p.z) < 2.6 && Math.abs(t.y - p.y) < 3 && !m.l.some(q => q[4] === t.item)) { near = true; this.caught.push({ ...t, y: t.y + .24, when: now }); } this.things.delete(id); } if (near) this.sound('pick');
    } else if (m.t === 'carts') this.roll(m); else if (m.t === 'boats') this.sail(m);
    else if (m.t === 'sand') {
      const now = performance.now(); for (const [id, x, y, z, cell] of m.l) if (this.g.world.ready(x, z)) this.grains.set(id, { id, x, y, z, t: 0, cell, since: now, now: y, down: 0, end: 0 });
      const tops = new Map<string, number>();                                                                       // this comes before the block that then lies there: what is under it now is what it lies on
      for (const q of m.gone.map(id => this.grains.get(id)).filter(q => !!q).sort((a, b) => a.now - b.now)) { const k = `${q.x},${q.z}`; q.down = now; q.end = Math.ceil(Math.max(this.under(q, q.now - 60), tops.get(k) ?? -Infinity) - .01); tops.set(k, q.end + 1); }
    } else if (m.t === 'fire') { const k = `${m.x},${m.y},${m.z}`; if (m.fuel || m.s.some(s => s)) this.fires.set(k, { ...m, since: performance.now() }); else this.fires.delete(k); }
    else if (m.t === 'shot') { this.arrows.set(m.id, { f: m.f, item: m.item, since: performance.now(), at: null, t: 0, gone: performance.now() + 9000 }); this.sound(m.item ? 'throw' : 'bow', ...(m.f.slice(0, 3) as [number, number, number])); }
    else if (m.t === 'stuck') { const a = this.arrows.get(m.id); if (!a) return; this.sound(m.block ? 'arrow' : 'hit', ...m.at); if (!m.block) { this.arrows.delete(m.id); return; } a.t = (performance.now() - a.since) / 1000; a.at = m.at; a.gone = performance.now() + 65000; }
    else if (m.t === 'taken') {
      const a = this.arrows.get(m.id), p = this.g.player; this.arrows.delete(m.id); if (!a?.at) return; const [x, y, z] = a.at;
      if (Math.hypot(x - p.x, z - p.z) < 2.6 && Math.abs(y - p.y) < 4) { this.sound('pick'); this.caught.push({ item: a.item ?? 'arrow', x, y, z, yaw: 0, size: .42, light: 1, when: performance.now() }); }
    }
    else if (m.t === 'push') { const p = this.g.player; p.vx += m.v[0]; p.vz += m.v[2]; if (!p.inWater) p.vy = Math.max(p.vy, m.v[1]); p.onGround = false; }
    else if (m.t === 'struck') { this.hurtAt.set(m.id, performance.now()); const o = this.g.net!.others.get(m.id)?.to; if (o) this.sound('hit', o[0], o[1], o[2]); }
    else if (m.t === 'blow') { const p = this.g.player, from = m.id === this.g.net!.world.you ? [p.x, p.y, p.z] : this.g.net!.others.get(m.id)?.to; if (from) { this.g.chips.sparks(m.how, m.at, from, this.g.eyeAt); this.sound(m.how === 'jump' ? 'crack' : 'sweep', ...m.at); } }
    else if (m.t === 'boom') { if (!m.fuse) this.g.chips.bang(m.at, this.g.eyeAt); this.sound(m.fuse ? 'fuse' : 'boom', ...m.at); }
    else if (m.t === 'blocked') { if (m.down && m.id === this.g.net!.world.you) this.knocked(m.down); const o = this.g.net!.others.get(m.id)?.to; const s = m.down ? 'smash' : 'shield'; if (o) this.sound(s, o[0], o[1], o[2]); else this.sound(s); }
    else if (m.t === 'looks') for (const [id, held, does, worn, off] of m.l) { const o = this.looks.get(id); this.looks.set(id, { held, does, worn, off, swing: o?.swing ?? 1, draw: o?.draw ?? 0, nock: o?.nock ?? 0, guard: o?.guard ?? 0 }); }
    else if (m.t === 'rules') { this.rules = m.rules; this.g.ui.rulesChanged(); this.health(); }
    else if (m.t === 'signs') this.written(m.l); else if (m.t === 'sealed') this.sealed = m.l;
    else if (m.t === 'goods') { this.goods = new Set(m.l); if (this.g.ui.screen === 'trade') this.stall.show(); }
    else if (m.t === 'sold') { this.sold = new Map(m.l); if (this.g.ui.screen === 'trade') this.stall.show(); }
    else if (m.t === 'market') { this.markets.set(m.home, new Map(m.l)); if (this.g.ui.screen === 'trade') this.stall.show(); }
    else if (m.t === 'few') { this.few = new Map(m.l); if (this.g.ui.screen === 'trade') this.stall.show(); }
    else if (m.t === 'died') this.died = { id: m.id, name: m.name, how: m.how, at: performance.now() };
    else if (m.t === 'fled') this.flee(m.l);
    else if (m.t === 'moods') this.folk({ gone: [...this.gone], moods: m.l });
    else if (m.t === 'folk') {
      this.gone = new Set(m.gone); if (!m.hit) return; const v = this.villagers.find(q => `${q.home}/${q.n}` === m.hit); if (!v) return;
      this.folkHurt.set(m.hit, performance.now()); this.sound('hit', v.x, v.y, v.z); const l = this.fled.get(m.hit)?.[3] ? ALARM : OUCH; if (!this.gone.has(m.hit)) this.talk.set(v, { text: l[Math.floor(Math.random() * l.length)], until: performance.now() + 2500 });
    }
    else if (m.t === 'said') this.hud.say(m.name, m.text, m.name ? shirtOf(m.name, this.g.net!.clothes.get(m.name)) : '');
  }
  private setClock(at: number): void { this.clockAt = at; this.clockWhen = performance.now(); }
  private health(): void { this.hud.health(this.me, this.g.net!.world.name, this.rules.death === 'grave'); }
  /** Blocks somebody else changed near you make a sound. */
  others(e: number[]): void {
    if (e.length > 12) return; const w = this.g.world;
    for (let i = 0; i < e.length; i += 4) if (e[i + 3] === 0) for (const q of this.grains.values()) if (q.x === e[i] && q.y === e[i + 1] && q.z === e[i + 2] && !q.down) return;              // begins to fall: it is heard when it lands
    for (let i = 0; i < e.length; i += 4) if (w.ready(e[i], e[i + 2])) { const was = w.get(e[i], e[i + 1], e[i + 2]); if (defOf(was).kind === 'liquid' || defOf(e[i + 3]).kind === 'liquid') continue; if (idOf(was) !== idOf(e[i + 3])) { if (!e[i + 3]) this.g.chips.burst(e[i], e[i + 1], e[i + 2], was, this.g.eyeAt); this.sound(e[i + 3] ? 'put' : 'dig', e[i], e[i + 1], e[i + 2]); return; } } }

  // ---------- the bag ----------
  redraw(): void { this.window.show(this.g.ui.screen === 'bag'); if (this.g.ui.screen === 'trade') this.stall.show(); this.g.ui.slots(this.bag.s.slice(0, 9), this.g.slot, this.named, this.bag.s[OFF]); this.named = false;
    const i = shieldAt(this.bag, this.g.slot), T = this.g.touch; T.shielded(i >= 0); if (i >= 0) showSlot(T.shield, this.bag.s[i], 44); }
  /** An axe hit your shield: it stays down for a while. */
  private knocked(s: number): void { this.downUntil = performance.now() + s * 1000; this.guard = this.kept = false; this.told = 0; this.note(`An axe knocked your shield down for ${s} seconds`); }
  /** What is in your hand goes into the second one, and the other way round. */
  private swap(place: number): void {
    const s = this.bag.get(place); if (!s && !this.bag.s[OFF]) return;
    this.op(['swap', place]); this.sound('tap');
  }
  select(): void { this.named = true; this.redraw(); }
  private op(o: Op): void {
    if (o[0] === 'click' && this.bag.oven && o[1] >= CRATE && this.bag.s[HAND]?.[0] === 'aluminium_ore') this.note('This fire is not hot enough for aluminium. That needs electricity.');
    if (!this.online) return; this.n++; const r = o[0] === 'make' ? this.bag.result : null; this.bag.do(o); this.g.net!.say({ t: 'op', n: this.n, op: o }); if (r) this.sound('put'); this.redraw();
  }
  private openBag(): void { this.wasOpen = true; this.g.openScreen('bag'); this.redraw(); }
  private trade(what: string, sell: boolean, of: number): void {
    const v = this.at2; if (!this.online || !v?.trade) return; const n = trade(this.bag, what, sell, of, this.selling, this.goods, v.trade, this.sold, this.market(v.home)); if (!n) { this.note(sell ? 'There is no room for coins in your bag' : 'There is no room in your bag'); return; }
    this.n++; this.g.net!.say({ t: 'trade', n: this.n, what, sell, of: n, who: v.n }); if (sell) { const l = this.last; this.last = { what, n: n + (l?.what === what && l.who === v ? l.n : 0), who: v, at: performance.now() }; } this.sound('coin'); this.redraw();
  }
  /** The smith makes something better. */
  private better(place: number, what: Better): void { const v = this.at2; if (!this.online || v?.trade !== 'smith' || !improve(this.bag, place, what, this.selling, this.me)) return; this.n++; this.g.net!.say({ t: 'improve', n: this.n, place, what, who: v.n }); this.sound('smith'); this.health(); this.redraw(); }
  /** What the village of the open stall thinks of you. */
  private selling: Mood = 0;
  private openChat(): void { this.g.openScreen('chat'); this.hud.focusChat(); }
  /** A key while playing. */
  key(code: string): void {
    if (this.me.dead) return;
    if (code === 'KeyE') { this.bag.wide = false; this.openBag(); } else if (code === 'KeyT' || code === 'Enter') this.openChat(); else if (code === 'KeyQ') { if (this.held && this.free) this.op(['throw', this.g.slot, false]); } else if (code === 'KeyF') { if (this.free) this.swap(this.g.slot); }
  }
  /** A key while a window is open. */
  menuKey(code: string, e: KeyboardEvent): boolean {
    const s = this.g.ui.screen;
    if (s === 'bag') {
      const o = this.window.over; if (e.target instanceof HTMLInputElement) { if (code === 'Escape') { e.preventDefault(); this.g.back(); } return true; }      // searching in the recipe book: letters are only letters
      if (code === 'Escape' || code === 'KeyE') { e.preventDefault(); this.g.back(); } else if (code === 'KeyQ' && o >= 0 && this.bag.get(o)) this.op(['throw', o, false]);
      else if (code === 'KeyF' && o >= 0 && o < PLACES && !this.bag.s[HAND]) this.swap(o);
      else if (/^Digit[1-9]$/.test(code) && o >= 0 && !this.bag.s[HAND]) { this.op(['click', o, false]); this.op(['click', +code[5] - 1, false]); if (this.bag.s[HAND]) this.op(['click', o, false]); }
      return true;
    }
    if (s === 'trade') { if (code === 'Escape' || code === 'KeyE') { e.preventDefault(); this.g.back(); } return true; }
    if (s === 'sign') { if (code === 'Escape') { e.preventDefault(); this.g.back(); } return true; }
    return s === 'chat' || s === 'dead';
  }
  press(w: string): void { if (w === 'bag') this.key('KeyE'); else if (w === 'chat') this.key('KeyT'); }
  /** The middle mouse button: hold what you look at. From further down in the bag it comes into an empty place of the hotbar, or changes with what you hold. */
  pick(): void {
    const h = this.aim.hit, b = this.bag, at = this.g.slot; if (!h || !this.free) return;
    const n = defOf(h.cell).name, i = b.s.findIndex((s, k) => k < PLACES && !!s && (s[0] === n || (isCrop(h.cell) && itemOf(s[0])?.block === idOf(h.cell)))); if (i < 0) return; if (i < 9) { this.g.select(i); return; }
    const empty = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => (at + k) % 9).find(k => !b.s[k]) ?? at; this.op(['bring', i, empty]); this.g.select(empty);
  }

  // ---------- hands ----------
  /** Does what you look at answer to a click: somebody from the village, a crate, a door? */
  private answers(a: Aim): boolean { return !!a.who || !!a.cart || !!a.boat || this.led(a) || (!!a.hit && !this.g.player.sneaking && (USABLE.has(defOf(a.hit.cell).name) || !byHand(a.hit.cell) || useEdits(this.g.world, a.hit).length > 0)); }
  private get free(): boolean { return this.online && !this.me.dead && !this.me.asleep; }
  private get hungry(): boolean { return this.me.food < FULL || this.me.hp < FULL; }
  /** Would the right button do something with this? */
  private works(s: Slot, a: Aim): boolean {
    const i = s && itemOf(s[0]); if (!i) return false; if (a.mob) return this.feeds(s, a) || (!!i.food && this.hungry);
    return i.block !== undefined || s[0] in BUCKETS || !!i.armour || !!shotBy(s) || i.tool?.kind === 'shield' || (!!a.hit && this.shapes(s, a.hit).length > 0) || (!!i.food && this.hungry);
  }
  /** What a hoe makes of earth, or an axe of a log. */
  private shapes(s: Slot, h: Hit): Edit[] { const k = s && itemOf(s[0])?.tool?.kind; return k === 'hoe' ? hoeEdits(this.g.world, h) : k === 'axe' ? peelEdits(this.g.world, h) : k === 'shovel' ? douseEdits(this.g.world, h) : k === 'lighter' ? lightEdits(this.g.world, h) : []; }
  /** Is this what the animal eats that you look at, or shears and a sheep with wool? */
  private feeds(s: Slot, a: Aim): boolean { const m = this.mobs.get(a.mob); return !!m && !!s && (ANIMALS[m.kind].eats === s[0] || (s[0] === 'rope' && !m.more.rope && !ANIMALS[m.kind].fierce && !ANIMALS[m.kind].lives) || (m.kind === HORSE && !m.young && (Object.hasOwn(LIKES, s[0]) || (s[0] === 'saddle' && !m.more.horse?.saddle))) || (s[0] === 'shears' && m.kind === SHEEP && !m.young && !m.bare)); }
  /** Which hand the right button uses: the right one, or the second one (its place in the bag) when the first has nothing to do. */
  private hand(a: Aim): number { const off = this.bag.s[OFF], i = off && itemOf(off[0]); return !i || i.tool || i.armour || this.works(this.held, a) || !this.works(off, a) ? this.g.slot : OFF; }
  private act(what: Act['what'], h: Hit, edits: Edit[], slot = this.g.slot): void {
    this.n++; this.g.world.apply(edits);
    this.g.net!.send(edits, { n: this.n, what, h: [h.x, h.y, h.z, h.nx, h.ny, h.nz], fy: h.fy, yaw: this.g.controls.yaw, slot, ...(this.g.player.sneaking ? { low: true } : {}) });
  }
  private note(t: string): void { const now = performance.now(); if (now - this.told > 2500) { this.told = now; this.g.ui.note(t); } }
  /** What is in the way of a look: an animal, somebody from the village, a block, or with a weapon in the hand another player. Otherwise you build and dig past your friends. */
  private seen(d: Ray): Aim {
    const e = this.g.eyeAt, hit = this.g.cast(d), arm = reachOf(this.held), now = performance.now(); let best = Math.min(arm, (arm > REACH ? this.g.cast(d, false, arm) : hit)?.dist ?? Infinity), mob = 0, man = 0, cart = 0, boat = 0, who: Villager | null = null;
    for (const [id, m] of this.mobs) { if (id === this.horse) continue; const [x, y, z] = this.where(m, now), k = ANIMALS[m.kind], f = m.young ? SMALL : 1, t = reachBox(e, d, x, y, z, k.half * f + 0.12, k.tall * f); if (t < best) { best = t; mob = id; } }
    if (isWeapon(this.held)) for (const o of this.g.net!.others.values()) { if (!o.to || o.to[5] & 4) continue; const [x, y, z, , , f] = o.from ? this.g.net!.where(o, now) : o.to, t = reachBox(e, d, x, y + (this.horseOf(o.id) ? SEAT : 0), z, 0.4, f & 8 ? .7 : 1.85); if (t < best && t > 0) { best = t; mob = 0; man = o.id; } }
    for (const v of this.villagers) { const t = reachBox(e, d, v.x, v.y, v.z, 0.35, sits(this.g.world, v) ? 1.5 : 1.85); if (t < best) { best = t; mob = man = 0; who = v; } }
    for (const [id, q] of this.wagons) { if (q.c.rider === this.g.net!.world.you) continue; const [x, y, z] = this.cartAt(q).at, t = reachBox(e, d, x, y, z, CART.half, CART.tall); if (t < best) { best = t; mob = man = 0; who = null; cart = id; } }
    for (const [id, q] of this.ships) { if (q.riders.includes(this.g.net!.world.you)) continue; const t = reachBox(e, d, q.at[0], q.at[1], q.at[2], BOAT.half + .05, BOAT.tall); if (t < best) { best = t; mob = man = cart = 0; who = null; boat = id; } }
    return { hit: mob || man || who || cart || boat ? null : hit, mob, man, cart, boat, who };
  }
  private wave(): void { if (this.swing >= 1) this.swing = 0; }
  private blow(what: 'animal' | 'player' | 'folk' | 'cart' | 'boat', id: number, home = 0): void { this.at = ''; this.rest = restOf(this.held); this.swing = 0; if (this.ran >= CHARGE.run) this.sound('throw'); this.ran = 0; if (what === 'animal') this.sound('hit'); this.g.net!.place(this.g.stand, true); this.g.net!.say({ t: 'hit', what, id, home, slot: this.g.slot }); }
  /** Left button or finger held down: dig, or hit whoever is there. */
  private strike(a: Aim, dt: number, first: boolean): number | null {
    if (a.mob) { if (this.rest <= 0) this.blow('animal', a.mob); return null; }
    if (a.man) { this.at = ''; if (this.rest <= 0) this.blow('player', a.man); return null; }
    if (a.cart) { if (this.rest <= 0) { this.blow('cart', a.cart); this.sound('tap'); } return null; }
    if (a.boat) { if (this.rest <= 0) { this.blow('boat', a.boat); this.sound('tap'); } return null; }
    if (a.who) {                                                              // the first time only a warning: nobody hits a villager by accident
      this.at = ''; if (this.rest > 0) return null; const now = performance.now();
      if (this.warned?.who === a.who && now - this.warned.at < 8000) { this.warned.at = now; this.blow('folk', a.who.n, a.who.home); } else { this.warned = { who: a.who, at: now }; this.rest = 1.2; this.wave(); this.told = 0; this.note(`${a.who.name} doesn't like that. Go on, and the village will remember it.`); }
      return null;
    }
    const h = a.hit; if (!h) { if (first) this.wave(); this.at = ''; return null; }
    if (this.rest > 0) return null;
    if (isFirm(h.cell)) { const key = lockOf(h.cell), why = (key ? `Nobody can break this chest. A ${labelOf([key, 1]).toLowerCase()} opens it.` : 'Vault stone: nobody can break it. There must be another way.'); if (first) { this.wave(); this.sound('tap'); this.told = 0; } if (first || this.g.controls.touching) this.note(why); this.at = ''; return null; }
    const held = this.held, k = `${h.x},${h.y},${h.z},${idOf(h.cell)},${held?.[0]}`; if (k !== this.at) { this.at = k; this.done = 0; this.knock = 0; this.scratched = .05; }
    const e = breakEdits(this.g.world, h); if (!e.length) { this.at = ''; if (first) this.wave(); return null; } if (this.barred(e, first)) { this.at = ''; if (first) this.sound('tap'); else if (this.g.controls.touching) this.note(SEALED); return null; }      // a finger that stays is never the first
    if (!gives(h.cell, held) && this.done === 0 && defOf(h.cell).kind !== 'liquid') this.note(`${defOf(h.cell).label}: you need a better tool to get something out of it`);
    const time = digTime(h.cell, held); this.wave(); this.done += time ? dt / time : 1; this.knock -= dt;
    if (this.done < 1) {
      if (this.knock <= 0) { this.knock = 0.26; this.sound('tap'); }
      for (this.scratched -= dt; this.scratched <= 0; this.scratched += .075) this.g.chips.scratch(h.x, h.y, h.z, h.cell, [h.nx, h.ny, h.nz]);
      return this.done;
    }
    this.g.shatter(e);
    this.act('dig', h, e); this.sound(/glass|jar/.test(defOf(h.cell).name) ? 'break' : 'dig'); this.at = ''; this.done = 0; this.rest = time ? 0.08 : 0.2; return null;
  }
  /** Right button or a tap. first: just pressed, not held on. finger: a tap, which also eats at once. */
  private use(a: Aim, first: boolean, finger: boolean, d: Ray): void {
    const g = this.g, slot = this.hand(a), held = this.bag.s[slot], item = held && itemOf(held[0]);
    if (a.who) { if (first) this.speak(a.who); return; }
    if (a.cart) { if (first) this.board(a.cart); return; }
    if (a.boat) { if (first) this.embark(a.boat); return; }
    if (first && a.hit && defOf(a.hit.cell).kind === 'fence' && !g.player.sneaking && this.leads()) { this.wave(); g.net!.say({ t: 'tie', x: a.hit.x, y: a.hit.y, z: a.hit.z }); this.sound('put'); return; }
    if (this.feeds(held, a)) { if (first) { this.wave(); this.n++; g.net!.say({ t: 'feed', n: this.n, id: a.mob, slot }); this.sound(held![0] === 'shears' ? 'snip' : held![0] === 'rope' || held![0] === 'saddle' ? 'put' : 'eat'); } return; }
    if (this.led(a) && !(finger && isWeapon(held))) { if (first) this.greet(a.mob); return; }
    if (held?.[0] === 'shears' && this.mobs.get(a.mob)?.kind === SHEEP) { if (first) this.note(this.mobs.get(a.mob)!.young ? 'It is too young: wait until it is grown up' : 'Its wool has to grow again first'); return; }
    if (this.shoots === 'crossbow' && finger && !this.answers(a)) { if (!first) return; if (held![0] === LOADED) this.loose(d); else this.note('Hold your finger still to load the crossbow, then tap to shoot'); return; }
    if ((a.mob || a.man) && finger) { this.strike(a, 0, true); return; }
    if (this.shoots) { if (finger && first && !this.answers(a)) this.note(this.shoots === 'spear' ? 'Tap somebody to stab, hold your finger still to raise the spear, lift it to throw' : 'Hold your finger still to draw the bow, lift it to shoot'); if (!this.answers(a)) return; }
    if (held?.[0] === 'telescope' && finger && first && !this.answers(a)) { this.note('Hold your finger still to look through the telescope'); return; }
    if (isShield(held) && !this.answers(a)) { if (finger && first) { this.swap(g.slot); this.note('The shield is in your other hand. Hold its button to block.'); } return; }
    const sees = item?.block ? placeSees(item.block) : null, h = sees ? g.cast(d, sees) : a.man ? g.cast(d) : a.hit;
    if (held?.[0] === 'boat') {                                               // it looks for water, which hands otherwise reach through
      const q = g.cast(d, isWater); if (!first) return; if (!q || (!isWater(q.cell) && q.ny !== 1)) { this.wave(); this.note('Put the boat on water'); return; }
      this.swing = 0; this.n++; this.bag.take(slot); g.net!.say({ t: 'boat', n: this.n, x: q.x, y: q.y, z: q.z, slot, yaw: Math.round(g.controls.yaw * 1000) / 1000 }); this.sound('put'); this.redraw(); return;
    }
    if (held?.[0] === 'minecart') {
      if (!first || !h) return; if (!isRail(h.cell)) { this.wave(); this.note('A minecart goes on rails'); return; }
      this.swing = 0; this.n++; this.bag.take(slot); g.net!.say({ t: 'cart', n: this.n, x: h.x, y: h.y, z: h.z, slot }); this.sound('put'); this.redraw(); return;
    }
    if (h && item?.tool?.kind === 'lighter') {
      if (!first) return; const e = lightEdits(g.world, h), keg = e.length > 0 && defOf(e[0].to).kind === 'keg', camp = e.length > 0 && defOf(e[0].to).kind === 'camp', r = this.rules;
      if (!e.length) { if (!this.answers(a) || defOf(h.cell).kind === 'camp') { this.wave(); this.note(prop(h.cell, 'lit') ? 'It burns already' : 'Nothing here catches fire'); return; } }
      else if (keg ? r.kegs === 'off' : !camp && r.fire === 'off') { this.note(keg ? 'TNT is switched off in this world' : 'Fire is switched off in this world'); return; }
      else if (this.barred(e)) return; else { this.swing = 0; this.act('put', h, e, slot); this.sound('light'); if (keg) this.note('Run!'); return; }
    }
    if (h && item?.tool?.kind === 'shovel') { const e = first ? douseEdits(g.world, h) : []; if (e.length) { if (this.barred(e)) return; this.swing = 0; this.act('put', h, e, slot); this.sound('dig'); return; } }
    if (h && !g.player.sneaking) {
      if (defOf(h.cell).kind === 'sign') { if (first) { this.wave(); if (this.vaults.has(h.x, h.y, h.z)) this.note(SEALED); else this.letter(h.x, h.y, h.z); } return; }
      const e = useEdits(g.world, h); if (defOf(h.cell).kind === 'button' && prop(h.cell, 'on')) return;         // it comes out by itself; building freely, a second click does it
      if (e.length) { if (first) { this.wave(); this.act('use', h, e); this.sound(defOf(h.cell).kind === 'bell' ? 'bell' : 'tap'); } return; }
      if (!byHand(h.cell)) { if (first) { this.wave(); this.sound('tap'); this.note('Iron doors don\'t open by hand: put a button, a lever or a pressure plate near them'); } return; }
      if (USABLE.has(defOf(h.cell).name)) { if (first) { this.wave(); this.n++; g.net!.say({ t: 'touch', n: this.n, x: h.x, y: h.y, z: h.z, slot: g.slot }); } return; }
    }
    if (h && item?.tool?.kind === 'axe') {
      const e = first ? peelEdits(g.world, h) : []; if (e.length) { if (this.barred(e)) return; this.swing = 0; this.act('put', h, e, slot); this.sound('dig'); return; }
    }
    if (h && item?.tool?.kind === 'hoe') {
      const e = hoeEdits(g.world, h); if (e.length) { if (this.barred(e, first)) return; this.swing = 0; this.act('put', h, e, slot); this.sound('dig'); } else if (first && finger) this.note('Farmland comes from grass or earth with nothing on it'); return;
    }
    if (item?.food && !(h && this.sows(h, held))) { if (finger) this.eat(slot); return; }
    if (item?.armour) { if (first) { this.op(['wear', g.slot]); this.sound('tap'); this.note(`${item.label} on: your armour stops ${Math.round(stops(wornOf(this.bag)) * 100)} %`); } return; }
    if (held && BUCKETS[held[0]]) { if (first) this.pour(held[0], d, slot); return; }
    if (h && item?.block) {
      const p = g.player, e = placeEdits(g.world, h, item.block, g.controls.yaw, { x: p.x, y: p.y, z: p.z, half: p.half, tall: p.tall }, p.sneaking);
      if (e.length && this.barred(e, first)) return;
      if (e.length) { this.swing = 0; this.act('put', h, e, slot); this.bag.take(slot); this.sound('put'); this.redraw(); if (defOf(item.block).kind === 'sign') this.letter(e[0].x, e[0].y, e[0].z); }
      else if (first && held![0].endsWith('_sapling')) this.note('A sapling needs grass or dirt to grow on');
      else if (first && isCrop(item.block)) this.note('Seeds go on farmland: make some with a hoe')
      else if (first && defOf(item.block).kind === 'carpet') this.note('A carpet needs something to lie on');
      else if (first && sees) this.note('It lies on still water: aim at that');
      else if (first && held![0] === 'reeds') this.note('Reeds grow on earth, sand or clay right beside water');
    } else if (h && finger) this.note('Hold your finger still to dig');
  }
  /** Can this be planted there? Then nobody eats it by mistake. */
  private sows(h: Hit, s: Slot): boolean { const b = s && itemOf(s[0])?.block; return !!b && isCrop(b) && placeEdits(this.g.world, h, b, 0, { x: 0, y: -999, z: 0, half: .3, tall: 1.8 }).length > 0; }
  /** Fill a bucket or pour it out. It is aimed at water and lava, which hands otherwise reach through. */
  private pour(item: string, d: Ray, slot: number): void {
    const h = this.g.cast(d, bucketSees(item)), e = h ? bucketEdits(this.g.world, h, item) : []; this.wave();
    if (!h || !e.length) { if (item === 'bucket') this.note(this.g.cast(d, true) && defOf(this.g.cast(d, true)!.cell).kind === 'liquid' ? 'This only runs past: fill the bucket at the spring' : 'Aim at water or lava to fill it'); return; }
    if (this.barred(e)) return; this.act('put', h, e, slot); this.bag.turn(slot, BUCKETS[item].becomes(h.cell)); this.sound('put'); this.redraw();
  }
  private eat(slot: number): void {
    if (!this.hungry) { this.note('You are not hungry'); return; }
    this.n++; this.bag.take(slot); this.g.net!.say({ t: 'eat', n: this.n, slot }); this.sound('eat'); this.redraw();
  }
  /** What you hold shoots or is thrown: a bow, a crossbow, a spear. */
  private get shoots(): Shooter | null { return shotBy(this.held); }
  /** Lets the arrow of a loaded crossbow go. */
  private loose(d: Ray): void {
    const [, , ...worn] = this.held!; this.n++; this.bag.s[this.g.slot] = ['crossbow', 1, ...worn] as Stack; this.g.net!.say({ t: 'shoot', n: this.n, slot: this.g.slot, pull: 1, d: [d[0], d[1], d[2]] }); this.kick = 1; this.redraw();
  }
  /** How far the bow is drawn, the crossbow loaded or the spear raised, 0 to 1. */
  private get drawn(): number { return Math.min(1, this.pull / drawTime(this.held)); }
  /** The bow and the spear: hold to draw or raise, let go to shoot. The crossbow: hold until it is loaded, then it stays so. on: held down now; d: where it points. Returns how far it is. */
  private draw(on: boolean, d: Ray, dt: number): number | null {
    const how = this.shoots!, id = this.held![0]; if (this.pull && this.pulls !== id) this.pull = 0; this.pulls = id;
    if (on) {
      if (id === LOADED) return null;
      if (how !== 'spear' && this.bag.find('arrow') < 0) { this.note('You have no arrows'); this.pull = 0; return null; }
      this.pull += dt; this.way = d; if (how !== 'crossbow' || this.pull < drawTime(this.held)) return this.drawn;
      this.pull = 0; this.stays = true; this.n++; this.bag.take(this.bag.find('arrow')); this.bag.s[this.g.slot] = [LOADED, 1, ...this.held!.slice(2)] as Stack;
      this.g.net!.say({ t: 'load', n: this.n, slot: this.g.slot }); this.sound('load'); this.redraw(); return null;
    }
    const p = this.drawn; this.pull = 0; if (how === 'crossbow' || p < (how === 'spear' ? TOSS : LEAST)) return null;
    this.n++; this.bag.take(how === 'spear' ? this.g.slot : this.bag.find('arrow')); this.g.net!.say({ t: 'shoot', n: this.n, slot: this.g.slot, pull: p, d: [this.way[0], this.way[1], this.way[2]] }); this.kick = 1; this.redraw(); return null;
  }
  tap(d: Ray, long: boolean): void { if (!long && this.free && !this.guard) this.use(this.seen(d), true, true, d); }
  /** The right button is still held since the shield went up: then it stays up, whatever you look at. */
  private kept = false;
  /** Do you hold the shield up? Its button, or a finger that stays while it is in the hand; with the mouse the right button, when there is nothing else for it to do. */
  private hides(finger: boolean, right: boolean): boolean {
    const i = shieldAt(this.bag, this.g.slot), c = this.g.controls, held = this.held, item = held && itemOf(held[0]);
    if (i < 0 || performance.now() < this.downUntil || !c.held.right) this.kept = false; if (i < 0 || performance.now() < this.downUntil) return false;
    if (this.g.touch.guard || (finger && i !== OFF)) return true;
    if (!c.held.right || this.kept) return this.kept; if (this.pull || this.answers(this.aim)) return false;
    const busy = i === OFF && !!item && held !== null && (!!this.shoots || held[0] === 'telescope' || !!item.armour || held[0] in BUCKETS || (!!item.food && this.hungry) || this.feeds(held, this.aim) || (!!this.aim.hit && this.shapes(held, this.aim.hit).length > 0) || (!!item.block && !(right && !this.aim.hit)));
    return this.kept = !busy;
  }
  private hands(dt: number, playing: boolean): number | null {
    const c = this.g.controls, T = this.g.touch, left = c.pressed.left > 0, right = c.pressed.right > 0; c.pressed.left = c.pressed.right = 0;
    this.rest -= dt; this.wait -= dt; this.swing = Math.min(1, this.swing + dt / SWING);
    this.guard = false; const finger = c.touching ? T.dig : null, looked = this.looking; let done: number | null = null; this.looking = false;
    if (!playing || !this.free) { this.at = ''; this.eating = 0; this.pull = 0; this.hud.progress(null); if ((left || right) && playing && !this.online) this.note('No connection'); return null; }
    this.aim = this.seen(finger ? this.g.ray(...finger) : this.g.ray(0, 0));
    this.guard = this.hides(!!finger, right); if (this.guard) { this.at = ''; this.eating = this.pull = 0; this.hud.progress(null); return null; }          // hitting and hiding at once is not possible
    if (!finger && !c.held.right) this.stays = false;
    if (this.held?.[0] === 'telescope' && (finger || c.held.right) && (looked || finger || !this.answers(this.aim))) { this.looking = true; this.at = ''; this.eating = this.pull = 0; this.hud.progress(null); return null; }
    if (this.shoots) {                                                        // right button, or a finger that stays; people, crates and doors still answer to a click
      const busy = this.answers(this.aim); if (right && busy && !this.pull) { this.use(this.aim, true, false, this.g.ray(0, 0)); return null; }
      if (this.held![0] === LOADED && !this.stays) { if (right) { this.loose(this.g.ray(0, 0)); this.hud.progress(null); return null; } if (finger) this.note('It is loaded: tap to shoot'); }
      if (c.held.left || left) this.strike(this.aim, dt, left); else this.at = '';
      const q = this.draw(!!finger || (c.held.right && !(busy && !this.pull)), finger ? this.g.ray(...finger) : this.g.ray(0, 0), dt), spot = finger; this.eating = 0;
      if (spot && q !== null) this.hud.progress(q, (spot[0] + 1) / 2 * innerWidth, (1 - spot[1]) / 2 * innerHeight, true); else this.hud.progress(q); return null;
    }
    this.pull = 0;
    if (isShield(this.held)) {                                                // it is down: nobody digs with it by holding a finger
      this.eating = 0; this.hud.progress(null); if (right) this.use(this.aim, true, false, this.g.ray(0, 0)); else if (c.held.left || left) return this.strike(this.aim, dt, left); this.at = ''; return null;
    }
    if (c.held.left || left || finger) done = this.strike(this.aim, dt, left); else this.at = '';
    if (!c.held.left && (right || c.held.right)) {
      const slot = this.hand(this.aim), h = this.bag.s[slot], food = h && itemOf(h[0])?.food && !(this.aim.hit && this.sows(this.aim.hit, h));
      if (right || this.wait <= 0) { this.wait = right ? 0.3 : 0.2; this.use(this.aim, right, false, this.g.ray(0, 0)); }
      const eats = c.held.right && food && !this.answers(this.aim);
      if (eats) { if (!this.hungry) { this.note('You are not hungry'); this.eating = 0; } else if ((this.eating += dt) > EAT) { this.eating = 0; this.eat(slot); } } else this.eating = 0;
    } else this.eating = 0;
    if (finger && done !== null) this.hud.progress(done, (finger[0] + 1) / 2 * innerWidth, (1 - finger[1]) / 2 * innerHeight, true); else this.hud.progress(done ?? (this.eating ? this.eating / EAT : null));
    return done;
  }

  /** The first words to somebody new, when they press Play: before that the menu hides them. */
  welcome(): void { this.fresh = true; }
  private fresh = false;

  // ---------- villagers ----------
  private meet(t: number): void {
    if (this.fresh && this.g.controls.locked) { this.fresh = false; this.hud.say('', 'Welcome! There is a village about 200 steps from here. Find it!', ''); }
    if (t - this.looked < 2000) return; this.looked = t;
    const p = this.g.player, m = this.g.maker!, all: Villager[] = [];
    for (const s of m.sites.near('village', p.x - 130, p.z - 130, p.x + 130, p.z + 130)) { let l = this.known.get(s.seed); if (!l) this.known.set(s.seed, l = villagersOf(s, m.buildings)); all.push(...l); }
    this.nearby = all.filter(v => Math.hypot(v.x - p.x, v.z - p.z) < 72);
  }
  private nearby: Villager[] = [];
  /** The living villagers around you. */
  get villagers(): Villager[] { return this.gone.size ? this.nearby.filter(v => !this.gone.has(`${v.home}/${v.n}`)) : this.nearby; }
  private readonly known = new Map<number, Villager[]>();
  private speak(v: Villager): void {
    if (this.fled.has(`${v.home}/${v.n}`)) { this.talk.set(v, { text: ALARM[Math.floor(Math.random() * ALARM.length)], until: performance.now() + 2500 }); return; }
    const now = performance.now(), n = Math.abs(Math.floor(now / 4000) + v.seed), mood = this.moods.get(v.home) ?? 0, recent = <T extends { at: number }>(q: T | null): T | null => q && now - q.at < NEWS ? q : null, died = recent(this.died), last = recent(this.last);
    const worn = wornOf(this.bag).flatMap(s => s ? [s[0].replace(/_[a-z]+$/, '')] : []), of = [...worn].sort((a, b) => worn.filter(q => q === b).length - worn.filter(q => q === a).length)[0], near = [WOLF, BEAR, BOAR].find(k => [...this.mobs.values()].some(m => m.kind === k && !m.young && Math.hypot(m.x - v.x, m.z - v.z) < 24));
    const text = talk(n, { trade: v.trade, sitting: sits(this.g.world, v), mood, night: isNight(this.clock), beast: near === undefined ? null : near === WOLF ? 'wolf' : near === BEAR ? 'bear' : 'boar', hp: this.me.hp, food: this.me.food, armour: of ? { of: of.replace('_', ' '), n: worn.length } : null,
      died: died && { name: died.name, how: died.how, you: died.id === this.g.net!.world.you }, sold: last && last.who.home === v.home ? { what: inText(labelOf([last.what, 1])).replace(' ingot', ''), n: last.n, to: last.who.name, mine: last.who === v } : null, tip: n & 4 && !v.trade ? this.pays(n, v) ?? this.tip('mine', v) : this.tip(n & 2 ? 'mine' : 'crater', v), pays: v.trade && this.pays(n, v, v.trade) });
    this.talk.set(v, { text, until: now + 5000 });
    if (v.trade && this.online && mood !== 2) { this.selling = mood; this.at2 = v; this.stall.greet(v.name, v.trade, text, mood, this.g.slot); this.g.openScreen('trade'); this.redraw(); }
  }
  /** What another village not far away pays more for than this one, or sells for less. */
  private pays(n: number, v: Villager, of: Trade = 'smith'): string | null {
    const far = 1400, m = this.g.maker!, d = (s: Site): number => Math.hypot(s.x - v.x, s.z - v.z), ids = STOCK[of].filter(id => this.goods.has(id)), l = m.sites.near('village', v.x - far, v.z - far, v.x + far, v.z + far).filter(s => s.seed !== v.home).sort((a, b) => d(a) - d(b)).slice(0, 3);
    const all = l.flatMap(s => ids.map(id => ({ s, id, by: usual(m.seed, s.seed, id) - usual(m.seed, v.home, id) }))).filter(q => Math.abs(q.by) >= 12); if (!all.length) return null;
    const q = all[Math.floor(n / 6) % all.length], what = inText(labelOf([q.id, 1])).replace(' ingot', ''), way = WAYS[Math.round(Math.atan2(q.s.x - v.x, -(q.s.z - v.z)) / (Math.PI / 4) + 8) % 8], steps = Math.max(50, Math.round(d(q.s) / 50) * 50);
    return `In the village ${steps} steps ${way}, ${what} is ${q.by > 0 ? 'worth more' : 'cheaper'} than here.`;
  }
  /** Which way to the nearest mine or crater. */
  private tip(kind: SiteKind, v: Villager): string | null {
    const far = 900, d = (s: Site): number => Math.hypot(s.x - v.x, s.z - v.z), l = this.g.maker!.sites.near(kind, v.x - far, v.z - far, v.x + far, v.z + far).filter(s => kind !== 'mine' || s.r).sort((a, b) => d(a) - d(b))[0]; if (!l) return null;             // only mines with a way in
    const way = WAYS[Math.round(Math.atan2(l.x - v.x, -(l.z - v.z)) / (Math.PI / 4) + 8) % 8], n = Math.max(50, Math.round(d(l) / 50) * 50);
    return kind === 'mine' ? `There is an old mine to the ${way}, about ${n} steps.` : `Something fell from the sky, ${n} steps ${way}.`;
  }

  // ---------- minecarts ----------
  private readonly wagons = new Map<number, Wagon>(); private steered = ''; private askedCart = 0; private getOut = false; private aims = 0;
  private get mine(): Wagon | null { const you = this.g.net!.world.you; for (const q of this.wagons.values()) if (q.c.rider === you) return q; return null; }
  /** Do you sit in a cart? */ get riding(): boolean { return this.mine !== null; }
  private cartAt(q: Wagon): { at: number[]; way: readonly number[] } { const w = this.g.world, c = q.c, on = isRail(w.get(c.x, c.y, c.z)), p = on ? cartPose(w, c) : { at: [c.x + .5, c.y + .06, c.z + .5], way: [0, 0, 1] }; return { at: p.at.map((v, i) => v + q.off[i]), way: p.way }; }
  /** Where somebody sits, if they are in a cart or a boat. */
  seat(id: number): number[] | null {
    for (const q of this.ships.values()) { const k = q.riders.indexOf(id); if (k >= 0) { const [x, y, z] = seatOf(q.at[0], q.at[1], q.at[2], q.at[3], k, q.riders.length > 1); return [x, y - .22, z]; } }
    for (const q of this.wagons.values()) if (q.c.rider === id) return this.cartAt(q).at; return null;
  }
  private board(id: number): void { const now = performance.now(); if (now - this.askedCart < 300 || !this.online) return; this.askedCart = now; this.wave(); if (this.wagons.get(id)?.c.rider) { this.note('Somebody sits in it'); return; } this.getOut = false; this.g.net!.say({ t: 'ride', id }); }
  private roll(m: Extract<ToBrowser, { t: 'carts' }>): void {
    const you = this.g.net!.world.you, was = this.mine; for (const id of m.gone) this.wagons.delete(id);
    for (const [id, x, y, z, s, v, rider, go, yaw, hit] of m.l) {
      const c: Cart = { id, x, y, z, s, v, rider, go, yaw }, o = this.wagons.get(id); if (!o) { this.wagons.set(id, { c, off: [0, 0, 0], hit: hit ? performance.now() : -1e9, clicked: '' }); continue; }
      const at = this.cartAt(o).at; if (rider === you && o.c.rider === you) { c.go = o.c.go; c.yaw = o.c.yaw; } o.c = c; o.off = [0, 0, 0]; const now = this.cartAt(o).at, d = at.map((v, i) => v - now[i]); if (Math.hypot(...d) < 4) o.off = d; if (hit) o.hit = performance.now();
    }
    const now = this.mine; if (now && !was) { this.steered = ''; this.getOut = false; this.told = 0; this.note(this.g.phone ? 'Push the stick forward to go, back to brake, ▼ to get out' : 'W to go, S to brake, Shift to get out'); this.sound('tap'); }
    if (was && !now) this.step(was);
  }
  /** Gets out, on the side where there is room; if there is none, on top. */
  private step(q: Wagon): void {
    const w = this.g.world, p = this.g.player, { at, way } = this.cartAt(q); this.peak = -Infinity; if (this.me.dead || Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2]) > 5) return;
    const l = Math.hypot(way[0], way[2]) || 1, sx = -way[2] / l, sz = way[0] / l, look = Math.sin(this.g.controls.yaw) * sx - Math.cos(this.g.controls.yaw) * sz < 0 ? -1 : 1, clear = (x: number, y: number, z: number): boolean => [.05, .9, 1.75].every(u => [-.29, .29].every(a => [-.29, .29].every(b => !solidAt(w, x + a, y + u, z + b))));
    for (const side of [look, -look]) for (const y of [Math.floor(at[1] + .05), Math.floor(at[1] + .05) + 1]) { const x = at[0] + sx * side, z = at[2] + sz * side; if (clear(x, y, z)) { p.teleport(x, y + .001, z); return; } }
    p.teleport(at[0], at[1] + .05, at[2]);
  }
  /** Rolls the carts on; you ride along. i: what the keys want. true: you sit in one, and your legs do nothing. */
  carry(i: Intent, dt: number): boolean {
    const g = this.g, w = g.world, near = [g.player.x, g.player.y, g.player.z];
    const mine = this.mine; if (mine) {
      const c = mine.c, go = i.forward > .25 ? 1 : i.forward < -.25 ? -1 : 0; let turn = i.yaw - c.yaw; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; if (go && (go !== c.go || Math.abs(turn) > .3)) { c.yaw = i.yaw; this.aims++; } c.go = go;
      const k = `${c.id} ${go} ${this.aims}`; if (k !== this.steered && this.online) { this.steered = k; g.net!.say({ t: 'steer', go, yaw: c.yaw }); }
      if (i.down && !this.getOut) { this.getOut = true; g.net!.say({ t: 'ride', id: 0 }); } if (!i.down) this.getOut = false;
    }
    for (const q of this.wagons.values()) {
      const c = q.c; const look = c.yaw; if (w.ready(c.x, c.z)) stepCart(w, c, dt); if (q === mine) g.controls.yaw += c.yaw - look; const f = Math.exp(-9 * dt); q.off = q.off.map(v => Math.abs(v) < .001 ? 0 : v * f);
      const k = `${c.x},${c.z}`; if (k !== q.clicked) { if (q.clicked && Math.abs(c.v) > .8 && Math.hypot(c.x - near[0], c.y - near[1], c.z - near[2]) < 18) this.sound('rail', c.x + .5, c.y, c.z + .5); q.clicked = k; }
    }
    if (!mine) return false;
    const p = g.player, { at } = this.cartAt(mine), v = cartPose(w, mine.c).way; p.teleport(at[0], at[1], at[2]); p.vx = v[0] * mine.c.v; p.vz = v[2] * mine.c.v; p.onGround = true; p.sneaking = p.flying = p.inWater = p.eyesInWater = false; this.peak = -Infinity; return true;
  }

  // ---------- boats ----------
  private readonly ships = new Map<number, Ship>(); private aboard = 0; private helm = 0; private bow = 0; private toldBow = 0; private rowedAt = 0;
  /** Do you sit in a boat? */ get sailing(): boolean { return this.aboard > 0; }
  private embark(id: number): void { const now = performance.now(); if (now - this.askedCart < 300 || !this.online) return; this.askedCart = now; this.wave(); if (this.ships.get(id)!.riders.length > 1) { this.note('There is no room for a third one'); return; } this.getOut = this.g.player.sneaking; this.g.net!.say({ t: 'board', id }); }
  private sail(m: Extract<ToBrowser, { t: 'boats' }>): void {
    const you = this.g.net!.world.you, now = performance.now();
    for (const id of m.gone) this.ships.delete(id);
    for (const [id, x, y, z, yaw, a, b, hit] of m.l) {
      const o = this.ships.get(id), to = [x, y, z, yaw], riders = [a, b].filter(q => q > 0); if (!o) { this.ships.set(id, { from: to, to, when: now, riders, hit: hit ? now : -1e9, oars: 0, at: to }); continue; }
      o.from = o.at; o.to = to; o.when = now; o.riders = riders; if (hit) o.hit = now;
    }
    let id = 0; for (const [i, q] of this.ships) if (q.riders.includes(you)) id = i; if (id === this.aboard) return;
    const was = this.aboard, p = this.g.player; this.aboard = id; this.helm = 0; if (was) this.ashore(); if (!id) return;
    const q = this.ships.get(id)!, steers = q.riders[0] === you; this.getOut = true; this.told = 0; this.sound('tap'); this.peak = -Infinity; p.vx = p.vy = p.vz = 0; this.bow = this.toldBow = q.at[3];
    const turn = q.at[3] - this.g.controls.yaw; if (steers) this.g.controls.yaw += turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    this.note(this.g.phone ? steers ? 'Stick: row and turn. ▼: get out' : '▼: get out' : steers ? 'W and S: row, A and D: turn. Shift: get out' : 'Shift: get out');
  }
  /** Out of the boat: onto land if there is some beside it, else into the water. */
  private ashore(): void {
    const p = this.g.player, w = this.g.world, [x, y, z] = [p.x, p.y, p.z], yaw = this.g.controls.yaw; p.mount = null; p.afloat = false; this.peak = -Infinity; if (this.me.dead) return;
    const firm = (a: number, b: number, c: number): boolean => boxesOf(w.get(Math.floor(a), Math.floor(b - .1), Math.floor(c)), () => 0).length > 0 && !isWater(w.get(Math.floor(a), Math.floor(b - .1), Math.floor(c)));
    for (const land of [true, false]) for (const far of [1, 1.35]) for (let k = 0; k < 8; k++) for (const up of [.001, .36, .86, 1.3]) { const q = yaw + [0, 1, -1, 2, -2, 3, -3, 4][k] * Math.PI / 4, a = x + Math.sin(q) * far, c = z - Math.cos(q) * far; if (p.fits(a, y + up, c) && (!land || firm(a, y + up, c))) { p.teleport(a, y + up, c); return; } }
    p.teleport(x, y + .3, z);
  }
  /** Before the body moves: in a boat the keys row. null: you are only taken along. */
  private row(i: Intent, dt: number): Intent | null {
    const g = this.g, p = g.player, q = this.ships.get(this.aboard)!, you = g.net!.world.you, now = performance.now(); if (i.down && !this.getOut) { this.getOut = true; g.net!.say({ t: 'board', id: 0 }); } if (!i.down) this.getOut = false; this.peak = -Infinity;
    if (q.riders[0] !== you) { p.mount = null; const was = q.at[3], at = this.shipAt(q, now); let d = at[3] - was; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; g.controls.yaw += d; const [x, y, z] = seatOf(at[0], at[1], at[2], at[3], 1, true); p.teleport(x, y, z); p.onGround = true; p.sneaking = p.flying = p.inWater = p.eyesInWater = false; return null; }
    if (!p.mount) { p.mount = { half: BOAT.half, tall: BOAT.manned, step: .1, speed: ROW, eye: BOAT.eye, boat: true }; p.teleport(q.at[0], q.at[1], q.at[2]); this.bow = q.at[3]; }
    const back = i.forward < -.2 ? -1 : 1, want = Math.abs(i.side) > .12 ? i.side * back * TURN * (p.afloat ? 1 : .35) : 0; this.helm += (want - this.helm) * (1 - Math.exp(-5 * dt)); this.bow += this.helm * dt; g.controls.yaw += this.helm * dt;
    if (Math.abs(this.bow - this.toldBow) > .02 && now - this.rowedAt > 90) { this.rowedAt = now; this.toldBow = this.bow; g.net!.say({ t: 'row', yaw: Math.round(this.bow * 1000) / 1000 }); }
    return { forward: Math.abs(i.forward) > .15 ? i.forward : Math.abs(i.side) > .3 ? .15 : 0, side: 0, jump: false, down: false, sprint: false, yaw: this.bow };
  }
  /** Where a boat is in this picture: under whoever steers it, or the two would shake. */
  private shipAt(q: Ship, now: number): number[] {
    const you = this.g.net!.world.you, first = q.riders[0]; if (first === you && this.g.player.mount?.boat) return q.at = [...this.pathOf, this.bow];
    const f = Math.min(1, (now - q.when) / 200), [a, b] = [q.from, q.to]; let turn = b[3] - a[3]; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; const at = [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * f), o = first && first !== you ? this.g.net!.others.get(first) : null;
    if (o?.to) { const r = o.from ? this.g.net!.where(o, now) : o.to; if (Math.hypot(r[0] - b[0], r[2] - b[2]) < 12) { at[0] = r[0]; at[1] = r[1]; at[2] = r[2]; } } return q.at = [...at, a[3] + turn * f];
  }

  // ---------- horses ----------
  /** The horse you sit on, 0: none; and how long you have held the button for a jump. */ private horse = 0; private wind = 0; private held2 = false; private pathOf: number[] = [0, 0, 0]; private askedHorse = 0;
  /** Do you sit on a horse? */ get mounted(): boolean { return this.horse > 0; }
  /** The horse somebody else sits on. */
  horseOf(id: number): Mob | null { for (const m of this.mobs.values()) if (m.more.rider === id) return m; return null; }
  /** Is this an animal that answers to a click with nothing special in the hand: a horse, or one on a rope? */
  private led(a: Aim): boolean { const m = this.mobs.get(a.mob); return !!m && (m.kind === HORSE || !!m.more.rope); }
  private leads(): boolean { const you = this.g.net!.world.you; for (const m of this.mobs.values()) if (m.more.rope === you) return true; return false; }
  /** A click on a horse: takes the rope off, or (sneaking) the saddle, or gets on. */
  private greet(id: number): void {
    const m = this.mobs.get(id)!, now = performance.now(), say = this.g.net!, h = m.more.horse; if (now - this.askedHorse < 300 || !this.online) return; this.askedHorse = now; this.wave();
    if (m.more.rope) { this.n++; say.say({ t: 'untack', n: this.n, id, what: 'rope' }); this.sound('put'); return; }
    if (m.more.rider) { this.note('Somebody sits on it'); return; } if (m.young) { this.note('It is too young to carry anybody'); return; }
    if (this.g.player.sneaking && h?.saddle) { this.n++; say.say({ t: 'untack', n: this.n, id, what: 'saddle' }); this.sound('put'); return; }
    this.getOut = this.g.player.sneaking; say.say({ t: 'mount', id });
  }
  /** The server said who sits where: did you get on or off? */
  private seated(): void {
    const you = this.g.net!.world.you, p = this.g.player; let id = 0; for (const [i, m] of this.mobs) if (m.more.rider === you) id = i;
    if (id === this.horse) return; const was = this.horse; this.horse = id; this.wind = 0; if (was) this.alight(); if (!id) return;
    const m = this.mobs.get(id)!, h = m.more.horse!, phone = this.g.phone; this.getOut = true; this.told = 0; this.sound('tap'); p.vx = p.vy = p.vz = 0;
    this.note(!h.tame ? 'Hold on! It isn\'t used to anybody yet' : steers(h) ? `${phone ? 'Stick: ride. Hold ▲ and let go: jump. ▼: get off' : 'W A S D: ride. Hold Space and let go: jump. Shift: get off'}. This one runs ${speedOf(h).toFixed(1)} blocks a second and jumps ${jumpOf(h).toFixed(1)} high` : 'Without a saddle it goes where it wants. The farmers sell saddles.');
  }
  /** Down from the horse, on the side where there is room. */
  private alight(): void {
    const p = this.g.player, [x, y, z] = [p.x, p.y, p.z], yaw = this.g.controls.yaw; p.mount = null; p.leap = 0; this.peak = -Infinity; if (this.me.dead) return;
    for (const q of [-Math.PI / 2, Math.PI / 2, Math.PI, 0]) for (const up of [.001, .5, 1.001]) { const a = x + Math.sin(yaw + q) * .92, c = z - Math.cos(yaw + q) * .92; if (p.fits(a, y + up, c)) { p.teleport(a, y + up, c); return; } }
    p.teleport(x, y + .001, z);
  }
  /** Before the body moves: on a horse the keys mean something else. Returns what the body should do; null: it is carried, and does nothing. */
  ride(i: Intent, dt: number): Intent | null {
    if (this.aboard) return this.row(i, dt);
    const m = this.mobs.get(this.horse), p = this.g.player, off = (): void => { this.g.net!.say({ t: 'mount', id: 0 }); }; if (!m) return i;
    if (i.down && !this.getOut) { this.getOut = true; off(); } if (!i.down) this.getOut = false;
    if (!steers(m.more.horse)) { p.mount = null; const [x, y, z] = this.where(m, performance.now()); p.teleport(x, y, z); p.onGround = true; p.sneaking = p.flying = p.inWater = p.eyesInWater = false; this.peak = -Infinity; return null; }
    if (!p.mount) {                                                           // it stands here: is there room for both, or else close by?
      const k = ANIMALS[HORSE], [x, y, z] = m.to; p.mount = { half: k.half, tall: RIDER_EYE + .1, step: 1.05, speed: speedOf(m.more.horse), eye: RIDER_EYE }; this.peak = -Infinity;
      const l: number[][] = []; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (const u of [.001, .5, 1.001]) l.push([a * .18, u, c * .18]); const at = l.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).find(q => p.fits(x + q[0], y + q[1], z + q[2]));
      if (!at) { off(); p.mount = null; p.teleport(x, y, z); if (!this.cramped) { this.cramped = true; this.told = 0; this.note('There is not enough room here for a horse and somebody on it'); } return null; } p.teleport(x + at[0], y + at[1], z + at[2]); this.cramped = false;
    }
    if (i.jump && p.onGround) this.wind = Math.min(this.wind + dt, WIND_UP); else { if (this.held2 && !i.jump && this.wind) { p.leap = leapOf(m.more.horse, this.wind); this.sound('hoof'); } if (!i.jump) this.wind = 0; } this.held2 = i.jump;
    return { ...i, jump: false, down: false, hop: false };
  }
  private cramped = false;
  /** Where the rope is held: a hand, or the top of a post. */
  private ropeEnd(to: number | [number, number, number], now: number): number[] | null {
    if (typeof to !== 'number') return [to[0] + .5, to[1] + .85, to[2] + .5]; const p = this.g.player, side = (x: number, y: number, z: number, yaw: number): number[] => [x + Math.cos(yaw) * .35 + Math.sin(yaw) * .3, y, z + Math.sin(yaw) * .35 - Math.cos(yaw) * .3];
    if (to === this.g.net!.world.you) return side(p.x, p.y + (this.horse ? SEAT : 0) + .95, p.z, this.g.controls.yaw);
    const o = this.g.net!.others.get(to); if (!o?.to) return null; const [x, y, z, yaw] = o.from ? this.g.net!.where(o, now) : o.to; return side(x, y + (this.horseOf(to) ? SEAT : 0) + .95, z, yaw);
  }

  /** It lifts its head when something is in front of it; the one you ride holds it low, and while you have a weapon in the hand you see through it. */
  private neck(id: number, m: Mob, x: number, y: number, z: number, yaw: number, dt: number): { lift: number; low: number; clear: number } {
    const n = m.neck ??= { lift: 0, low: 0, clear: 0 }, mine = id === this.horse, f = Math.min(1, dt * 10), go = (a: number, b: number): number => Math.abs(b - a) < .01 ? b : a + (b - a) * f;
    n.low = go(n.low, mine ? 1 : 0); n.clear = go(n.clear, mine && (isWeapon(this.held) || shotBy(this.held)) ? .7 : 0);
    n.lift = go(n.lift, Math.hypot(x - this.g.player.x, z - this.g.player.z) < 40 ? liftOf(this.g.world, x, y, z, yaw, m.young ? SMALL : 1, n.low) : 0); return n;
  }

  // ---------- every picture ----------
  private where(m: Mob, now: number): number[] {
    const who = m.more.rider; if (who && steers(m.more.horse)) {               // it is where its rider is, or the two would shake
      if (who === this.g.net!.world.you) { if (this.g.player.mount) return [...this.pathOf, this.g.controls.yaw]; } else { const o = this.g.net!.others.get(who); if (o?.to) { const q = o.from ? this.g.net!.where(o, now) : o.to; return [q[0], q[1], q[2], q[3]]; } }
    }
    const f = Math.min(1, (now - m.when) / m.step), [a, b] = [m.from, m.to]; let turn = b[3] - a[3]; turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + turn * f];
  }
  /** Where something lies, also while water moves it. */
  private lies(q: Lying & { was?: number[]; when: number }, now: number): number[] { const f = Math.min(1, (now - q.when) / 220), o = q.was ?? [q.x, q.y, q.z]; return [o[0] + (q.x - o[0]) * f, o[1] + (q.y - o[1]) * f, o[2] + (q.z - o[2]) * f]; }
  /** What a falling block meets first on its way down to `low`; `low` if there is nothing. */
  private under(q: { x: number; z: number; now: number }, low: number): number { for (let u = Math.ceil(q.now) - 1; u >= Math.floor(low); u--) { const s = stopsAt(this.g.world, q.x, u, q.z); if (s !== null && s <= q.now + .01) return Math.max(low, s); } return low; }
  /** Sand and gravel in the air, from the lowest up: none sinks into the ground or into the one below while the server's word is on its way. */
  private sand(now: number, out: Lying[]): void {
    const tops = new Map<string, number>();
    for (const q of [...this.grains.values()].sort((a, b) => a.now - b.now)) {
      if ((q.down && now - q.down > 150) || now - q.since > 20000) { this.grains.delete(q.id); continue; }
      const k = `${q.x},${q.z}`, y = q.y - fallen((now - q.since) / 1000); q.now = q.down ? Math.max(y, q.end) : Math.max(this.under(q, y), tops.get(k) ?? -Infinity); tops.set(k, q.now + 1);
      out.push({ item: defOf(q.cell).name, x: q.x + .5, y: q.now + .5, z: q.z + .5, yaw: 0, size: .985, light: this.g.lightAt(q.x + .5, q.now + .5, q.z + .5) });
    }
  }
  /** Animals that stand where you are push you away, gently. */
  private shoved(now: number): void {
    const p = this.g.player; p.shoveX = p.shoveZ = 0; if (this.me.dead || this.me.asleep || p.flying) return;
    if (this.horse) return; for (const m of this.mobs.values()) { if (ANIMALS[m.kind].lives) continue; const [x, y, z] = this.where(m, now), k = ANIMALS[m.kind], f = m.young ? SMALL : 1, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), over = k.half * f + TUNE.half - d; if (over < .05 || d < .01 || p.y > y + k.tall * f || y > p.y + TUNE.tall) continue; p.shoveX += dx / d * over * 2.2; p.shoveZ += dz / d * over * 2.2; }
    const v = Math.hypot(p.shoveX, p.shoveZ); if (v > 1.6) { p.shoveX *= 1.6 / v; p.shoveZ *= 1.6 / v; }
  }
  /** Is your head in sand or gravel? */
  get buried(): boolean { const [x, y, z] = this.g.eyeAt; return isLoose(this.g.world.get(Math.floor(x), Math.floor(y), Math.floor(z))); }
  /** What the keys may do to your body right now. */
  intent(i: Intent): Intent {
    if (this.me.dead || this.me.asleep) { if (this.me.asleep && (i.forward || i.side || i.jump) && performance.now() - this.askedUp > 500) { this.askedUp = performance.now(); this.g.net!.say({ t: 'up' }); } return { forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: i.yaw }; }
    return this.me.food === 0 && i.sprint ? { ...i, sprint: false } : i;
  }
  /** After every step of the body: how deep did you fall? */
  stepped(): void {
    const p = this.g.player; if (p.inWater || p.afloat || p.onLadder || p.inWeb || this.me.dead) { this.peak = p.y; return; }
    if (p.onGround) { const h = this.peak - p.y; this.peak = p.y; if (h > 3.05 && this.online) this.g.net!.say({ t: 'fall', h: Math.round(h * 100) / 100 }); } else this.peak = Math.max(this.peak, p.y);
  }
  landed(): void { this.peak = -Infinity; }
  frame(t: number, dt: number, playing: boolean): { extras: Extras; people: Person[]; labels: Label[] } {
    const g = this.g, p = g.player, now = performance.now(), s = g.ui.screen;
    if (this.wasOpen && s !== 'bag') { this.wasOpen = false; this.op(['close']); }
    if (this.me.dead && s !== 'dead' && s !== 'start' && s !== 'settings' && now - this.askedLife > 1500) g.openScreen('dead');
    if (!this.me.dead && s === 'dead') g.back();
    if (s === 'bag') this.window.heat(this.fires.get(this.openAt) ?? null);
    g.renderer.clock = this.clock; this.meet(t); if (this.horse || this.aboard) this.pathOf = g.feet.slice(); const ropes: Line[] = [];
    const done = this.hands(dt, playing), a = this.aim.hit, labels: Label[] = [], people: Person[] = [], beasts: Beast[] = [], things: Lying[] = [];
    for (const [id, m] of this.mobs) {
      const [x, y, z, yaw] = this.where(m, now), d = Math.hypot(x - m.x, z - m.z); m.x = x; m.z = z; if (d < 2) m.walked += d;
      m.swing += ((dt > 0 && d / dt > 0.2 ? 1 : 0) - m.swing) * Math.min(1, dt * 8);
      beasts.push({ kind: m.kind, x, y, z, yaw, stride: m.kind === BAT ? m.swing : m.kind === FISH || m.kind === SHARK ? Math.sin(t / (m.kind === FISH ? 75 : 210) + id) * (.35 + .65 * m.swing) : Math.sin(m.walked * (m.kind === 2 ? 9 : m.kind === HORSE ? 2.1 : m.kind === SPIDER ? 6 : 4)) * m.swing, beat: m.kind === BAT ? Math.sin(t / 38 + id) : undefined, horse: m.more.horse, light: g.lightAt(x, y + 0.6, z), hurt: now - m.hurt < 300, seed: id, size: m.young ? SMALL : 1, bare: m.bare, neck: m.kind === HORSE ? this.neck(id, m, x, y, z, yaw, dt) : undefined });
      if (m.more.rope) { const to = this.ropeEnd(m.more.rope, now), k = ANIMALS[m.kind], f = m.young ? SMALL : 1, q = k.half * f; if (to) ropes.push({ from: [x + Math.sin(yaw) * q, y + k.tall * f * .74, z - Math.cos(yaw) * q], to, light: g.lightAt(x, y + 1, z) }); }
      if (m.love && Math.hypot(x - p.x, z - p.z) < 16) labels.push({ key: `m${id}`, x, y: y + ANIMALS[m.kind].tall + .3 + Math.sin(t / 250) * .06, z, text: '♥', color: '#c8405a' });
    }
    if (this.wind > .12) this.hud.progress(this.wind / WIND_UP);
    this.shoved(now); this.sand(now, things);
    for (const q of this.things.values()) { const a = (now - q.born) / 1000, [x, y, z] = this.lies(q, now); things.push({ ...q, x, z, y: (a < 3 ? Math.max(y, q.from + 2.4 * a - 9 * a * a) : y) + 0.24 + Math.sin(t / 400 + q.x * 7) * 0.05, yaw: t / 900 + q.x * 5, light: g.lightAt(q.x, q.y + 0.4, q.z) }); }
    this.caught = this.caught.filter(q => now - q.when < 160); for (const q of this.caught) { const f = (now - q.when) / 160, m = (a: number, b: number): number => a + (b - a) * f * f; things.push({ ...q, x: m(q.x, p.x), y: m(q.y, p.y + .9), z: m(q.z, p.z), size: q.size * (1 - f * .5), light: g.lightAt(p.x, p.y + 1, p.z) }); }
    for (const v of this.villagers) {
      const k = `${v.home}/${v.n}`, to = this.fled.get(k), [hx, hy, hz] = to ?? v.at, gx = hx - v.x, gz = hz - v.z, left = Math.hypot(gx, gz); let leg = this.legs.get(v); if (!leg) this.legs.set(v, leg = { way: 0, fast: 0 });
      if (left > .001) { const go = left > 6 ? left : Math.min(left, Math.max(4.5, left * 4) * dt); v.x = go === left ? hx : v.x + gx / left * go; v.z = go === left ? hz : v.z + gz / left * go; v.yaw = Math.atan2(gx, -gz); leg.way += go; leg.fast = 1; } else { leg.fast = Math.max(0, leg.fast - dt * 5); if (!to) v.yaw = v.at[3]; }
      v.base = left > .001 ? Math.max(v.base, hy) : hy; if (to?.[3]) g.chips.aflame(v.x, v.y, v.z, g.eyeAt, dt); const sitting = sits(g.world, v);
      const floor = standsAt(g.world, v.x, v.base, v.z); v.y = floor > v.y ? floor : Math.max(floor, v.y - 9 * dt);
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), talk = this.talk.get(v); let want = Math.sin(t / 2600 + v.seed % 100) > 0.4 ? Math.sin(v.seed + Math.floor(t / 9000) * 2.4) * 0.8 : 0;
      if (d < 9) { want = Math.atan2(dx, -dz) - v.yaw; want -= Math.round(want / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(want) > 2) want = 0; want = Math.max(-1.2, Math.min(1.2, want)); }
      const was = this.heads.get(v) ?? 0, look = was + (want - was) * Math.min(1, dt * 4); this.heads.set(v, look);
      people.push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: d < 9 && Math.abs(want) < 1.2 ? Math.max(-0.4, Math.min(0.4, Math.atan2(p.y - v.y, d))) : 0, stride: Math.sin(leg.way * 3.2) * .9 * leg.fast, sneaking: false, light: to?.[3] ? 1 : g.lightAt(v.x, v.y + 1, v.z), name: v.name, sitting, hat: v.trader, look, hurt: now - (this.folkHurt.get(`${v.home}/${v.n}`) ?? -1e9) < 300 });
      if (talk && now > talk.until) this.talk.delete(v);
      if (d < 7 || (talk && d < 16)) labels.push({ key: `v${k}`, x: v.x, y: v.y + (sitting ? 1.75 : 2.15), z: v.z, text: talk ? `${v.name}: ${talk.text}` : v.trade ? `${v.name}, ${v.trade}` : v.name, color: '#8a7a5a' });
    }
    for (const [k, f] of this.fires) if (Math.hypot(f.x + .5 - p.x, f.y - p.y, f.z + .5 - p.z) < 5) labels.push({ key: `f${k}`, x: f.x + .5, y: f.y + 1.2, z: f.z + .5, color: '#c8752a',
      text: [...[f.s[MELT], f.s[MIX]].map(s => s && `${s[1]} ${labelOf(s)}`), f.s[READY] && `${f.s[READY][1]} ${labelOf(f.s[READY])} ready`, f.left ? '' : f.fuel || f.s[FIRE] ? 'waiting' : 'no fuel'].filter(Boolean).join(' · ') });
    const carts = [...this.wagons.values()].map((q): Barrow => { const { at, way } = this.cartAt(q); return { x: at[0], y: at[1], z: at[2], yaw: Math.atan2(way[0], -way[2]), pitch: Math.asin(way[1]), light: g.lightAt(at[0], at[1] + .6, at[2]), hurt: now - q.hit < 200, seed: q.c.id }; });
    for (const [id, q] of this.ships) {
      const was = q.at, at = this.shipAt(q, now), d = (at[0] - was[0]) * Math.sin(at[3]) - (at[2] - was[2]) * Math.cos(at[3]); let t = at[3] - was[3]; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; if (q.riders.length && Math.abs(d) < 3) q.oars += d * 1.5 + Math.abs(t) * .8;
      carts.push({ x: at[0], y: at[1], z: at[2], yaw: at[3], pitch: 0, light: g.lightAt(at[0], at[1] + .9, at[2]), hurt: now - q.hit < 200, seed: id, oars: q.riders.length ? q.oars : null });
    }
    const arrows: Dart[] = [];
    for (const [id, q] of this.arrows) {
      if (now > q.gone) { this.arrows.delete(id); continue; }
      const s = q.at ? q.t : (now - q.since) / 1000; let at = q.at ?? arrowAt(q.f, s); if (!q.at && solidAt(g.world, at[0], at[1], at[2])) at = arrowAt(q.f, Math.max(0, s - dt));          // the server is about to say that it is stuck
      const [yaw, pitch] = arrowWay(q.f, s); arrows.push({ x: at[0], y: at[1], z: at[2], yaw, pitch, spear: q.item?.replace('_spear', ''), light: g.lightAt(at[0], at[1] + .2, at[2]) });
    }
    p.guarding = this.guard; this.raised = Math.max(0, Math.min(1, this.raised + (this.guard ? dt / RAISE : -dt / .12))); this.show(now); const T = g.touch, low = now < this.downUntil; T.shield.classList.toggle('low', low); g.ui.off.classList.toggle('low', low); let crack: Extras['crack'] = null;
    if (a && done !== null) { const boxes = drawnBoxes(a.cell, (x, y, z) => g.world.get(a.x + x, a.y + y, a.z + z)); if (boxes.length) crack = { at: [a.x, a.y, a.z], boxes, done, light: defOf(a.cell).side.endsWith('glass') ? 0 : Math.max(...[[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].map(([x, y, z]) => g.lightAt(a.x + x, a.y + y, a.z + z))) }; }
    this.ran = this.shoots === 'spear' && Math.hypot(p.vx, p.vz) > CHARGE.speed ? this.ran + dt : 0; this.lowered = Math.max(0, Math.min(1, this.lowered + (this.ran >= CHARGE.run ? dt : -dt) / .18));
    this.raisedBow = Math.max(0, Math.min(1, this.raisedBow + (this.pull ? dt / .22 : -dt / .3))); this.kick = Math.max(0, this.kick - dt / .22);
    const h = this.held, off = this.bag.s[OFF], mine = isShield(h);
    const words = [...this.signs.values()].flatMap(([x, y, z, l]) => { if (Math.hypot(x - p.x, y - p.y, z - p.z) > READS + 2) return []; const cell = g.world.get(x, y, z); return defOf(cell).kind === 'sign' && !prop(cell, 'shows') ? [{ x, y, z, cell, l, light: g.lightAt(x + .5, y + .6, z + .5) }] : []; });
    return { extras: { words, beasts, ropes, carts, arrows, things, crack, hand: (h || off) && !this.me.dead && !this.me.asleep && !this.looking ? { item: h?.[0] ?? '', off: off?.[0], offGuard: mine ? 0 : this.raised, swing: this.swing, aim: ease(this.raisedBow), nock: this.drawn, run: ease(this.lowered), kick: this.kick, guard: mine ? this.raised : 0, light: g.lightAt(p.x, p.y + 1.5, p.z) } : null }, people, labels };
  }
  /** For the line on top: which day it is, and the time. */
  get time(): string { const c = this.clock, f = c / DAY_SECONDS % 1, h = f < DAY_PART ? 6 + 14 * f / DAY_PART : (20 + 10 * (f - DAY_PART) / (1 - DAY_PART)) % 24; return `Day ${Math.floor(c / DAY_SECONDS) + 1}  ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h * 6 % 6) * 10).padStart(2, '0')}${isNight(c) ? ' (night)' : ''}`; }
}
