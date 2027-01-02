# LorCraft

A browser block-building game for three friends: TypeScript + Vite and our own WebGL2 renderer in the browser, Node 24 + `ws` +
`node:sqlite` on the server. Milestones 1 (engine, structure designer), 2 (generated world, light, structures), 3 (online, phone controls), 4
(survival), 5 (metals, traders) and 8 (fighting, dangerous animals), farming and boats, are built. LorSpeed, LorConquest, LorCiv and LorChess (folders beside this one, github.com/lorand77) are the models for conventions.

## Read first

- [docs/plan.md](docs/plan.md): the milestones, **what comes next**, and the list for 3 January 2027, when the kept world begins (everything that changes the land is done by the 2nd).
- [TODO.md](TODO.md): open fixes and wishes, numbered for good. Finishing one deletes it; a new one takes the next free number.
- [docs/design.md](docs/design.md): every decision and why. When one changes, change it there at the same time.
- [docs/setup.md](docs/setup.md) and [docs/operations.md](docs/operations.md): running it, putting it online, the live server.

## Working with the owner

"The owner" is whoever you are talking to: the one who plans, tests and decides. The other two players are "the builder" and "the fighter" (docs/design.md).
**This repo is public or may become so: never write anybody's real name, email or other personal details in it**, not in docs, comments, tests or commit messages.

