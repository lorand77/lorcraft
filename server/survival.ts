// Survival, decided by the server: bags, digging and building with what you have, health and hunger, crates, furnaces,
// graves, beds, day and night, things on the ground (animals: animals.ts, fighting and villagers: fight.ts). The browser shows its own moves at once and is corrected.
import { partOf } from '../src/gen/city.ts';
import { growEdits, WOODS } from '../src/gen/trees.ts';
import { MIN_Y, SEA } from '../src/gen/land.ts';
import { START_Z } from '../src/gen/village.ts';
import { hash, Rng } from '../src/gen/noise.ts';
import { tombPlace, type Tomb } from '../src/gen/tombs.ts';
import { DAY_PART, DAY_SECONDS, FULL, CHOICES, isNight, type Does, type Health, type Looks, LETTERS, LINES, type Place, type Sign, type WorldRules, type Survival as Start, type ToBrowser, type ToServer } from '../src/net/protocol.ts';
import { ANIMALS, HORSE, WOLF } from '../src/sim/animals.ts';
import { MOST } from '../src/sim/horse.ts';
import { shieldAt, stops, through, wearArmour, wornOf } from '../src/sim/armour.ts';
import { Bag, CRATE_SIZE, OFF, validOp } from '../src/sim/bag.ts';
import { cleanStack, digTime, dropsOf, FIRE, FUEL, gives, hasRoom, itemOf, labelOf, melts, OVEN_SIZE, READY, SMELT, SMELT_SECONDS, type Oven, usesOf, type Slot, type Stack, type ToolKind } from '../src/sim/items.ts';
import { improve, isBetter } from '../src/sim/smithing.ts';
import { levelAt, meltGives, oreGives, pointsTo, SOLD, whole, youngGives } from '../src/sim/learn.ts';
import { ease, EASE, fewer, has, learn, OPEN, PRICES, trade, type Market } from '../src/sim/trade.ts';
import { current, DRIFT } from '../src/sim/current.ts';
import { Falling, isLoose } from '../src/sim/falling.ts';
import { blast, Fires, FUSE, POWER, rubble, SOON } from '../src/sim/fire.ts';
import { Flow, LAVA, WATER } from '../src/sim/flow.ts';
import { CAMP, FLAME, fuelOf, KEG } from '../src/world/burns.ts';
import { boxesOf } from '../src/world/shapes.ts';
import { fileToDesign, pasteEdits, type DesignFile } from '../src/world/design.ts';
import { AIR, blockId, crumbles, defOf, DX, DZ, idOf, isCrop, isFarmland, isFirm, isLiquid, isWater, lockOf, OPAQUE, POTTED, prop, RIPE, SIGNS, withProp } from '../src/world/blocks.ts';
import { breakEdits, bucketEdits, BUCKETS, douseEdits, hoeEdits, lightEdits, peelEdits, placeEdits, chestOther, useEdits } from '../src/world/placement.ts';
import { GLOW, STOPS } from '../src/world/light.ts';
import type { Hit } from '../src/world/raycast.ts';
import type { Edit } from '../src/world/world.ts';
import { breaksIn, SEALED, Vaults, type Box } from '../src/sim/vault.ts';
import { Animals, type Prey } from './animals.ts';
import { Boats } from './boats.ts';
import { Carts } from './carts.ts';
import { causeOf, climateAt, Deeds, foundAt, treasureAt } from './deeds.ts';
import { Horses } from './horses.ts';
import { BUTTON, JAR, PEDESTAL, PRICK, PRICKS, SLIT, SPIKES, Traps, LEVER, WHOLE } from './traps.ts';
import { solidAt } from '../src/sim/arrow.ts';
import { groundAt } from '../src/sim/ground.ts';
import { Fight, SAFE_BACK, SAFE_JOIN } from './fight.ts';
import { Folk } from './folk.ts';
import type { Store } from './store.ts';
import { HALF, type ServerWorld } from './world.ts';

/** What this file needs from live.ts. */
export interface Host {
  send(id: number, m: ToBrowser): void; tell(m: ToBrowser): void;
  /** Changes blocks for everybody. e: x, y, z, from, to, ... Returns why not. */
  commit(by: number, seq: number, e: number[], log?: boolean): string | null;
  refuse(id: number, seq: number, e: number[], why: string): void;
  place(id: number): Place | null;
  move(id: number, p: Place, why: string): void;
}
/** How a server starts; the rules of the world only count until whoever runs it chooses something else in the settings. */
export interface Rules extends Partial<WorldRules> { /** Test commands in the chat, for whoever runs the server. */ test: boolean; /** Reads a saved design, for the test command /design. */ design?: (name: string) => DesignFile | null; /** This is a world for trying out one design (server/trial.ts): where everybody begins, and how it is put back as new. */ trial?: { start(): Place; again(how: string): string } }
export type Thing = { k: 'crate'; s: Slot[] } | /** A vault chest: what is in it for each player (their number) who turned a key in it. */ { k: 'vault'; of: Record<number, Slot[]> } | ({ k: 'furnace' } & Oven) | { k: 'grave'; name: string; /** Their number; graves from before 31 December 2026 have none. */ by?: number; s: Stack[]; /** Their experience. */ xp?: number } | /** Somebody's own words on a sign. */ { k: 'sign'; l: string[] } | { k: 'bush'; t: number } | /** A beehive without honey. */ { k: 'hive'; t: number } | { k: 'reeds'; t: number } | /** A pressure plate that is down, a floor that is about to break, and one that will be whole again (server/traps.ts). */ { k: 'plate'; t: number } | { k: 'crumble'; t: number } | { k: 'mend'; t: number; cell: number } | /** What stands on a pedestal. */ { k: 'stand'; s: Slot[] } | /** What roasts on a campfire, and when each is done. */ { k: 'camp'; s: Slot[]; t: number[] } | /** TNT whose fuse burns: when it goes off, and who lit it (0: nobody). */ { k: 'keg'; t: number; by: number } | { k: 'crop'; t: number } | { k: 'field'; t: number; /** How often it was found dry. */ dry: number } | { k: 'sapling'; t: number; /** For tests: always this same tree. */ as?: number };
export interface Body { /** When they last did something: for the time of play. */ busy: number; /** Seconds they still burn, and until it hurts again. */ flames: number; sear: number; /** May others teleport to them? */ visits: boolean; /** When they last teleported. */ went: number; /** What is in the hand, what the arm does, and how the others last saw all of it; what is left of a blow after rounding. */ slot: number; does: Does; looks: string; rest: number; /** When the shield went up, and until when an axe keeps it down. */ up: number; down: number; /** What they have had before: traders sell them only that. */ known: Set<string>; /** What they sold today, and which day that is. */ sold: Map<string, number>; soldOn: number; /** What villages hold against this player (sim/trade.ts), and what they were last told about it. */ anger: Map<number, { v: number; at: number }>; mood: string; /** Nothing hurts them until then, and when they last shot. */ safe: number; shot: number; id: number; name: string; admin: boolean; bag: Bag; n: number; me: Health; bed: [number, number, number] | null; dug: number; ate: number; hits: number; heal: number; tired: number; moved: number; wet: number; burn: number; /** Seconds with the head in sand. */ buried: number; open: string | null; /** The right half of the double chest that is open. */ also: string | null; dirty: boolean; mobs: Map<number, number>; things: Map<number, number>; fires: Set<string>; talk: number; /** Told that the bag is full: when, and for which things on the ground. */ full: number; told: Set<number> }
interface Lying { /** It stands on this pedestal. */ on?: string; id: number; x: number; y: number; z: number; /** The height it fell from, and when. */ from: number; born: number; s: Stack; until: number; not: number; free: number; /** Goes up when water moves it. */ seen: number }

/** What somebody wrote on a sign, as it goes there: so many lines, so many letters, nothing invisible. */
const words = (v: unknown): string[] => { const l = Array.from({ length: LINES }, (_, i) => [...String((Array.isArray(v) ? v[i] : '') ?? '').slice(0, 200).replace(/[\p{C}\u2028\u2029]/gu, '').trim()].slice(0, LETTERS).join('').trim()); while (l.length && !l[l.length - 1]) l.pop(); return l; };
const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
const REACH = 8, SEE = 72;
/** From how far away things on the ground come to you: a little more than an arm, so that digging a tunnel is no work on a phone. */
const PICK = 2;
/** Blocks that keep things: a crate, a barrel, a chest, or an arrow slit. */
const holds = (id: number): boolean => id === CRATE || id === BARREL || id === CHEST || id === SLIT;
const CRATE = blockId('crate'), BARREL = blockId('barrel'), CHEST = blockId('chest'), POT = blockId('flower_pot'), BENCH = blockId('workbench'), FURNACE = blockId('furnace'), COBWEB = blockId('cobweb'), BED = blockId('bed'), SIGN = blockId('sign'), BUSH = blockId('berry_bush'), BARE = blockId('bare_bush'), GRAVE = blockId('grave'), CACTUS = blockId('cactus'), REEDS = blockId('reeds'), DIRT = blockId('dirt'), FARMLAND = blockId('farmland'), WET = blockId('wet_farmland');
/** Hay takes away four fifths of a fall. */
const HAY = blockId('hay_bale'), SOFT = .2;
/** A hive is full again after 10 to 15 minutes, if flowers stand within so many blocks; how much the bees hurt, and how far below it smoke of a campfire keeps them calm. */
const HIVE = blockId('beehive'), FLOWERS = 6, STING = 3, SMOKE = 4, hiveTime = (): number => 600 + Math.random() * 300;
const SAPLINGS = new Map(WOODS.map(w => [blockId(`${w}_sapling`), w]));
/** A sapling takes half a day to a whole day (10 to 20 minutes of play). */
/** Reeds grow one block in 10 to 20 minutes, up to three high. */
const REEDS_HIGH = 3, reedTime = (): number => 600 + Math.random() * 600;
/** One of a crop's seven steps, on watered farmland; on dry farmland it takes twice as long. All of them: about 20 minutes. */
const cropTime = (wet: boolean): number => (110 + Math.random() * 100) * (wet ? 1 : 2);
/** How far water reaches in farmland, and how bright a crop needs it when it doesn't stand under the sky (15: a lamp right beside it). */
const WATERS = 4, BRIGHT = 9;
const growTime = (): number => DAY_SECONDS * (0.5 + Math.random() * 0.5);
/** How likely wolves come, every ten seconds of the night: about one or two packs each night for somebody who stays in the woods. */
const WOLVES = 0.05;
const seconds = (): number => performance.now() / 1000;
/** Somebody who hasn't been here for a week (ms) no longer counts when the game asks how many have found something. */
const AWAY = 7 * 86400000;
/** So near to somebody who wants no visitors nobody teleports. */
const VISIT = 48;
/** How many things roast on a campfire at once, and for how many seconds. */
const ROASTS = 4, ROAST = 15;
/** So near (blocks) a living player has to be, or fire stands still; seconds somebody burns after leaving it. */
const SEEN = 96, BURNS_ON = 6;
/** Whoever has done nothing for so many seconds is away: that is no time of play. */
const IDLE = 300;
/** Seconds between two times somebody teleports. */
const TP_REST = 10;
/** What /kit gives: place in the bag, what, how many. */
const KIT: [number, string, number][] = [[0, 'iron_sword', 1], [1, 'bow', 1], [2, 'iron_pickaxe', 1], [3, 'iron_axe', 1], [4, 'iron_shovel', 1], [5, 'torch', 64], [6, 'ladder', 32], [7, 'bread', 32], [8, 'oak_planks', 64], [9, 'arrow', 64], [10, 'copper_key', 4], [11, 'gold_key', 4],
  [46, 'iron_helmet', 1], [47, 'iron_body_armour', 1], [48, 'iron_leg_armour', 1], [49, 'iron_boots', 1], [OFF, 'iron_shield', 1]];
/** What is in a vault chest: what, how likely, at least, at most; and one of the prizes. Milestone 9 puts the legendary weapons in. */
const VAULT: Record<'copper_key' | 'gold_key', [string, number, number, number][]> = {
  copper_key: [['coin', 1, 8, 20], ['iron_ingot', .8, 3, 8], ['silver_ingot', .7, 2, 6], ['gold_ingot', .5, 1, 4], ['emerald', .5, 1, 3], ['diamond', .2, 1, 1], ['arrow', .5, 8, 24]],
  gold_key: [['coin', 1, 25, 60], ['gold_ingot', 1, 5, 10], ['diamond', 1, 2, 4], ['nickel_steel_ingot', .8, 2, 5], ['emerald', .8, 2, 5], ['silver_ingot', .7, 4, 9]] };
const PRIZES: Record<'copper_key' | 'gold_key', string[]> = { copper_key: ['steel_sword', 'steel_pickaxe', 'steel_axe', 'steel_helmet', 'steel_boots', 'crossbow'], gold_key: ['diamond_sword', 'diamond_pickaxe', 'diamond_body_armour', 'diamond_leg_armour'] };
/** What an arm can be busy with before a shot or a throw. */
const DRAWN = new Set<ToolKind | undefined>(['bow', 'crossbow', 'spear']);

export class Survival {
  readonly animals: Animals; readonly bodies = new Map<number, Body>();
  readonly things = new Map<string, Thing>(); private readonly changed = new Set<string>();
  readonly flow: Flow; readonly fires: Fires; readonly folk = new Folk(this); readonly carts: Carts; readonly boats: Boats; readonly horses: Horses; readonly falling: Falling; readonly ground = new Map<number, Lying>(); private nextThing = 1;
  /** Seconds of play since the world began. Stands still while nobody is there. */
  time: number;
  private readonly said: [string, string][] = []; private sleepy = 0; private ticks = 0;
  readonly world: ServerWorld; private readonly store: Store; readonly host: Host; readonly rules: Rules & WorldRules; readonly fight: Fight; readonly traps: Traps; readonly vaults: Vaults; /** What everybody has done (deeds.ts). */ readonly deeds: Deeds;

