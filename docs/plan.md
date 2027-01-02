# LorCraft: Plan

The milestones in order. Work on the first one that isn't done; when one is finished, mark it here in the same commit.
Decisions and reasons are in [design.md](design.md), the open fixes and later wishes in [../TODO.md](../TODO.md).

**Status 2026-12-30: milestones 1, 2, 3, 4, 5 and 8, farming and the Egyptian tombs are built, about 3 to 5 days ahead of the dates below.**
**It is online** on lorcraft.lorand77.dev as a test world, with the nightly backup and the monitor, and the owner tried it on a real phone on
27 December.

## Next, in this order

1. **Update the server** to the newest code: the first step of [operations.md](operations.md), "Starting the real world".
2. **By 2 January: what is left in [../TODO.md](../TODO.md), "Before the real world"**. The ore amounts are decided (30 December: diamond and nickel about 40 % more, emerald twice as much, the rest as it was).
3. **Try milestones 5 and 8 on a real phone**: furnace, traders, saplings; the bow, wolves, bears and boars, fighting each other. And what came on
   29 December: dragging in the bag, fields, feeding animals.

## 3 January 2027: the real world begins

Moved forward from 4 January by the owner on 30 December: finished on the 2nd, begun on the 3rd. That world is **kept, never reset** (decided 2026-12-23). Only blocks that somebody changed are stored; all
other land is made again from the code each time, also where players have been. So a changed rule would change the land around everything they built. Before that day:

- [ ] Everything in TODO.md marked **world** is done or dropped.
- [x] The owner's house, church, pyramid, tomb, castle and stall designs are final (the owner, 31 December) and in `designs/`: a world remembers the houses it began with.
- [ ] `G` (visit the next structure) is only in the designer's worlds, not in the online game (so it is today).
- [ ] The fingerprints in `test/land.json` are final (`npm run freeze:land` a last time), and after the first start `npm run sameland` says "The land is the same". **From then on they never change**, nor do the rules in `src/gen/`; block ids are only added at the end.
- [ ] The newest code is committed, pushed and **on the server**, with the newest designs in `data/designs`, before the world begins ([operations.md](operations.md), "Starting the real world").
- [ ] The server starts with a **new, empty data folder** and **without `--test`** and without `LORCRAFT_WORLD`, so that its name is secret ([operations.md](operations.md), "Starting the real world").
- [ ] The nightly backup to another place runs, and one restore was tried. (Tried on the VM on 2 January; still to do on the server with a copy from B2: operations.md, "Trying a restore".)

The shape of the land was accepted by the owner on 25 December ("looks good enough"). Structures built after the break already have their places
reserved (design.md, "Reserved sites").

## v1, by 3 January

