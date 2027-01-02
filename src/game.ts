// Ties everything together: the frame loop, breaking and placing, the structure designer, saving.
import { inWorld, WorldMaker } from './gen/generate.ts';
import { tombPlace } from './gen/tombs.ts';
import { BIOMES, MAX_Y, MIN_Y, SEA, spot } from './gen/land.ts';
import { seedOf } from './gen/noise.ts';
import { START_Z, startX } from './gen/village.ts';
import { RULES, type Site, type SiteKind } from './gen/sites.ts';
import { Controls } from './input/controls.ts';
import { Touch } from './input/touch.ts';
import type { Net } from './net/net.ts';
import { MAX_EDIT, type Place } from './net/protocol.ts';
import { Chips } from './render/chips.ts';
import { glowOf, HandLights } from './render/handLight.ts';
import { forward, through } from './render/math.ts';
import { shirtOf, type Person } from './render/people.ts';
import { usual } from './sim/clothes.ts';
import { Renderer, WorldView, type WireBox } from './render/renderer.ts';
import { RIDER_EYE, SEAT } from './sim/horse.ts';
import { BOAT } from './sim/boat.ts';
import { DT, Player, TUNE, type Intent } from './sim/player.ts';
import { isPhone, keepSettings, loadSettings, type Settings } from './settings.ts';
import { Pace } from './pace.ts';
import * as store from './store.ts';
import { Pool, Stream } from './stream.ts';
import { Life, REACH as REACH_LIFE } from './survival.ts';
import { Labels } from './ui/labels.ts';
import { play, wakeSound } from './ui/sound.ts';
import { Ui, type Screen } from './ui/ui.ts';
import { blockId, defOf, FACINGS, hasBlock, idOf, isCrop, prop, RIPE, withProp } from './world/blocks.ts';
import { boxOf, copyDesign, designToFile, fileToDesign, loadWorldFile, pasteEdits, pushSide, rotateDesign, sideAt, worldToFile, type Corner, type Design, type DesignFile, type Side } from './world/design.ts';
import { breakEdits, facingOf, placeEdits, placeSees, useEdits } from './world/placement.ts';
import { raycast, type Hit } from './world/raycast.ts';
import { boxesOf, LIQUID_HIGH } from './world/shapes.ts';
import { GROUND, History, lightFlatWorld, makeFlatWorld, World, type Edit } from './world/world.ts';

const HOTBAR = ['oak_planks', 'oak_log', 'plaster', 'cobblestone', 'glass_pane', 'oak_door', 'roof_tiles_stairs', 'roof_tiles_slab', 'torch'];
const REACH = 6, REACH_FLYING = 12, REACH_DESIGN = 60;
const FOV = 72 * Math.PI / 180;
/** The telescope: so many times closer, and how many columns of 16 blocks it shows, on a PC and on a phone. */
const CLOSER = 6, SCOPE = 32, SCOPE_PHONE = 24;
const VISIT: SiteKind[] = ['tombs', 'village', 'mine', 'crater', 'geode', 'fossil', 'city', 'ship', 'treasure', 'castle', 'ghost'];           // what G shows
interface Held { design: Design; view: WorldView; clear: boolean; up: number }

/** How high the eyes of somebody in a minecart are above the rail. */
const SEATED = 1.35;
export class Game {
  /** '' = the building ground, otherwise the name of a generated world. */
  readonly name: string;
  readonly world: World; readonly player: Player; readonly history: History;
  readonly maker: WorldMaker | null; stream: Stream | null = null;
  readonly settings: Settings = loadSettings();
  /** The live connection, when playing online. */
  readonly net: Net | null; private readonly labels = new Labels(); readonly touch: Touch; private pointer = isPhone() ? 'touch' : 'mouse';
  private readonly spot = spot(); private visits = 0; private biome = ''; private biomeAt = 0;
  readonly renderer: Renderer; readonly view: WorldView; readonly controls: Controls; readonly ui: Ui;
  /** Seconds until a fire near you crackles again. */ private crackle = 0;
  readonly chips: Chips; readonly hands: HandLights;
  hotbar = HOTBAR.map(blockId); slot = 0;
  corners: Corner[] = [];
  held: Held | null = null;
  private hit: Hit | null = null;
  /** Survival: your bag, health and everything alive. null: free building. */
  life: Life | null = null;
  private last = 0; private rest = 0; private repeat = 0; /** Pictures a second, really counted, and since when. */ private fps = 60; private drawn = 0; private since = 0; private fov = FOV; private eye = TUNE.eye;
  private unsaved = false; private saving = false; private canSave = true; private saveTimer = 0;
  private readonly fail: (e: unknown) => void;