  constructor(world: ServerWorld, store: Store, host: Host, rules: Rules) {
    this.world = world; this.store = store; this.host = host; this.deeds = new Deeds(store); this.rules = { pvp: 'on', death: 'grave', graves: 'all', tp: 'off', fire: 'on', kegs: 'villages', ...rules }; for (const k of Object.keys(CHOICES) as (keyof WorldRules)[]) this.choose(k, store.meta(k)); this.animals = new Animals(world, store); this.traps = new Traps(this); this.fight = new Fight(this, JSON.parse(store.meta('folk') ?? '[]')); this.animals.time = Number(store.meta('time') ?? 30); this.animals.onBite = (who, a) => this.fight.bitten(who, a); this.animals.onFall = a => this.fight.left(a); this.flow = new Flow(world); this.fires = new Fires(world); this.carts = new Carts(this); this.boats = new Boats(this); this.horses = new Horses(this); this.falling = new Falling(world);
    this.flow.load(JSON.parse(store.meta('flow') ?? '[]')); this.vaults = new Vaults(world.maker.sites); this.vaults.more = JSON.parse(store.meta('sealed') ?? '[]');
    this.time = this.eased = Number(store.meta('time') ?? 30); for (const [h, l] of JSON.parse(store.meta('markets') ?? '[]') as [number, [string, number][]][]) this.markets.set(h, new Map(l));
    for (const p of store.all<{ id: number; life: string }>('SELECT id, life FROM players WHERE life IS NOT NULL')) { const v = JSON.parse(p.life) as { known?: string[]; last?: number }; this.finders.set(p.id, { known: new Set(v.known ?? []), last: v.last ?? 0 }); }
    this.falling.load(JSON.parse(store.meta('falling') ?? 'null'), this.time); this.carts.load(JSON.parse(this.rolled = store.meta('carts') ?? '[]')); this.boats.load(JSON.parse(this.sailed = store.meta('boats') ?? '[]')); this.fires.load(JSON.parse(this.burnt = store.meta('fires') ?? '[]'), this.time);
    for (const r of store.all<{ x: number; y: number; z: number; data: string }>('SELECT * FROM things')) {
      const t = JSON.parse(r.data) as Thing; if (t.k === 'furnace') this.renew(t); if (t.k === 'sign') t.l = words(t.l); const whole = (l: Slot[]): Slot[] => Array.from({ length: CRATE_SIZE }, (_, i) => cleanStack(l[i])); if (t.k === 'crate') t.s = whole(t.s); if (t.k === 'vault') for (const [id, l] of Object.entries(t.of)) t.of[+id] = whole(l); this.things.set(key(r.x, r.y, r.z), t); if (t.k === 'stand') { t.s = [cleanStack(t.s[0])]; this.traps.show(key(r.x, r.y, r.z), t.s[0]); }
      if (t.k === 'camp') { t.s = Array.from({ length: ROASTS }, (_, i) => cleanStack(t.s[i])); this.roasts(key(r.x, r.y, r.z), t.s); }
    }
    for (const [x, y, z, s] of JSON.parse(store.meta('ground') ?? '[]') as [number, number, number, Slot][]) { const c = cleanStack(s); if (c) this.drop(x, y, z, c, 0, 0); }
    for (const r of store.all<{ name: string; text: string }>('SELECT name, text FROM chat ORDER BY rowid DESC LIMIT 8').reverse()) this.said.push([r.name, r.text]);
  }

  /** A furnace from the database. Before milestone 5 it had no places, only something in, something out and a number of fuel. */
  private renew(t: Oven & { in?: unknown; out?: unknown }): void {
    if (!t.s) { const n = Math.floor(t.fuel / FUEL.coal); t.s = [t.in as Slot, null, n ? ['coal', n] : null, t.out as Slot]; t.fuel -= n * FUEL.coal; delete t.in; delete t.out; }
    t.s = Array.from({ length: OVEN_SIZE }, (_, i) => cleanStack(t.s[i]));
  }

  // ---------- players ----------
  join(id: number, name: string, admin: boolean, life: string | null): Start {
    let b = this.bodies.get(id);
    if (!b) {
      const v = (life ? JSON.parse(life) : {}) as { me?: Health; bag?: unknown; bed?: [number, number, number] | null; anger?: [number, { v: number; at: number }][]; known?: string[]; sold?: [string, number][]; soldOn?: number; last?: number; visits?: boolean };
      b = { busy: seconds(), visits: v.visits !== false, slot: 0, does: 0, looks: '', rest: 0, up: 0, down: 0, anger: new Map(v.anger ?? []), known: new Set(v.known ?? []), sold: new Map(v.sold ?? []), soldOn: v.soldOn ?? -1, mood: '', went: -99, safe: 0, shot: 0, id, name, admin, bag: Bag.from(v.bag), n: 0, me: { hp: FULL, food: FULL, air: 15, dead: null, xp: 0, ...v.me, asleep: false, hot: false }, bed: v.bed ?? null, dug: 0, ate: 0, hits: 0, heal: 0, tired: 0, moved: 0, wet: 0, burn: 0, flames: 0, sear: 0, buried: 0, open: null, also: null, dirty: !life, mobs: new Map(), things: new Map(), fires: new Set(), talk: 5, full: -99, told: new Set() };
      this.bodies.set(id, b);
    }
    this.shut(b); this.owns(b); b.busy = seconds(); this.carts.forget(id); this.boats.forget(id); this.horses.leave(id); b.n = 0; b.mobs.clear(); b.things.clear(); b.fires.clear(); b.safe = Math.max(b.safe, seconds() + SAFE_JOIN); const moods = this.fight.moods(b); b.mood = JSON.stringify(moods); if (learn(b.known, b.bag)) b.dirty = true;
    this.finders.set(id, { known: b.known, last: Infinity }); b.dirty = true;
    for (const o of this.bodies.values()) o.looks = '';                         // so the new one hears what everybody looks like
    return { rules: this.chosen, me: b.me, n: 0, s: b.bag.s, clock: this.time, said: this.said.slice(-8), gone: this.fight.gone, fled: this.folk.list(), moods, goods: [...b.known], sold: [...this.today(b)], markets: [...this.markets].filter(q => q[1].size).map(([h, p]) => [h, [...p]]), few: [...this.few], visits: b.visits, sealed: this.vaults.more, signs: [...this.things].flatMap(([k, t]): Sign[] => { if (t.k !== 'sign') return []; const [x, y, z] = k.split(',').map(Number); return [[x, y, z, t.l]]; }) };
  }
  /** Puts away what was in the hand and closes the crate. */
  private shut(b: Body): void { for (const s of b.bag.do(['close'])) this.toss(b, s); b.open = b.also = null; b.dirty = true; }
  /** `save` is called while the player still counts. */
  leave(id: number, save: () => void): void { const b = this.bodies.get(id); if (b) { this.shut(b); this.carts.forget(id); this.boats.forget(id); this.horses.leave(id); save(); this.finders.set(id, { known: b.known, last: Date.now() }); this.bodies.delete(id); this.countSleepers(); } }
  /** The server stops: hands empty, crates closed. */
  closeAll(): void { for (const b of this.bodies.values()) this.shut(b); this.fight.fallAll(); }
  flags(id: number): number { const m = this.bodies.get(id)?.me; return m ? (m.dead ? 4 : 0) | (m.asleep ? 8 : 0) : 0; }
  moved(id: number, d: number): void {
    const b = this.bodies.get(id); if (!b || d < 0.01) return; const on = this.carts.of(id) ? 'cart' : this.horses.of(id) ? 'horse' : this.boats.of(id) ? 'boat' : null, p = this.host.place(id); b.busy = seconds(); if (!on) b.moved = b.busy;
    if (!b.me.dead && !b.me.asleep) this.deeds.add(id, 'went', on ?? (p && isWater(this.world.get(Math.floor(p[0]), Math.floor(p[1] + .6), Math.floor(p[2]))) ? 'swim' : 'foot'), d);
    if (b.me.asleep && d > 0.3) this.wake(b);
  }
  /** Notes what somebody has for the first time. */
  private owns(b: Body): void { for (const s of b.bag.s) if (s) this.deeds.once(b.id, 'had', s[0]); }

  /** What somebody sold today. A new day begins with an empty list. */
  private today(b: Body): Map<string, number> { const day = Math.floor(this.time / DAY_SECONDS); if (b.soldOn !== day) { b.soldOn = day; b.sold.clear(); } return b.sold; }
  /** What was sold and bought in each village lately. */
  private readonly markets = new Map<number, Map<string, number>>(); private eased = 0;
  market(home: number): Market { let p = this.markets.get(home); if (!p) this.markets.set(home, p = new Map()); return { seed: this.world.maker.seed, home, p, few: this.few }; }
  /** What every player has ever had, and when they were here last (ms; Infinity: now). Whoever stayed away longer than AWAY doesn't count. */
  private readonly finders = new Map<number, { known: ReadonlySet<string>; last: number }>(); private few = new Map<string, number>();
  /** Counts again who has found what, and tells everybody when it changed. */
  private count(): void {
    const l = [...this.finders.values()].filter(f => Date.now() - f.last < AWAY), few = new Map(Object.keys(PRICES).map((id): [string, number] => [id, OPEN.has(id) ? 0 : fewer(l.filter(f => f.known.has(id)).length, l.length)]).filter(q => q[1] > 0));
    if (few.size === this.few.size && [...few].every(([id, n]) => this.few.get(id) === n)) return; this.few = few; this.host.tell({ t: 'few', l: [...few] });
  }
  private marketTo(home: number): void { this.host.tell({ t: 'market', home, l: [...this.market(home).p] }); }
  /** Prices slowly go back to what they always were, also through a night that was slept away. */
  private easeAll(): void {
    let k = Math.min(400, Math.floor((this.time - this.eased) / EASE)); if (k < 0) this.eased = this.time; if (k <= 0) return; this.eased += k * EASE; if (this.time - this.eased >= EASE) this.eased = this.time;
    const l = [...this.markets].filter(q => q[1].size); while (k--) for (const [, p] of l) ease(p); for (const [h, p] of l) { this.marketTo(h); if (!p.size) this.markets.delete(h); }
  }
  bagTo(b: Body): void { b.dirty = true; this.owns(b); if (learn(b.known, b.bag)) { this.host.send(b.id, { t: 'goods', l: [...b.known] }); this.count(); } this.host.send(b.id, { t: 'bag', n: b.n, s: b.bag.s, crate: b.bag.second ? [...b.bag.crate!, ...b.bag.second] : b.bag.crate }); }
  private meTo(b: Body, hurt?: string): void { b.dirty = true; this.host.send(b.id, { t: 'me', me: b.me, hurt }); }
  /** Somebody learned something: points of experience, also parts of one. */
  earn(b: Body, points: number): void { const n = b.me.dead ? 0 : whole(points, Math.random); if (n > 0) { b.me.xp += n; this.meTo(b); } }
  /** The experience that waits in a furnace or a grave. */
  private kept(x: number, y: number, z: number): number { const t = this.things.get(key(x, y, z)); return t?.k === 'furnace' || t?.k === 'grave' ? t.xp ?? 0 : 0; }
  say(b: Body, text: string, bad = false): void { this.host.send(b.id, { t: 'tell', text, bad }); }
  private give(b: Body, s: Stack): void { const left = b.bag.add(s); if (left) this.toss(b, left); b.dirty = true; }
  private toss(b: Body, s: Stack, wait = 0): void { const p = this.host.place(b.id); if (p) { const d = wait ? 1.6 : 0; this.drop(p[0] + Math.sin(p[3]) * d, p[1] + 1, p[2] - Math.cos(p[3]) * d, s, wait ? b.id : 0, wait); } }

  hear(id: number, m: ToServer): boolean {
    const b = this.bodies.get(id); if (!b) return false; b.busy = seconds();
    const slot = (v: unknown): number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 9 ? v as number : 0, hand = (v: unknown): number => v === OFF ? OFF : slot(v);      // some things also work from the second hand
    if ('n' in m) { if (!Number.isSafeInteger(m.n)) return false; b.n = m.n; }
    if (m.t === 'respawn') { this.respawn(b); return true; }
    if (m.t === 'say') { this.chat(b, m.text); return true; }
    if (m.t === 'rule') { if (!Object.hasOwn(CHOICES, m.what) || !(CHOICES[m.what] as readonly string[]).includes(m.to)) return false; this.rule(b, m.what, m.to); return true; }
    if (m.t === 'visits') { b.visits = m.on === true; b.dirty = true; return true; }
    if (m.t === 'hold') { if (![0, 1, 2, 3].includes(m.does)) return false; const was = b.slot; b.slot = slot(m.slot); if (m.does === 3 && (b.does !== 3 || b.slot !== was)) b.up = seconds(); b.does = m.does; return true; }
    if (b.me.dead) { if (m.t === 'act') this.host.refuse(id, m.seq, m.e, 'You are dead'); if ('n' in m) this.bagTo(b); return true; }
    if (m.t === 'act') this.act(b, m, m.what === 'put' ? hand(m.slot) : slot(m.slot));
    else if (m.t === 'op') { if (!validOp(m.op)) return false; this.op(b, m.op); }
    else if (m.t === 'touch') { if (![m.x, m.y, m.z].every(Number.isInteger)) return false; this.touch(b, m.x, m.y, m.z, slot(m.slot)); this.bagTo(b); }
    else if (m.t === 'trade') { if (typeof m.what === 'string' && Number.isInteger(m.of)) { const v = this.fight.trader(b, REACH, m.who); if (v) { const had = has(b.bag, 'coin'), n = trade(b.bag, m.what, m.sell === true, m.of, this.fight.mood(b, v.home), b.known, v.trade!, this.today(b), this.market(v.home)); if (n) { this.deeds.add(id, m.sell ? 'sold' : 'bought', m.what, n); this.deeds.add(id, 'coins', m.sell ? 'earned' : 'spent', Math.abs(has(b.bag, 'coin') - had)); } if (n && m.sell) { this.host.send(b.id, { t: 'sold', l: [...b.sold] }); this.earn(b, (has(b.bag, 'coin') - had) * SOLD); } this.marketTo(v.home); } } this.bagTo(b); }
    else if (m.t === 'improve') { const v = this.fight.trader(b, REACH, m.who); const had = has(b.bag, 'coin'); if (v?.trade === 'smith' && isBetter(m.what) && improve(b.bag, m.place, m.what, this.fight.mood(b, v.home), b.me)) { this.deeds.add(id, 'improved', m.what); this.deeds.add(id, 'coins', 'spent', had - has(b.bag, 'coin')); } this.bagTo(b); this.meTo(b); }
    else if (m.t === 'sign') return this.letter(b, m);
    else if (m.t === 'eat') this.eat(b, hand(m.slot));
    else if (m.t === 'feed') this.feed(b, m.id, hand(m.slot));
    else if (m.t === 'cart') { if (![m.x, m.y, m.z].every(Number.isInteger)) return false; this.carts.put(b, m, hand(m.slot)); this.bagTo(b); }
    else if (m.t === 'ride') { if (!Number.isInteger(m.id)) return false; if (m.id) { this.horses.leave(id); this.boats.leave(id); } this.carts.ride(b, m.id); }
    else if (m.t === 'boat') { if (![m.x, m.y, m.z].every(Number.isInteger) || !Number.isFinite(m.yaw)) return false; this.boats.put(b, m, hand(m.slot)); this.bagTo(b); }
    else if (m.t === 'board') { if (!Number.isInteger(m.id)) return false; this.boats.board(b, m.id); }
    else if (m.t === 'row') { if (!Number.isFinite(m.yaw)) return false; this.boats.row(b, m.yaw); }
    else if (m.t === 'mount') { if (!Number.isInteger(m.id)) return false; this.horses.mount(b, m.id); }
    else if (m.t === 'untack') { if (m.what !== 'saddle' && m.what !== 'rope') return false; this.horses.untack(b, m.id, m.what); this.bagTo(b); }
    else if (m.t === 'tie') { if (![m.x, m.y, m.z].every(Number.isInteger)) return false; this.horses.tie(b, m.x, m.y, m.z); }
    else if (m.t === 'steer') { if (![-1, 0, 1].includes(m.go) || !Number.isFinite(m.yaw)) return false; this.carts.steer(b, m.go, m.yaw); }
    else if (m.t === 'hit' && m.what === 'cart') this.carts.hit(b, m.id, slot(m.slot)); else if (m.t === 'hit' && m.what === 'boat') this.boats.hit(b, m.id, slot(m.slot));
    else if (m.t === 'hit') this.fight.hit(b, m, slot(m.slot));
    else if (m.t === 'shoot') return this.fight.shoot(b, m, slot(m.slot));
    else if (m.t === 'load') this.fight.load(b, slot(m.slot));
    else if (m.t === 'fall') { const horse = this.horses.of(id), n = Math.floor((Number(m.h) * (horse ? .5 : 1) - 3) * (this.onHay(b) ? SOFT : this.onSpikes(b) ? 2 : 1)); if (n > 0 && Number.isFinite(n)) { this.hurt(b, Math.min(n, 60), horse ? 'fell from a high place with a horse' : 'fell from a high place'); if (horse && this.animals.ache(horse, Math.min(n, 60))) this.fight.left(horse); } }
    else if (m.t === 'up') this.wake(b);
    else return false;
    return true;
  }