- Short answers in plain words. Say what was tested and what wasn't.
- Choices come as a table of options with a recommendation; choices about looks come with pictures.
- **Ask before:** adding any package or system software, setting up git, committing, pushing, touching the live server. Git: "not yet" on 25 December 2026.
- The owner plays in a **Windows browser** against servers in this VM (`-- --host`, http://192.168.250.128:5180 and :5175) and may have one running: never stop a
  server you didn't start. New code needs a restart of that server, so say so.
- The owner designs the houses and structures while Claude codes. LorSpeed is developed at the same time.
- **The game must be original:** no code, textures, names or look from Minecraft. Mechanics are free to use.
- Say so when something is simplified. That trees never grow back only came out when the owner asked.

## Rules

- Stack: TypeScript + Vite, plain HTML/CSS, our own WebGL2 renderer. Same conventions as LorSpeed.
- **Never add or download a package without the owner's yes**; nothing younger than 7 days; exact versions; install with
  `socket npm install`. No `npx` (shared folder without symlinks, `bin-links=false`): use the npm scripts.
- `src/world/` and `src/sim/` never touch the browser: the server runs the same files in Node.
- Only erasable TypeScript (no enum, no constructor parameter properties); imports name the real `.ts` file.
- Block ids follow the list in `src/world/blocks.ts`. Once a real world is stored, only add at the end.
- `boxesOf` in `src/world/shapes.ts` is for walking and aiming, `drawnBoxes` is what is seen (finer for chain and pot). Coloured glass is drawn in the see-through pass, with water.
- Marble is one picture of 4 x 4 blocks; the mesher takes the piece for each place (`MARBLE`). For another such stone do the same, but count the pictures: 11 are left.
- Round columns (kind `column`): `COLUMN` in `src/world/shapes.ts` adds foot and head by what stands along the axis. Its first seven boxes are the shaft; `parts` in `blocks.ts` counts on that order.
- Shiny blocks are made with `polished` or `ore` in `src/render/textures.ts`; in a shader never ask for `dFdx`/`fwidth` inside an `if`.
- What stores like a crate goes into `holds` in `server/survival.ts` (crate, barrel, chest, arrow slit).
- Textures are drawn by `src/render/textures.ts` (style E). No image from Minecraft, ever. Two piles, one for blocks and one for
  things in the hand and bag, of at most 256 each: phones promise no more (a test counts).
- A new kind of wood goes into `WOOD_IDS` in `src/world/blocks.ts`: recipes, fuel, saplings and falling leaves follow it.
- `src/gen/`: only `+ - * /`, `Math.sqrt`, `floor`, `imul`. Never `sin`, `pow`, `exp`, `hypot`: browsers round them differently
  and the world would crack. The fingerprints in `test/land.json` may change on purpose until the real world begins (3 January 2027; `npm run freeze:land`), then never. If `test/land.test.ts` fails, undo what changed the land; don't freeze again to make it pass.
- Never sample a depth texture in a shader: it crashes the VM's graphics driver (tested 2026-12-24).
- **The builder and the fighter are Minecraft veterans** (the owner, 2026-12-28): the basic features work the way they know them, with the same keys, unless
  docs/design.md says otherwise. Before building one, compare it with Minecraft and tell the owner what differs. Rules and keys only: looks, names, code and pictures stay ours.
- A button on a phone uses `tapped` (`src/input/touch.ts`), not only `onclick`: browsers make no click of a second finger, so it would be dead while the thumb walks. What a finger holds down goes into `holds` there, so that `free` lets go of it (a window opens, another app comes to the front).
- **The builder and the fighter only have phones**: a feature is done when it works well by touch (`src/input/touch.ts`), and is tested that way.
- Online, the server decides. When building freely, every change of blocks goes through `History.do` (it tells the server); in survival
  through `Life.act` in `src/survival.ts`. Never `world.set` alone. The server does the same move again with the same shared files
  (`src/sim/`, `src/world/placement.ts`) and refuses it if the result differs. Never trust what the browser says it has.
- Every message that changes the bag carries `n` (one more each time), and the server must answer each with a `bag` message: the browser
  ignores answers with an older `n`.
- Water and lava (`src/sim/flow.ts`) run only in survival, only on the server and only next to changed blocks. In `server/survival.ts` change blocks with
  `this.commit`, never `host.commit`: it wakes the water. State `level` 0 is a spring; anything that asks "is this water" compares `idOf(cell)`.
- Sand, gravel and leaves (`src/sim/falling.ts`) go the same way: `commit` wakes them. Sand in the air is no block but a `Grain`; the browser is told where it began and draws the same
  fall (`fallen`). It is saved together with the blocks, or a crash would lose or double it. Leaves put down by hand have state `placed`; a design's or the
  world's own have not.
- Fire (`src/sim/fire.ts`, `blaze` and `gone` in `server/survival.ts`): `commit` wakes flames; blocks that fire or powder take go through `gone`, or what was in them is lost. What burns: `src/world/burns.ts`; a new block of wood in the group Wood burns by itself, one that keeps things must not.
- Villagers only walk when they run from a fire (`server/folk.ts`): `v.at` is where they belong, `v.x`, `v.base`, `v.z` where they are. Ask `sits` (`src/sim/ground.ts`), never `v.sitting`, whether somebody sits just now. Who lit a flame by hand: `fires.lit`; what lies at lava: `fires.embers`.
- Minecarts: `stepCart` in `src/sim/cart.ts` runs on the server and in the browser (`carry` in `src/survival.ts`); what changes a cart otherwise raises `seen` in `server/carts.ts`, or the browsers never hear of it. Who sits in one is moved by it, not by `Player.step`.
- Horses (`server/horses.ts`): who steers one (tame, with a saddle) moves it with their own body, `mount` in `src/sim/player.ts`; `Player.half` and `tall`, never `TUNE.half`, say how big that is. What changes a saddle, a rope or trust goes through `changed`, or it isn't saved with the bags. How it holds its head: `neckOf` and `liftOf` in `src/sim/horse.ts`, for drawing and for the walls.
- Boats (`server/boats.ts`, `src/sim/boat.ts`): who steers moves it with their own body (`Mount.boat`), who sits behind is carried; only the server moves an empty one. One seat at a time: getting on anything leaves the others.
- Spiders, bats, fish and sharks (`wild` in `server/animals.ts`) come near players through `stir`, are never saved and go when nobody is near. Kinds with `lives` (water, air) move by `swim` and `flutter`, never by `go`: whatever pushes, ties or traps animals must skip them.
- Plants of the sea (kind `weed`) stand in water and count as a spring: ask `isWater` or `isLiquid` (`src/world/blocks.ts`), never `kind === 'liquid'` or the id alone, and what takes a block away puts `leaves(cell)` there.
- Vault ruins are sealed (`src/sim/vault.ts`): whatever lets players or powder change blocks must ask `vaults.bars` or `vaults.has`, in the browser through `barred`.
- The name of the world is its seed and secret: never print it, log it or put it into the repo.
- Traps (`server/traps.ts`) have no wires: a plate, lever or button works on what is near (`DOOR_FAR` in `src/world/placement.ts`, `SLIT_FAR`). What stands on a pedestal is a `Lying` with `on`:
  everything that moves, picks up or saves things on the ground must skip it.
- "Try it" (`server/trial.ts`) is the real `Survival` on flat ground in a process of its own, with its data in `/tmp`; it never writes to `designs/` or `data/`. A new test command gets a button in `trialRows` (`src/ui/ui.ts`) if it helps there.
- Clothes: `src/sim/clothes.ts`; colours are stored by number, so only add at the end. Armour: shapes in `src/render/armour.ts`, surfaces in the shader of `src/render/people.ts`, pictures in `textures.ts`: change all three together.
- Prices: only `sum` in `src/sim/trade.ts` says what something costs, with the `Market` of that village (what was sold there, and `few`: who has found what), `OPEN` who may buy without having found it. Nothing that can be made may sell for more than it costs; both sides must get the same whole number, so no float functions there.
- Fields, crops, saplings and reeds are `things` in `server/survival.ts` with the time of their next step: they grow without anybody near. A crop that a design or the
  world put there is ripe and has none.
- Double chests: each half is a thing `crate` of its own; `joins` in the block says on which side the other is, and only `halfOf`/`chestOther` say whether it is really there. Open: `b.open` is the left half, `b.also` the right one, `bag.second` its things; whoever looks for an open crate asks for both.
- Vault chests (`lockOf` in `src/world/blocks.ts`): what is in one is kept for each player (thing `vault` in `server/survival.ts`); in survival nothing may break one, nor vault stone (`isFirm`).
- What is dug lies on the ground (`pop`); a test must walk there before it is in the bag.
- A thrown spear leaves the bag: `server/fight.ts` must always give it back (stuck, on the ground, saved). A loaded crossbow is another item, `LOADED` in `src/sim/items.ts`; both kinds wear alike.
- What others see in somebody's hand and on their body (`looks`) comes from the server's own bag. Places in the bag: `src/sim/bag.ts` (46-49 is what you wear, 50 the second hand,
  which takes anything). Which hand does what: `hand` in `src/survival.ts`; the server takes place 50 only for putting, eating and feeding.
- Saving (`write` in `server/survival.ts`): what it takes off a list goes into `taken`, so that `unwrite` can put it back when the save fails. Bags, crates and what lies on the ground are written together. `test/keeping.test.ts` watches this.
- A thing in the bag is `[id, n, wear?, better?]` (`Stack` in `src/sim/items.ts`): wear and what the smith improved (`BETTER`: two bits for each kind, only add at the end) must come along whenever it moves: `slice(2)`, `wornStack`, never only `[id, n]`.
- Experience (`me.xp`, `src/sim/learn.ts`): only `earn` in `server/survival.ts` gives it, never while dead; a furnace (`xp`) and a grave keep it until somebody opens them.
- Counting (`server/deeds.ts`): whoever builds something countable calls `deeds.add` there, because what isn't counted is lost for good. Its words (`dug:iron_ore`) are stored: never change one, only add. A new way to die gets a word in `CAUSES`; names of animals are stored too.
- The words on a sign are a thing `sign` in `server/survival.ts`; `commit` removes them with the block.
- Items are stored by name (`src/sim/items.ts`): never rename one once a real world is stored. After changing recipes: `npm run recipes`.
- Change `src/net/protocol.ts` in a way old pages don't understand: raise `VERSION`.
- The live server is looked after in `../lorgames-server` (all five games). When the deploy line, the port, the health address or the format of the log changes, tell the owner that lorgames-server must change too: `deploy-games.sh` and `check.sh` there count on them.
- `data/online/` is the shared world: never delete it or test on it. Look at a copy in `/tmp`. Everything in `data/` is git-ignored: it has passwords in it.
- `designs/` holds the owner's work: never overwrite or delete anything there. `data/` is the autosaved building ground.

## Commands

```sh
npm run design      # for designing: a finished copy on http://localhost:5175 that doesn't reload while code changes
npm run dev         # for coding: http://localhost:5174, reloads on every change
npm run online      # builds and starts the game server on http://localhost:5180 (-- --host: also from other machines)
npm start           # the same without building; docs/setup.md has the real server
                    # -- --build: no survival, everybody builds freely   -- --test: test commands in the chat (/give /time /heal /hurt /xp /animal /village /city /ship /treasure /tomb /castle /ghost /nest /horse /grow, and /design NAME DEPTH: puts a saved design north of you, so its traps can be tried)
npm test            # rules, physics, faces, server (node --test)
npm run typecheck
npm run sameland    # does the code still make the land of the world in data/online (or LORCRAFT_DATA) as it was? Runs in every deploy; the server checks some of it at each start, except with --test (server/sameLand.ts)
npm run freeze:land   # writes test/land.json anew, with the designs as they are now
npm run playtest    # real browser, real keys, about 30 s; pictures in shots/; never touches designs/ or data/
npm run playtest:world  # the same for the generated world, about a minute; pictures shots/w-*.png
npm run playtest:online # a PC and a phone (real touches) on the real server, temporary data, about 40 s; pictures shots/o-*.png
npm run playtest:survival # survival: a PC and a phone, about a minute; pictures shots/s-*.png. The online and survival tests one after the other.
npm run playtest:water  # water, lava, buckets, recipe book, things on the ground, glow moss and glow-worms, a shipwreck, a treasure, a tomb, lilies, reeds and ivy; about two and a half minutes; pictures shots/f-*.png
npm run playtest:metals # the furnace window, steel, traders, saplings, falling leaves and sand; about 50 s; pictures shots/m-*.png
npm run playtest:fight  # bow, shield, armour, wolves, a bear, a boar, player against player, angry villagers, on a PC and a phone; about a minute and a half; pictures shots/k-*.png
npm run playtest:weapons # spear (also thrown and running), jump hits, the sweep, crossbow, shears, a bare sheep, sulphur, on a PC and a phone; a bit more than a minute; pictures shots/x-*.png
npm run playtest:vault  # plates, lever, arrow slit, vault chest and key, pedestal, spikes, a floor that breaks, the telescope, on a PC and a phone; a bit more than a minute; pictures shots/v-*.png
npm run playtest:farm   # dragging in the bag, making things by touch, second hand, a double chest, arrows, a field, mending, breeding, on a PC and a phone; about a minute; pictures shots/g-*.png; only parts: python3 tools/playtest_farm.py field phone
npm run playtest:signs  # signs with words, walls, bare logs, iron door and button, the smith, graves and visitors, on a PC and a phone; about a minute; pictures shots/b-*.png
npm run playtest:fire   # campfire, a fire that spreads, burning, TNT, their settings, on a PC and a phone; about a minute; pictures shots/h-*.png
npm run playtest:cart   # rails over a hill, riding, pushing and taking off a minecart, on a PC and a phone; about half a minute; pictures shots/r-*.png
npm run playtest:boat   # a boat for two on open water, a beehive, a pumpkin lamp, a sealed ruin, on a PC and a phone; about a minute; pictures shots/a-*.png
npm run playtest:horse  # a wild horse, taming, saddle, riding, jumping, a rope, a foal, on a PC and a phone (also upright); a bit more than a minute; pictures shots/e-*.png
npm run playtest:wild   # fish, a shark, a nest of spiders, bats, a saddle made at a workbench, on a PC and a phone; about two and a half minutes; pictures shots/w2-*.png; one half: npm run playtest:wild -- sea (or cave)
npm run playtest:try    # "Try it" in the designer: the example vault in survival, on a PC and a phone; about half a minute; pictures shots/t-*.png
npm run load -- 3 20    # processor, memory and data for 3 simulated players, 20 s, temporary data
npm run map -- NAME 4000  # a world from above and a cut through it, in shots/ (for judging the generator; never in the game)
npm run land        # how steep the land is, how wide the rivers are
npm run ores        # how many ores there are, and how many you see on cave walls
npm run floaters    # pieces of land that hang in the air (only village roof parts should be near the surface)
npm run recipes     # writes docs/recipes.md from the real recipes
npm run placeholders  # stand-in designs (never overwrites)
npm run password -- NAME NEW  # for a player who forgot theirs
scripts/backup.sh     # only on the live server: the nightly copy to B2 (tools/backup.ts makes it)
```

`npm test`, `npm run typecheck` and all seventeen play tests pass before anything is called done. Look at the pictures.
At most two play tests at once: with three, clicks time out and tests fail for no reason (tried 2026-12-26). Start them a few seconds
apart: Vite refuses two builds at the same moment.
Run the play test in its own scope: `systemd-run --user --scope -q -p MemoryMax=2500M -p MemorySwapMax=0 nice -n 10 npm run playtest`. The VM has
10 cores and 7.9 GB: at most 8 processes, about 4 heavy ones; Linux once killed VS Code because tests took too much memory. Leave no browser or server running.

Headless Chromium reaches the graphics card only with the switches in `GPU` in `tools/playtest_online.py`; without them it draws in software, at a few fps.
In survival the server puts you back after a jump of more than about 40 blocks: tests go to the village with `/village` (needs `--test`) and wait between jumps.

## Layout

```
src/world/    blocks.ts (list, states), shapes.ts (boxes of stairs, fences...), world.ts (sections, undo),
              light.ts (daylight and lamps), raycast.ts (aiming), placement.ts (break, place, open, light), burns.ts (what burns), design.ts (design files, turning, pasting)
src/gen/      noise.ts, land.ts (heights, climate, biomes), sites.ts (where structures go, also later ones, the first village),
              trees.ts (their shapes, also from saplings), structures.ts (mines, geodes, craters, fossils), village.ts (villages, stalls, farms and who lives there), city.ts (the lost city: pyramids and ruins), wreck.ts (shipwrecks, buried treasure), castle.ts (castles, made old), ghost.ts (ghost towns: a village's designs, broken), tombs.ts (Egyptian tombs in desert cliffs), generate.ts (makes one 16x16 column; `start`: where players begin)
src/sim/      player.ts (walk, jump, swim, climb, fly; 60 steps a second), items.ts (items, tools, digging, furnace, alloys), craft.ts (recipes),
              trade.ts (what each stall buys and sells, and how prices move), talk.ts (what villagers say), ground.ts (what ground is below something),
              bag.ts (every move in the bag), animals.ts (kinds, what they eat, and what makes some of them dangerous),
              smithing.ts (what the smith improves, and the price), learn.ts (experience: what gives it, levels),
              arrow.ts (how arrows fly, what weapons do to people), armour.ts (what armour and shields stop, how armour wears), clothes.ts (colours of shirt, trousers and hair),
              flow.ts (running water and lava), current.ts (what running water takes along), falling.ts (sand, gravel, leaves without a tree), fire.ts (how fire spreads, what TNT breaks), cart.ts (how minecarts roll, both sides), horse.ts (what makes a horse special, how it is tamed), boat.ts (how boats float, both sides), vault.ts (what may be changed in a vault ruin)
src/render/   textures.ts, mesher.ts (visible faces per 16x16x16 section), renderer.ts (WebGL2), math.ts
              people.ts (players, villagers, animals), armour.ts (what each suit looks like), itemMesh.ts (things in the hand and on the ground), words.ts (writing on signs), sky.ts (day and night), chips.ts (cracks and flying pieces), handLight.ts (the light of a torch in the hand)
src/input/    controls.ts (keyboard, mouse), touch.ts (phones)
src/ui/       ui.ts, bagWindow.ts (bag, workbench, crate, furnace, recipe book), tradeWindow.ts, signWindow.ts, hud.ts (health, chat, dying), sound.ts, login.ts, players.ts (only for the admin: the code for joining, banning), wardrobe.ts (choosing clothes), labels.ts (names over heads), icons.ts, style.css       src/settings.ts  presets
src/net/      protocol.ts (every message, both sides), net.ts (the browser's side: own changes at once, reconnecting)
server/       main.ts, server.ts (pages, accounts, designs), live.ts (who is where, who changes what), survival.ts (bags, health, crates, night...), fight.ts (who may hurt whom, arrows, angry villages), folk.ts (villagers who run from a fire), carts.ts (minecarts, who sits in them), horses.ts (horses, saddles, ropes), boats.ts (boats, who sits in them), traps.ts (plates, slits, floors that break, pedestals), animals.ts (herds, breeding, wolves, bears, boars), world.ts, deeds.ts (counts what each player does, for later), store.ts (SQLite, backups), sameLand.ts (fingerprints of the land, so that it never changes), health.ts (what `/api/health` checks), accounts.ts, trial.ts (a design tried out in a throwaway world: "Try it" in the designer)
src/worker.ts makes columns and faces beside the game   src/stream.ts  loads and forgets columns around the player, and the strip the telescope sees
src/survival.ts  survival in the browser: digging, building, bag, animals, villagers (only online)
src/game.ts   the frame loop, the designer, autosave   src/pace.ts  how often it draws   src/store.ts  talks to the design store or the server
tools/        designStore.ts (saving and "Try it", inside Vite's servers), playtest*.py, makePlaceholders.ts, backup.ts, and the measuring tools above
scripts/      backup.sh      docs/  design, plan, setup, operations, recipes      prototype/  the texture samples the owner chose from
designs/      the owner's saved designs      data/  worlds (git-ignored)      shots/  pictures of the play tests (git-ignored)
```

Design files: lowest layer = floor level. Its empty cells never dig; higher empty cells clear the land (switchable).