| # | Days | Milestone | Done when | Hours |
|---|---|---|---|---|
| 1 ✅ | 24 Dec | Engine port and editing | Walk around in the browser; break and place blocks; faces update; a **structure designer** so the owner can start designing right away: building mode (fly, no damage, every block available), a block picker, mark a box and save it as a blueprint, load a saved blueprint to change it, undo; stairs, slabs, doors, fences and glass | 5–8 |
| 2 ✅ | 24 Dec (planned 26–27) | World generation, lighting + **structure placement** | Hills, caves, water, trees, ores; geodes, meteorite craters, fossils; abandoned mines; torches light things up; **style E textures** for the most-seen blocks (see "Look"). The placement system (where structures go, spacing, biome rules, flattening the ground) is ready, so each later structure is just a blueprint plus a loot list (1–3 h each); **reserved sites** for every later structure (see "Reserved sites") | 8–13 |
| 3 ✅ | 25 Dec (planned 28–29) | Multiplayer building server + blueprint tool + **phone controls** | Friends join online and build together, on PC or phone; anyone can save blueprints (the milestone 1 command, now for all players). Phones: move and jump buttons, drag to look, tap to break, hold to place, a tappable hotbar; render distance and graphics presets. **Login and player names** (reusing the account code from LorChess / LorCiv / LorConquest), **automatic world backups** (the real world is kept, so a bug or crash must never lose it), a **settings menu** (mouse and touch sensitivity, render distance, volume) | 10–16 |
| 4 ✅ | 25 Dec (planned 30–31) | Survival basics + **first-hour essentials** + **village buildings** | Inventory, **grid crafting** (see "Crafting"), tools, a simple furnace (ore and fuel in, ingots out after a few seconds; no slots), health, **simple hunger** (eat now and then, or you stop healing; gentler than Minecraft's), day and night; bare-minimum sounds, simple animals (cows, sheep, chickens), apples and berries for food (crops came on 29 December), beds and respawn, death rules (server setting), chat; villages (houses, roads, well, market square) generated from blueprints, with villagers who stand or sit | 10–15 |
| 5 ✅ | 28 Dec (planned 1 Jan) | Metals core + **traders** | Copper, iron, steel (iron + coal), nickel steel; one simple coin; traders buy and sell metals for coins (gold, silver and cupronickel coins and minting come with the market, milestone 7) | 2–4 |
| 8 ✅ | 28 Dec (planned 2 Jan) | Basic combat (moved forward) + **dangerous wildlife** | Melee and bow against animals and players; PvP rules; reputation when villagers are hurt; wolves, bears and boars that attack (see "Dangerous wildlife") | 4–7 |
| + ✅ | 28 Dec | **Lost city** on the surface (moved forward from 12: it changes the land) | Five pyramids, ruins, crates (design.md, "The lost city") | — |
| + ✅ | 28 Dec | **Shipwrecks and buried treasure** (moved forward from 10: they change the sea floor and the beaches) | Wrecks to dive to, cairns on beaches, coins in both (design.md, "Shipwrecks and buried treasure") | — |
| + ✅ | 28 Dec | **More that grows wild** (it changes the land) | Four flowers, mushrooms, reeds, water lilies, ivy, maple groves with their own wood (design.md, "More that grows wild") | — |
| + ✅ | 29 Dec | **What Minecraft veterans expect**, and **farming** (moved forward from 7) | Dragging and gathering in the bag, everything in the second hand, arrows to pull out, mending, diamond tools and armour; fields, three crops, breeding (design.md, "Farming and breeding") | — |
| + ✅ | 29 Dec | **Blocks for the designs**, a bow that moves | Chain, flower pot, barrel, hay bale, carpets, coloured glass, more stairs and slabs, grey and light blue; the bow is drawn in steps; traders buy fossils (design.md, "Blocks for the villages") | — |
| + ✅ | 30 Dec | **Egyptian tombs** (moved forward from 10: they are cut into the cliffs) | Up to six in a desert valley, a chamber with a sarcophagus, gold (design.md, "Egyptian tombs") | — |
| + ✅ | 31 Dec | **Abandoned castles** (moved forward from 11), chests in the ships' cabins, vault stone | One castle about every 5 km² (at first every 14), old and broken by code (design.md, "Abandoned castles") | — |
| + ✅ | 31 Dec | **Experience** | Levels from ores, melting, animals and selling; the smith takes them with the coins (design.md, "Experience") | — |
| + ✅ | 31 Dec | **Fire** | Flint and steel, campfires that roast, fire that spreads, TNT, two settings for the admin (design.md, "Fire") | — |
| + ✅ | 31 Dec | **Minecarts**, more castles | Rails that go up and down hills, a cart to ride and push (design.md, "Minecarts") | — |
| + ✅ | 31 Dec | **Ghost towns** (moved forward from 10: they change the land), a shell around the places of the vault ruins | Broken villages with one chest in the church; nobody can dig where the ruins will be (design.md, "Ghost towns") | — |
| + ✅ | 31 Dec | **Horses** | Wild herds to tame, saddles, ropes, foals (design.md, "Horses and ropes") | — |
| + ✅ | 1 Jan | **The sea, pumpkins, beehives** (they change the land), **boats** | Kelp forests, reefs, seagrass; honey and pie; a boat for two (design.md, "Boats" and "The sea, pumpkins and beehives") | — |
| + ✅ | 1 Jan | **Sealed vault ruins**, a **secret world name** | Nobody breaks a ruin; nobody draws a map (design.md, "Vault ruins in detail", "Where players start") | — |
| + ✅ | 1 Jan | **Spider nests, a farm in every village** (they change the land), **bats, fish, sharks**, moving flames, a recipe for the saddle | design.md, "In caves and in the sea", "Fire, campfires and TNT" | — |
| – | 2 Jan | Buffer | Bug fixes, whatever ran over | — |
| 6 | 2–3 Jan | **Playtest** | A full survival session with all three, on PC and phone | 3–5 |

Milestone numbers are fixed names; the table is in the order of the dates.

## After the break

| # | Milestone | Hours |
|---|---|---|
| 7 | Market and claims: mining claims, prospecting; gold, silver and cupronickel coins and minting (farming and live prices are built) | 4–7 |
| 9 | Vault ruins (the trial-chamber replacement, see "Vault ruins in detail"; their traps, locked chests and keys are built); legendary weapons; fuller combat | 5–8 |
| 11 | Late extras: walking villagers (if wanted), hang glider, electricity (copper wire), polish, phone tuning (speed, battery, small screens) | 7–12 |
| 12 | **Hell, last:** the way in, hell generation, layers, demon market towns, citadels, hell metal | 8–14 |

The whole game: roughly 69–114 hours.

## About the hours

**Hours re-estimated 2026-12-24** from the milestones of LorSpeed (1,500–3,400 lines each, about 1–5.5 h each), LorCiv
and LorConquest (many milestones in 20–60 min, then hours of bug fixes). The earlier estimate (102–153 h for v1) was
too high. Hours given for single parts in design.md are still the old, higher estimates.

**What the hours mean:** The owner's time at the computer: trying things in the browser and on a phone, reporting bugs,
deciding. Claude's writing and test runs are only a few hours of it in total. Most of the time is testing and fixing.
Not included: designing structures, planning chats, waiting for friends to be online.

Measured so far: milestones 1 to 4 were planned for 24 to 31 December and were built on 24 and 25 December.

**LorSpeed is developed at the same time**, so the owner's time is shared between the two.

## Every milestone ends with

- `npm test`, `npm run typecheck` and all seventeen play tests pass, and the pictures in `shots/` were looked at.
- It works by touch, not only with a mouse, and from milestone 5 on a real phone has tried it.
- The docs are up to date, and the owner has played it.