  /** Every change of blocks in survival: water and lava next to it start to run, sand falls, leaves lose their tree. */
  commit(by: number, seq: number, e: number[], log = true): string | null {
    const why = this.host.commit(by, seq, e, log); if (!why) for (let i = 0; i < e.length; i += 5) { this.flow.wake(e[i], e[i + 1], e[i + 2]); this.falling.wake(e[i], e[i + 1], e[i + 2], e[i + 3], this.time); this.fires.warm(e[i], e[i + 1], e[i + 2], e[i + 4], this.time); if (idOf(e[i + 3]) === FLAME || idOf(e[i + 4]) === FLAME) this.fires.wake(e[i], e[i + 1], e[i + 2], e[i + 4], this.time); if (idOf(e[i + 3]) === SIGN && idOf(e[i + 4]) !== SIGN && this.things.get(key(e[i], e[i + 1], e[i + 2]))?.k === 'sign') this.setThing(e[i], e[i + 1], e[i + 2], null); }
    return why;
  }
  private run(id: number): void {
    const l = this.flow.step(id); if (!l.length) return;
    if (this.commit(0, 0, l.flatMap(q => [q.x, q.y, q.z, q.from, q.to]), false)) return;
    for (const q of l) if (q.from !== AIR && defOf(q.from).kind !== 'liquid') for (const s of dropsOf(q.from, null, Math.random)) this.pop(q.x, q.y, q.z, s);        // washed away
  }
  /** Sand and gravel in the air. One that comes down on a torch or a slab breaks, and lies there. */
  private sand(dt: number): void {
    const f = this.falling.step(dt); if (f.began.length || f.ended.length) { this.flew = true; this.host.tell({ t: 'sand', l: f.began.map(g => [g.id, g.x, g.y, g.z, g.cell]), gone: f.ended }); }
    this.fall(f.edits); for (const [x, y, z, c] of f.broke) this.pop(x, y, z, [defOf(c).name, 1]);
  }
  /** Something began to fall or came down since the last save. */ private flew = false;
  /** Sand falls, or leaves go. What broke on the way lies on the ground; of the leaves only what else they give. */
  private fall(l: Edit[]): void {
    if (!l.length || this.commit(0, 0, l.flatMap(q => [q.x, q.y, q.z, q.from, q.to]), false)) return;
    for (const q of l) if (q.from !== AIR && !isLoose(q.from) && defOf(q.from).kind !== 'liquid') for (const s of dropsOf(q.from, null, Math.random)) if (!s[0].endsWith('_leaves')) this.pop(q.x, q.y, q.z, s);
  }
  /** Something comes out of a block that is gone, and lies on the ground. */
  pop(x: number, y: number, z: number, s: Stack): void { this.drop(x + .3 + Math.random() * .4, y + .3, z + .3 + Math.random() * .4, s, 0, .3); }

  private near(b: Body, x: number, y: number, z: number): boolean { const p = this.host.place(b.id); return !!p && Math.hypot(p[0] - x - 0.5, p[1] + 1.5 - y - 0.5, p[2] - z - 0.5) < REACH; }
  private act(b: Body, m: Extract<ToServer, { t: 'act' }>, slot: number): void {
    const [x, y, z, nx, ny, nz] = m.h ?? [], w = this.world, held = b.bag.s[slot];
    if (!Array.isArray(m.h) || m.h.length !== 6 || !m.h.every(Number.isInteger) || Math.abs(nx) + Math.abs(ny) + Math.abs(nz) !== 1 || !Number.isFinite(m.yaw) || !Number.isFinite(m.fy) || !Array.isArray(m.e) || m.e.length > 500 || !m.e.every(Number.isInteger) || !w.inside(x, y, z)) { this.host.refuse(b.id, m.seq, [], 'That is not possible'); return; }
    const cell = w.get(x, y, z), h: Hit = { x, y, z, cell, nx, ny, nz, fx: 0.5, fy: m.fy, fz: 0.5, dist: 0 }; let edits: Edit[] = [], why = 'Somebody else was faster';
    if (!this.near(b, x, y, z)) why = 'Too far away';
    else if (m.what === 'dig' && isFirm(cell)) why = lockOf(cell) ? 'Nobody can break this chest' : 'Nobody can break vault stone'; else if (m.what === 'dig' && this.closed(b, x, y, z)) why = this.closed(b, x, y, z)!;
    else if (m.what === 'dig') {
      const t = digTime(cell, held) * 0.9, now = seconds(); b.dug = Math.max(b.dug, now - t - 2) + t;      // two seconds of room for a slow connection
      if (b.dug > now + 0.3) { b.dug -= t; why = 'Not so fast'; } else edits = breakEdits(w, h);
    } else if (m.what === 'use') edits = (idOf(cell) === BUTTON && prop(cell, 'on')) || idOf(cell) === SIGN ? [] : useEdits(w, h);
    else { const id = held && itemOf(held[0])?.block; if (held && BUCKETS[held[0]]) edits = bucketEdits(w, h, held[0]); else if (held && itemOf(held[0])?.tool?.kind === 'hoe') edits = hoeEdits(w, h); else if (held && itemOf(held[0])?.tool?.kind === 'axe') edits = peelEdits(w, h); else if (held && itemOf(held[0])?.tool?.kind === 'shovel') edits = douseEdits(w, h); else if (held && itemOf(held[0])?.tool?.kind === 'lighter') { edits = lightEdits(w, h); const no = this.unlit(edits); if (no) { why = no; edits = []; } } else if (!id) why = 'You have none of these'; else edits = placeEdits(w, h, id, m.yaw, { x: 0, y: -999, z: 0, half: 0.3, tall: 1.8 }, m.low === true); }
    if (edits.length && this.vaults.bars(edits)) { why = SEALED; edits = []; }
    const e = edits.flatMap(q => [q.x, q.y, q.z, q.from, q.to]);
    if (!e.length || e.join() !== m.e.join()) { this.host.refuse(b.id, m.seq, m.e, why); this.bagTo(b); return; }
    const bad = this.commit(b.id, m.seq, e); if (bad) { this.host.refuse(b.id, m.seq, m.e, bad); this.bagTo(b); return; }
    if (m.what === 'use') { if (idOf(cell) === LEVER) this.traps.fire(x, y, z); if (idOf(cell) === BUTTON) this.traps.button(x, y, z); if (idOf(cell) === POT) this.give(b, [POTTED[prop(cell, 'holds')], 1]); this.bagTo(b); return; }
    if (m.what === 'put' && held && BUCKETS[held[0]]) { for (const q of edits.slice(1)) for (const s of dropsOf(q.from, null, Math.random)) this.pop(q.x, q.y, q.z, s); const left = b.bag.turn(slot, BUCKETS[held[0]].becomes(cell)); if (left) this.toss(b, left); this.bagTo(b); return; }
    if (m.what === 'put') for (const q of edits) if (idOf(q.to) === FLAME) this.fires.lit.set(key(q.x, q.y, q.z), b.id);
    if (m.what === 'put' && idOf(edits[0].to) === KEG && prop(edits[0].to, 'lit')) this.fuse(x, y, z, b.id, FUSE);
    if (m.what === 'put' && held && ['axe', 'shovel', 'lighter'].includes(itemOf(held[0])?.tool?.kind ?? '')) { if (b.bag.wear(slot)) this.say(b, `Your ${labelOf(held).toLowerCase()} broke`); this.bagTo(b); return; }
    if (m.what === 'put' && idOf(edits[0].to) === FARMLAND) { this.setThing(0, 0, 0, { k: 'field', t: this.time + 2, dry: 0 }, edits[0]); if (b.bag.wear(slot)) this.say(b, `Your ${labelOf(held!).toLowerCase()} broke`); this.bagTo(b); return; }
    if (m.what === 'put') { b.bag.take(slot); this.deeds.add(b.id, 'placed', defOf(edits[0].to).name); if (holds(idOf(edits[0].to))) this.setThing(x + nx, y + ny, z + nz, { k: 'crate', s: Array.from({ length: CRATE_SIZE }, () => null) }, edits[0]); else if (idOf(edits[0].to) === JAR) this.setThing(0, 0, 0, { k: 'crate', s: [] }, edits[0]); else if (idOf(edits[0].to) === HIVE) this.setThing(0, 0, 0, { k: 'hive', t: this.time + hiveTime() }, edits[0]); else if (SAPLINGS.has(idOf(edits[0].to))) this.setThing(0, 0, 0, { k: 'sapling', t: this.time + growTime() }, edits[0]); else if (idOf(edits[0].to) === REEDS) this.sprout(edits[0].x, edits[0].y, edits[0].z); else if (isCrop(edits[0].to)) this.setThing(0, 0, 0, { k: 'crop', t: this.time + cropTime(idOf(w.get(edits[0].x, edits[0].y - 1, edits[0].z)) === WET) }, edits[0]); this.bagTo(b); return; }
    const name = defOf(cell).name, buried = holds(idOf(cell)) ? treasureAt(w.maker, x, y, z) : null; this.deeds.add(b.id, 'dug', name); if (buried) this.deeds.once(b.id, 'found', buried);
    if (name.endsWith('_ore') && gives(cell, held)) this.deeds.add(b.id, 'mined', name); if (isCrop(cell) && prop(cell, 'age') === RIPE) this.deeds.add(b.id, 'harvested', name);
    this.earn(b, edits.reduce((n, q) => n + this.kept(q.x, q.y, q.z), 0) + (gives(cell, held) ? oreGives(defOf(cell).name, Math.random) : 0));
    const mends = crumbles(cell) && this.vaults.has(x, y, z); if (mends) this.setThing(x, y, z, { k: 'mend', t: this.time + WHOLE, cell });      // the next visitor finds the trap again
    for (const q of edits) { if (idOf(q.to) === idOf(q.from) || (mends && q === edits[0])) continue; for (const s of this.inside(q.x, q.y, q.z, q.from)) if (idOf(q.from) === GRAVE) this.give(b, s); else this.pop(q.x, q.y, q.z, s); for (const s of dropsOf(q.from, held, Math.random)) this.pop(q.x, q.y, q.z, s); }
    if (idOf(cell) === REEDS) this.sprout(x, y - 1, z); if (idOf(cell) === HIVE) this.sting(b, x, y, z);
    if (digTime(cell, null) > 0 && held && itemOf(held[0])?.tool && b.bag.wear(slot)) this.say(b, `Your ${labelOf(held).toLowerCase()} broke`);
    this.bagTo(b);
  }