  constructor(canvas: HTMLCanvasElement, fail: (e: unknown) => void, name = '', net: Net | null = null, trial: { name: string; free: boolean } | null = null) {
    this.trial = trial;
    this.fail = fail; this.name = name; this.net = net;
    this.world = name ? new World(32000, MIN_Y, MAX_Y, true) : makeFlatWorld(new World());
    this.player = new Player(this.world); this.history = new History(this.world);
    this.maker = name ? new WorldMaker(seedOf(name)) : null;
    if (net) {
      this.world.keeps = false; this.canSave = false;                       // the server remembers everything
      this.history.sent = e => { for (let i = 0; i < e.length; i += MAX_EDIT) net.send(e.slice(i, i + MAX_EDIT)); };
      net.on = { blocks: e => { this.bells(e); if (this.life) this.life.others(e); else this.puffs(e); this.stream?.apply(e); }, note: (t, bad) => this.ui.note(t, bad), life: m => this.life?.hear(m), state: on => this.ui.setOnline(on),
        go: (p, why) => { this.player.teleport(p[0], p[1] + 0.001, p[2]); this.life?.landed(); if (why) this.ui.note(why, true); } };
    }
    addEventListener('pointerdown', e => { this.pointer = e.pointerType; wakeSound(); }, true); addEventListener('keydown', () => wakeSound(), true);
    canvas.addEventListener('webglcontextlost', () => {
      this.remember();
      // Phones take the graphics away when another app needs them: just load again, but not over and over.
      let last = 0; try { last = +(sessionStorage.getItem('lorcraft-lost') ?? 0); sessionStorage.setItem('lorcraft-lost', String(Date.now())); } catch { last = Date.now(); }
      if (net && Date.now() - last > 60000) { location.reload(); return; }
      void this.save().finally(() => fail(new Error('the graphics card stopped answering. Your blocks are saved; reload the page.'))); });
    this.renderer = new Renderer(canvas); this.view = new WorldView(this.renderer, this.world); this.hands = this.renderer.hands = new HandLights(); this.chips = this.renderer.chips = new Chips(this.world, (x, y, z) => this.lightAt(x, y, z));
    this.controls = new Controls(canvas, {
      key: (c, l) => this.key(c, l),
      menuKey: (c, e) => this.menuKey(c, e),
      flyToggle: () => { if (!this.life) this.player.flying = !this.player.flying; },
      wheel: n => { if (this.held) this.held.up -= n; else this.select((this.slot + n + 9) % 9); },
      pick: () => { if (this.life) this.life.pick(); else if (this.hit) this.take(idOf(this.hit.cell)); },
      lockChange: on => { this.touch.show(on && this.controls.touching); if (on) this.ui.show('none'); else if (this.ui.screen === 'none') this.ui.show('start'); },
    });
    this.ui = new Ui({
      play: () => void this.play(),
      choose: id => { this.take(id); void this.play(); },
      slot: i => this.select(i),
      list: store.listDesigns,
      save: async (name, site) => {
        const [a, b] = this.corners, d = copyDesign(this.world, a, b, name, site);
        await store.saveDesign(designToFile(d));
        return `Saved "${name}" (${d.w} × ${d.l}, ${d.h} high)`;
      },
      name, me: net?.world.name ?? '', survival: !!net?.world.life, settings: this.settings, phone: () => this.phone,
      change: () => { this.apply(); keepSettings(this.settings); },
      clothes: net && !trial ? { name: net.world.name, now: () => net.clothes.get(net.world.name) ?? usual(net.world.name), choose: c => { net.clothes.set(net.world.name, c); net.say({ t: 'dress', c }); } } : null,
      rules: net?.world.life ? { visits: on => { const l = this.life!; if (on !== undefined) { l.visits = on; net.say({ t: 'visits', on }); } return l.visits; }, mine: net.world.admin, now: () => this.life!.rules, choose: (what, to) => net.say({ t: 'rule', what, to }) } : null,
      runs: !!net && !trial && net.world.admin,
      tryOut: net && !trial ? null : name => { window.open(`?try=${name}`, `lorcraft-try-${name}`); },
      trial: trial && { ...trial, say: text => net!.say({ t: 'say', text }), mode: free => { this.remember(); location.search = `?try=${trial.name}${free ? '&free=1' : ''}`; },
        out: () => { window.close(); setTimeout(() => { location.search = ''; }, 300); } },      // a window that wasn't opened by the button can't be closed
      logout: async () => { this.remember(); await store.account('logout'); location.reload(); },
      go: async to => { this.remember(); await this.save(); location.search = to ? `?world=${to}` : ''; },
      load: async (name, clear) => { this.hold({ ...fileToDesign(await store.loadDesign(name)), name }, clear); await this.play(); },
    });
    this.touch = new Touch(canvas, {
      look: (dx, dy) => { const k = 0.0052 * this.settings.touch * this.calm; this.controls.turn(dx * k, dy * k); },
      tap: (x, y, long, again) => { if (this.life) this.life.tap(this.ray(x, y), long); else this.tap(x, y, long, again); },
      press: w => this.press(w),
    });
    addEventListener('popstate', () => {                                      // the phone's back button: opens the menu, or closes the window that is open. Only from the menu it leaves the game
      const s = this.ui.screen; if (this.controls.touching) this.controls.unlock(); else if (!this.phone || s === 'none' || s === 'start') return; else if (s === 'settings') this.ui.show('start'); else if (s === 'dead') history.pushState('playing', ''); else this.back();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.touch.free(); this.remember(); void this.save(); } });      // another app, or the phone was put away: often the page never comes back
    document.addEventListener('focusout', () => { if (this.phone) scrollTo(0, 0); });                    // the keyboard of an iPhone pushes the page up and leaves it there
    if (net?.world.life) this.life = new Life(this, net.world.life);
    this.scope.id = 'scope'; this.scope.hidden = true; canvas.after(this.scope); this.apply();
    canvas.addEventListener('click', () => { if (!this.controls.locked) void this.play(); });
    addEventListener('beforeunload', e => { this.remember(); if (this.unsaved && this.canSave) { void this.save(); e.preventDefault(); } });
  }

  private apply(): void {
    const s = this.settings;
    this.renderer.shadows = s.shadows; this.renderer.sharp = s.sharp; this.controls.mouse = s.mouse; if (this.name) this.renderer.fogEnd = s.far * 16 - 8;
    if (this.stream) this.stream.far = s.far;
  }
  /** Saved houses, so that villages are built from them. Online everybody has the same ones: the server's. */
  private async houses(): Promise<DesignFile[]> {
    if (this.net) return this.net.world.houses;
    try { return await Promise.all((await store.listDesigns()).filter(d => inWorld(d.name, d.site)).map(d => store.loadDesign(d.name))); } catch { return []; }
  }

  async start(): Promise<void> {
    const p = this.player, m = this.maker, houses = m ? await this.houses() : [];
    m?.setHouses(houses.map(fileToDesign));
    if (m) { const s = m.sites.spawn(); const x = startX(s, this.net?.world.you ?? 0); p.teleport(x + 0.5, m.ground(x, s.z + START_Z) + 1, s.z + START_Z + 0.5); } else p.teleport(0.5, GROUND, 12.5);
    p.flying = false;
    if (!this.net) try { const f = await store.loadWorld(this.name); if (f) loadWorldFile(this.world, f); }
    catch (e) { this.canSave = false; this.ui.note(`Your saved blocks could not be loaded, so nothing will be saved over it. ${(e as Error).message}`, true); }
    this.recall();
    const at = this.net?.world.at;
    if (at) { p.teleport(at[0], at[1] + 0.001, at[2]); [this.controls.yaw, this.controls.pitch] = [at[3], at[4]]; p.flying = !this.life && (at[5] & 1) > 0; } else if (this.life && m) { const [x, y, z] = m.start(this.net!.world.you); p.teleport(x + 0.5, y, z + 0.5); p.flying = false; this.controls.yaw = Math.random() * 2 * Math.PI; this.controls.pitch = 0; this.life.welcome(); }
    this.select(this.slot);
    if (m) {
      const cores = navigator.hardwareConcurrency || 4;                    // leave some for the game itself and for everything else
      this.stream = new Stream(this.world, this.view, new Pool(Math.max(1, Math.min(isPhone() ? 2 : 4, cores >> 1)), m.seed, houses, this.fail), this.settings.far);
      if (this.net) this.stream.changes = (a, b) => this.net!.column(a, b);
      for (const t = performance.now(); !this.stream.around(p.x, p.z, 3) || (this.view.sections.size < 20 && performance.now() - t < 15000);) {
        this.stream.update(p.x, p.y, p.z, 10); await new Promise(r => setTimeout(r, 4));
      }
    } else { lightFlatWorld(this.world); while (this.view.update(1000)) { /* build every section before the first picture */ } }
    this.last = performance.now();
    const pace = new Pace(), loop = (t: number): void => { try { if (pace.due(t, this.settings.fps)) this.frame(t); } catch (e) { this.fail(e); return; } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  /** Trying out a saved design in a world of its own. */ private readonly trial: { name: string; free: boolean } | null;
  private get memory(): string { return this.trial ? 'lorcraft-try' : this.net ? 'lorcraft-online' : this.name ? `lorcraft-world-${this.name}` : 'lorcraft'; }
  /** Where you stood and what you held, kept in this browser. */
  private remember(): void {
    const p = this.player;
    try { localStorage.setItem(this.memory, JSON.stringify({ at: [p.x, p.y, p.z], look: [this.controls.yaw, this.controls.pitch], flying: p.flying, hotbar: this.hotbar.map(i => defOf(i).name), slot: this.slot })); } catch { /* private window */ }
  }
  private recall(): void {
    try {
      const m = JSON.parse(localStorage.getItem(this.memory) ?? 'null') as { at: number[]; look: number[]; flying: boolean; hotbar: string[]; slot: number } | null;
      if (!m) return;
      if (m.at.every(Number.isFinite) && Math.abs(m.at[0]) < this.world.half && Math.abs(m.at[2]) < this.world.half && m.at[1] > this.world.minY) this.player.teleport(m.at[0], m.at[1] + 0.001, m.at[2]);
      [this.controls.yaw, this.controls.pitch] = m.look; this.player.flying = m.flying;
      this.hotbar = this.hotbar.map((d, i) => hasBlock(m.hotbar[i]) ? blockId(m.hotbar[i]) : d); this.slot = m.slot % 9 || 0;
    } catch { /* nothing usable */ }
  }

  /** Are fingers used here, instead of a mouse? */
  get phone(): boolean { return this.pointer === 'touch'; }
  private async play(): Promise<void> {
    if (this.phone) {
      if (!this.controls.touching && !document.fullscreenElement && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
      if (history.state !== 'playing') history.pushState('playing', '');
      this.controls.lockTouch(); return;
    }
    if (await this.controls.lock()) return;
    this.ui.show('start');                                                // refused, usually right after Esc: click Play again
  }
  /** From a window back to the game. */
  back(): void { void this.play(); }
  /** Opens a window over the game. */
  openScreen(s: Screen): void { this.ui.show(s); this.controls.unlock(); }
  select(i: number): void { this.slot = i; if (this.life) this.life.select(); else this.ui.hotbar(this.hotbar, i); }
  take(id: number): void { const at = this.hotbar.indexOf(id); if (at >= 0) this.select(at); else { this.hotbar[this.slot] = id; this.select(this.slot); } }

  private key(code: string, letter: string): void {
    if (/^Digit[1-9]$/.test(code)) this.select(+code[5] - 1);
    else if (this.life) this.life.key(code);
    else if (code === 'KeyF') this.player.flying = !this.player.flying;
    else if (code === 'KeyE') this.open('blocks');
    else if (code === 'KeyB') this.open('designs');
    else if (code === 'KeyC') this.mark();
    else if (code === 'KeyX') { this.corners = []; this.ui.setBox(null); }
    else if ((code === 'KeyR' || code === 'KeyT') && !this.held && this.corners.length === 2) this.push(code === 'KeyR' ? 1 : -1);
    else if (code === 'KeyR' && this.held) this.hold(rotateDesign(this.held.design, 1), this.held.clear, this.held.up);
    else if (code === 'KeyG' && this.maker && !this.net) this.visit();
    else if (letter === 'z') this.report('Undone', this.history.undo());
    else if (letter === 'y') this.report('Done again', this.history.redo());
  }
  private menuKey(code: string, e: KeyboardEvent): void {
    const typing = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox';
    if (this.life?.menuKey(code, e)) return;
    if (this.ui.screen === 'blocks' || this.ui.screen === 'designs') {
      if (code === 'Escape' || (!typing && (code === 'KeyE' || code === 'KeyB'))) { e.preventDefault(); void this.play(); }
    } else if (this.ui.screen === 'start' && code === 'Enter' && !(e.target instanceof HTMLButtonElement)) void this.play();
  }
  /** For testing: fly to the next structure. Gone before the real world starts, because it would be cheating. */
  visit(kind: SiteKind = VISIT[this.visits++ % VISIT.length]): void {
    const p = this.player, s = this.maker!.sites, k = Math.max(0, Math.floor((this.visits - 1) / VISIT.length)), far = RULES[kind].grid * 4;
    const all = s.near(kind, p.x - far, p.z - far, p.x + far, p.z + far).sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - (b.x - p.x) ** 2 - (b.z - p.z) ** 2);
    const t = all[Math.min(k, all.length - 1)];
    if (!t) { this.ui.note(`No ${RULES[kind].label.toLowerCase()} near here`); return; }
    const top = this.maker!.ground(t.x, t.z);
    if (kind === 'mine') { p.teleport(t.x + 2.5, t.y + 0.01, t.z + 2.5); p.flying = false; }
    else if (kind === 'geode' || kind === 'fossil') { p.teleport(t.x + 0.5, t.y + 0.5, t.z + 0.5); p.flying = true; if (kind === 'fossil') this.dig = t; }
    else if (kind === 'tombs' && this.maker!.tombs(t).length) {              // to one of its doors
      const l = this.maker!.tombs(t), q = l[k % l.length], [x, z] = tombPlace(q, q.door, -q.court - 9); p.teleport(x + 0.5, Math.max(q.y, this.maker!.ground(x, z)) + 4, z + 0.5); p.flying = true; this.controls.yaw = q.way * Math.PI / 2; this.controls.pitch = -0.2;
    } else {
      const z = t.z + t.r + 14; p.teleport(t.x + 0.5, Math.max(top, this.maker!.ground(t.x, z)) + 24, z); p.flying = true;
      this.controls.yaw = 0; this.controls.pitch = -0.62;
    }
    this.ui.note(`${RULES[kind].label} · G: next one`);
  }
  /** A fossil lies in solid rock: dig it free, so there is something to see. Z puts the rock back. */
  private dig: Site | null = null;
  private digFree(): void {
    const s = this.dig, w = this.world; if (!s || !this.stream!.around(s.x, s.z, 1)) return;
    this.dig = null;
    const n = 9 + s.r * 2, edits: Edit[] = [], bone = blockId('fossil');
    for (let x = s.x - n; x <= s.x + n; x++) for (let z = s.z - n; z <= s.z + n; z++) for (let y = s.y - s.r - 1; y <= s.y + 4; y++) {
      const from = w.get(x, y, z), wide = Math.hypot(x - s.x, z - s.z) < n;
      if (wide && idOf(from) !== bone && defOf(from).kind !== 'liquid') edits.push({ x, y, z, from, to: y === s.y - s.r - 1 && (x + z * 3) % 7 === 0 && x % 2 === 0 ? blockId('torch') : 0 });
    }
    if (this.history.do(edits)) this.changed();
    this.player.teleport(s.x + 0.5, s.y + 2.2, s.z + 0.5 + s.r + 4); this.controls.yaw = 0; this.controls.pitch = -0.35;
    this.ui.note('Dug free so you can see it. Z puts the rock back.');
  }
  private open(s: 'blocks' | 'designs'): void { this.ui.show(s); this.controls.unlock(); }
  private report(what: string, n: number): void { if (n < 0) this.ui.note('That was too far from here'); else if (n) { this.changed(); this.ui.note(`${what}: ${n} ${n === 1 ? 'block' : 'blocks'}`); } else this.ui.note('Nothing more'); }

  // ---------- the designer ----------
  mark(): void {
    if (!this.hit) { this.ui.note('Look at a block to mark it as a corner. Any two blocks will do: you can move the sides of the box afterwards.'); return; }
    if (this.corners.length === 2) this.corners = [];
    this.pushed = null;
    this.corners.push([this.hit.x, this.hit.y, this.hit.z]);
    const b = this.corners.length === 2 ? boxOf(this.corners[0], this.corners[1]) : null;
    this.ui.setBox(b && [b.w, b.h, b.l]);
  }
  /** The side that was moved last, and from where. It stays the chosen one until you turn or walk: a side that comes
   *  towards you ends up behind your back, and the next press must not move the opposite one. */
  private pushed: { side: Side; from: number[] } | null = null;
  private stance(): number[] { return [...this.eyeAt, this.controls.yaw * 8, this.controls.pitch * 8]; }
  /** The side of the marked box that would move now. */
  side(): Side | null {
    if (this.corners.length !== 2 || this.held) return null;
    const now = this.stance(); if (this.pushed && this.pushed.from.some((v, i) => Math.abs(v - now[i]) > .5)) this.pushed = null;
    return this.pushed?.side ?? sideAt(this.corners[0], this.corners[1], this.eyeAt, forward(this.controls.yaw, this.controls.pitch));
  }
  /** Moves the side of the marked box you look at one block out (1) or in (-1). */
  push(by: number): void {
    const side = this.side();
    if (!side) { this.ui.note('Look at the side of the box that should move'); return; }
    const c = pushSide(this.corners[0], this.corners[1], side, by);
    if (!c || !c.every(q => this.world.inside(...q))) { this.ui.note(c ? 'The world ends there' : 'The box is only one block thick here'); return; }
    this.corners = c; this.pushed = { side, from: this.pushed?.from ?? this.stance() };
    const b = boxOf(...c); this.ui.setBox([b.w, b.h, b.l]);
  }
  hold(design: Design, clear: boolean, up = 0): void {
    this.held?.view.dispose();
    const w = new World(128, 0, 256);
    for (const e of pasteEdits(w, design, [0, 0, 0], false)) w.set(e.x, e.y, e.z, e.to);
    this.held = { design, clear, up, view: new WorldView(this.renderer, w) };
    while (this.held.view.update(1000)) { /* all of it */ }
  }
  drop(): void { this.held?.view.dispose(); this.held = null; }
  /** Where the held design would stand: its near edge at the block you look at, so it is in front of you. */
  heldAt(): Corner | null {
    const h = this.hit, d = this.held?.design;
    if (!h || !d) return null;
    const f = facingOf(this.controls.yaw), x = h.x + h.nx, z = h.z + h.nz;
    return [f === 1 ? x : f === 3 ? x - d.w + 1 : x - (d.w >> 1), h.y + h.ny + this.held!.up, f === 2 ? z : f === 0 ? z - d.l + 1 : z - (d.l >> 1)];
  }
  private heldFits(at: Corner): boolean { const d = this.held!.design; return this.world.inside(...at) && this.world.inside(at[0] + d.w - 1, at[1] + d.h - 1, at[2] + d.l - 1); }
  placeHeld(): void {
    const at = this.heldAt();
    if (!at || !this.held) return;
    if (!this.heldFits(at)) { this.ui.note('The design does not fit inside the world there', true); return; }
    const d = this.held.design;
    this.history.do(pasteEdits(this.world, d, at, this.held.clear)); this.changed();
    this.pushed = null; this.corners = [at, [at[0] + d.w - 1, at[1] + d.h - 1, at[2] + d.l - 1]];        // marked and named, ready to change and save again
    this.ui.setBox([d.w, d.h, d.l]); this.ui.setDesign(d.name, d.site);
    this.drop();
  }

  // ---------- fingers ----------
  private press(w: Parameters<ConstructorParameters<typeof Touch>[1]['press']>[0]): void {
    if (this.life) { if (w === 'menu') this.controls.unlock(); else this.life.press(w); return; }
    const h = this.held;
    if (w === 'menu') this.controls.unlock(); else if (w === 'blocks' || w === 'designs') this.open(w);
    else if (w === 'undo') this.report('Undone', this.history.undo());
    else if (w === 'mark') { if (this.corners.length === 2) { this.corners = []; this.ui.setBox(null); } else this.mark(); }
    else if (w === 'bigger' || w === 'smaller') this.push(w === 'bigger' ? 1 : -1);
    else if (w === 'fly') this.player.flying = !this.player.flying;
    else if (w === 'mode') { this.settings.tapPlaces = !this.settings.tapPlaces; keepSettings(this.settings); }
    else if (!h) return;
    else if (w === 'place') { if (this.hit) this.placeHeld(); else this.ui.note('Look at the ground where it should stand'); }
    else if (w === 'turn') this.hold(rotateDesign(h.design, 1), h.clear, h.up); else if (w === 'higher') h.up++; else if (w === 'lower') h.up--; else this.drop();
  }
  private tap(nx: number, ny: number, long: boolean, again: boolean): void {
    if (this.held) return;                                                  // the buttons place it
    const h = this.hitAt(nx, ny); if (!h) return;
    const opens = !this.player.sneaking && useEdits(this.world, h).length > 0;
    if (opens) { if (!long) this.placeAt(true, h); else if (!again) this.breakAt(h); }
    else if (long !== this.settings.tapPlaces) this.placeAt(false, h); else this.breakAt(h);
  }
  /** The direction through a spot of the picture. */
  ray(nx: number, ny: number): readonly number[] { return nx || ny ? through(this.controls.yaw, this.controls.pitch, this.tall, innerWidth / innerHeight, nx, ny) : forward(this.controls.yaw, this.controls.pitch); }
  private hitAt(nx: number, ny: number): Hit | null { return this.cast(this.ray(nx, ny)); }

  // ---------- breaking and placing ----------
  private act(dt: number): void {
    const c = this.controls;
    this.repeat -= dt;
    const once = (b: 'left' | 'right'): boolean => { const n = c.pressed[b]; c.pressed[b] = 0; if (n > 0) { this.repeat = 0.28; return true; } if (c.held[b] && this.repeat <= 0) { this.repeat = 0.16; return true; } return false; };
    if (this.held) {
      if (c.pressed.right) this.drop(); else if (c.pressed.left) this.placeHeld();
      c.pressed.left = c.pressed.right = 0; this.repeat = 0.4;
      return;
    }
    const first = c.pressed.right > 0;
    if (once('left')) this.breakAt(); else if (once('right')) this.placeAt(first);
  }
  breakAt(h = this.hit): void { if (!h) return; const e = breakEdits(this.world, h); this.shatter(e); if (this.history.do(e)) this.changed(); }
  /** Pieces of what is about to go: call it while the blocks are still there. */
  /** Where you are, as the server is told. */
  get stand(): Place { const p = this.player; return [p.x, p.y, p.z, this.controls.yaw, this.controls.pitch, (p.flying ? 1 : 0) | (p.sneaking ? 2 : 0)]; }
  shatter(e: readonly Edit[]): void { for (const q of e.slice(0, 5)) if (idOf(q.from) !== idOf(q.to) && defOf(q.from).breakable) this.chips.burst(q.x, q.y, q.z, q.from, this.eyeAt); }
  placeAt(use = true, h = this.hit): void {
    if (!h) return;
    const p = this.player, used = p.sneaking || defOf(h.cell).kind === 'plant' ? [] : useEdits(this.world, h);
    if (used.length) { if (use && this.history.do(used)) { this.changed(); if (defOf(h.cell).kind === 'bell') play('bell', this.settings.volume); } return; }
    if (!p.sneaking && defOf(h.cell).kind === 'camp') { if (use && this.history.do([{ x: h.x, y: h.y, z: h.z, from: h.cell, to: withProp(h.cell, 'lit', prop(h.cell, 'lit') ^ 1) }])) this.changed(); return; }
    const e = placeEdits(this.world, h, this.hotbar[this.slot], this.controls.yaw, { x: p.x, y: p.y, z: p.z, half: TUNE.half, tall: TUNE.tall }, p.sneaking);
    if (this.history.do(e.map(q => isCrop(q.to) ? { ...q, to: withProp(q.to, 'age', RIPE) } : q))) this.changed();              // building freely: crops are ripe at once
  }
  /** Somebody else rang a bell: it is heard from far away. */
  private bells(e: readonly number[]): void {
    const p = this.player;
    for (let i = 0; i < e.length; i += 4) if (defOf(e[i + 3]).kind === 'bell' && this.world.ready(e[i], e[i + 2])) {
      const was = this.world.get(e[i], e[i + 1], e[i + 2]); if (idOf(was) === idOf(e[i + 3]) && was !== e[i + 3]) play('bell', this.settings.volume, Math.hypot(e[i] - p.x, e[i + 1] - p.y, e[i + 2] - p.z));
    }
  }
  /** Building freely with others: what they break bursts too. */
  private puffs(e: readonly number[]): void { if (e.length <= 12) for (let i = 0; i < e.length; i += 4) if (!e[i + 3] && this.world.ready(e[i], e[i + 2])) this.chips.burst(e[i], e[i + 1], e[i + 2], this.world.get(e[i], e[i + 1], e[i + 2]), this.eyeAt); }
  private changed(): void {
    if (this.net) return;
    this.unsaved = true;
    if (!this.saveTimer) this.saveTimer = window.setTimeout(() => { this.saveTimer = 0; void this.save(); }, 3000);
  }
  async save(): Promise<void> {
    if (!this.canSave || !this.unsaved || this.saving) return;
    this.saving = true; this.unsaved = false;
    try { await store.saveWorld(worldToFile(this.world), this.name); }
    catch (e) { this.unsaved = true; this.ui.note(`Not saved. ${(e as Error).message}`, true); if (!this.saveTimer) this.saveTimer = window.setTimeout(() => { this.saveTimer = 0; void this.save(); }, 15000); }
    this.saving = false;
    if (this.unsaved) this.changed();
  }

  /** Everybody else, where they are right now; and tells the server where we are. */
  private people(t: number, dt: number): Person[] {
    const n = this.net, p = this.player, out: Person[] = []; if (!n) return out;
    n.place(this.stand);
    for (const o of n.others.values()) {
      if (!o.to || o.to[5] & 4) continue;                                    // dead: not there until they come back
      const [x0, y0, z0, yaw, pitch, flags] = o.from ? n.where(o, t) : o.to, seat = this.life?.seat(o.id) ?? null, up = !seat && !!this.life?.horseOf(o.id), [x, y, z] = seat ?? [x0, up ? y0 + SEAT : y0, z0], d = Math.hypot(x - o.x, z - o.z);
      o.x = x; o.z = z; if (d < 3) o.walked += d;
      const speed = dt > 0 && d < 3 ? d / dt : 0; o.swing += (Math.min(1, speed / 4) * (flags & 1 ? .15 : 1) - o.swing) * Math.min(1, dt * 10); o.pace += (speed - o.pace) * Math.min(1, dt * 4);
      if (Math.hypot(x - p.x, y - p.y, z - p.z) > .7) out.push({ x, y, z, yaw, pitch, sitting: !!seat, cart: !!seat, horse: up, stride: seat || up ? 0 : Math.sin(o.walked * 2.3) * o.swing, sneaking: (flags & 2) > 0, light: this.lightAt(x, y + 1, z), name: o.name, clothes: n.clothes.get(o.name), lying: (flags & 8) > 0, run: Math.max(0, Math.min(1, (o.pace - 4.7) * 2)), hurt: this.life?.struck(o.id), ...this.life?.pose(o.id, dt) });
    }
    return out;
  }
  /** How bright something at a place looks. */
  lightAt(x: number, y: number, z: number): number { const l = this.world.light(Math.floor(x), Math.floor(y), Math.floor(z)), q = Math.max((l >> 4) * this.renderer.dim, l & 15, this.hands.at(x, y, z)) / 15; return Math.max(this.renderer.under ? .4 * this.renderer.dim : 0, .1 + .95 * q * q); }
  /** Whoever holds something that glows lights up what is around them: you, then the nearest others. */
  private shine(x: number, y: number, z: number, people: readonly Person[]): void {
    const own = this.life ? this.life.shines : glowOf(defOf(this.hotbar[this.slot]).name), who = own ? [{ who: ' ', x, y: y - .25, z, level: own }] : [];
    const near = people.map(p => ({ who: p.name, x: p.x, y: p.y + 1.3, z: p.z, level: p.lying ? 0 : Math.max(glowOf(p.held), glowOf(p.off)) })).filter(p => p.level && Math.hypot(p.x - x, p.z - z) < 64).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    this.hands.put(this.world, who.concat(near), this.view.version);
  }
  /** The biome, looked up twice a second. */
  private where(x: number, z: number, t: number): string {
    if (this.maker && t - this.biomeAt > 500) { this.biomeAt = t; const a = Math.floor(x), b = Math.floor(z), l = this.maker.land; this.biome = `${BIOMES[l.biome(l.at(a, b, this.spot), a, b, 0)]}   `; }
    return this.biome;
  }
  // ---------- one picture ----------
  readonly eyeAt = [0, 0, 0]; /** Where the feet are drawn (on a horse: its feet). */ feet = [0, 0, 0];
  /** The field of view from top to bottom, wider when a phone is held upright. */
  private tall = FOV;
  /** Looking through the telescope the picture turns slower, as much as everything is closer. */
  private get calm(): number { return Math.min(1, this.fov / FOV); }
  private readonly scope = document.createElement('div');
  cast([dx, dy, dz]: readonly number[], liquids: boolean | ((cell: number) => boolean) = !this.life && (defOf(this.hotbar[this.slot]).kind === 'liquid' || (placeSees(this.hotbar[this.slot]) ?? false)), far = 0): Hit | null {
    const reach = far ? far : this.life ? REACH_LIFE : this.held ? REACH_DESIGN : this.player.flying ? REACH_FLYING : REACH;
    return raycast(this.world, this.eyeAt[0], this.eyeAt[1], this.eyeAt[2], dx, dy, dz, reach, liquids);
  }
  frame(t: number): void {
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000)), p = this.player, playing = this.controls.locked;
    this.last = t; this.drawn++; if (!this.since) { this.since = t; this.drawn = 0; } if (t - this.since >= 500) { this.fps = this.drawn * 1000 / (t - this.since); this.drawn = 0; this.since = t; }
    this.rest += dt;
    const T = this.touch; let i: Intent = playing && this.controls.touching ? { forward: T.y, side: T.x, jump: T.up, down: T.down, sprint: T.y > .8, yaw: this.controls.yaw, hop: this.settings.hop }
      : playing ? this.controls.intent() : { forward: 0, side: 0, jump: false, down: false, sprint: false, yaw: this.controls.yaw };
    if (this.life) i = this.life.intent(i);
    if (!this.world.ready(p.x, p.z)) this.rest = Math.min(this.rest, DT * 0.99);     // the land under you is still being made: wait
    const j = this.life ? this.life.ride(i, dt) : i; if (j) i = j; else this.rest = 0; if (this.life?.carry(i, dt)) this.rest = 0;
    while (this.rest >= DT) { p.step(i); this.life?.stepped(); this.rest -= DT; }
    const f = this.rest / DT, soft = 1 - Math.exp(-14 * dt);
    this.eye += ((this.life?.riding ? SEATED : this.life?.mounted ? RIDER_EYE : this.life?.sailing ? BOAT.eye : p.eyeHeight) - this.eye) * soft;
    const looking = this.life?.looking ?? false; this.fov += (FOV * (looking ? 1 / CLOSER : i.sprint && i.forward > 0 ? 1.08 : 1) - this.fov) * soft; this.controls.calm = this.calm; if (this.scope.hidden === looking) { this.scope.hidden = !looking; document.body.classList.toggle('looking', looking); }
    const x = p.px + (p.x - p.px) * f, y = p.py + (p.y - p.py) * f - p.lift + this.eye, z = p.pz + (p.z - p.pz) * f;
    this.feet = [x, y - this.eye, z]; this.eyeAt[0] = x; this.eyeAt[1] = y; this.eyeAt[2] = z; this.tall = innerWidth >= innerHeight ? this.fov : Math.min(1.75, 2 * Math.atan(Math.tan(this.fov / 2) * Math.min(1.7, innerHeight / innerWidth)));
    this.hit = this.cast(forward(this.controls.yaw, this.controls.pitch));
    const L = this.life?.frame(t, dt, playing); this.chips.smolder(this.eyeAt, dt); this.chips.step(dt); this.crackle -= dt; if (this.chips.fire < 14 && this.crackle <= 0) { this.crackle = .25 + Math.random() * .6; play('crackle', this.settings.volume * .8, this.chips.fire); }
    if (playing && !this.life) this.act(dt);
    if (this.controls.touching) T.state(this.settings.tapPlaces, p.flying, !!this.held, !this.held && this.corners.length === 2);
    if (this.dig) this.digFree();
    if (this.stream) {                                                       // the telescope shows land further away, as far as it is there already
      const S = this.stream, near = this.settings.far * 16 - 8; S.look(looking ? { yaw: this.controls.yaw, far: Math.max(this.settings.far, isPhone() ? SCOPE_PHONE : SCOPE), wide: this.fov * .5 * Math.min(1, innerWidth / innerHeight) } : null, t); S.update(x, y, z, 5);
      const want = looking ? Math.max(near, S.seen * 16 - 24) : near; this.renderer.fogEnd = looking && this.fov < FOV * .5 ? this.renderer.fogEnd + (want - this.renderer.fogEnd) * soft * .4 : near;
    }
    else this.view.update(6, x, y, z);
    this.renderer.hideCaves = this.world.light(Math.floor(x), Math.floor(y), Math.floor(z)) >> 4 > 6 ? 40 : Infinity;

    const boxes: WireBox[] = [], at = this.heldAt();
    // Fingers: show the block under the finger; the middle of the picture only matters for marking.
    const h = this.held || looking ? null : !this.controls.touching ? this.hit : T.finger ? this.hitAt(...T.finger) : null;
    if (h) {
      const bs = boxesOf(h.cell, (a, b, c) => this.world.get(h.x + a, h.y + b, h.z + c));
      if (bs.length) boxes.push({ lo: [0, 1, 2].map(k => [h.x, h.y, h.z][k] + Math.min(...bs.map(b => b[k])) / 16), hi: [0, 1, 2].map(k => [h.x, h.y, h.z][k] + Math.max(...bs.map(b => b[k + 3])) / 16), color: [0, 0, 0, .6] });
    }
    if (this.corners.length) {
      const b = boxOf(this.corners[0], this.corners[1] ?? this.corners[0]);
      boxes.push({ lo: b.min, hi: [b.min[0] + b.w, b.min[1] + b.h, b.min[2] + b.l], color: [1, .78, .2, 1], fill: .05, onTop: true });
      const s = this.side();
      if (s) {
        const lo = [...b.min], hi = [b.min[0] + b.w, b.min[1] + b.h, b.min[2] + b.l]; if (s.far) lo[s.axis] = hi[s.axis]; else hi[s.axis] = lo[s.axis];
        boxes.push({ lo, hi, color: [1, 1, 1, 1], fill: .1, onTop: true });
      }
    }
    const bad = !!at && !this.heldFits(at);
    if (at) { const d = this.held!.design; boxes.push({ lo: at, hi: [at[0] + d.w, at[1] + d.h, at[2] + d.l], color: bad ? [1, .2, .15, 1] : [.4, .8, 1, 1] }); }
    const cam = { x, y, z, yaw: this.controls.yaw, pitch: this.controls.pitch, fov: this.tall }, people = this.people(t, dt); this.shine(x, y, z, people);
    const names = people.map(q => ({ key: q.name, x: q.x, y: q.y + (q.lying ? .9 : 2.25) - (q.sneaking ? .25 : 0), z: q.z, text: q.name, color: shirtOf(q.name, q.clothes) }));
    this.renderer.under = p.eyesInWater; this.renderer.sea = this.maker ? SEA + LIQUID_HIGH[0] / 16 : -1e9; this.renderer.draw(cam, this.view, at ? { view: this.held!.view, at, bad } : null, boxes, L ? people.concat(L.people) : people, L?.extras ?? null);
    this.labels.show(L ? names.concat(L.labels) : names, cam);

    this.ui.setWater(p.eyesInWater, this.life?.buried);
    this.ui.setInfo(this.phone ? `${Math.floor(p.x)} ${Math.floor(p.y + 1e-6)} ${Math.floor(p.z)}  ${FACINGS[facingOf(this.controls.yaw)]}  ${this.life ? `${this.life.time}  ` : ''}${this.where(p.x, p.z, t)}${Math.round(this.fps)} fps` : `X ${Math.floor(p.x)}  Y ${Math.floor(p.y + 1e-6)}  Z ${Math.floor(p.z)}   ${FACINGS[facingOf(this.controls.yaw)]}   ${this.life ? this.life.time : p.flying ? 'flying' : 'walking'}   ${this.where(p.x, p.z, t)}${Math.round(this.fps)} fps`);
    const b = this.corners.length === 2 ? boxOf(this.corners[0], this.corners[1]) : null;
    this.ui.setHint(this.phone ? this.held ? `${this.held.design.name}: look where it should stand` : this.corners.length === 1 ? 'First corner marked. Look at the opposite corner and tap Mark.' : b ? `Marked ${b.w} × ${b.l}, ${b.h} high · Bigger and Smaller move the white side · Designs saves it · Mark removes it` : '' : this.held ? `${this.held.design.name}: left click places it · R turns · wheel up or down · right click puts it away`
      : this.corners.length === 1 ? 'First corner marked. Press C on the opposite corner.' : b ? `Marked ${b.w} × ${b.l}, ${b.h} high · R / T: white side out / in · B to save · X to remove` : '');
  }
}