  // ---------- crates, furnaces, graves ----------
  setThing(x: number, y: number, z: number, t: Thing | null, at?: Edit): void { const k = at ? key(at.x, at.y, at.z) : key(x, y, z); if (t?.k === 'sign' || this.things.get(k)?.k === 'sign') this.host.tell({ t: 'signs', l: [[at?.x ?? x, at?.y ?? y, at?.z ?? z, t?.k === 'sign' ? t.l : []]] }); if (t) this.things.set(k, t); else this.things.delete(k); this.changed.add(k); }
  /** Somebody writes on a sign, or gives it a picture again. */
  private letter(b: Body, { x, y, z, shows, l }: Extract<ToServer, { t: 'sign' }>): boolean {
    if (![x, y, z, shows].every(Number.isInteger) || shows < 0 || shows >= SIGNS.length || !Array.isArray(l)) return false;
    if (!this.world.inside(x, y, z) || !this.near(b, x, y, z)) { this.say(b, 'Too far away', true); return true; } if (this.vaults.has(x, y, z)) { this.say(b, SEALED, true); return true; } const cell = this.world.get(x, y, z); if (idOf(cell) !== SIGN) return true;
    const text = words(l), to = withProp(cell, 'shows', text.length ? 0 : shows); if (to !== cell && this.commit(b.id, 0, [x, y, z, cell, to])) return true;
    if (text.length || this.things.get(key(x, y, z))?.k === 'sign') this.setThing(x, y, z, text.length ? { k: 'sign', l: text } : null); return true;
  }
  /** Why somebody may not open what is here: it is another player's grave, and the rules say that it stays shut. Otherwise null. */
  private closed(b: Body, x: number, y: number, z: number): string | null { const t = this.things.get(key(x, y, z)); return t?.k !== 'grave' || this.rules.graves !== 'owner' || (t.by === undefined ? t.name === b.name : t.by === b.id) ? null : `This is the grave of ${t.name}: only they can open it`; }
  /** Takes everything out of a block that was just broken. */
  private inside(x: number, y: number, z: number, cell: number): Stack[] {
    const k = key(x, y, z), id = idOf(cell), t = this.things.get(k) ?? (holds(id) || id === JAR ? { k: 'crate' as const, s: this.loot(x, y, z) } : null); if (!t || t.k === 'bush' || t.k === 'hive' || t.k === 'reeds') return [];
    this.setThing(x, y, z, null); if (t.k === 'stand' || t.k === 'camp') this.traps.show(k, null); if (t.k === 'plate') this.traps.release(k);
    if (t.k === 'furnace') this.host.tell({ t: 'fire', x, y, z, s: [], fuel: 0, left: 0 });
    for (const o of this.bodies.values()) if (o.open === k || o.also === k) { o.open = o.also = null; o.bag.crate = o.bag.second = null; this.host.send(o.id, { t: 'open', what: 'none' }); this.bagTo(o); }
    if (!('s' in t)) return [];
    return (t.s as Slot[]).filter(s => s !== null);
  }
  /** What is in a crate nobody has opened yet: old tools and metal in mines, food and cloth in houses; in a lost city the best is in the big pyramid; coins and goods in ships; in a tomb gold only in the chest and in what is hidden under the floor. */
  private loot(x: number, y: number, z: number, who = 0): Slot[] {
    const r = new Rng(hash(this.world.maker.seed + 900 + who * 7919, x, y, z)), s: Slot[] = Array.from({ length: CRATE_SIZE }, () => null), at = this.world.maker.sites, wreck = at.closest('ship', x, z, 17), chest = y > 50 && at.closest('treasure', x, z, 3) !== null, tomb = this.world.maker.tombAt(x, y, z), rich = tomb && (defOf(tomb.cell).name === 'chest' ? 2 : tomb.deep > 0 ? 1 : 0), ship = !!wreck && y >= wreck.y && y < wreck.y + 12, mine = y < 60 && !ship && !chest && !tomb, city = mine ? null : this.world.maker.sites.closest('city', x, z, 70), part = city && partOf(city, x, z), fort = mine || !this.world.maker.buildings.castle.length ? null : at.closest('castle', x, z, 22), castle = !!fort && y >= fort.y, ghost = !mine && !ship && !chest && !tomb && !part && at.closest('ghost', x, z, 46) !== null;
    const put = (id: string, n: number, wear?: number): void => { let i = r.int(CRATE_SIZE); while (s[i]) i = (i + 1) % CRATE_SIZE; s[i] = wear === undefined ? [id, n] : [id, n, wear]; };      // never on top of something else
    const own = idOf(this.world.get(x, y, z)), lock = lockOf(own), list: [string, number, number, number][] = lock ? VAULT[lock] : own === SLIT ? [['arrow', 1, 8, 20]] : own === JAR ? [['coin', 0.35, 1, 4], ['arrow', 0.2, 1, 5], ['torch', 0.2, 1, 3], ['wheat_seeds', 0.2, 1, 3], ['copper_ingot', 0.15, 1, 2], ['emerald', 0.03, 1, 1]] : mine ? [['coal', 0.8, 2, 9], ['torch', 0.7, 2, 8], ['copper_ingot', 0.5, 1, 5], ['iron_ingot', 0.45, 1, 4], ['rail', 0.5, 4, 14], ['stick', 0.4, 2, 6], ['silver_ingot', 0.2, 1, 3], ['gold_ingot', 0.15, 1, 3], ['apple', 0.3, 1, 3], ['diamond', 0.03, 1, 1], ['bucket', 0.15, 1, 1]]
      : chest ? [['coin', 1, 12, 30], ['gold_ingot', 0.8, 2, 5], ['silver_ingot', 0.7, 2, 6], ['emerald', 0.6, 1, 3], ['diamond', 0.45, 1, 2]]
      : rich === 2 ? [['silver_ingot', 0.7, 2, 6], ['emerald', 0.6, 1, 3], ['diamond', 0.4, 1, 2], ['coin', 0.6, 4, 12], ['gold_ingot', 1, 3, 6]]
      : rich === 1 ? [['silver_ingot', 0.8, 2, 5], ['gold_ingot', 0.6, 1, 3], ['emerald', 0.35, 1, 2], ['coin', 0.5, 3, 9]]
      : tomb ? [['white_cloth', 0.5, 1, 5], ['torch', 0.5, 2, 6], ['bread', 0.4, 1, 3], ['copper_ingot', 0.45, 1, 5], ['leather', 0.35, 1, 4], ['arrow', 0.3, 3, 10], ['coal', 0.35, 1, 5], ['iron_ingot', 0.2, 1, 3], ['wheat_seeds', 0.3, 2, 6]]
      : ship && defOf(own).kind === 'chest' ? [['coin', 1, 8, 20], ['silver_ingot', 0.7, 2, 6], ['gold_ingot', 0.4, 1, 4], ['emerald', 0.25, 1, 2], ['white_cloth', 0.4, 2, 6], ['bread', 0.4, 1, 4]]
      : castle ? [['iron_ingot', 0.6, 2, 6], ['arrow', 0.6, 6, 16], ['coin', 0.5, 3, 10], ['steel_ingot', 0.35, 1, 3], ['silver_ingot', 0.35, 1, 4], ['bread', 0.35, 1, 4], ['torch', 0.5, 2, 8], ['leather', 0.3, 1, 4], ['gold_ingot', 0.15, 1, 2], ['emerald', 0.12, 1, 1]]
      : ghost && defOf(own).kind === 'chest' ? [['coin', 1, 6, 18], ['silver_ingot', 0.6, 2, 5], ['gold_ingot', 0.4, 1, 3], ['emerald', 0.35, 1, 2], ['diamond', 0.12, 1, 1], ['saddle', 0.35, 1, 1], ['iron_ingot', 0.6, 2, 5], ['white_cloth', 0.4, 1, 4]]
      : ghost ? [['coin', 0.45, 1, 7], ['iron_ingot', 0.35, 1, 3], ['copper_ingot', 0.4, 1, 4], ['coal', 0.4, 1, 6], ['white_cloth', 0.4, 1, 4], ['leather', 0.35, 1, 3], ['wheat_seeds', 0.4, 1, 6], ['stick', 0.4, 1, 6], ['silver_ingot', 0.15, 1, 2], ['emerald', 0.05, 1, 1]]
      : ship ? [['coin', 0.6, 2, 9], ['copper_ingot', 0.5, 2, 6], ['white_cloth', 0.5, 2, 6], ['iron_ingot', 0.35, 1, 4], ['leather', 0.35, 1, 4], ['arrow', 0.3, 4, 12], ['apple', 0.3, 1, 4], ['torch', 0.3, 2, 8], ['silver_ingot', 0.2, 1, 3], ['gold_ingot', 0.08, 1, 2]]
      : part === 'big' ? [['gold_ingot', 0.9, 2, 6], ['silver_ingot', 0.9, 3, 8], ['emerald', 0.6, 1, 4], ['diamond', 0.35, 1, 2], ['iron_ingot', 0.5, 2, 6], ['torch', 0.5, 2, 8]]
      : part ? [['copper_ingot', 0.6, 2, 6], ['iron_ingot', 0.4, 1, 4], ['emerald', 0.15, 1, 2], ['coal', 0.6, 2, 8], ['torch', 0.6, 2, 8], ['leather', 0.4, 1, 4], ['berries', 0.4, 2, 6]]
      : [['apple', 0.7, 1, 4], ['berries', 0.5, 2, 6], ['stick', 0.5, 2, 8], ['oak_planks', 0.5, 4, 12], ['white_cloth', 0.35, 1, 4], ['coal', 0.4, 1, 4], ['cooked_mutton', 0.3, 1, 2], ['leather', 0.25, 1, 3], ['bread', 0.35, 1, 3], ['wheat_seeds', 0.4, 2, 6], ['carrot', 0.35, 1, 4], ['potato', 0.35, 1, 4]];
    for (const [id, luck, a, b] of list) if (r.chance(luck)) put(id, r.range(a, b));
    if (lock) put(PRIZES[lock][r.int(PRIZES[lock].length)], 1, 0);
    else if (mine && own !== SLIT && own !== JAR) for (const [id, luck] of [['stone_pickaxe', 0.4], ['copper_pickaxe', 0.25], ['iron_pickaxe', 0.12], ['iron_shovel', 0.12], ['iron_sword', 0.08]] as const) if (r.chance(luck)) { const u = itemOf(id)!.tool!.uses; put(id, 1, Math.floor(u * (0.4 + r.next() * 0.5))); }
    if (castle && !lock && own !== SLIT && own !== JAR) for (const [id, luck] of [['iron_sword', 0.3], ['iron_shield', 0.2], ['crossbow', 0.15], ['iron_helmet', 0.15], ['steel_sword', 0.1]] as const) if (r.chance(luck)) put(id, 1, Math.floor(usesOf(id) * (0.3 + r.next() * 0.5)));
    return s;
  }
  /** What is in a crate or an arrow slit, also when nobody has opened it yet. */
  stock(x: number, y: number, z: number): Slot[] { let c = this.things.get(key(x, y, z)); if (c?.k !== 'crate') this.setThing(x, y, z, c = { k: 'crate', s: this.loot(x, y, z) }); return c.s; }
  /** It changed: it is saved, and whoever has it open sees it. */
  touched(k: string): void { this.changed.add(k); for (const b of this.bodies.values()) if (b.open === k || b.also === k) this.bagTo(b); }
  private op(b: Body, o: Parameters<Bag['do']>[0]): void {
    const crate = b.open, also = b.also, oven = crate ? this.things.get(crate) : undefined, what = oven?.k === 'furnace' ? oven.s[READY] : null, ready = what?.[1] ?? 0; for (const s of b.bag.do(o)) this.toss(b, s, 2);
    for (const q of b.bag.made) this.deeds.add(b.id, q.mended ? 'mended' : 'made', q.id, q.n); if (what && oven?.k === 'furnace') this.deeds.add(b.id, 'melted', what[0], ready - (oven.s[READY]?.[1] ?? 0));
    if (oven?.k === 'furnace' && oven.xp && (oven.s[READY]?.[1] ?? 0) < ready) { const n = oven.xp; delete oven.xp; this.earn(b, n); }
    if (o[0] === 'close') b.open = b.also = null;
    this.bagTo(b);
    if (!crate) return;
    this.changed.add(crate); if (also) this.changed.add(also); const t = this.things.get(crate); if (t?.k === 'furnace') this.burn(crate, t);
    for (const q of this.bodies.values()) if ([q.open, q.also].some(k => k !== null && (k === crate || k === also)) && (q !== b || t?.k === 'furnace')) this.bagTo(q);
  }
  private touch(b: Body, x: number, y: number, z: number, slot: number): void {
    if (!this.world.inside(x, y, z) || !this.near(b, x, y, z)) return;
    const cell = this.world.get(x, y, z), id = idOf(cell), k = key(x, y, z), t = this.things.get(k);
    if (id === BENCH) { b.bag.wide = true; this.host.send(b.id, { t: 'open', what: 'bench' }); }
    else if (holds(id)) {
      const buried = treasureAt(this.world.maker, x, y, z); if (buried) this.deeds.once(b.id, 'found', buried);
      const o = chestOther(this.world, x, y, z), mine: [number, number, number] = [x, y, z], [left, right] = o && prop(cell, 'joins') === 1 ? [o, mine] : [mine, o];      // the left half always first: everybody sees the same
      b.bag.crate = this.stock(...left); b.bag.second = right && this.stock(...right); b.open = key(...left); b.also = right && key(...right); this.host.send(b.id, { t: 'open', what: 'crate', name: right ? 'Double chest' : defOf(cell).label });
    } else if (lockOf(cell)) {                                               // a key opens it for whoever turns it, once and for good; everybody finds something else in it
      const need = lockOf(cell)!, v = t?.k === 'vault' ? t : { k: 'vault' as const, of: {} as Record<number, Slot[]> };
      if (!v.of[b.id]) {
        if (b.bag.s[slot]?.[0] !== need) { this.say(b, `This chest is locked. Hold a ${labelOf([need, 1]).toLowerCase()} to open it.`); return; }
        b.bag.take(slot); this.deeds.add(b.id, 'opened', need); v.of[b.id] = this.loot(x, y, z, b.id); this.setThing(x, y, z, v); this.say(b, 'The key stays in the lock. What is in here is only for you.');
      }
      b.bag.crate = v.of[b.id]; b.bag.second = null; b.open = k; b.also = null; this.host.send(b.id, { t: 'open', what: 'crate', name: defOf(cell).label });
    } else if (id === FURNACE) {
      let o = t; if (o?.k !== 'furnace') this.setThing(x, y, z, o = { k: 'furnace', s: Array.from({ length: OVEN_SIZE }, () => null), fuel: 0, t: 0 });
      b.bag.crate = o.s; b.bag.second = null; b.open = k; b.also = null; this.host.send(b.id, { t: 'open', what: 'furnace', at: k });
    }
    else if (id === BUSH) { const n = 2 + Math.floor(Math.random() * 2); if (this.commit(0, 0, [x, y, z, cell, BARE])) return; this.setThing(x, y, z, { k: 'bush', t: this.time + 600 + Math.random() * 300 }); this.give(b, ['berries', n]); }
    else if (id === HIVE) {
      if (!prop(cell, 'honey')) { this.say(b, this.blooms(x, y, z) ? 'No honey yet: the bees are still at work' : 'No honey: these bees find no flowers near'); return; }
      if (this.commit(0, 0, [x, y, z, cell, withProp(cell, 'honey', 0)])) return; this.setThing(x, y, z, { k: 'hive', t: this.time + hiveTime() }); this.give(b, ['honey', 2]); this.sting(b, x, y, z);
    }
    else if (id === GRAVE) { const no = this.closed(b, x, y, z); if (no) { this.say(b, no); return; } this.earn(b, this.kept(x, y, z)); this.commit(0, 0, [x, y, z, cell, AIR]); for (const s of this.inside(x, y, z, cell)) this.give(b, s); if (t?.k === 'grave') this.say(b, t.name === b.name ? 'You have your things back' : `You took what ${t.name} had`); }
    else if (id === PEDESTAL) this.traps.swap(b, x, y, z, slot);
    else if (id === CAMP) this.roast(b, x, y, z, slot);
    else if (id === BED) this.lie(b, x, y, z);
  }
  /** Are there flowers for the bees of this hive, also in pots? */
  private blooms(x: number, y: number, z: number): boolean {
    for (let a = -FLOWERS; a <= FLOWERS; a++) for (let c = -FLOWERS; c <= FLOWERS; c++) for (let u = y - 9; u <= y + 3; u++) { const q = this.world.get(x + a, u, z + c); if (defOf(q).name.endsWith('_flower') || (idOf(q) === POT && POTTED[prop(q, 'holds')].endsWith('_flower'))) return true; } return false;
  }
  /** Bees sting whoever takes their honey or their hive, unless smoke rises from a campfire below it. */
  private sting(b: Body, x: number, y: number, z: number): void {
    for (let u = y - 1; u >= y - SMOKE; u--) { const c = this.world.get(x, u, z); if (idOf(c) === CAMP && prop(c, 'lit')) return; }
    this.hurt(b, STING, 'was stung by bees'); this.say(b, 'The bees sting! With a campfire burning below the hive they stay calm.');
  }
  /** Can the furnace go on? Puts the next piece of fuel in the fire when it needs one. */
  private works(t: Oven): boolean {
    const m = melts(t.s), f = t.s[FIRE]; if (!m || !hasRoom(t.s, m.out)) return false;
    if (t.fuel <= 0) { if (!f) return false; t.fuel = FUEL[f[0]]; t.s[FIRE] = f[1] > 1 ? [f[0], f[1] - 1] : null; }
    return true;
  }
  /** One thing is ready. */
  private melt(t: Oven): void {
    const m = melts(t.s)!; for (const i of m.from) { const q = t.s[i]!; t.s[i] = q[1] > 1 ? [q[0], q[1] - 1] : null; }
    t.s[READY] = [m.out, (t.s[READY]?.[1] ?? 0) + 1]; t.fuel--; t.xp = Math.round(((t.xp ?? 0) + meltGives(m.out)) * 100) / 100;
  }
  /** Lights the fire or lets it go out, and tells everybody near. */
  private burn(k: string, t: { k: 'furnace' } & Oven): void {
    const [x, y, z] = k.split(',').map(Number), cell = this.world.get(x, y, z), makes = melts(t.s)?.out;
    if (makes !== t.makes) { t.makes = makes; t.t = 0; }                     // something else was put in: that starts from the beginning
    const can = this.works(t); if (can && !t.t) t.t = this.time + SMELT_SECONDS; else if (!can) t.t = 0;
    if (idOf(cell) === FURNACE && prop(cell, 'lit') !== (can ? 1 : 0)) this.commit(0, 0, [x, y, z, cell, withProp(cell, 'lit', can ? 1 : 0)]);
    this.fire(k, t);
  }
  private fire(k: string, t: Oven): void { for (const b of this.bodies.values()) if (b.fires.has(k)) this.fireTo(b, k, t); }
  private fireTo(b: Body, k: string, t: Oven): void { const [x, y, z] = k.split(',').map(Number); this.host.send(b.id, { t: 'fire', x, y, z, s: t.s, fuel: t.fuel, left: t.t ? Math.max(.05, Math.round((t.t - this.time) * 100) / 100) : 0 }); }

  // ---------- fire ----------
  /** Why nobody may light this: the rules of the world. Otherwise null. */
  private unlit(e: readonly Edit[]): string | null { return !e.length || idOf(e[0].to) === CAMP ? null : idOf(e[0].to) === KEG ? this.rules.kegs === 'off' ? 'TNT is switched off in this world' : null : this.rules.fire === 'off' ? 'Fire is switched off in this world' : null; }
  /** All flames whose time has come. What hung on something that burned lies on the ground; what burned is gone. */
  private blaze(): void {
    const f = this.fires; if (!f.all.size && !f.embers.size) return; const l = [...this.bodies.values()].flatMap(b => { const p = b.me.dead ? null : this.host.place(b.id); return p ? [p] : []; }), known = new Map<string, boolean>();
    const calm = (x: number, y: number, z: number): boolean => { const k = `${x >> 2},${z >> 2}`; let v = known.get(k); if (v === undefined) known.set(k, v = this.fight.peace([x, y, z])); return v; };
    const r = f.step(this.time, this.rules.fire, (x, z) => l.some(p => Math.hypot(p[0] - x, p[2] - z) < SEEN), (x, y, z) => this.rules.fire !== 'villages' || !calm(x, y, z));
    if (this.gone(r.edits, false)) for (const e of r.edits) f.wake(e.x, e.y, e.z, this.world.get(e.x, e.y, e.z), this.time);
    for (const [x, y, z] of r.kegs) this.ignite(x, y, z, 0, FUSE);
  }
  /** Changes blocks that fire or powder took. all: what was torn off lies there too, else only what didn't burn itself. true: it was not possible. */
  private gone(l: readonly Edit[], all: boolean): boolean {
    l = l.filter(q => q.from === FLAME || breaksIn(q.from) || !this.vaults.has(q.x, q.y, q.z)); if (!l.length) return false; if (this.commit(0, 0, l.flatMap(q => [q.x, q.y, q.z, q.from, q.to]), false)) return true; for (const q of l) if (crumbles(q.from) && this.vaults.has(q.x, q.y, q.z)) this.setThing(q.x, q.y, q.z, { k: 'mend', t: this.time + WHOLE, cell: q.from }); const n = new Map<string, number>(), places = l.filter(q => q.from !== FLAME && !(crumbles(q.from) && this.vaults.has(q.x, q.y, q.z)));
    for (const q of places) { if (q.to !== AIR && q.to !== FLAME) continue; for (const s of this.inside(q.x, q.y, q.z, q.from)) this.pop(q.x, q.y, q.z, s); if (all || !fuelOf(q.from)) for (const s of dropsOf(q.from, ['diamond_pickaxe', 1], Math.random)) n.set(s[0], (n.get(s[0]) ?? 0) + s[1]); }
    for (const [id, k] of n) for (let left = k; left > 0; left -= itemOf(id)!.max) { const q = places[Math.floor(Math.random() * places.length)]; this.pop(q.x, q.y, q.z, [id, Math.min(left, itemOf(id)!.max)]); }      // in heaps: hundreds of single things would be too many
    return false;
  }
  /** Something else than a hand lights a keg: a fire, a trap or another keg. */
  ignite(x: number, y: number, z: number, by: number, wait: number): void {
    const c = this.world.get(x, y, z); if (idOf(c) !== KEG || this.rules.kegs === 'off') return;
    if (prop(c, 'lit')) { const t = this.things.get(key(x, y, z)); if (t?.k === 'keg') { t.t = Math.min(t.t, this.time + wait); return; } } else if (this.commit(0, 0, [x, y, z, c, withProp(c, 'lit', 1)], false)) return;
    this.fuse(x, y, z, by, wait);
  }
  private fuse(x: number, y: number, z: number, by: number, wait: number): void { this.setThing(x, y, z, { k: 'keg', t: this.time + wait, by }); this.host.tell({ t: 'boom', at: [x + .5, y + .5, z + .5], fuse: true }); }
  private bang(k: string, by: number): void {
    const [x, y, z] = k.split(',').map(Number), c = this.world.get(x, y, z), r = this.rules.kegs; this.setThing(x, y, z, null); if (idOf(c) !== KEG) return;
    if (r === 'off') { this.commit(0, 0, [x, y, z, c, withProp(c, 'lit', 0)], false); return; }
    if (this.commit(0, 0, [x, y, z, c, AIR], false)) return; this.host.tell({ t: 'boom', at: [x + .5, y + .5, z + .5], fuse: false }); this.fight.bang(x + .5, y + .5, z + .5, by); this.carts.bang(x + .5, y + .5, z + .5, POWER); this.boats.bang(x + .5, y + .5, z + .5, POWER);
    const l = rubble(this.world, blast(this.world, x, y, z).filter(q => r !== 'villages' || idOf(q[3]) === KEG || !this.fight.peace(q)).filter(q => idOf(q[3]) === KEG || breaksIn(q[3]) || !this.vaults.has(q[0], q[1], q[2]))); this.gone(l.edits, true); for (const q of l.kegs) this.ignite(...q, by, SOON + Math.random());
  }
  /** Shows what roasts on a campfire. */
  private roasts(k: string, l: readonly Slot[]): void { this.traps.show(k, null); const [x, y, z] = k.split(',').map(Number); l.forEach((s, i) => { if (s) this.lay(x + (i & 1 ? .74 : .26), y + .44, z + (i & 2 ? .74 : .26), s, k); }); }
  /** Puts something raw on a campfire. */
  private roast(b: Body, x: number, y: number, z: number, slot: number): void {
    if (!prop(this.world.get(x, y, z), 'lit')) { this.say(b, 'It is out: light it with flint and steel'); return; } const h = b.bag.s[slot], k = key(x, y, z), was = this.things.get(k), t = was?.k === 'camp' ? was : { k: 'camp' as const, s: Array.from({ length: ROASTS }, (): Slot => null), t: Array.from({ length: ROASTS }, () => 0) };
    if (!h || !SMELT[h[0]] || !itemOf(SMELT[h[0]])?.food) { this.say(b, 'Hold raw meat, a potato or a mushroom to roast it here'); return; }
    const i = t.s.indexOf(null); if (i < 0) { this.say(b, 'There is no more room on this fire'); return; } t.s[i] = [h[0], 1]; this.deeds.add(b.id, 'roasted', SMELT[h[0]]); t.t[i] = this.time + ROAST; b.bag.take(slot); this.setThing(x, y, z, t); this.roasts(k, t.s);
  }
  /** Half a second at a campfire: what is done falls off beside it. */
  private cook(k: string, t: { k: 'camp'; s: Slot[]; t: number[] }): void {
    const [x, y, z] = k.split(',').map(Number), on = prop(this.world.get(x, y, z), 'lit'); let done = false;
    t.s.forEach((s, i) => { if (!s) return; if (!on) { t.t[i] += .5; return; } if (this.time < t.t[i]) return; t.s[i] = null; done = true; this.drop(x + .5, y + .8, z + .5, [SMELT[s[0]], 1], 0, .4); });
    if (done) { if (t.s.some(s => s)) this.changed.add(k); else this.setThing(x, y, z, null); this.roasts(k, t.s); }
  }

  // ---------- reeds ----------
  /** Reeds were planted or cut here: what stands of them grows on. Their clock belongs to the lowest one. */
  private sprout(x: number, y: number, z: number): void {
    if (idOf(this.world.get(x, y, z)) !== REEDS) return;
    while (idOf(this.world.get(x, y - 1, z)) === REEDS) y--;
    if (this.things.get(key(x, y, z))?.k !== 'reeds') this.setThing(x, y, z, { k: 'reeds', t: this.time + reedTime() });
  }
  private taller(k: string, t: { t: number }): void {
    const [x, y, z] = k.split(',').map(Number); let n = 0; while (idOf(this.world.get(x, y + n, z)) === REEDS) n++;
    if (n > 0 && n < REEDS_HIGH && this.world.get(x, y + n, z) === AIR) { this.commit(0, 0, [x, y + n, z, AIR, REEDS]); n++; }
    if (n > 0 && n < REEDS_HIGH) t.t = this.time + reedTime(); else this.setThing(x, y, z, null);       // tall enough, or gone
  }

  // ---------- saplings ----------
  /** A sapling's time has come. Without room, or with somebody in the way, it waits. */
  private grow(k: string, t: { k: 'sapling'; t: number; as?: number }): void {
    const [x, y, z] = k.split(',').map(Number), wood = SAPLINGS.get(idOf(this.world.get(x, y, z))); if (!wood) { this.setThing(x, y, z, null); return; }      // washed away
    const by = (a: number, b: number, c: number): boolean => Math.abs(a - x - .5) < 1.1 && Math.abs(c - z - .5) < 1.1 && b > y - 2 && b < y + 14;
    if ([...this.bodies.keys()].some(id => { const p = this.host.place(id); return p && by(p[0], p[1], p[2]); }) || [...this.animals.all.values()].some(a => by(a.x, a.y, a.z))) { t.t = this.time + 5; return; }
    const e = growEdits(this.world, x, y, z, wood, t.as ?? Math.floor(Math.random() * 2 ** 31));
    if (!e || this.commit(0, 0, e.flatMap(q => [q.x, q.y, q.z, q.from, q.to]), false)) t.t = this.time + 60; else this.setThing(x, y, z, null);
  }

  // ---------- farming ----------
  /** Is there enough light for a crop: the open sky (also through glass and leaves), or a lamp near it? */
  private bright(x: number, y: number, z: number): boolean {
    const w = this.world; let u = y + 1; while (w.inside(x, u, z) && STOPS[w.get(x, u, z)] < 15) u++; if (!w.inside(x, u, z)) return true;
    for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) for (let d = -5; d <= 5; d++) { const far = Math.abs(a) + Math.abs(c) + Math.abs(d); if (far <= 6 && w.inside(x + a, y + c, z + d) && GLOW[w.get(x + a, y + c, z + d)] - far >= BRIGHT) return true; }
    return false;
  }
  /** A crop goes on by one step, if it has light. */
  private ripen(k: string, t: { k: 'crop'; t: number }): void {
    const [x, y, z] = k.split(',').map(Number), c = this.world.get(x, y, z), age = prop(c, 'age') + 1;
    if (!isCrop(c) || age > RIPE) { this.setThing(x, y, z, null); return; }
    if (!this.bright(x, y, z) || this.commit(0, 0, [x, y, z, c, withProp(c, 'age', age)], false)) { t.t = this.time + 30; return; }
    if (age === RIPE) this.setThing(x, y, z, null); else { t.t = this.time + cropTime(idOf(this.world.get(x, y - 1, z)) === WET); this.changed.add(k); }
  }
  /** Farmland: water within four blocks makes it dark. Without water, and with nothing on it, it turns back into earth after a while; under a block at once. */
  private soak(k: string, t: { k: 'field'; t: number; dry: number }): void {
    const [x, y, z] = k.split(',').map(Number), w = this.world, c = w.get(x, y, z); if (!isFarmland(c)) { this.setThing(x, y, z, null); return; }
    let wet = false; for (let a = -WATERS; a <= WATERS && !wet; a++) for (let d = -WATERS; d <= WATERS && !wet; d++) wet = isWater(w.get(x + a, y, z + d)) || isWater(w.get(x + a, y + 1, z + d));
    const over = w.get(x, y + 1, z); t.dry = wet ? 0 : t.dry + 1; const to = OPAQUE[over] || (t.dry > 3 && !isCrop(over)) ? DIRT : wet ? WET : FARMLAND;
    if (to !== c) this.commit(0, 0, [x, y, z, c, to], false);
    if (to === DIRT) this.setThing(x, y, z, null); else { t.t = this.time + 40 + Math.random() * 40; this.changed.add(k); }
  }
  /** Something to eat for an animal, or shears for a sheep: its wool falls on the ground and grows again. */
  private feed(b: Body, id: number, slot: number): void {
    const a = this.animals.all.get(id), p = this.host.place(b.id), s = b.bag.s[slot];
    if (a && p && s && Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) < 6) {
      if (this.horses.gets(b, a, slot)) { this.bagTo(b); return; }
      if (s[0] === 'shears') { const n = slot < 9 ? this.animals.shear(a) : 0; if (n) { this.deeds.add(b.id, 'sheared', ANIMALS[a.kind].name.toLowerCase()); this.drop(a.x, a.y + .8, a.z, ['white_cloth', n], 0, .3); if (b.bag.wear(slot)) this.say(b, 'Your shears broke'); } this.bagTo(b); return; }
      const r = this.animals.feed(a, s[0], b.id), name = ANIMALS[a.kind].name.toLowerCase();
      if (r === 'eaten') b.bag.take(slot); else if (r === 'full') this.say(b, `This ${name} isn't hungry now`); else if (r === 'crowd') this.say(b, `It is too crowded here for more of them`);
    }
    this.bagTo(b);
  }

  // ---------- health ----------
  private eat(b: Body, slot: number): void {
    const s = b.bag.s[slot], f = s && itemOf(s[0])?.food, now = seconds();
    if (f && now - b.ate > 0.7 && (b.me.food < FULL || b.me.hp < FULL)) { b.ate = now; b.me.food = Math.min(FULL, b.me.food + f); this.deeds.add(b.id, 'ate', s[0]); b.bag.take(slot); this.meTo(b); }
    this.bagTo(b);
  }
  /** Something hits somebody from outside: armour takes its part, and wears. */
  strike(b: Body, n: number, why: string, by = 0): void {
    if (b.me.dead) return; const q = through(b.bag, n, b.rest); b.rest = q.rest;
    if (stops(wornOf(b.bag))) { for (const s of wearArmour(b.bag)) this.say(b, `Your ${s} broke`); this.bagTo(b); }
    this.hurt(b, q.hurt, why, by);
  }
  /** by: which player did it (0: none). */
  hurt(b: Body, n: number, why: string, by = 0): void {
    if (b.me.dead) return;
    b.me.hp = Math.max(0, b.me.hp - n); if (b.me.asleep) this.wake(b);
    if (b.me.hp <= 0) this.die(b, why, by); else this.meTo(b, why);
  }
  private die(b: Body, why: string, by = 0): void {
    this.deeds.add(b.id, 'died', by ? 'player' : causeOf(why)); this.deeds.add(by, 'killed', 'player');
    b.me.dead = why; b.me.asleep = false; this.shut(b); const p = this.host.place(b.id), all = b.bag.s.filter(s => s !== null);
    if (this.rules.death === 'grave' && (all.length || levelAt(b.me.xp)) && p) {
      const at = this.graveSpot(Math.floor(p[0]), Math.floor(p[1] + 0.2), Math.floor(p[2]));
      if (at && !this.commit(0, 0, [...at, this.world.get(...at), GRAVE])) { this.setThing(...at, { k: 'grave', name: b.name, by: b.id, s: all, xp: b.me.xp }); b.bag.s.fill(null); b.me.xp = 0; this.say(b, `Your ${all.length ? 'things are' : 'experience is'} in a grave at X ${at[0]}, Y ${at[1]}, Z ${at[2]}`); }
    }
    this.bagTo(b); this.meTo(b, why); this.speak('', `${b.name} ${why}`); this.host.tell({ t: 'died', id: b.id, name: b.name, how: why });
  }
  private graveSpot(x: number, y: number, z: number): [number, number, number] | null {
    const w = this.world, free = (a: number, c: number, d: number): boolean => { if (!w.inside(a, c, d) || this.things.get(key(a, c, d))?.k === 'mend') return false; const q = w.get(a, c, d); return q === AIR || defOf(q).kind === 'plant' || isLiquid(q); };
    const spots: [number, number, number, number][] = []; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 8; c++) for (let d = -4; d <= 4; d++) spots.push([a, c, d, a * a + c * c + d * d]);
    for (const [a, c, d] of spots.sort((p, q) => p[3] - q[3])) if (free(x + a, y + c, z + d)) { let u = y + c; while (w.get(x + a, u, z + d) === AIR && u > y - 30 && free(x + a, u - 1, z + d)) u--; return [x + a, u, z + d]; }      // down to the ground
    return null;
  }
  private respawn(b: Body): void {
    if (!b.me.dead) return;
    b.me = { hp: FULL, food: FULL, air: 15, dead: null, asleep: false, xp: b.me.xp, hot: false }; b.flames = 0; b.moved = 0; b.safe = seconds() + SAFE_BACK;
    const own = this.rules.trial?.start(), at = own ? [own[0] - .5, own[1], own[2] - .5] as const : this.world.maker.start(b.id), bed = b.bed && idOf(this.world.get(...b.bed)) === BED ? this.up(b.bed) : null;
    if (b.bed && idOf(this.world.get(...b.bed)) !== BED) { b.bed = null; this.say(b, 'Your bed is gone'); } else if (b.bed && !bed) this.say(b, 'There is no room at your bed');
    const [x, y, z] = bed ? at : this.beside(at[0], at[1], at[2], 8) ?? at;                     // somebody may have dug or built there
    this.host.move(b.id, bed ? [...bed, 0, 0, 0] : [x + 0.5, y, z + 0.5, own?.[3] ?? Math.round(Math.random() * 628) / 100, 0, 0], '');
    this.meTo(b);
  }
  private lie(b: Body, x: number, y: number, z: number): void {
    const c = this.world.get(x, y, z), f = prop(c, 'facing'), head: [number, number, number] = prop(c, 'part') ? [x, y, z] : [x + [0, 1, 0, -1][f], y, z + [-1, 0, 1, 0][f]];
    if (!b.bed || b.bed.join() !== head.join()) { b.bed = head; this.say(b, 'You will wake up here when you die'); }
    if (!isNight(this.time)) { this.say(b, 'You can sleep when it is night'); b.dirty = true; return; }
    b.me.asleep = true; this.sleepy = 0; this.host.move(b.id, [head[0] + 0.5, y + 0.57, head[2] + 0.5, f * Math.PI / 2 + Math.PI, 0, 0], ''); this.meTo(b); this.countSleepers();
  }
  private wake(b: Body): void { if (!b.me.asleep) return; b.me.asleep = false; this.meTo(b); this.countSleepers(); }
  private countSleepers(): void { const l = [...this.bodies.values()].filter(b => !b.me.dead), n = l.filter(b => b.me.asleep).length; this.host.tell({ t: 'sleep', n, of: l.length }); }
  /** At least half of everybody asleep for three seconds: it is morning. */
  private night(dt: number): void {
    const l = [...this.bodies.values()].filter(b => !b.me.dead), n = l.filter(b => b.me.asleep).length;
    this.sleepy = n && n * 2 >= l.length ? this.sleepy + dt : 0;
    if (!isNight(this.time) || this.sleepy > 3) {
      if (this.sleepy > 3) { for (const b of l) if (b.me.asleep) this.deeds.add(b.id, 'slept'); this.time = Math.ceil(this.time / DAY_SECONDS) * DAY_SECONDS + 12; this.host.tell({ t: 'clock', at: this.time }); this.speak('', 'Good morning'); }
      this.sleepy = 0; if (n) for (const b of l) this.wake(b);
    }
  }
  /** Did they come down on hay? Looks at the highest block under their feet; they may still be a little above it here. */
  private onHay(b: Body): boolean {
    const p = this.host.place(b.id); if (!p) return false; let top = -Infinity, hay = false;
    for (const [a, c] of [[0, 0], [.29, .29], [-.29, .29], [.29, -.29], [-.29, -.29]]) {
      const x = Math.floor(p[0] + a), z = Math.floor(p[2] + c), g = groundAt(this.world, p[0] + a, p[1] + .1, p[2] + c, 0, 12); if (g === null || g < top) continue;
      const h = idOf(this.world.get(x, Math.floor(g - .01), z)) === HAY; hay = g > top ? h : hay || h; top = g;
    }
    return hay;
  }
  /** Did they come down on spikes? */
  private onSpikes(b: Body): boolean { const p = this.host.place(b.id); if (!p) return false; for (let u = Math.floor(p[1] + .1); u > p[1] - 5; u--) { const c = this.world.get(Math.floor(p[0]), u, Math.floor(p[2])); if (c !== AIR) return idOf(c) === SPIKES; } return false; }
  private body(b: Body, dt: number, now: number): void {
    const p = this.host.place(b.id), m = b.me; if (!p || m.dead) return;
    const at = (u: number): number => idOf(this.world.get(Math.floor(p[0]), Math.floor(p[1] + u), Math.floor(p[2])));
    if (!this.world.inside(Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2]))) { if (p[1] < -64) this.hurt(b, 99, 'fell out of the world'); return; }
    if (at(0.1) === LAVA || at(1) === LAVA) { b.burn -= dt; if (b.burn <= 0) { b.burn = 0.5; this.hurt(b, 4, 'burned in lava'); if (m.dead) return; } } else b.burn = Math.max(0, b.burn - dt);
    if (b.burn <= 0 && [[.4, 0], [-.4, 0], [0, .4], [0, -.4]].some(([a, c]) => [0.2, 1.2].some(u => idOf(this.world.get(Math.floor(p[0] + a), Math.floor(p[1] + u), Math.floor(p[2] + c))) === CACTUS))) { b.burn = 0.8; this.strike(b, 1, 'was pricked by a cactus'); if (m.dead) return; }
    if (b.burn <= 0 && at(0.1) === SPIKES) { b.burn = PRICKS; this.strike(b, PRICK, 'stepped on spikes'); if (m.dead) return; }
    if (at(0.1) === FLAME || at(1) === FLAME) { if (!b.flames) b.sear = 0; b.flames = BURNS_ON; } else if (isWater(at(0.1)) || isWater(at(1))) b.flames = 0; else b.flames = Math.max(0, b.flames - dt);
    if (b.flames > 0) { b.sear -= dt; if (b.sear <= 0) { b.sear = 1; this.hurt(b, 1, 'burned to death'); if (m.dead) return; } }
    if ((b.flames > 0) !== m.hot) { m.hot = b.flames > 0; this.meTo(b); }
    if (b.burn <= 0 && at(0.1) === CAMP && prop(this.world.get(Math.floor(p[0]), Math.floor(p[1] + .1), Math.floor(p[2])), 'lit')) { b.burn = .5; this.hurt(b, 1, 'stood in a campfire'); if (m.dead) return; }
    this.traps.step(p[0], p[1], p[2], true);
    const head = at(p[5] & 2 ? 1.42 : 1.62);
    if (!m.asleep && isLoose(head)) { b.buried += dt; if (b.buried >= .5) { b.buried = 0; this.hurt(b, 1, `was smothered by ${defOf(head).label.toLowerCase()}`); if (m.dead) return; } } else b.buried = 0;
    if (isWater(at(1.6))) { b.wet += dt; if (b.wet >= 1) { b.wet = 0; if (m.air > 0) { m.air--; this.meTo(b); } else this.hurt(b, 2, 'drowned'); } } else if (m.air < 15) { m.air = 15; b.wet = 0; this.meTo(b); }
    if (now - b.moved < 10) { b.tired += dt; if (b.tired > 50) { b.tired = 0; if (m.food > 0) { m.food--; this.meTo(b); if (m.food === 4 || m.food === 0) this.say(b, m.food ? 'You are getting hungry' : 'You are hungry: you don\'t heal until you eat', !m.food); } } }
    if (m.hp < FULL && m.food > 0) { b.heal += dt; if (b.heal > 3) { b.heal = 0; m.hp++; b.tired += 12; this.meTo(b); } } else b.heal = 0;
  }

  // ---------- things on the ground ----------
  /** Something falls on the ground. not: who can't pick it up for `wait` seconds. */
  drop(x: number, y: number, z: number, s: Stack, not: number, wait: number): void {
    const g = groundAt(this.world, x, y, z, 0, 400), at = Math.max(-63, g ?? -63), now = seconds();
    if (idOf(this.world.get(Math.floor(x), Math.floor(at + 0.01), Math.floor(z))) === LAVA) return;             // burned
    for (const o of this.ground.values()) if (!o.on && o.s[0] === s[0] && s.length < 3 && o.s[1] + s[1] <= itemOf(s[0])!.max && Math.hypot(o.x - x, o.y - at, o.z - z) < 0.8) { this.ground.delete(o.id); s = [s[0], s[1] + o.s[1]]; }
    const id = this.nextThing++; this.ground.set(id, { id, x, y: at, z, from: y, born: now, s, until: now + 900, not, free: now + wait, seen: 1 });
  }
  /** Lays something on a pedestal. */
  lay(x: number, y: number, z: number, s: Stack, on: string): void { const id = this.nextThing++; this.ground.set(id, { on, id, x, y, z, from: y, born: seconds() - 9, s, until: Infinity, not: 0, free: Infinity, seen: 1 }); }
  /** What lies around falls when its block is gone, comes out on top when somebody builds over it, and burns when lava comes. */
  private settle(): void {
    for (const t of [...this.ground.values()]) {
      if (t.on || !this.ground.has(t.id)) continue;                           // it may just have joined a pile that came down before it
      const x = Math.floor(t.x), y = Math.floor(t.y + .05), z = Math.floor(t.z), g = groundAt(this.world, t.x, t.y + 0.1, t.z, 0, 400);
      if (idOf(this.world.get(x, y, z)) === LAVA) this.ground.delete(t.id);
      else if (g !== null && g < t.y - 0.1) { this.ground.delete(t.id); this.drop(t.x, t.y, t.z, t.s, 0, 0); }
      else if (g !== null && g > t.y + .05 && !isLiquid(this.world.get(x, y, z)) && !solidAt(this.world, t.x, g + .1, t.z)) { this.ground.delete(t.id); this.drop(t.x, g + .02, t.z, t.s, 0, 0); }
    }
  }
  /** Running water takes along what lies in it, and down where it falls. */
  private drift(dt: number): void {
    const w = this.world;
    for (const t of this.ground.values()) {
      if (t.on) continue; const x = Math.floor(t.x), z = Math.floor(t.z), y = Math.floor(t.y + .05), c = w.get(x, y, z); if (idOf(c) !== WATER || !prop(c, 'level')) continue;
      const falls = prop(c, 'level') === 8, below = w.get(x, y - 1, z), deep = (idOf(below) === WATER && (falls || prop(below, 'level') === 8)) || (falls && below === AIR), low = deep ? -Infinity : y + .55;
      let [a, b] = deep ? [0, 0] : current(w, x, y, z), moved = false;
      if (falls && !deep && !a && !b) for (let q = 0; q < 4; q++) { const i = q + t.id & 3; if (idOf(w.get(x + DX[i], y, z + DZ[i])) === WATER) { a = DX[i]; b = DZ[i]; break; } }     // under a fall it runs to all sides
      if (t.y > low + .01) { t.y = Math.max(low, t.y - 3 * dt); moved = true; }
      for (const [p, q] of [[a, 0], [0, b]]) if ((p || q) && !solidAt(w, t.x + p * DRIFT * dt + Math.sign(p) * .15, t.y + .1, t.z + q * DRIFT * dt + Math.sign(q) * .15)) { t.x += p * DRIFT * dt; t.z += q * DRIFT * dt; moved = true; }
      if (moved) t.seen++;
    }
  }
  private pick(now: number): void {
    for (const t of this.ground.values()) {
      if (t.on) continue; if (now > t.until) { this.ground.delete(t.id); continue; }
      for (const b of this.bodies.values()) {
        const p = this.host.place(b.id); if (!p || b.me.dead || (now < t.free && (t.not === 0 || t.not === b.id)) || Math.hypot(p[0] - t.x, p[2] - t.z) > PICK || Math.abs(p[1] - t.y) > 2.2) continue;
        const left = b.bag.add(t.s); if (left && left[1] === t.s[1]) { this.full(b, t.id, now); continue; }
        this.ground.delete(t.id); if (left) this.drop(t.x, t.y + 0.2, t.z, left, 0, 1); this.bagTo(b); break;
      }
    }
  }
  /** Something lies here that has no place in the bag: says so once for each thing, and not all the time. */
  private full(b: Body, thing: number, now: number): void {
    if (b.told.has(thing)) return;
    b.told.add(thing); if (now - b.full < 15) return;
    b.full = now; this.say(b, 'Your bag is full: put something in a crate or throw it away', true);
  }
  /** Tells everybody what changed around them. */
  private show(): void {
    const r = (v: number): number => Math.round(v * 100) / 100;
    for (const b of this.bodies.values()) {
      const p = this.host.place(b.id); if (!p) continue;
      const l: Extract<ToBrowser, { t: 'mobs' }>['l'] = [], gone: number[] = [], close = (x: number, z: number, far: number): boolean => Math.abs(x - p[0]) < far && Math.abs(z - p[2]) < far;
      for (const a of this.animals.all.values()) if (b.mobs.get(a.id) !== a.seen && close(a.x, a.z, SEE)) { b.mobs.set(a.id, a.seen); l.push([a.id, a.kind, r(a.x), r(a.y), r(a.z), r(a.yaw), (a.hurt > 0 ? 1 : 0) | (a.voice > 0 ? 2 : 0) | (this.animals.isYoung(a) ? 4 : 0) | (a.love > 0 || a.glad > 0 ? 8 : 0) | (a.bare ? 16 : 0)]); const more = this.horses.more(a); if (more) l[l.length - 1].push(more); }
      for (const id of b.mobs.keys()) { const a = this.animals.all.get(id); if (!a || !close(a.x, a.z, SEE + 12)) { b.mobs.delete(id); gone.push(id); } }
      if (l.length || gone.length) this.host.send(b.id, { t: 'mobs', l, gone });
      const tl: Extract<ToBrowser, { t: 'things' }>['l'] = [], tg: number[] = [];
      for (const t of this.ground.values()) if (b.things.get(t.id) !== t.seen && close(t.x, t.z, 40)) { b.things.set(t.id, t.seen); tl.push([t.id, r(t.x), r(t.y), r(t.z), t.s[0], t.s[1], seconds() - t.born < 1 ? r(t.from) : r(t.y)]); }
      for (const id of b.things.keys()) { const t = this.ground.get(id); if (!t || !close(t.x, t.z, 48)) { b.things.delete(id); tg.push(id); } }
      if (tl.length || tg.length) this.host.send(b.id, { t: 'things', l: tl, gone: tg });
      for (const [k, t] of this.things) if (t.k === 'furnace') { const [x, , z] = k.split(',').map(Number), here = close(x, z, 24); if (here && !b.fires.has(k)) { b.fires.add(k); this.fireTo(b, k, t); } else if (!here && !close(x, z, 32)) b.fires.delete(k); }
    }
  }

  /** Tells everybody who holds or wears something else now. */
  private showLooks(): void {
    const l: Looks[] = [];
    for (const b of this.bodies.values()) {
      const busy = b.me.dead !== null || b.me.asleep, held = busy ? null : b.bag.s[b.slot], q: Looks = [b.id, held?.[0] ?? '', (b.does === 2 && held?.[0] !== 'telescope' && !DRAWN.has(held ? itemOf(held[0])?.tool?.kind : undefined)) || (b.does === 3 && (busy || b.down > seconds() || shieldAt(b.bag, b.slot) < 0)) ? 0 : b.does, wornOf(b.bag).map(s => s?.[0] ?? ''), busy ? '' : b.bag.s[OFF]?.[0] ?? ''], k = JSON.stringify(q);
      if (k !== b.looks) { b.looks = k; l.push(q); }
    }
    if (l.length && this.bodies.size > 1) this.host.tell({ t: 'looks', l });
  }
  /** For trying out a design where its traps work: it stands north of the player, its south side towards them, sunk so many blocks into the ground. */
  private build(b: Body, name: string, down: number): void {
    const p = this.host.place(b.id), f = this.rules.design?.(name ?? ''); if (!p) return; if (!f) { this.say(b, `There is no design called ${name}`, true); return; }
    const d = fileToDesign(f), x = Math.floor(p[0]), y = Math.floor(p[1] + .01), z = Math.floor(p[2]), o: [number, number, number] = [x - (d.w >> 1), y - 1 - Math.max(0, Math.min(60, Math.floor(down))), z - 1 - d.l], e = pasteEdits(this.world, d, o, true).filter(q => defOf(q.from).breakable && this.world.inside(q.x, q.y, q.z));
    for (const q of e) if (this.things.has(key(q.x, q.y, q.z))) this.setThing(q.x, q.y, q.z, null);
    for (let i = 0; i < e.length; i += 400) { const bad = this.commit(0, 0, e.slice(i, i + 400).flatMap(q => [q.x, q.y, q.z, q.from, q.to]), false); if (bad) { this.say(b, bad, true); return; } }
    if (d.site === 'vault') { this.seal([...this.vaults.more, [...o, o[0] + d.w - 1, o[1] + d.h - 1, o[2] + d.l - 1]]); this.store.setMeta('sealed', JSON.stringify(this.vaults.more)); }
    this.host.move(b.id, [p[0], p[1], p[2], 0, 0, 0], ''); this.say(b, `${name}: ${d.w} wide, ${d.l} long. The way in is in front of you.`);
  }
  /** Somewhere to stand in the cave of the nearest spider nest, some way from its webs, and the way to look. */
  private nearNest(x: number, z: number): [number, number, number, number] | null {
    const w = this.world, m = w.maker, cx = x >> 4, cz = z >> 4, l: [number, number][] = []; for (let a = -24; a <= 24; a++) for (let c = -24; c <= 24; c++) if (m.nestIn(cx + a, cz + c)) l.push([a, c]);
    for (const [a, c] of l.sort((p, q) => Math.hypot(...p) - Math.hypot(...q)).slice(0, 30)) {
      const X = (cx + a) * 16, Z = (cz + c) * 16, webs: [number, number, number][] = []; for (let y = MIN_Y + 8; y < 70; y++) for (let e = 0; e < 16; e++) for (let d = 0; d < 16; d++) if (idOf(w.get(X + d, y, Z + e)) === COBWEB && y < m.ground(X + d, Z + e) - 6) webs.push([X + d, y, Z + e]); if (webs.length < 5) continue;
      const [wx, wy, wz] = webs[webs.length >> 1], seen = new Set<string>(), todo: [number, number, number][] = [[wx, wy, wz]];
      for (let i = 0; i < todo.length && i < 6000; i++) {
        const [u, v, t] = todo[i], far = Math.hypot(u - wx, v - wy, t - wz); if (far > 12.5 && far < 20 && w.get(u, v, t) === AIR && w.get(u, v + 1, t) === AIR && OPAQUE[w.get(u, v - 1, t)]) return [u, v, t, Math.atan2(wx - u, -(wz - t))];
        for (const [d, e, f] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) { const q: [number, number, number] = [u + d, v + e, t + f], k = q.join(), cell = w.get(...q); if (seen.has(k) || Math.abs(q[0] - wx) > 20 || Math.abs(q[2] - wz) > 20 || (cell !== AIR && idOf(cell) !== COBWEB)) continue; seen.add(k); todo.push(q); }
      }
    }
    return null;
  }
  /** Trying out one design: everything back as new, also for somebody who builds freely there. */
  /** From now on these places are sealed like a vault ruin. */
  seal(l: Box[]): void { this.vaults.more = l; this.host.tell({ t: 'sealed', l }); }
  again(id: number, how = ''): void { let text = 'Only when a design is tried out'; try { text = this.rules.trial?.again(['deeper', 'higher'].includes(how) ? how : '') ?? text; } catch (e) { text = (e as Error).message; } this.host.send(id, { t: 'tell', text }); }
  /** Somebody who builds freely took this block away, with everything in it. */
  forget(x: number, y: number, z: number, cell: number): void { if (!this.things.has(key(x, y, z))) return; this.inside(x, y, z, cell); if (this.things.has(key(x, y, z))) this.setThing(x, y, z, null); }
  /** Forgets everything about the blocks in this box, and what lies and walks there. */
  clear([x0, y0, z0, x1, y1, z1]: readonly number[]): void {
    const within = (x: number, y: number, z: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;
    for (const k of [...this.things.keys()]) { const [x, y, z] = k.split(',').map(Number); if (!within(x, y, z)) continue; this.inside(x, y, z, this.world.get(x, y, z)); if (this.things.has(k)) this.setThing(x, y, z, null); }
    const gone = this.falling.forget(within); if (gone.length) this.host.tell({ t: 'sand', l: [], gone });
    for (const t of [...this.ground.values()]) if (within(Math.floor(t.x), Math.floor(t.y), Math.floor(t.z))) this.ground.delete(t.id);
    for (const a of [...this.animals.all.values()]) if (within(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z))) this.animals.remove(a);
  }
  /** The rules of the world as they are now. */
  private get chosen(): WorldRules { const { pvp, death, graves, tp, fire, kegs } = this.rules; return { pvp, death, graves, tp, fire, kegs }; }
  private choose(what: keyof WorldRules, to: string | undefined): boolean { if (!(CHOICES[what] as readonly (string | undefined)[]).includes(to)) return false; Object.assign(this.rules, { [what]: to }); return true; }
  /** Whoever runs the server chooses the rules in the settings. They are remembered. */
  private rule(b: Body, what: keyof WorldRules, to: string): void {
    if (!b.admin || to === this.rules[what]) { this.host.send(b.id, { t: 'rules', rules: this.chosen }); return; }
    this.choose(what, to); this.store.setMeta(what, to); this.host.tell({ t: 'rules', rules: this.chosen }); const r = this.rules;
    this.speak('', what === 'pvp' ? r.pvp === 'on' ? 'Players can hurt each other everywhere now' : r.pvp === 'villages' ? 'Players can hurt each other now, but not in villages' : 'Players can\'t hurt each other any more'
      : what === 'death' ? r.death === 'keep' ? 'You keep your things now when you die' : 'Your things wait in a grave now when you die'
      : what === 'fire' ? r.fire === 'on' ? 'Fire burns and spreads everywhere now' : r.fire === 'villages' ? 'Fire spreads now, but villages don\'t burn' : r.fire === 'still' ? 'Fire doesn\'t spread any more' : 'There is no fire in this world now'
      : what === 'kegs' ? r.kegs === 'on' ? 'TNT breaks blocks everywhere now' : r.kegs === 'villages' ? 'TNT breaks blocks now, but not in villages' : 'TNT doesn\'t go off any more'
      : what === 'graves' ? r.graves === 'owner' ? 'Only you can open your own grave now' : 'Everybody can open every grave now'
      : r.tp === 'off' ? 'Nobody can teleport any more' : r.tp === 'players' ? 'You can teleport to each other now: /tp and a name' : 'You can teleport anywhere now: /tp and a name, /tp bed, or /tp X Z');
  }
  /** /tp: to another player, and if the rule allows it to your bed or to a place (X Z, or X Y Z). */
  private teleport(b: Body, to: string[]): void {
    const r = this.rules.tp, say = (t: string): void => this.say(b, t, true); if (r === 'off') { say('Teleporting is switched off in this world'); return; } if (b.me.dead) { say('You are dead'); return; }
    const others = [...this.bodies.values()].filter(o => o.id !== b.id), open = others.filter(o => o.visits), how = `Type /tp and a name${open.length ? ` (${open.map(o => o.name).join(', ')})` : ''}${r === 'anywhere' ? ', /tp bed, or /tp X Z' : ''}`, wait = Math.ceil(TP_REST - (seconds() - b.went));
    const word = to.join(' ').toLowerCase(), o = others.find(q => q.name.toLowerCase() === word), n = to.map(Number); let p: [number, number, number, number] | null = null;
    if (o) { if (!o.visits) { say(`${o.name} doesn't want visitors just now`); return; } const q = this.host.place(o.id); if (o.me.dead || !q) { say(`${o.name} is dead just now`); return; } p = [q[0], q[1], q[2], q[3]]; }
    else if (!word) { this.say(b, others.length || r === 'anywhere' ? how : 'Nobody else is here'); return; }
    else if (r === 'anywhere' && word === 'bed') { if (!b.bed || idOf(this.world.get(...b.bed)) !== BED) { say('You have no bed'); return; } const at = this.up(b.bed); if (!at) { say('There is no room at your bed'); return; } p = [...at, 0]; }
    else if (r === 'anywhere' && (n.length === 2 || n.length === 3) && n.every(Number.isFinite)) {
      const x = Math.floor(n[0]), z = Math.floor(n[n.length - 1]); if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 100) { say('That is outside the world'); return; }
      const y = this.landing(x, n.length === 3 ? Math.floor(n[1]) : Math.max(this.world.maker.ground(x, z) + 1, SEA + 1), z); if (y === null) { say('There is no room to stand'); return; } p = [x + .5, y, z + .5, 0];
      const shy = others.some(q => { const at = q.visits ? null : this.host.place(q.id); return at && Math.hypot(at[0] - p![0], at[2] - p![2]) < VISIT; }); if (shy) { say('Somebody who doesn\'t want visitors is near there'); return; }
    } else { say(`There is nobody called ${to.join(' ').slice(0, 30)} here. ${how}`); return; }
    if (wait > 0) { say(`You have to rest ${wait} seconds more before the next time`); return; }
    this.wake(b); b.went = seconds(); this.host.move(b.id, [p[0], p[1], p[2], p[3], 0, 0], ''); this.speak('', o ? `${b.name} teleported to ${o.name}` : `${b.name} teleported`);
  }
  /** Nothing solid here, and no lava. */
  private room(x: number, y: number, z: number): boolean { const w = this.world; return w.inside(x, y, z) && idOf(w.get(x, y, z)) !== LAVA && !boxesOf(w.get(x, y, z), () => AIR).length; }
  /** Where somebody gets up: on the bed, or beside it when something is above it. */
  private up([x, y, z]: readonly [number, number, number]): [number, number, number] | null {
    if (this.room(x, y + 1, z) && this.room(x, y + 2, z)) return [x + .5, y + .57, z + .5]; const p = this.beside(x, y, z, 2); return p && [p[0] + .5, p[1], p[2] + .5];
  }
  /** The nearest place around this one where somebody can stand, at nearly the same height. */
  private beside(x: number, y: number, z: number, far: number): [number, number, number] | null {
    const l: [number, number, number][] = []; for (let a = -far; a <= far; a++) for (let c = -far; c <= far; c++) l.push([a, c, a * a + c * c]);
    for (const [a, c] of l.sort((p, q) => p[2] - q[2])) { const u = this.landing(x + a, y, z + c); if (u !== null && Math.abs(u - y) <= 2) return [x + a, u, z + c]; } return null;
  }
  /** The nearest height at or above this one where somebody has room, then down to the floor. */
  private landing(x: number, y: number, z: number): number | null {
    const w = this.world, room = (u: number): boolean => this.room(x, u, z); y = Math.max(MIN_Y + 1, y);
    while (w.inside(x, y + 1, z) && !(room(y) && room(y + 1))) y++; if (!room(y) || !room(y + 1)) return null;
    while (room(y - 1) && idOf(w.get(x, y - 1, z)) === AIR) y--; return w.inside(x, y - 1, z) && idOf(w.get(x, y - 1, z)) !== LAVA ? y : null;
  }

  // ---------- talking ----------
  speak(name: string, text: string): void { this.said.push([name, text]); if (this.said.length > 30) this.said.shift(); this.host.tell({ t: 'said', name, text }); this.store.run('INSERT INTO chat VALUES (?, ?, ?)', Date.now(), name, text); }
  private chat(b: Body, v: unknown): void {
    const text = String(v).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, 200); if (!text) return;
    if (text.startsWith('/')) { this.command(b, text.slice(1).split(/\s+/)); return; }
    if (b.talk < 1) { this.say(b, 'Not so fast', true); return; }
    b.talk--; this.speak(b.name, text);
  }
  /** /tp is for everybody, if the rules allow it; all others only in test mode, and only for whoever runs the server. */
  private command(b: Body, [what, a, n, ...more]: string[]): void {
    if (what === 'tp') { this.teleport(b, [a, n, ...more].filter(q => q)); return; }
    if (!this.rules.test || !b.admin) { this.say(b, this.rules.tp === 'off' ? 'There are no commands here' : 'The only command here is /tp'); return; }
    if (what === 'give' && itemOf(a)) this.give(b, [a, Math.max(1, Math.min(itemOf(a)!.max, Number(n) || 1))]);
    else if (what === 'time' && (a === 'day' || a === 'night')) { this.time = Math.ceil(this.time / DAY_SECONDS) * DAY_SECONDS + (a === 'day' ? 60 : DAY_SECONDS * DAY_PART + 20); this.host.tell({ t: 'clock', at: this.time }); }
    else if (what === 'xp') { b.me.xp = pointsTo(Math.max(0, Math.min(100, Math.floor(Number(a)) || 0))); this.meTo(b); }
    else if (what === 'heal') { b.me.hp = b.me.food = FULL; b.me.air = 15; this.meTo(b); } else if (what === 'hurt') this.hurt(b, Number(a) || 1, 'tested the pain');
    else if (what === 'animal' && a === 'none') { const p = this.host.place(b.id); for (const q of [...this.animals.all.values()]) if (p && Math.hypot(q.x - p[0], q.z - p[2]) < 60) this.animals.remove(q); }       // so that none walks into a test
    else if (what === 'horse') { const p = this.host.place(b.id); if (p) { const h = this.animals.add(HORSE, p[0] + Math.sin(p[3]) * 3, p[1] + .5, p[2] - Math.cos(p[3]) * 3); Object.assign(h.tack!, { tame: true, saddle: true, trust: 100 }, a ? { quick: Math.max(0, Math.min(MOST, Number(a) || 0)), leap: Math.max(0, Math.min(MOST, Number(n) || 0)) } : {}); } }
    else if (what === 'animal') { const p = this.host.place(b.id), k = ANIMALS.findIndex(q => q.name.toLowerCase() === a); if (p && k === WOLF && Number(n) > 1) this.animals.packAt(Math.floor(p[0] + Math.sin(p[3]) * 14), Math.floor(p[2] - Math.cos(p[3]) * 14), Math.min(6, Number(n))); else if (p && k >= 0) { const d = Math.max(3, Math.min(30, Number(n) || 3)); if (ANIMALS[k].lives === 'water') { if (!this.animals.inWater(k, p[0], p[2], d)) this.say(b, 'There is no water near here'); } else this.animals.add(k, p[0] + Math.sin(p[3]) * d, p[1] + 0.5, p[2] - Math.cos(p[3]) * d); } }
    else if (what === 'village' || what === 'city') { if (what === 'city' && !this.world.maker.buildings.pyramid.length) this.say(b, 'This world began before the pyramid design was there, so its cities have only ruins. A new world has pyramids.', true); const m = this.world.maker, v = m.sites.spawn(), s = what === 'city' ? m.sites.closest('city', v.x, v.z, 6000) ?? v : v, far = what === 'city' ? 19 : START_Z; let k = 0; for (const q of this.bodies.values()) { const x = s.x + [0, 1, -1, 2, -2][k++ % 5]; this.host.move(q.id, [x + 0.5, m.ground(x, s.z + far) + 1, s.z + far + 0.5, 0, 0, 0], ''); } }      // everybody
    else if (what === 'ship' || what === 'treasure' || what === 'castle' || what === 'ghost') {
      const m = this.world.maker, v = m.sites.spawn(), s = m.sites.closest(what, v.x, v.z, 6000); if (!m.buildings[what === 'ghost' ? 'house' : what].length) this.say(b, `This world began before the ${what} design was there. A new world has it.`, true);
      let k = 0; if (s) for (const q of this.bodies.values()) { const x = s.x + [0, 1, -1, 2, -2][k++ % 5], z = s.z + (what === 'ship' ? 17 : what === 'castle' ? 20 : what === 'ghost' ? 12 : 5); this.host.move(q.id, [x + 0.5, Math.max(SEA + 0.5, m.ground(x, z) + 1), z + 0.5, 0, 0, 0], ''); }
    }
    else if (what === 'nest') {
      const p = this.host.place(b.id), at = p && this.nearNest(Math.floor(p[0]), Math.floor(p[2])); if (!at) { this.say(b, 'No spider nest near here', true); return; }
      for (const q of this.bodies.values()) this.host.move(q.id, [at[0] + .5, at[1], at[2] + .5, at[3], 0, 0], '');
    }
    else if (what === 'tomb') {
      const m = this.world.maker, v = m.sites.spawn(), l = m.sites.near('tombs', v.x - 6000, v.z - 6000, v.x + 6000, v.z + 6000).sort((p, q) => Math.hypot(p.x - v.x, p.z - v.z) - Math.hypot(q.x - v.x, q.z - v.z)); let t: Tomb | undefined; for (const s of l) if ((t = m.tombs(s)[0])) break;
      if (!t) this.say(b, 'This world began before the tomb design was there. A new world has tombs.', true);
      let k = 0; if (t) for (const q of this.bodies.values()) { const [x, z] = tombPlace(t, t.door + (k++ & 1), 1 - t.court); this.host.move(q.id, [x + 0.5, t.y + 1, z + 0.5, t.way * Math.PI / 2, 0, 0], ''); }
    }
    else if (what === 'grow') {
      for (const a of this.animals.all.values()) if (a.young) a.young = 1;
      for (const [k, t] of this.things) if (t.k === 'crop') { const [x, y, z] = k.split(',').map(Number), c = this.world.get(x, y, z); if (isCrop(c) && this.bright(x, y, z)) this.commit(0, 0, [x, y, z, c, withProp(c, 'age', RIPE)], false); }
      for (const t of this.things.values()) if (t.k === 'reeds' || t.k === 'field' || t.k === 'hive') t.t = 0; else if (t.k === 'sapling') { t.t = 0; if (Number(a) > 0) t.as = Math.floor(Number(a)); } }
    else if (what === 'design') this.build(b, a, Number(n) || 0);
    else if (what === 'kit') { b.bag.s.fill(null); b.open = b.also = null; b.bag.crate = b.bag.second = null; KIT.forEach(([i, id, q]) => { b.bag.s[i] = [id, q]; }); this.say(b, 'Everything you need is in your bag'); }
    else if (what === 'again') this.again(b.id, a);
    else { this.say(b, 'Test commands: /give iron_ingot 10, /time night, /time day, /heal, /hurt 5, /xp 20 (20 levels), /animal cow, /animal bear 10 (10 steps away), /animal wolf 4 (a pack), /animal spider, /animal bat, /animal fish, /animal shark 20 (in the water), /horse (tame, with a saddle), /village, /city, /ship, /treasure, /tomb, /castle, /ghost, /nest (spiders), /grow, /design example-vault 3 (puts a saved design north of you, 3 deep in the ground), /kit (tools, weapons and armour instead of what you have)'); return; }
    this.bagTo(b);
  }

  // ---------- time ----------
  /** Once a second: what somebody has come to, for the first time. */
  private explore(b: Body): void {
    const p = this.host.place(b.id), m = this.world.maker; if (!p || b.me.dead) return; const c = climateAt(m, p[0], p[1], p[2]); if (c) this.deeds.once(b.id, 'been', c);
    for (const what of foundAt(m, p[0], p[1], p[2])) this.deeds.once(b.id, 'found', what);
  }
  private went = seconds();
  tick(dt: number): void {
    if (!this.bodies.size) return;
    const now = seconds(), idle = now - this.went; this.went = now; if (idle > 5) for (const t of this.ground.values()) t.until += idle;      // while nobody plays, nothing on the ground gets older
    const n = this.ticks++; this.time += dt;
    const places = [...this.bodies.keys()].map(id => this.host.place(id)).filter(p => p !== null);
    const prey = [...this.bodies.values()].flatMap((b): Prey[] => { const p = this.host.place(b.id); return p ? [{ id: b.id, x: p[0], y: p[1], z: p[2], ok: !b.me.dead && b.safe < now, sneaks: (p[5] & 2) > 0, wet: !this.boats.of(b.id) && [.4, -.5].some(u => isWater(this.world.get(Math.floor(p[0]), Math.floor(p[1] + u), Math.floor(p[2])))), holds: [b.bag.s[b.slot]?.[0] ?? '', b.bag.s[OFF]?.[0] ?? ''] }] : []; });
    if (n % 10 === 0) this.animals.folk = this.fight.folkAt(places);
    this.animals.time = this.time; this.horses.tick(dt); this.animals.tick(dt, prey, isNight(this.time)); for (const { by, kind } of this.animals.born.splice(0)) { this.deeds.add(by, 'bred', ANIMALS[kind].name.toLowerCase()); const b = this.bodies.get(by); if (b) this.earn(b, youngGives(Math.random)); } this.fight.tick(dt, n);
    if (n % 10 === 7) for (const p of prey) this.animals.stir(p);
    if (n % 100 === 50 && isNight(this.time) && prey.length) { const p = prey[Math.floor(Math.random() * prey.length)]; if (p.ok && Math.random() < WOLVES) this.animals.prowl(p); }
    for (const b of [...this.bodies.values()]) { b.talk = Math.min(5, b.talk + dt); if (now - b.busy < IDLE) this.deeds.add(b.id, 'time', '', dt); if (n % 10 === 4) this.explore(b); this.body(b, dt, now); }
    this.showLooks();
    if (n % 2 === 0) { this.pick(now); this.show(); this.night(dt * 2); }
    if (n % 2 === 0) this.run(WATER); if (n % 10 === 0) this.run(LAVA);
    if (n % 5 === 2) this.blaze(); if (n % 5 === 3) this.folk.look(this.fight.folkAt(places)); if (n % 2 === 1) this.folk.walk();
    this.sand(dt); this.drift(dt); this.carts.tick(dt, n); this.boats.tick(dt, n); if (n % 5 === 0) this.fall(this.falling.rot(this.time));
    if (n % 3 === 0) for (const a of this.animals.all.values()) if (!ANIMALS[a.kind].lives) this.traps.step(a.x, a.y, a.z, false);
    if (n % 5 === 0) for (const [k, t] of this.things) {
      if (t.k === 'furnace' && t.t && this.time >= t.t) {
        while (t.t && this.time >= t.t) { this.melt(t); t.t = this.works(t) ? t.t + SMELT_SECONDS : 0; }                             // more than one after a night was slept away
        this.changed.add(k); this.burn(k, t); for (const b of this.bodies.values()) if (b.open === k) this.bagTo(b);
      } else if (t.k === 'sapling' && this.time > t.t) this.grow(k, t);
      else if (t.k === 'plate' && this.time > t.t) this.traps.release(k);
      else if (t.k === 'keg' && this.time > t.t) this.bang(k, t.by);
      else if (t.k === 'camp') this.cook(k, t);
      else if (t.k === 'crumble' && this.time > t.t) this.traps.collapse(k);
      else if (t.k === 'mend' && this.time > t.t) this.traps.mend(k, t);
      else if (t.k === 'reeds' && this.time > t.t) this.taller(k, t);
      else if (t.k === 'crop' && this.time > t.t) this.ripen(k, t);
      else if (t.k === 'field' && this.time > t.t) this.soak(k, t);
      else if (t.k === 'hive' && this.time > t.t) { const [x, y, z] = k.split(',').map(Number), c = this.world.get(x, y, z); if (idOf(c) !== HIVE || prop(c, 'honey')) this.setThing(x, y, z, null); else if (!this.blooms(x, y, z)) t.t = this.time + 60; else if (!this.commit(0, 0, [x, y, z, c, withProp(c, 'honey', 1)])) this.setThing(x, y, z, null); }
      else if (t.k === 'bush' && this.time > t.t) { const [x, y, z] = k.split(',').map(Number); if (idOf(this.world.get(x, y, z)) === BARE) this.commit(0, 0, [x, y, z, BARE, BUSH]); this.setThing(x, y, z, null); }
    }
    if (n % 10 === 0 && places.length) { const p = places[(n / 10) % places.length]; this.animals.populate(p[0], p[2], this.time); this.settle(); }
    if (n % 600 === 0) this.host.tell({ t: 'clock', at: this.time });
    if (n % 10 === 0) { this.easeAll(); this.count(); }
  }

  // ---------- keeping it ----------
  private saves = 0;
  /** Asked every second: is there anything to write? */
  due(): boolean { this.saves++; return this.changed.size > 0 || this.flew || [...this.bodies.values()].some(b => b.dirty) || (this.bodies.size > 0 && this.saves % 15 === 0); }
  /** What the last write took off the lists. A save that fails (a full disk) puts it back with `unwrite`, or it would never be written. */
  private taken: { things: string[]; bodies: Body[]; flew: boolean; ground: string; fires: string; carts: string; boats: string } | null = null; private lies = ''; private burnt = ''; private rolled = ''; private sailed = '';
  unwrite(): void { const t = this.taken; if (!t) return; this.taken = null; for (const k of t.things) this.changed.add(k); for (const b of t.bodies) b.dirty = true; this.flew ||= t.flew; this.lies = t.ground; this.burnt = t.fires; this.rolled = t.carts; this.sailed = t.boats; this.animals.unwrite(); this.deeds.unwrite(); }
  /** Called inside the server's save, together with the blocks. */
  write(all = false): void {
    this.taken = { things: [...this.changed], bodies: [...this.bodies.values()].filter(b => b.dirty), flew: this.flew, ground: this.lies, fires: this.burnt, carts: this.rolled, boats: this.sailed };
    for (const k of this.changed) { const [x, y, z] = k.split(',').map(Number), t = this.things.get(k); if (t) this.store.run('INSERT OR REPLACE INTO things VALUES (?, ?, ?, ?)', x, y, z, JSON.stringify(t)); else this.store.run('DELETE FROM things WHERE x = ? AND y = ? AND z = ?', x, y, z); }
    this.changed.clear(); this.deeds.write();
    for (const b of this.bodies.values()) if (b.dirty) { b.dirty = false; this.store.run('UPDATE players SET life = ? WHERE id = ?', JSON.stringify({ me: b.me, bag: b.bag.s, bed: b.bed, anger: [...b.anger], known: [...b.known], sold: [...b.sold], soldOn: b.soldOn, last: Date.now(), visits: b.visits }), b.id); }
    // What lies on the ground, and spears on their way, go with the bags every time: a crash neither loses nor doubles them.
    const lies = JSON.stringify([...[...this.ground.values()].filter(t => !t.on).map(t => [t.x, t.y, t.z, t.s]), ...this.fight.spears()]); if (lies !== this.lies) { this.lies = lies; this.store.setMeta('ground', lies); }
    const carts = JSON.stringify(this.carts.list()); if (carts !== this.rolled) { this.rolled = carts; this.store.setMeta('carts', carts); }                  // with the bags and the ground, for the same reason
    const boats = JSON.stringify(this.boats.list()); if (boats !== this.sailed) { this.sailed = boats; this.store.setMeta('boats', boats); }
    const fires = JSON.stringify(this.fires.list()); if (fires !== this.burnt) { this.burnt = fires; this.store.setMeta('fires', fires); }                  // or a flame would stand there for ever
    if (all || this.flew || this.saves % 15 === 0) { this.flew = false; this.store.setMeta('falling', JSON.stringify(this.falling.list())); }                  // together with the blocks: a crash neither loses nor doubles sand
    this.animals.write(all || this.saves % 15 === 0);
    if (all || this.saves % 15 === 0) { this.store.setMeta('time', String(this.time)); this.store.setMeta('markets', JSON.stringify([...this.markets].filter(q => q[1].size).map(([h, p]) => [h, [...p]]))); this.store.setMeta('folk', JSON.stringify(this.fight.list())); this.store.setMeta('flow', JSON.stringify(this.flow.list())); }
  }
}
