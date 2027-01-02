# LorCraft: Design

What LorCraft is and why it is built the way it is: the current state of every decision, with its reason and date. When a
decision changes, change it here in the same commit. The milestones are in [plan.md](plan.md), open fixes and wishes in
[../TODO.md](../TODO.md).

A browser block-building game for three friends: a **realistic overworld** (mining, metals, economy,
building, villages) with **one fantasy place, our own hell**, a separate world reached through a built gate.
Name decided 2026-12-27 (it had another one before): **LorCraft** in the game and the docs, lowercase for the repo (`lorand77/lorcraft`) and the address
(`lorcraft.lorand77.dev`).

## Players and what keeps them playing

| Player | Wants | What the game gives them |
|---|---|---|
| **The owner** (plans, tests, decides) | Economy, building, arrows, hoarding | Metals, market, bank, coins, claims, meteorite craters |
| **The builder** | Building, archery, a fair game (hates seed maps) | Blueprints, own world generator (no seed maps), prospecting instead of x-ray |
| **The fighter** | Melee, loot, endgame gear | Dangerous wildlife from v1, vault ruins, legendary weapons, PvP, hell, a craftable glider |

**The builder and the fighter are Minecraft veterans, so the basic features must feel similar** (the owner, 2026-12-28): digging, building, the bag, crafting,
fighting and the keys work the way they already know, unless this file says otherwise and why. A new feature is first compared with Minecraft, and the
owner hears what differs. That goes for rules and controls only: looks, names, sounds and code are our own.

Without any fantasy, the fighter would score the game about 3/10. Vault ruins, legendary weapons and hell are what keep the fighter playing.

## Tech stack

Same as LorSpeed, so there is one stack to learn.

- TypeScript + Vite; plain HTML/CSS for the interface, no framework.
- Graphics: our own WebGL2 renderer, ported from the Minecraft viewer (the owner's earlier project).
- Web Workers for world generation and face rebuilding; our own noise (decided 2026-12-24, no package: a kept world must
  never change because somebody else's code did).
- Physics: our own box-against-grid collision (from the gravity viewer). No physics library.
- Server: Node 24 + `ws`; the server decides what is real (no cheating). Node's built-in SQLite for chunks, players,
  inventories, bank and market. Hosting: pm2 + Caddy on lorand77.dev, as for the other games.
- Tests: Node's built-in test runner (as in LorSpeed, no Vitest); Playwright for screenshots.
- **Platforms: PC and phones. No Xbox.** (Xbox Edge loses the graphics context at about 350 MB, as LorSpeed found,
  and a block world needs more memory than that.) PC: keyboard and mouse. Phones (iPhone Safari, Android Chrome):
  touch controls, a render-distance setting and graphics presets (low / medium / high) so the world fits in a phone's
  memory. The gravity viewer's on-screen buttons are a starting point.
- **Phones first (decided 2026-12-24): the builder and the fighter play on phones, without a PC.** So phone controls stay in
  milestone 3, before the first playtest, and every later feature must work well by touch before it counts as done:
  inventory and crafting (4), trading (5), fighting and the bow (8). Milestone 3 starts with the game on real phones, to
  see early whether the world loads, fits in memory and runs fast enough.

## Look (decided 2026-12-23)

**Textures: style E, "classic 16×16".** Flat speckles in one colour family per block (dirt is only browns, no grey),
small 1–3 pixel clusters of darker and lighter shades, a drippy grass edge on grass sides. Close to the familiar
block-game feel, but our own colours and patterns, made by our own generator script; no pixel copied from Minecraft.

- Samples: `prototype/texture-ideas/texture-ideas.png` (row E), made by `texture_ideas.py` beside it (`style_classic`).
- Each block is randomly turned or mirrored, so big surfaces don't show a repeating grid.
- Milestone 2: grass, dirt, stone, sand, gravel, logs, leaves and planks in this style (about 3–4 h). Other blocks follow
  in the same style as they are added (about 10 minutes each).

## Crafting (decided 2026-12-23: a grid)

A crafting grid, not a recipe list: the builder and the fighter are Minecraft veterans and expect to arrange items; a list would
feel like a phone game to them, and finding recipes by trying shapes is part of the fun.

- 2×2 grid in the inventory, 3×3 at a workbench. Our own workbench look and our own recipes where our materials differ
  (copper, steel and nickel-steel tools, coins); the grid idea itself is a common mechanic and free to use.
- PC: click to pick up and click to put down, a right click takes half or puts one down. Since 2026-12-29 also as Minecraft veterans know it: **drag** with
  something in the hand to spread it evenly over places, drag with the right button to put one in each, **double click** to gather everything of that kind.
  Outside the bag the middle button fetches the block you look at from the bag into the hotbar.
- Phones: tap an item, then tap grid cells. Or drag a pile where it should go; with something in the hand, drag over places to spread it; hold a pile for half.
- **Mending** (2026-12-29), in any crafting grid: two worn things of one kind become one, with 5 % on top; or a worn one together with what it is made of,
  each piece brings back a quarter. Tools, armour, shields; a bow or a crossbow only with another one. Different from Minecraft: no anvil, and it costs no experience.
- **Blocks of nine:** nine ingots, coal, emeralds or diamonds make a block, and the block gives nine back.
- A recipe book (in the bag and at the workbench) shows every recipe and fills the grid with one tap; a search field (2026-12-31) finds things by name and by what they are made of, for new players and phones.

## Survival rules (milestone 4, chosen by Claude while building, the owner may change any of them)

- **The server decides everything**: bags, digging speed, crates, health, animals. A changed page can't cheat things into its bag.
- **Bag:** 9 places in the hotbar, 27 more, crafting grid, up to 64 of a kind. What you dig lies on the ground until you come near.
- **Tools:** wood, stone, copper, iron, steel, nickel steel, diamond, diamond-tipped (pickaxe, axe, shovel, sword, hoe); they wear out. Iron, copper, silver and nickel ore need a
  stone pickaxe; gold, aluminium, emerald, diamond and obsidian an iron one. Steel digs faster and lasts nearly twice as long as iron, nickel steel
  nearly twice as long as steel; no block needs them yet.
- **Furnace** (window since milestone 5): two places on top for what melts, the fire, one place below it for fuel, one at the side for the result; an
  arrow shows how far it is, a line of text what is missing. Four seconds for each thing. Several people can use it at once. A label above it shows what is
  inside. Coal is both fuel and half of steel: it goes where you put it.
- **Ladders:** forward or jump climbs. One that ends in a hole in the floor can be left backwards or sideways (1 January 2027; before, you slid down again unless you also jumped).
- **Saplings** (the owner said yes on 2026-12-28): 8 of 100 leaves give one of their own kind. They stand only on grass or dirt and become a whole tree after
  10 to 20 minutes of play (half a day to a day), with the same shapes as the wild ones. Without room for the trunk, or with somebody standing there, they
  wait. A tree never breaks anything that was built.
- **Leaves go when their tree is cut** (2026-12-28): a log holds leaves of its own kind up to four steps away; when no log is left near them they vanish one by
  one within ten seconds and drop saplings, apples and sticks (not leaf blocks). Leaves that somebody put there stay for good (state `placed`), so do
  those in designs.
- **Sand and gravel fall** (2026-12-28; smoothly since 2026-12-30), faster and faster as in Minecraft, up to 40 blocks a second. They break plants and fill water.
  One that lands on a torch, slab, carpet, rail or chest breaks and lies there as a thing; one that is put on a torch stays there. Only where something changed, so
  deserts over caves don't collapse by themselves. Only in survival. The server decides where they land; the browser draws the same fall.
- **They fall on people too** (2026-12-30, before that they waited above them): with the head in sand or gravel it is dark and you lose 1 health every half second,
  whatever you wear. You can walk out, or dig the block your head is in. Animals climb out on top. Only sand and gravel smother, no other block.
- **Running water takes along** (2026-12-30) players, animals and things that lie in it, at 1.3 blocks a second, and things also down a waterfall.
- **Animals push** (2026-12-30) each other apart and you a little; they make way when you walk into them, never through a wall or fence. For villagers too (1 January 2027: horses stood in them), with their whole length; you can still ride through a villager.
  They don't push each other over an edge; you can push one over it. Unlike in Minecraft
  players don't push each other, and villagers stand still.
- **Crates** hold 27 stacks and can be opened by several people at once. Crates in mines and villages have something in them.
- **Health and food:** 20 each. A full stomach lasts about 16 minutes of moving. No food: no healing and no running, but nobody starves.
- **Day:** 20 minutes, 12 of them light. If at least half of the players are in bed, the night is skipped.
- **Dying:** you wake up at your bed (beside it when something is built over it), or where everybody started (see below), at the nearest place with room. Your things wait in a grave that
  never disappears, or you keep them: whoever runs the server chooses in the settings. There too: whether *everybody* can open a grave (at first) or *only its owner* (2026-12-31).
- **Teleporting** (2026-12-30): `/tp` in the chat, for everybody, if whoever runs the server allows it in the settings. *Off* (at first), *to players* (`/tp NAME`), or
  *anywhere* (also `/tp bed`, `/tp X Z`, `/tp X Y Z`: always onto a floor with room to stand). Ten seconds between two times; everybody reads who went. In Minecraft
  `/tp` is only for operators, and keeping your things is a game rule typed as a command.
  **No visitors** (the owner, 2026-12-31): every player can switch off in the settings that others teleport to them. Then `/tp NAME` is refused, and so is every place within 48 blocks of
  that player while they are in the game; whoever tries reads why. Walking there is always possible.
- **Animals** stay where they are when nobody is near, and are saved. Since 2026-12-29 they come up again when they get under water, burn in lava (and leave
  nothing behind), and are hurt by falls of more than 3 blocks, except chickens. They jump over anything one block high, but not over a fence.
- **What loses its hold comes down** (2026-12-29): things lying on the ground fall when it is dug away, come out on top when somebody builds over them, and
  burn in lava; a door and a cactus break with the block below; villagers follow the ground. Beds, pots, graves and tree trunks stay in the air.
- **Villagers** tell you which way the next open mine or crater is; distances are rounded to 50 and true. What else they talk about: "Villages and NPCs".
- Survival is only online. The designer and `--build` servers stay free building, but the designer can **try a design out** (2026-12-30): "Try it" beside a saved design opens
  it in a survival world of its own in a new window, on flat ground, with the player in front of the way in. The traps, chests, keys and animals are the real ones, because it is the real
  server code. The menu there has: survival or building freely, put back as new, one block deeper or higher, tools and armour, day and night, wolves, a bear. A phone that opens the
  same address comes along as a second player. Nothing is kept: the world is thrown away a minute after the last one left. At most three at once. Simplified: no villagers, and the chests have what a
  crate in a house has, not the treasure of the real place.

## Fighting (milestone 8, built 2026-12-28; numbers chosen by Claude, the owner may change any of them)

- **By hand:** everything hurts animals and villagers, but only a sword, an axe or a spear hurts another player. With anything else you reach past them, building
  and digging. Not through walls. Who is hit is thrown back and turns red for a moment.
- **Jump hit** (the owner, 2026-12-31): a blow while you fall, from a jump or an edge, hurts half as much again, with anything in the hand; sparks show it. Not in water, on a ladder or in a cobweb. The server
  looks at where you were in the last moments, so nobody can pretend. As in Minecraft, except that running doesn't spoil it (easier with thumbs). It doesn't come on top of a running stab.
- **Sweep** (the owner, 2026-12-31): a sword swung from the ground also does 2 to all animals within 1.7 blocks of the one it hit, and pushes them back; a pale bow shows it. Other players beside the target
  are only hit when the blow was aimed at a player, and villagers never: in Minecraft it hits everybody.
- **Bow:** three sticks and one leather; six arrows from a cobblestone, a stick and a feather. Hold (the right button, or a finger on the screen), let
  go to shoot. A ring shows how far it is drawn, 0.9 seconds for all of it; a weak pull flies less far and hurts less (1 to 8). Arrows fall in a
  curve; the server decides whom they hit (`src/sim/arrow.ts`). Since 2026-12-29 an arrow in a wall or in the ground stays for a minute, and whoever comes
  within two blocks has it back; when its block goes it falls down. One that hit somebody is gone.
  Drawing it is shown in three steps with the arrow on the string: the bow comes towards the middle, the string towards you, and at the shot it snaps back with a small
  kick. Others see the string and the arrow too. The picture doesn't zoom in, as it does a little in Minecraft.
- **Spear** (2026-12-30): of each of the eight materials, a piece of it and two sticks laid slantwise. It hurts one less than a sword (3 to 9) and is slower (0.6 seconds
  between blows, a sword 0.42), but reaches 5.6 blocks instead of 4.2. Hold (the right button, or a finger on the screen) to raise it, 0.7 seconds for a full
  throw, and let go to throw; a tap or left click stabs. It flies slower than an arrow, about 12 blocks far straight ahead, and hurts a little more than a
  stab. It is never lost: it sticks in a block, where whoever comes within two blocks takes it, or lies at the feet of whoever it hit; after a minute it falls to the ground.
  **Running stab** (the owner, 2026-12-30): after 0.8 seconds of running straight at somebody the spear goes down level, and a stab then hurts half as much again and
  throws them further back. The server looks where you were in that time, so nobody can pretend; the next one needs a new run. Walking is not enough; on a galloping horse it works too.
  Different from Minecraft: there you hold the button to charge and it hurts more the faster you are; here holding throws, as with the trident there. Nobody takes back a thrown one by
  magic, and anybody can pick it up.
- **Crossbow** (2026-12-30): three sticks, an iron ingot and two pieces of cloth. Hold for 1.25 seconds and it loads itself with an arrow; then a click or one tap shoots
  at once. It stays loaded, in the bag too. Faster arrows than the bow's and 10 hurt (a full bow 8); 300 shots. A loaded one is an item of its own
  (`loaded_crossbow`), so everybody sees it and the server keeps it. As in Minecraft, without fireworks and enchantments.
- **Player against player** is on everywhere, also in villages (the owner, 2026-12-28; first it was not near them). Whoever runs the server chooses in
  Settings: everywhere, not within 50 blocks of the middle of a village, or nowhere. It is remembered, everybody reads it in the chat, and the others see the rule
  in their settings. `LORCRAFT_PVP` only says how a server starts until somebody has chosen.
- Weapons hurt people 0.6 times as much as animals: five blows of an iron sword without armour. After dying you are safe for 12 seconds, after joining
  for 8, or until you hit somebody yourself.
- **Armour** (the owner wanted all four pieces, 2026-12-28): helmet, body armour, leg armour and boots, of leather, copper, iron, steel, nickel steel or (since 2026-12-29) diamond, all
  of one material in the shapes Minecraft veterans know, 24 for a suit (the owner, 2026-12-29; before, less metal and a leather lining). A whole suit stops 15, 24, 34, 43, 52 or 58 % of every blow, arrow, bite and cactus: 6, 7, 8, 9,
  11 or 12 blows of an iron sword instead of 5. Nothing against falls, lava, water and hunger. Each blow wears every piece (80 to 750 blows). It is put on in the bag, or
  with a right click or a tap while you hold it. It goes into the grave with everything else. Light aluminium armour comes with electricity. `src/sim/armour.ts`.
  **Every suit has a look of its own** (the owner, 2026-12-30; before, the same boxes in another colour): leather a soft cap, laces and a belt with a buckle; copper hammered, with a knob on the pot and a disc on
  the breast; iron riveted, a guard over the nose and a breast of bands; steel polished, cheeks nearly closed and broad shoulders; nickel steel edged with brass, wings at the helmet and heels; diamond cut
  like a stone, with a crest and crystals. The shapes are a table in `src/render/armour.ts`, the surfaces are in the shader of `src/render/people.ts`, the pictures in the bag follow them. Looks only: what a suit stops didn't change.
- **Shield** (the owner, 2026-12-28): of wood, iron or steel. **Made as in Minecraft** (the owner, 2026-12-30): six planks and one ingot at the top in the middle, no leather;
  the wooden one is planks only. **The Roman shield** (the owner, 2026-12-30) is tall, bent and red, with a brass rim and an iron knob: six planks, two iron ingots and a red cloth. As strong as the iron one, a matter of taste. Before: three ingots, three planks and leather. It goes into the **second hand** (F, Shift + click, or on phones a tap), so that
  the sword stays in the other one; it also works in the hand itself. Hold it up with the right button, when that has nothing else to do (eat, build, open, draw a
  bow), or with its own button on phones; a finger on that button also turns you. It stops everything from the front half, blows, arrows and bites, after a
  quarter of a second, and wears as much as it stops (90, 300 or 650), but not from blows under 3. Behind it you walk as slowly as when sneaking and can't hit.
- **An axe knocks a raised shield down** for five seconds; that blow itself is still stopped.
- As in Minecraft: all of the above. Different: three kinds, a blocked blow still pushes a little, and no pattern of your own (TODO 33).
- **Second hand** (all things since 2026-12-29; first only shields): the right button uses the thing in the right hand; when that can't do anything there,
  the one in the second hand: torches and blocks are put down, food is eaten, seeds are sown, animals are fed. F swaps the two hands. Not from there: the bow,
  buckets and tools. What you pick up fills a pile of the same kind there first.
- **What the others see:** the thing in your hand, your arm when you hit or dig, a bow being drawn, the shield in your other hand, whether it is up, and your armour. The browser only says which place of the
  hotbar is in the hand; the server looks into the real bag, so nobody can pretend.
- **Villagers** have 20 health and heal. The first blow is only a warning in the browser: hit again to mean it. Each village remembers for each player:
  after one blow its traders ask half as much again and pay less, for about 3 minutes; after a killing they don't trade for about 18
  minutes and are dear for 15 more. The others can still trade. Everybody reads in the chat who killed whom. Two game days later somebody new, with the same name,
  stands in that place, so no village stays empty for good.
- `server/fight.ts` decides all of this; the browser only shows it.

### Experience (the owner, 2026-12-31)

As in Minecraft, so that the smith is not only for the rich: a violet bar "Level 7" beside health and food fills, and the smith takes levels as well as coins (3, 6 and 10 for the three steps, whatever the thing is made of).

| What | Points |
|---|---|
| Ores that give something themselves | coal 0–2, sulphur 1–3, emerald and diamond 3–7 |
| Taking things out of a furnace, each | copper, iron and steel 0.7, silver 0.8, gold, nickel and nickel steel 1, food 0.35, everything else 0.1 |
| Animals | tame ones 1–3, wolf and boar 5, bear 10; young ones nothing |
| Two animals you fed have young | 1–7 |
| Selling to a trader | 1 for every 4 coins |

- Levels grow as in Minecraft: level 3 is 27 points, 6 is 72, 10 is 160, 20 is 550, 30 is 1395.
- **Different from Minecraft:** no balls of light to pick up, it is yours at once; when you die **all of it** waits in the grave with your things (there most of it is lost), or you keep it, as the rule about dying says.
  Killing players or villagers gives nothing. Nothing else costs levels, mending neither.
- `src/sim/learn.ts` has all the numbers; the server gives the points (`earn` in `server/survival.ts`), a furnace keeps its own until somebody takes something out.

### Better tools at the smith (the owner, 2026-12-31)

Instead of enchanting: the smith in a village has a second page, "Make better", and improves the thing in your hand or bag **for coins and levels** (see above), in up to three steps each:

| What | Each step | For | In Minecraft |
|---|---|---|---|
| Sharper / Faster | hurts 1 more / digs 20 % faster | sword, spear / pickaxe, axe, shovel | Sharpness, Efficiency |
| Lasts longer | 30 % more use | everything that wears | Unbreaking |
| Stronger shot | arrows hurt 1 more | bow, crossbow | Power |
| Quicker | draws or loads 15 % faster | bow, crossbow | Quick Charge |
| Harder push | throws people 3 blocks a second harder, animals a block further | sword, spear, bow | Knockback, Punch |
| Good loot | a quarter more chance that each kind of thing an animal leaves is one more | sword | Looting |
| Fighter's edge | hurts wolves, bears, boars and players 2 more, nobody else | sword, spear, axe | (Smite) |

**Only two kinds on one thing**, and they stay: one has to choose. Mending two things keeps the two best kinds of both, and diamond tips keep what was there. No luck, no books.

**The last step also takes something rare** (the owner, 2026-12-31), so that coins alone never make the best things: sharper or faster 2 silver, lasts longer 2 steel, stronger shot and quicker 1 gold,
harder push 3 sulphur, good loot 1 emerald, fighter's edge 2 boar tusks (`RARE` in `src/sim/smithing.ts`). The window shows it from the beginning.

The first step costs by material, the second twice, the third three times as much; good loot and fighter's edge cost half more, and so does everything in a village that is angry with you:

| | Wood | Stone | Copper | Bow | Iron | Crossbow | Steel | Nickel steel, diamond | Diamond-tipped |
|---|---|---|---|---|---|---|---|---|---|
| First step | 4 | 6 | 10 | 14 | 16 | 20 | 28 | 45 | 60 |
| All three | 24 | 36 | 60 | 84 | 96 | 120 | 168 | 270 | 360 |

(Shears 10, leather armour 8.) Improved things carry small marks in the bag. The list is `BETTER` in `src/sim/items.ts`, two bits for each kind in the fourth number of a thing: only add at the end.
Rules in `src/sim/smithing.ts`.

## Fire, campfires and TNT (the owner, 2026-12-31)

TNT was called powder keg until 1 January 2027 (the owner); it still looks like a keg, and in the code and in saved worlds it is `powder_keg`.

The owner chose the way Minecraft does it: **fire spreads** and can burn a forest or a wooden house down for good.

| Thing | Made of | What it does |
|---|---|---|
| Flint | gravel, one time in ten instead of the gravel | — |
| Flint and steel | flint, steel ingot | 64 uses. Lights campfires and TNT, and makes a fire on anything solid or beside anything that burns |
| Campfire | 3 sticks, coal, 3 logs of any kind | Light 15. Roasts up to four pieces of food, 15 seconds each. Hurts who stands in it. A shovel puts it out |
| TNT | 4 sulphur, 4 planks, coal | Four seconds after it is lit it blows a hole and hurts everybody near |

- **What burns:** logs, planks and all that is made of them, leaves, cloth, carpets, hay, thatch, bookshelves, coal blocks, ivy, grass, flowers and bushes. **Never** crates, barrels, chests, beds, signs and
  doors, so nobody loses what is in them; nor crops and saplings. What burned leaves nothing.
- **How far:** measured on the real land: a fire in a meadow takes a few flowers and goes out; in a forest it takes 600 to 1800 blocks and gets 20 to 35 blocks far, then goes out by itself after 7 to 14 minutes.
  At most 300 flames at once, and only within 96 blocks of a living player; elsewhere fire stands still.
- **Putting it out:** hit the flame, build in its place, or water. **People** in fire lose 1 a second and burn 6 seconds longer; water ends it. Animals flee from it.
- **TNT** is also lit by fire, by other TNT, and by a plate, lever or button within 2 blocks: a trap. Vault stone, vault chests, graves and obsidian stay whole; what is in a crate falls out. Every other
  block that breaks drops, as in Minecraft. The rule about players fighting holds for TNT too.
- **Lava lights wood** (1 January 2027, as in Minecraft): something that burns and lies beside lava, or up to two blocks above it, catches fire after about a minute, sooner if there is much of it. Only what somebody put there, or what lava ran to: what the world
  was made with stays whole. Not when the rule says that fire doesn't spread.
- **Villagers** (1 January 2027, the owner chose B, 1 and X) jump up when fire or lava comes beside them, run to the nearest safe place (up to 14 steps), and go home four seconds after it is over. Who stood in the flames loses 1 a second and burns 6 seconds longer;
  who can't get away is dead after about 20 seconds, and somebody new comes after two days. They don't trade meanwhile. When their bench is gone they stand until one is there again. A village blames the player who lit the flame with their own hand, like a blow (and
  like a kill when somebody dies); nobody is blamed for fire that spread, or for lava. In Minecraft they run about without a plan. Code: `server/folk.ts`, tests in `test/folk.test.ts`.
- **Settings for whoever runs the server:** fire *burns everywhere* (at first), *not in villages*, *doesn't spread*, *no fire*; TNT *everywhere*, *not in villages* (at first), *off*.
- **How it looks** (1 January 2027, the owner chose C of the options): the flames are drawn by the shader, so they move all the time and no two do the same; they stand around the burning block and up the wall beside them, throw sparks that glow
  and rise, and a little smoke. Campfires too. Within about 14 blocks you hear it crackle. The flames are `flame()` in `src/render/renderer.ts`, sparks and smoke `smolder` in `src/render/chips.ts`, which only looks near the eye.
- **Different from Minecraft:** a campfire has to be lit; TNT stands still while its fuse burns (there it falls), and breaking it in time puts it out; doors and trapdoors don't burn; there is no rain to
  put fire out.
- Rules in `src/world/burns.ts` (what burns) and `src/sim/fire.ts` (spreading, explosions), tests in `test/fire.test.ts`.

## Horses and ropes (the owner, 2026-12-31)

| | Rule |
|---|---|
| Where | Wild herds of 2 to 5 on the plains, in about one of nine squares of 48 x 48 blocks. Seven colours, a herd mostly has one |
| Each is different | 7 to 12 blocks a second (running on foot: 5.8), jumps 1.3 to 3.7 blocks high. Most are in the middle. You are told when you sit down |
| Taming | Get on (click or tap). It bucks for 2 to 4 seconds and throws you off, or lets you stay. The chance begins at 0 to 20 in a hundred and grows by 10 with every try; an apple or a carrot gives 10, wheat 5 |
| Saddle | 3 leather and an iron ingot, as in new versions of Minecraft (1 January 2027). Farmers also sell it, for about 24 coins, and some lie in the chests of ghost towns. Click a tame horse with it. Without one the horse goes where it wants |
| Riding | Stick or W A S D. It walks up single blocks by itself. **Hold ▲ or Space and let go to jump**, longer is higher (full after 0.8 seconds). ▼ or Shift gets off |
| Taking things off | Sneak and click with an empty hand: the saddle. A click on an animal with a rope: the rope |
| Food | Apples, carrots and wheat heal it (24 health). Two tame ones that were fed a carrot have a foal: about like its parents, sometimes better than both, and tame. Grown up after 20 minutes |
| Rope | Five pieces of cloth make two. Works on horses, cows, sheep and chickens: click one and it comes along; click a fence and it is tied there. Breaks at 12 blocks and then lies on the ground |

- Falling hurts half as much, horse and rider alike. Riding makes nobody hungry. Weapons work from the saddle, also the running stab of the spear; nobody can hit the horse they sit on.
- **Its head** (1 January 2027): with something in front of it a horse lifts its head and draws in its chin, so that it is in no wall (`liftOf`, only a picture; in Minecraft the head goes into the wall). The horse you ride holds its neck low, and with a
  weapon in the hand you see through it: it stood right where one aims.
- **Different from Minecraft:** a saddled horse stays where you left it; it swims (slowly) instead of throwing you off in deep water; you are told its speed and jump in numbers; it needs room for the rider's head too (2.4 blocks high, 1.2 wide);
  no horse armour, no donkeys, mules or chests on a horse; carrots and apples do what golden ones do there.
- **On a phone** a tap on a horse gets on; with a sword, an axe or a spear in the hand a tap hits it, as with every animal.
- **How it works:** the rider's browser moves both with the body of `src/sim/player.ts` (`mount`: bigger, faster, steps of one block) and the server puts the horse where its rider is; wild ones and those without a saddle are moved by the
  server, and the rider with them (`server/horses.ts`). What makes a horse special is in `src/sim/horse.ts`. Saddles and ropes are saved together with the bags. Tests in `test/horse.test.ts`.
- Land is made at about 32 columns a second with the two workers of a phone on this machine; the fastest horse needs 13. On a phone more than about 2.5 times slower the horse stops now and then at the edge of the land until it is there. Not measured on a real phone.

## Minecarts (the owner, 2026-12-31)

| | Rule |
|---|---|
| Making one | 5 iron ingots, as in Minecraft; it is put on a rail |
| Riding | Click or tap it. W or the stick forward pushes, S or back brakes, Shift or ▼ gets out |
| Speed | Pushed 6.5 blocks a second on the level (running is 5.8), 2.5 uphill; downhill it rolls by itself, up to 8 |
| Without a rider | Walk into it to push it; it soon comes to rest. Carts push each other |
| Taking it off | 3 blows by hand, one with a sword; also when its rail is gone. It lies there as a thing |

- **Rails go up and down hills** by themselves when one lies a block higher than the next (state `climb`, one more than the old rails had, so all old ones keep their meaning). Curves are always level. The rails in old mines work too.
- **Different from Minecraft:** pushing is much stronger, because there is no powered rail (there W hardly moves a cart, and uphill needs powered rails, gold and redstone); the view turns with the cart in curves, so that nobody has to steer
  the view on a phone; at the end of the line a cart stops in the middle of the last rail (1 January 2027: before, half of it stood in the wall behind) instead of running onto the ground; who gets out doesn't push it away; it doesn't push animals or players; no carts with a crate, furnace or hopper; animals don't ride.
- Two rails that cross: a cart stops there. Carts stand still when nobody is within 96 blocks.
- How they roll is one file for both sides, `src/sim/cart.ts`: the server decides (`server/carts.ts`) and speaks twice a second, the browser rolls them on in between with the same rules, so a ride is smooth. Tests in `test/cart.test.ts`.

## Boats (the owner, 2027-01-01)

| | Rule |
|---|---|
| Making one | 5 planks of any wood, as in Minecraft. Aim at water (or the ground) and put it there |
| Rowing | Click or tap it. W or the stick forward rows, S back, A and D or the stick sideways turn it, and the view turns with it. Shift or ▼ gets out, onto land if there is some beside it |
| Speed | Up to 8 blocks a second on water (running is 5.8), and it glides on for a while; hardly a crawl on land |
| Two in it | The first one steers. When that one gets out, the other one steers |
| Without a rider | It floats, and running water takes it along |
| Taking it up | 3 blows by hand, one with a sword. It lies there as a thing |

- **Water lilies** give way and lie there as things. Falling into water in a boat does no harm.
- **Different from Minecraft:** one look for every wood; one doesn't bump into a boat and can't stand on one, boats go through each other; animals don't ride; no boat with a chest; a phone steers with the stick, not with two paddle buttons.
- Whoever steers moves the boat with their own body (`Mount.boat` in `src/sim/player.ts`, the numbers in `src/sim/boat.ts`), as on a horse; an empty one is moved by the server (`server/boats.ts`). Tests in `test/boat.test.ts`.

## Farming and breeding (built 2026-12-29, moved forward from milestone 7; numbers chosen by Claude, the owner may change any of them)

- **Fields:** a hoe turns grass, dirt or path into farmland. Water within four blocks makes it dark and wet; dry and with nothing on it, it becomes dirt again
  after a few minutes, under a block at once.
- **Crops:** wheat, carrots and potatoes, in eight steps, about 20 minutes on wet farmland (a day) and twice as long on dry. They need the open sky (glass is fine)
  or a lamp close by. They also grow while nobody is near.
- **Where they come from:** the farms in every village, and tall grass gives wheat seeds one time in eight. Carrots, potatoes, seeds and bread are also in the crates of village houses.
- **Harvest:** ripe wheat gives one wheat and 1 to 3 seeds, ripe carrots and potatoes 2 to 5; unripe ones only give back what was sown. Three wheat make a bread.
  Potatoes are baked in the furnace.
- **Breeding:** cows and sheep eat wheat, chickens eat wheat seeds. They run after whoever holds that. Two that were fed go to each other (a heart shows above them)
  and have a young one, which is grown up after 20 minutes; feeding it takes a tenth off that. The parents rest five minutes. With 30 of a kind around, no more.
  The young drop nothing when killed.
- **Shears** (2026-12-30): two iron ingots. A right click or a tap on a sheep gives one to three white cloth and hurts nobody; the sheep stands there bare, and its wool
  is back after ten minutes. A bare one leaves no cloth when it dies. They also cut leaves (always the leaves themselves, no sticks or saplings), cobwebs, ivy, cloth and
  carpets quickly. 240 uses. Different from Minecraft: the wool grows back by time, not by eating grass, and it is always white.
- The browser asks, the server decides (`server/survival.ts`, `server/animals.ts`); fields, crops and young animals are saved.
- **As in Minecraft:** hoe, seeds from grass, water four blocks away, eight steps, wheat to bread, breeding with a rest of five minutes and young for 20.
  **Different:** nobody tramples a field; farmland is a whole block high; no bone meal, melons, pumpkins or beetroot; no eggs or milk; boars and
  wolves can't be fed or tamed; carrots and potatoes aren't needed for any animal.
- **In designs** farmland and crops are ordinary blocks, and crops are put down ripe.

## Water, light and things on the ground (built 2026-12-25 and 26)

- **Water and lava flow.** Was missing from the plan. When something next to them changes they run down and sideways (water 7 blocks,
  lava 3 and slower) and dry up when the source is gone. Water on lava makes obsidian or cobblestone. **Buckets** (iron) carry
  both. The hell well needs this: players make its obsidian by pouring water on lava. Lakes and seas nobody touches stay still.
  Bucket: 3 iron ingots; only springs can be scooped, not running water; between two springs a new one comes up. Running water takes you along and
  washes torches, rails and flowers away. Not on `--build` servers and not in the designer.
- **Recipe book in the game** (moved forward from milestone 11): a button in the bag and at the workbench, one tap fills the grid.
  What you can make now comes first; for the rest it says what is missing.
- **Light in mines and caves:** a torch about every 12 blocks in mines (before: 35), and since Dec 26 (the owner's choice D) two things from real caves:
  **glow moss**, soft green on floors and walls, with golden glowing tips on stalks on floors (the owner liked the worms, not the flat yellow blobs of the first version), and **glow-worms**, blue-green with hanging threads, on ceilings (like Waitomo in New Zealand), in
  patches in caves and mines. It can be dug by hand and put on any wall as a lamp.
- **Light in the hand** (the owner, 2026-12-30; Minecraft has nothing like it without mods): a torch, lantern, glow moss, glow-worms, amethyst crystal or a bucket of
  lava lights up what is around you, from either hand, as strongly as when it stands there. It stops at walls, and others see it (the four nearest at once). Only for
  show, drawn by the graphics card (`src/render/handLight.ts`): the server and the rules don't know it, and things lying on the ground don't shine. In the
  designer the thing chosen in the bar shines.
- **Dug things pop out** and lie on the ground until you come within 2 blocks. What falls into lava is gone.
- **Things you hold or drop** (2026-12-26): their picture cut out of a thin board, every pixel with edges (`src/render/itemMesh.ts`). Before, three flat
  copies one behind the other. Finer 32 × 32 pictures were an option for later; real 3D models were not chosen.
- **A full bag** says so once for each thing lying there, at most every 15 seconds; things on the ground are gone after 15 minutes. While nobody plays, that time stands still.

## Blocks for the villages (2026-12-28, the owner)

Made before the real world begins, because a kept world remembers the houses it began with, so they had to be there while the designs are finished.

- **Bell:** stands in a frame or hangs. Use it: it rings for everybody within 100 blocks. Every ring changes a hidden state of the block, so the
  ordinary message about changed blocks carries it, also on `--build` servers.
- **Lantern:** stands or hangs, a little brighter than a torch. Our own shape: copper roof and four small windows.
- **Sign:** on a wall or on a post, with **pictures instead of writing** (blank, coin, bread, hammer, sword, bed, arrow left, arrow right); using it shows
  the next one. A block has room for 6 bits of state, not for text; pictures also work in designs and need no typing on a phone.
  **Your own words** (the owner, 2026-12-31), only in survival: putting a sign down, or using one, opens a small window with four lines of 15 letters and the pictures to choose from. The words
  are kept on the server beside the block and are drawn up to 26 blocks away. As in Minecraft anybody may write a sign anew. Designs and `--build` servers have only the pictures.
- **Trapdoor, table, chair** in all three woods. Tables side by side grow together. Nobody can sit on a chair yet (TODO 23).
- **Stone walls** of cobblestone and stone bricks: thick posts at ends and corners, smooth in between, too high to jump over. Since 2026-12-31 also of stone, marble,
  sandstone bricks, bricks, white and ochre plaster, and polished granite, basalt and limestone; six blocks give six.
- Bells, lanterns and signs come down when what holds them goes.

**More of them on 29 December**, for the same reason:

- **Chain:** iron links, standing or lying like a log; a lantern hangs from it. Two iron ingots on top of each other make four (Minecraft: one ingot and two nuggets make one).
- **Flower pot:** three bricks. Takes a flower, fern, dry bush, mushroom or sapling; use it again and you have the plant back. Not cactus or reeds.
- **Barrel:** 27 places like a crate, but looks different and stands or lies. Planks and slabs, as in Minecraft.
- **Hay bale:** nine wheat, and back into nine. It takes away 80 % of a fall, for animals too (since 2026-12-30), as in Minecraft.
- **Carpet** and **coloured glass** (blocks and panes) in all twelve colours. Glass is coloured **with cloth**, because we have no dyes: eight glass around
  one cloth make eight. It throws no coloured light. A carpet needs something below it and goes with it.
- **Grey and light blue** cloth: white with black or blue.
- **Stairs and slabs** of plain stone, plaster and ochre plaster.

## Blocks for vaults, tombs and ruins (2026-12-29, the owner)

- **Polished granite, basalt and limestone**, each with stairs and slabs: four of the rough stone give four.
- **Marble** (2026-12-30) is one picture of 4 x 4 blocks: its grey veins run on from block to block, over stairs and slabs too. A single 16 x 16 picture always
  looked like a pattern. It takes 16 of the 256 pictures (235 are used); pillars keep the calm marble without veins.
- **Pillars** of stone, limestone and marble, which stand or lie like a log: two stones, one above the other, give two.
- **Round columns** (the owner, 2026-12-31) of stone, limestone, marble and sandstone: three stones, one above the other, give three. The shaft is twelve sixteenths wide and round in
  small steps, which look like grooves. The foot and the head (a ring and a square slab) come by themselves where the column ends, so a single one is a small plinth or table.
  They stand or lie like a log. As with a fence, nothing hangs on their sides, no torch either. The square pillars stay. No new pictures. Nothing in the world uses them yet, only designs can.
- **Mossy stone bricks** with stairs, slabs and a wall: stone bricks and tall grass.
- **Chest:** 27 places like a crate, looks at whoever puts it down. Eight planks in a ring, as in Minecraft (the owner, 2026-12-31; before: seven planks, an iron and a copper ingot). A crate takes eight planks too, laid open on top (one place empty in the middle of the top row); it holds the same as a chest and is the cheap look for storerooms. Only vault chests have a lock.
- **Health and food as pictures** (the owner, 2026-12-31): ten hearts and ten foods above the hotbar, two points each, halves shown; food empties from its left, as in Minecraft. The level stands between them, experience
  is the thin line below. Our own pictures, drawn in `src/ui/signs.ts`. Hunger is a loaf of bread (the owner chose it on 31 December, out of five foods). Air is still a bar, armour a number in the bag.
- **Making things on a phone** (the owner, 2026-12-31): a tap on the product makes one and puts it straight into the bag, and says how many you have now; a finger that stays makes all of it. With a mouse it goes onto the
  mouse as in Minecraft, but into the bag when something else is there (in Minecraft nothing happens then).
- **Habits of a phone** (2026-12-31): the phone's back button closes the window that is open, then opens the menu, and only from there leaves the game. Turning to another app lets go of every button.
  While somebody searches in the recipe book, only what is found shows, for the keyboard covers half the glass. Held upright, notes appear above the thumbs, not on the chat.
- **Double chest** (the owner, 2026-12-31): two chests side by side that look the same way become one with one lid, one lock and 54 places, as in Minecraft. The left half comes first,
  whichever half you open. Each half keeps its own things: breaking one drops only what was in it, and the other stays as a small chest. Of three in a row the third is single.
  Whoever sneaks puts down a single one, or joins the very chest they click on the side of. Crates and vault chests never join. Chests that stood side by side before stay two.
- **Cobweb:** you walk through it at about a sixth of your speed and sink slowly, so it also breaks a fall. A sword cuts it fast. Five cloth give four.
- **Painted walls:** sun, eye, bird, boat and a border; the stripes above and below run on from one to the next. Polished limestone and flowers. Our own pictures.
- **Traps and locks** (the owner, 2026-12-30; built before milestone 9, so that vaults can be designed; the server decides all of it in `server/traps.ts`). **No wires:**
  a pressure plate or a lever works on what is near it.

  | Block | What it does |
  |---|---|
  | Pressure plate | While a person or animal stands on it, doors, gates and trapdoors within 2 blocks are open. Fires arrow slits within 6 blocks |
  | Lever | The same with a click, and it stays so |
  | Arrow slit | One arrow each time, straight ahead. Holds arrows like a crate; in a ruin it has 8 to 20. Hurts also where players may not fight |
  | Crumbling stone, rotten planks | Break half a second after somebody steps on them, whole again after 30 seconds. Animals are safe |
  | Vault chests, copper and gold | Open only with their own key, which is used up; from then on that chest is open for that player, for good. Everybody finds other things in it and nobody sees what is somebody else's. It is not filled again. Nobody can break one in survival |
  | Copper key, gold key | Can't be made, neither can the chests: they are for the ruins (now only with `/give`) |
  | Vault stone (2026-12-31) | Nobody can break it in survival, not with any tool; in the designer it comes and goes like any block. For a shell behind the walls of the vault ruins, so that nobody digs around the traps; no other structure has it. Can't be made |
  | Spikes | 3 health each time, and a fall on them hurts twice as much |
  | Fire bowl | As bright as a lantern |
  | Pedestal | Shows one thing. Click to put it there or to take it |
  | Clay jar | A tool smashes it, an empty hand takes it. In a ruin there may be coins, arrows, torches, seeds or copper in it |

  Different from Minecraft: there a dispenser needs redstone; here the slit is loaded the same way but needs only the plate. Crumbling floors and spikes are ours; the vault chest works like the vault of a trial chamber, but it stays a chest where you
  can also leave things.
  **Why a chest and no door** (the owner, 2026-12-30): first there were vault doors, but anybody could dig around them. Where a door stood in a saved design there is now such a chest.
  In a copper one: coins, always one piece of steel or a crossbow, and some iron, silver, gold or emeralds. In a gold one: many coins, gold, diamonds and one thing of diamond. The legendary
  weapons come with milestone 9.
  While designing, doors and levers simply open; the traps work only in survival. To try a design with its traps: a server with `--test`, then
  `/design example-vault 3` puts it north of you, 3 blocks deep. `example-vault` (made by Claude, 13 × 46) shows every one of these blocks at work, one room after the other; it is
  not used in any world.
- **Iron door, iron trapdoor, button** (the owner, 2026-12-31): the iron ones don't open by hand, only by what is near them: a button, a lever or a pressure plate within 2 blocks. A button does the
  same as a lever, but lets go after 1.5 seconds; it also fires arrow slits. In Minecraft a button works on the block it hangs on, here on everything near, like all our traps.
  Six iron ingots make three doors, four a trapdoor, one stone a button.
- **Bare logs** (the owner, 2026-12-31): an axe used on a log takes the bark off, as in Minecraft, in all four woods. They give planks like the others, and hold leaves.
- **Sarcophagus:** two long, laid down like a bed. Only to look at; one stands in every Egyptian tomb. **It can't be made** (the owner, 2026-12-30; before, for a gold
  ingot and limestone), so the builder can pay 50 coins for one: with a recipe, buying gold and selling these would make everybody rich.

## Clothes (the owner, 2026-12-30)

Everybody chooses a shirt (12 colours), trousers (8) and hair (8), **when joining or at any time in the settings**; the others see it at once, and the name in the chat and
over the head gets the colour of the shirt (made lighter when it would be too dark to read). Who never chooses gets colours from their name, as before. `src/sim/clothes.ts`; kept with the account
(`look` in the table `players`). The skin is still the same for all.

## Shiny metal (the owner, 2026-12-29)

Blocks of metal, diamond and emerald, and the metal in their ores, **mirror a simple sky, the ground, the sun and lamps**, and the shine moves as you walk. Painted stripes
were the other choice: they looked like glass. Coal stays dull. The mirror is made up (it never shows real blocks or people), and at night it nearly goes out so that metal
doesn't seem to glow. The same day the owner found it too bright and too jumpy: it is about a fifth darker, and sky and ground run softly into each other, so no pixel jumps
while you walk. Which points shine is in the alpha of the picture on the graphics card (`polish` in `src/render/textures.ts`, `polished` in the block shader). Tools,
ingots and armour don't have it.
**Colours** (the owner, 2026-12-29): silver is the brightest and whitest, so that nobody takes it for iron; nickel is a warm silver as a block and an ingot, and olive only in
the rock, where it would look like iron ore.

## Breaking blocks (the owner, 2026-12-30)

- Cracks begin in the middle of each side and grow to its edges, point by point (16 x 16, like the textures). Our own drawing: `crackPixels` in
  `src/render/chips.ts`, the same on every block. They lie on the shape that is seen (stairs, fences), not on a full cube.
- While digging, small pieces in the block's own colours drop off the side being dug; when it breaks, 28 fly off (10 for small things like torches). They
  fall, stop on blocks and shrink away. Never more than 260 at once, none beyond 28 blocks, so phones keep up.
- Others see the pieces of a broken block, not the cracks before (that would need messages all the time). Pieces are only for show: nothing is sent or saved.

## How often it draws, and the sun (the owner, 2027-01-02)

- **At most 60 pictures a second** (`src/pace.ts`), also on faster screens: that saves battery and heat. Settings, Graphics: 60 (at first), 30 or no limit. The game itself always counts 60 steps a second, so nothing
  gets slower or faster. On a 144 Hz screen 60 doesn't divide evenly, so the pictures come a little unevenly there; "No limit" is even.
- **The sun, the moon and their light glide** at every picture. Until then they jumped by half a degree, every two seconds by day.
- **The shadows still move in those steps** (`cast` in `src/render/sky.ts`), because each step draws them all again. Offered and left out: steps four times smaller, and blending from one step to the next.

## Telescope (the owner, 2026-12-30)

- Two copper ingots and two glass. Hold the right button, or on the phone a finger, and look through it: six times closer, in a round picture, and it turns six times slower.
  The others see it at your eye.
- **It also loads land:** only a narrow strip where you look, 512 blocks far on a PC, 384 on a phone (`look` in `src/stream.ts`), nearest first; the haze moves back as the land
  arrives. On the VM it takes about 5 seconds. The strip stays for 20 seconds after you put it down, at most 420 columns.
- Like Minecraft's spyglass in the hand; that one needs an amethyst and shows nothing beyond the usual view distance.
- Simplified: people and animals further than about 70 blocks are not drawn, so it shows land and buildings only. It is there only in survival.

## Counting what everybody does (the owner, 2027-01-02)

The server counts from the first day of the real world, because what isn't counted is lost for good. **Nobody sees any of it yet**: the page for each player and the achievements
come after 3 January (TODO.md, 68). It is in `server/deeds.ts`, in the table `deeds` of the database: player, what, how much, and when for the first time.

- **Counted:** time, distance (on foot, swimming, by horse, boat and minecart), deaths by cause, coins earned and spent; and each kind separately: blocks dug and placed, ores won, ripe crops,
  things made, mended, melted, roasted and eaten, goods sold and bought, improvements at the smith, animals, villagers and players killed, animals tamed, bred and shorn, vault chests opened, nights slept through.
- **Only the first time:** every thing somebody has had, every climate they have been in, and every single structure they stood in, with its place: village, ghost town, castle, lost city, tomb, mine, crater, geode, shipwreck.
  A buried treasure counts when its chest is opened.
- **Time** stands still for whoever has done nothing for five minutes. Distance is along the ground, not up and down.
- **Saved together with the bags**, so a crash or a full disk neither loses nor doubles anything.
- **The words are stored** (`dug:iron_ore`, `died:lava`): never change one, only add. Totals are not stored: they are the sum of a kind.
- Simplified: what somebody digs, puts down and digs again counts each time (iron ore too, as it drops itself); what is broken by fire, TNT, water or falling sand counts for nobody; who lit a fire gets no
  kill for a player or an animal that burns in it (for a villager they do); fossils and spider nests are not "found", but fossil bone, cobwebs and spiders are counted.

## Banning, and the code for joining (the owner, 2027-01-01)

In the settings, "Players", only for whoever runs the server: the code with "Copy" and "New code", and everybody who has an account, with "Ban" (a second tap confirms) or "Let back in".

- **A ban** throws them out at once on every device; their login ends and they can't log in again. Bag, place, buildings and experience stay for when they are let back in.
- **A ban also makes a new code**: with the old one they could simply join under another name. Letting somebody back in doesn't.
- **Different from Minecraft:** buttons instead of `/ban` and `/pardon`, because typing is slow on a phone; no reason is given, and no internet addresses are blocked (phones change theirs often,
  and others may share one). Throwing somebody out for a moment (`/kick`) and closing the door for everybody new were offered and left out.

## Where players start (the owner, 2026-12-27)

About **200 blocks from the first village**, so that finding it is the first adventure: everybody next to each other, on dry, open, fairly
flat land, not at a cave or a mine, from where you can walk to the village. You look in a random direction, and the first line in the chat
says that there is a village about 200 steps away, but not where. Whoever dies without a bed wakes up there too, so beds matter.
`WorldMaker.start` works it out from the seed (tested in 12 worlds: 185 to 214 blocks). 100 blocks was the first idea: too close, phones see 112.
**In green country (the owner, 2026-12-29):** the first village is never in a desert or beside one, and there are woods around it and around the place where you start:
without trees there are no tools. Before, the world `lorcraft` began in a desert without a single tree within 100 blocks. In 36 worlds there were at least 48 trees within
50 blocks. Only where you begin follows this rule: the land and all other villages stay as they were.
In the designer's worlds and on `--build` servers you still start in the village.
**Nobody can look up the map (the owner, 2027-01-01):** the name of a world is its seed, so the server draws a secret one by lot (24 letters) and never prints it. What remains: every browser makes the land
by itself and has to be told the name, so whoever digs in the browser's developer tools can find it. Only land made on the server would close that (more work for the server, more data; not planned).

## Sounds (decided 2026-12-23: bare minimum)

The players hardly listened to sounds on the SMP, so v1 has only the sounds that tell you something you might miss:
block break and place (one click each), hitting and getting hit, a wolf growl or bear roar nearby (danger behind
you), and death. No music, no footsteps, no sound per block type. About 1 hour; more can come in polish (milestone 11).

## The first hour matters most

The builder and the fighter are Minecraft veterans and will compare the first 30–60 minutes with it. Late features (hell,
castles, electricity) can come later; the first-hour loop must feel finished: moving (walk, jump, sprint, swim),
instant breaking and placing, a good-looking world at spawn, wood → tools → copper and iron → furnace → coins →
traders, a village near spawn, food, beds, clear death rules, chat, and no lag. The first-hour essentials
(bare-minimum sounds about 1 h, animals 4–7 h (crops: built 2026-12-29), beds 1–2 h, death rules 1 h, chat 1–2 h) are in milestone 4.

## Structures

Rule: the overworld stays realistic; fantasy lives in hell. We copy no Minecraft looks or names. Milestone
numbers refer to [plan.md](plan.md).

### Overworld

Decided 2026-12-22 after scoring each structure on the players' wishes, how often it's found, usefulness and cost.

| Minecraft structure | Our version | Milestone |
|---|---|---|
| Village | **Kept:** villages with simple villagers who stand or sit, and traders (see "Villages and NPCs") | 4, 5 |
| Trial chamber | **Vault ruins:** traps and puzzles give keys; each player can open each vault once; reward: a legendary weapon or rare metal | 9 |
| Mineshaft | **Abandoned mines:** leftover ore, old tools, collapsing supports; **railways in the tunnels** (see below) | 2 |
| Desert pyramid | **Egyptian-style tombs**, built 2026-12-30: a "valley of the kings" in deserts, tomb doors cut into the cliffs; inside, painted corridors and a burial chamber with a sarcophagus and gold. No pit trap. See "Egyptian tombs" | built |
| Buried treasure | **Built 2026-12-28:** a chest two blocks under a beach, marked by a small stone cairn. No maps. See "Shipwrecks and buried treasure" | built |
| Shipwreck | **Merchant shipwrecks** with coins (no treasure maps), built 2026-12-28 | built |
| Woodland mansion | **Abandoned castles**, built 2026-12-31. See "Abandoned castles" | built |
| — | **Ghost towns**, built 2026-12-31: villages everybody left. See "Ghost towns" | built |
| Fossils | **Fossils** that traders buy (1 coin a bone, since 2026-12-29) | 2 |
| Geodes | **Geodes, crystal caves, meteorite craters** (craters are the nickel source) | 2 |
| Ancient city | **Lost city** on the surface, taken back by the forest: **five pyramids**, a big one with the gold and silver and four around it (decided by the owner and built, 2026-12-28; before that: one underground city, above hell). See "The lost city" | built |
| Pillager outpost | **Dropped** (bandit camps: PvP is the combat) | — |
| Jungle temple | **Dropped** (lost temple) | — |
| Trail ruins | **Dropped** (dig sites) | — |
| Ocean ruins | **Dropped** (sunken harbours) | — |
| Dungeon | **Dropped** (smugglers' stash; on the SMP, dungeon chests were left unopened) | — |
| Desert well | **Dropped** (oasis wells) | — |
| Ruined portal | **Dropped** (old miners' shafts; abandoned mines already cover it) | — |
| Ocean monument, stronghold, witch hut, igloo | **Dropped** | — |

Saves about 25–40 hours compared with the full list.

**Mines are hard to find from above (the owner chose "C", 2026-12-27):** they were too easy to spot. Only about one mine in three has a shaft up to
daylight (5.6 per km², about 5 within 500 blocks of a village), and of its hut only a few posts, some old boards and a hole in the grass are left. The only open cell
is the ladder's, so whoever steps in slides down instead of falling. The other mines are found through caves or by digging. Villagers only tell of
mines that have a way in. Before: 15.6 shafts per km², about 14 within 500 blocks of a village.

**Mine railways (asked for by the owner 2026-12-25, built; carts to ride come later):** old tracks along the mine tunnels, with gaps and a few
broken pieces, and a rail block that players can use. **The rail block and the tracks must be in before the real world begins**: only changed
blocks are stored, so later tracks would also appear in mines that players know, and be cut off where they have built or dug. Mine carts to ride can
come any time (milestone 11).

### How rare (proposal)

Three players explore little (on the SMP only about 0.64 km² was fully saved by Dec 14), so structures are denser
than in Minecraft. Counts are per 1 km × 1 km.

| Structure | One about every | Per km² | Where |
|---|---|---|---|
| Fossils | 100 m | 50+ | Underground |
| Geodes | 150 m | 30–50 | Underground |
| Abandoned mines | 150–200 m | 20–40 | Underground |
| Buried treasure | 300 m of coast | 5–10 | Beaches |
| Shipwrecks | 400 m | 3–6 | Coasts, ocean |
| Villages | 400–500 m | 3–5 | Plains, deserts, forests |
| Vault ruins | 600 m | 2–3 | Underground |
| Meteorite craters | 700 m | 1–2 | Anywhere, visible from afar (nickel must not be too rare) |
| Egyptian tomb valleys | one per desert | 0–1 | Deserts, up to 6 tombs each |
| Ghost towns | 1–1.5 km | 0–1 | Like villages |
| Castle | 2 km | 0.2 | Hills (the owner, 31 December 2026: before it was 3–4 km and 0.07 per km², too rare for three players) |
| Lost city | 2.2 km | 0.2 | On fairly flat green land, 180 blocks or more from any village, ghost town, castle or crater |
| Hell: demon markets / citadels | 500 m / one per layer | 2–3 / 1 | Hell |

Guaranteed start: a village near the start, and one vault ruin, one crater and one open mine within about 1 km of it (tested on 12 worlds).

As built in milestone 2, measured over 12 worlds, per km² including the sea: fossils 75, geodes 44, mines 19, villages 2.9,
shipwrecks 2.8, buried treasure 2.5, vault ruins 1.6, craters 0.8, ghost towns 0.4, tomb valleys 0.3, castles 0.1 (since 31 December 0.2: over 16 worlds the nearest is 330 to 1630 blocks from the first village, usually about 880). Lost
cities 0.2 (28 December): in 16 worlds the nearest was 650 to 2000 blocks from the first village, usually about 1200.
Shipwrecks since 28 December 2.0 (only where the sea floor is flat enough) and treasures 2.6; in 4 worlds the nearest of each was 250 to 460 blocks
from the first village.

### Reserved sites (decided 2026-12-23)

Because the real world is kept, structures finished after the break would otherwise only appear far from explored
land. So in milestone 2 the generator already picks every structure site (where each vault ruin, shipwreck, tomb
valley and so on will go), with a size limit. As built: a site follows from the world's seed alone, so nothing has to be
stored, but the rules in `src/gen/sites.ts` must never change once the real world exists. When a structure type is finished later, the server
builds it into the existing world at its saved sites: always for underground ones (vault ruins: solid
rock nobody has dug through), and for surface ones only where players haven't built or dug (otherwise that site is
skipped). About 3–5 h, in milestone 2.

**How we know that the land stays the same (the owner, 2027-01-01).** Only changed blocks are saved, 16 x 16 x 16 at a time; all other land is made again
whenever it is needed. With a changed rule, houses would stand on a cut-off block of the old hill. So fingerprints of 400 to 500 pieces of land are compared (some of every biome, some of every kind
of structure and of every place kept free), with a list of where every structure is around the first village, and where players begin:

| Check | Which world | When |
|---|---|---|
| `test/land.test.ts` | A practice world with its own copies of the designs; also where villagers stand and what crates hold | `npm test` |
| `npm run sameland` | The real one, with the fingerprints its server took on the first day | At every deploy, before anything is built |
| The server itself | The real one, one piece in five and all lists | At every start; on other land it doesn't start |

It is a sample: something very rare outside the compared pieces could slip through. What players dig and build plays no part, because only freshly made land is compared. Whether a phone makes
the same land as the server is not compared either; the server refuses a change where the two differ.

Size limits (each design must fit its site):

| Structure | Site size (blocks, width × length × height) |
|---|---|
| Village house / shop | 9 × 9 × 10 (several per village) |
| Village church | 9 × 13 × 20 (one in every village, at the end of the north road, its door towards the square; decided 2026-12-27) |
| Vault ruin | 100 × 100 × 30, plus the entrance stairway (room to grow; whatever a design doesn't use is filled with stone). Since 2026-12-31 a shell of vault stone, one block thick, closes each place on all six sides, with normal rock and ore inside, so nobody digs there before the ruin is built (the owner); then the code puts the ruin inside and opens an entrance |
| Egyptian tomb (one of 3–6 in a valley) | 15 × 25 × 10, cut into the cliff |
| Merchant shipwreck | 10 × 30 × 12 |
| Buried treasure | 3 × 3 × 4 (chest plus cairn) |
| Ghost town | the same as a village |
| Abandoned castle | 40 × 40 × 30 |
| Lost city | pyramids up to 30 × 30 × 40 (the middle one) and 20 × 20 × 40 (the four around it) |

**Spare places** (the owner, 2026-12-29), for ideas nobody has had yet. Nothing stands there; the land is only made ready. A new kind of structure goes into one of them:

| Kind | Room | About how many per km² |
|---|---|---|
| Big | 36 × 36, level, no trees | 0.9 |
| Small | 16 × 16, level, no trees | 3.2 |
| On a mountain | 16 × 16 on a high top | 0.5 |
| In the rock | 48 × 48 × 20, whole rock, no caves or mines | 1.7 |
| Sea floor | 24 × 24, nearly level | 0.7 |

They keep away from every other site and from each other's ground. Like all sites on the surface, one where somebody has built is skipped later. New
**underground** kinds could also be added without them, but then caves and mines may run through the place.

### The lost city (decided and built 2026-12-28)

- On the surface, so it had to be there before the real world begins. About 96 blocks across, flat, in plains, woods or spruce forest. `src/gen/city.ts`.
- All five pyramids are the owner's `maya-pyramid` (20 × 20 × 8). The middle one stands on a base of four more layers that carries its steps and
  stairs on, so it is 28 × 28 and 12 high. **Gold and silver blocks only in the middle one** (the owner); in the other four they are cobblestone.
- A pyramid stands **on** the ground: the lowest layer of its design is the first one above the grass. (For houses the lowest layer is the floor, level
  with the ground.)
- The code adds what lies between them: a worn square with broken pillars, streets, up to twelve ruined houses, trees, and moss, grass and ferns on the
  pyramids. The design itself is not changed.
- **All five are solid** (the owner, 2026-12-29), like the base of the big one: only the rooms with something in them stay open, the one with lava, water and torches
  and the one with the crates. The code fills every closed hollow without treasure (`filled` in `src/gen/city.ts`); the design keeps its hollow.
- No pyramid has an open way in (confirmed by the owner, 2026-12-28): you have to dig. Inside are the lava, the water and the crates of the design.
- Crates: gold, silver, emeralds and diamonds in the big pyramid; copper, iron, coal, food and now and then an emerald in the rest.
- No larger design for the middle and no ruined houses of the owner's own: the city is good as it is (the owner, 2026-12-28).
- `4thofmayapyramid`, `partofship`, `stones`, `small-tower`, `larger-tower` and `partofcastle` were only helpers for copying while building (the owner):
  they never appear in the world.
- Simplified: nobody lives there and nothing guards it.

### Shipwrecks and buried treasure (built 2026-12-28)

- Both come from the owner's designs `ship` (7 × 26 × 11) and `treasure` (3 × 3 × 3), by name (`SHIP_DESIGNS`, `TREASURE_DESIGNS` in
  `src/gen/wreck.ts`). They change the sea floor and the beaches, so they had to be there before the real world begins.
- **The ship is saved whole; the code breaks it**, every one differently: holes in the wood, one mast end broken off, turned one of four ways, sand
  drifted in. What stands in it (crates, bed, table) keeps the floor below it, and nothing floats without a hold.
- A ship lies on a fairly flat piece of sea floor, 5 to 20 blocks under the surface, so one breath (15 seconds) is enough to reach it, and at least
  110 blocks from a village. About one in five has a mast that stands out of the water; the rest are found by looking down or diving.
- Crates in ships: coins, copper, cloth, iron, leather, arrows, apples, torches, some silver and now and then gold.
- The treasure lies two blocks under the sand. The only sign is a small pile of stones with a slab on top. In it: 12 to 30 coins, and usually gold,
  silver, emeralds or a diamond.
- **Seeing under water:** it was almost black a few blocks down. Now it never gets darker than about half as bright, at night less, and everything fades
  into blue about 46 blocks away.
- The treasure is a chest since 30 December (the owner). In the ship the two crates in the cabin are chests since 31 December (the owner), with the best of the cargo: coins, silver, often gold; those on deck
  stay crates. The code changes them, the design still has crates there.
- Simplified: one ship and one treasure design (enough, says the owner); no water inside stairs and slabs; nothing guards them.

### Abandoned castles (built 2026-12-31)

Moved forward from milestone 11 (the owner), so that they stand in the real world from its first day.

- From the owner's design `biggercastle` (30 × 30 × 12), by name (`CASTLE_DESIGNS` in `src/gen/castle.ts`): four towers, two gates, passages in the walls, a hall with a bedroom above. The older `castle` stays out.
- **Saved whole; the code makes it old**, every one differently: the top of one tower has fallen, holes in the walls, moss, cracks, cobwebs, ivy, tall grass in the yard, most torches gone, turned one of four ways.
  Doors, beds, tables and crates stay, and what they stand on. You can always walk to every crate (a test does).
- In its crates: iron, arrows, coins, steel, silver, bread, now and then gold or an emerald, and worn swords, shields, helmets and crossbows.
- They are rare: about 0.1 per km². In three worlds the nearest was 1200, 2300 and 2400 blocks from the first village. Nobody begins the game within 60 blocks of one.
- Simplified: one design; nobody lives there and nothing guards it.

### Ghost towns (built 2026-12-31)

Moved forward from milestone 10 (the owner), so that they stand in the real world from its first day. They use the places kept for them, about 0.4 per km².

- **The plan and the designs of a village** (long house, square house, church, well, stalls, farms); the code makes them old (`src/gen/ghost.ts`), every one differently: nearly half of the houses have lost their roof,
  most panes and half of the doors are gone, walls have holes, moss, cracks, ivy and cobwebs, fields are weeds, the roads are half grown over, trees stand between the houses, gravestones beside the church. No light anywhere, and nobody lives there.
- What has lost its hold is gone, so nothing hangs in the air; the bell still hangs in its church.
- **In the crates:** small things (coins, iron, copper, coal, cloth, leather, seeds). **One chest at the far end of the church** has the best: coins, silver, often gold, an emerald or a saddle, seldom a diamond.
- None within 200 blocks of a village, and nobody begins the game within 80 of one. In the world "lorcraft" the nearest is at X 211, Z 301.
- Simplified: nothing guards them; the houses are the same designs as in villages.

### Egyptian tombs (built 2026-12-30)

- From the owner's design `egyptian-tomb`, in a changed copy, `egyptian-tomb-2` (15 × 24 × 8), by name (`TOMB_DESIGNS` in `src/gen/tombs.ts`). The copy has a door in the
  front instead of stairs from above (the owner chose the cliff), brick instead of loose sand, and no holes under the floor. The first one stays out of the world.
- **How the code reads the design:** the first row is the front with the door in it, the lowest open place there is the way in. **Plain sand means "the hill"**: there the
  land stays as it is, so the tomb needs no block of its own for that.
- Up to six tombs in a valley (in more than half of them four or more; 2 of 78 valleys had none), each turned the way its cliff faces. The hill must hide the whole tomb. The front stands where the cliff is as high as the
  wall, and a court is cut before it, open to the sky. You can always walk to the door; none is beside a cave mouth, a mine shaft, a town or another tomb.
- In 10 worlds the nearest valley was 400 to 2500 blocks from the first village, usually about 1300. The place of the valleys (`sites.ts`) has not changed.
- **One torch only**, in the storeroom, where somebody seems to camp (a bed, a table, supplies). Torches that burn in a closed tomb made no sense (the owner asked). Bring your own.
- **Gold only in the chest and in the two crates hidden under trapdoors**: gold, silver, coins, emeralds, now and then a diamond in the chest. The other crates and barrels
  have supplies: cloth, bread, torches, copper, leather, arrows, coal.
- Simplified: one design, so all tombs are the same inside; no pit trap, nothing guards them, and the sarcophagus can't be opened.

### More that grows wild (built 2026-12-28)

It changes the land, so it had to be there before the real world begins. The rules are Minecraft's where there is something like it, the looks are ours.

| Plant | Where | What for | Like in Minecraft |
|---|---|---|---|
| Daisy, marigold | In the flower patches, with poppies, buttercups and cornflowers | Marigold: orange cloth | Flowers |
| Lavender | Whole fields in plains and mountains | Purple cloth | Flowers |
| Foxglove | Oak and birch forests | Pink cloth (new) | Flowers |
| Brown mushroom, fly agaric | Forests | Fried mushrooms from the furnace (food 4); red cloth | Mushrooms, but no soup |
| Reeds | On the bank, water right beside them, up to three high | Four make two thatch | Sugar cane: cut the upper ones and the lowest grows on (a block in 10 to 20 minutes); water doesn't wash them away |
| Water lily | Rivers and ponds, never the sea | Walking over water | Lily pads: aim at still water |
| Ivy | Old oaks, the ruins of lost cities | Climbing | Vines, but it needs a full block behind it and breaks by hand |
| Maple | Groves in forests, plains and birch forests | A fourth wood, red-brown, with everything the others have | No model: autumn colours all year |

### The sea, pumpkins and beehives (the owner, built 2027-01-01)

It changes the land, so it had to be there before the real world begins.

| What | Where | What for | Compared with Minecraft |
|---|---|---|---|
| Kelp | Forests in cool, deep sea, up to 17 high | Only to look at and to build with | No drying, eating or fuel; it doesn't grow |
| Seagrass | Sea, and here and there in rivers | The same | The same |
| Pink and orange coral | On reefs: lumps of limestone in warm, shallow sea | The same | Two kinds instead of five; it doesn't die in the air, it just can't be put there |
| Pumpkins | Small patches in plains and forests, seldom | Pie (pumpkin, honey, wheat: food 9); a lamp (pumpkin over torch: as bright as a torch gets, 15) | No seeds and no field of them yet; no shears needed for the face; no helmet; the pie takes honey, because there is no sugar and no eggs |
| Beehives | In the crown of some oaks and birches | Two honey (food 4) at a time | See below |

- **Honey:** click a full hive; full ones show honey at the hole. It fills again in 10 to 15 minutes if a flower stands within 6 blocks, also one in a pot. **The bees sting** (3) whoever takes honey or the hive, unless a campfire burns up to 4 blocks below it. Another hive: 6 planks and 3 honey.
- **Different from Minecraft:** no bottles or shears, one click gives honey; the bees can't be seen and don't follow anybody; no honeycomb, candles or wax; a hive taken down loses its bees only for as long as it takes to fill again.
- **Sea plants stand in water:** their place counts as a spring (`isWater` in `src/world/blocks.ts`), so nothing runs in or out around them, and taking one away leaves water.
- **The look of the sea:** from far away, and where one looks flat across it, water can't be seen through any more, and the floor of the sea ends in dark blue haze. Otherwise far kelp stood out as black strokes.

### Who designs the structures (decided 2026-12-23)

Rule for every design: the lowest layer is the floor, level with the ground. Its empty cells never dig; higher empty cells
clear the land.

Marking a design (decided 2026-12-27): mark any two blocks, then push the sides of the box out or in, one block at a time: look at a side
(it turns white) and press R or T, or Bigger and Smaller on a phone. So a corner may be in the air. Not chosen: an invisible block (you would
still have to build towers to put it up there) and marking the air itself (hard to judge how far away it is).

**Which designs villages use (the owner, 2026-12-28):** only `long-house`, `square-house`, `churchwithbell` and `well`, by name (`VILLAGE_DESIGNS` in
`src/gen/village.ts`). Everything else in `designs/` stays out of the world, also what players save online. The market stalls are
the owner's `smith`, `farmer`, `hunter` and `builder` since 2026-12-30 (at most 3 × 3 × 5; before that simple ones made by code). A stall opens towards the square, because there nothing
is in the way of a click on its trader. One without a floor stands on the ground: the code sees that by the empty middle of its lowest layer. Any other new design for villages must be added to the list, before the real world begins.
**Farms** (the owner, 2026-12-30: `wheatfarm`, `carrotfarm`, `potatofarm`, site "something else", at most 9 × 9): on the plots along the roads where no house stands, 1 to 3 in every village (since 1 January 2027; where there was no room, a house gives way) (one in 14 has
no free plot). The gate looks to the road, with a short path to it, and one crop follows the other, so a village with three has all three. Everything is ripe, and taking it angers nobody. Not
chosen: always all three at the edge of the village, or a house less where there is no free plot.
**No cave mouths in villages** (2026-12-30): in 45 of 56 villages looked at, a cave opened between the houses, and some houses hung over it. Now caves stay five blocks below villages and
the places kept for ghost towns, castles, the lost city and later buildings; outside nothing changed.

**The owner designs them in the game while Claude codes** (the "about 40–50% Claude coding" time in "What the hours
mean"), so designing costs no extra hours. To make that possible from the start, milestone 1 includes a structure
designer (building mode, block picker, save, load, undo); designs are saved as files in the project and the generator
uses them. A design stores which block is where, not the textures, so designs get new textures automatically. The other two players can add
designs at the playtests. Procedural parts (abandoned mine tunnels, village roads, damage on ghost-town houses,
cave entrances) are coded, not designed.

What is needed when:

| Needed by | Designs |
|---|---|
| Milestone 4 (Dec 30) | Village: 3–5 house types, a well, 2–3 market stalls, a market square; a bed, a bench |
| Milestone 9 (after the break) | Vault ruin rooms: arrow corridor, pit room, collapsing bridge, lever puzzle, weight puzzle, storeroom, vault hall, entrance stairway |
| Milestone 10 | Nothing: everything in it is built |
| Milestone 11 | Nothing: the castle is done |
| Milestone 12 | Demon market town buildings, citadel, the hell side of the well |

### Vault ruins in detail (replaces trial chambers)

- **Layout:** underground (20–50 blocks deep), a reserved site of 100×100×30 blocks (the first designs may use only about
  50×50; leftover space is filled with stone, so ruins can grow later), 6–10 rooms joined from room blueprints by
  corridors, with a central vault hall. Entrance: a half-collapsed stairway in a hillside or cave.
- **Rooms:** arrow corridor (pressure plates fire arrows, 1–2 h); pit room with a false floor (1 h); collapsing bridge
  (1–2 h); lever puzzle (3–4 levers in the order painted on a wall, 2 h); weight puzzle (put enough items on a plate,
  1 h); storerooms (chests and pots: ingots, coins, arrows, food). No animal den (decided 2026-12-23): traps and
  puzzles only.
- **Nothing in a ruin can be broken (the owner, 2027-01-01):** the rule is for the whole place, not for some blocks, so the owner designs with every block there is. In survival only clay jars, cobwebs and cracked floors
  break in it, and torches can be put up and taken down; nothing else can be built, no water poured, no sign written on. Fire and powder take nothing either. Cracked floors are whole again after 30 seconds and give
  nothing. Doors, levers, chests and pedestals work as always. It also holds in "Try it" and for `/design` when the design's place is "vault ruin". Like adventure mode in Minecraft, but only there. `src/sim/vault.ts`.
- **Keys and vaults:** copper keys (from chests and puzzles) open normal vaults: ingots, coins, gems, good tools. One
  gold key per ruin, behind the hardest room, opens the gold vault: a legendary weapon or rare metal. Each player can
  open each vault once; chests don't refill.
- **Legendary weapons** (one of each per world; our own names and twists, not Minecraft's mace): war hammer
  (breaks shields, knocks back), hunter's longbow (longer range, arrows can be picked back up), duelling sword
  (fast, blocks a hit when timed).
- **Cost:** 10–15 h.

### Hell (replaces the Nether)

| Minecraft structure | Our version | Milestone |
|---|---|---|
| Nether fortress | **Demon market towns** + **one guarded citadel per layer** | 12 |
| Bastion remnant | Merged into the citadels: gold hoards and the hell-only metal | 12 |
| Nether fossils | Ditched (decoration at most) | — |

### The End: ditched

- End city and ship: replaced by a **hang glider** crafted from silk and wood, in place of the elytra.
- Dragon and gateways: ditched; a final boss, if any, lives in hell's lowest layer.

## Villages and NPCs

Villages are required: they give the market price limits, homes, and the stories the players' newspaper reports.

| Step | What | Hours | Milestone |
|---|---|---|---|
| 1 | Village buildings: houses, roads, well, market square, from blueprints | 6–10 | 4 |
| 2 | Simple villagers (stand or sit) and traders who buy and sell for coins, prices tied to the market | 7–11 | 4–5 |
| 3 | Reputation: hurt a trader and their prices go up or they refuse to trade (no AI needed) | 2–3 | 8 |

NPC options:

| Option | What players see | Hours | Saves vs. D |
|---|---|---|---|
| A. Stall only | A market stall block; click it to open the shop | 2–3 | ~20 h |
| B. Standing traders | A blocky trader at each stall who turns to look at you | 5–8 | ~15 h |
| C. Wandering villagers | B, plus walking around the village by day and going home at night (simple paths) | 12–18 | ~6 h |
| D. Fully living | C, plus real pathfinding, beds, fleeing and fighting back | 20–30 | — |

**Chosen (2026-12-22): simple villagers who just stand or sit**, with English names (2026-12-27) (option B, plus non-trader villagers). About 7–11 hours,
saving about 15–20 hours compared with D:

- A blocky villager model with two poses: standing, and sitting on benches, steps or chairs (2–3 h).
- Placed by the village generator: traders at stalls, others in doorways, on benches, around the well (1–2 h).
- They turn their head toward a passing player (1 h).
- Traders trade (2–3 h). **Built 2026-12-28 (milestone 5):** tap one and a window opens; see "Coin and prices".
- **They notice what goes on** (the owner, 2026-12-29; `src/sim/talk.ts`): wolves, bears and boars nearby, the night, your armour, an empty stomach or bad
  wounds, who died in the last 15 minutes and how, and what you sold in their village. Danger comes first; otherwise about one line in three is an ordinary one. Your own
  browser picks the line, so two players may hear different ones, and after reloading the page they have forgotten who died and what you sold.
- They can be hit and killed, and reputation drops (1–2 h). **Built 2026-12-28 (milestone 8):** see "Fighting". Killings still make stories for the players' newspaper.
- Multiplayer cost is close to zero: the server only shares positions and whether each villager is alive.

Walking villagers (C or D) can still be added later (about 10–20 hours more).

Don't copy Minecraft villagers: no big nose or single eyebrow, no "hmm" sounds, no emerald currency, no workstation
jobs, no iron golems, no breeding through beds.

## Dangerous wildlife (decided 2026-12-23)

Hell comes last, so without this the overworld has nothing that attacks: the fighter would only fight animals and friends
until after the break. Realistic animals, no monsters, so the overworld stays realistic.

- **Wolves:** packs of 3–5 at night in forests and snow; circle and bite; flee when the pack is half dead.
- **Bears:** alone, in forests and mountains; slow but strong; attack when you come close or near their cave.
- **Boars:** in forests and plains; charge in a straight line and knock you back; good meat.
- Built on the animal code from milestone 4 (movement, health, drops); adds an attack behaviour (chase, hit, flee),
  spawn rules (more at night, none inside lit areas near villages) and drops (hide, fur, meat, tusks for trade).
- About 4–6 h, in milestone 8, so they are in the playtest before the real world.

**Built 2026-12-28**, numbers chosen by Claude (`src/sim/animals.ts`, `server/animals.ts`):

| | Health | Bite (of 20) | Where and when | What it does | Leaves |
|---|---|---|---|---|---|
| Wolf | 10 | 2 | Packs of 3, seldom 5, at night in woods and snow, one or two packs a night | Circles, dashes in, bites, jumps back. Runs when half of the pack is dead, gone in the morning | Fur |
| Bear | 34 | 5 | Alone, by day too, in woods and mountains | Growls from 14 blocks, attacks from 7. Gives up when you are 20 away. A little slower than somebody running | Fur, leather |
| Boar | 14 | 3 | One to three, in woods and plains | Stops, runs straight at you, throws you far, then rests: step aside | Meat, tusks |

- None within 110 blocks of a village or 80 of where players begin, and no wolves where lamps burn. Sneaking halves how far they notice you. Walls keep them out.
- Hunters buy and sell fur (4 / 9) and tusks (5 / 11), builders fossil bones (1 / 2): "Coin and prices".
- Three wolves cost somebody with a sword about half of their health; five can kill.

## In caves and in the sea (the owner, 2027-01-01)

Real animals only, as everywhere in the overworld. They come near players and are gone when nobody is there, and are never saved.

| | Health | Bite (of 20) | Where | What it does | Leaves |
|---|---|---|---|---|---|
| Big spider | 14 | 2 | At **nests**: cobwebs in caves, about one on every 56 x 56 blocks of land | Notices you from 11 blocks (sneaking: half), runs at you, climbs over walls. Never follows into the daylight | 1 or 2 silk |
| Bat | 4 | none | In caves, asleep under the ceiling | Flies about when you come near, then hangs itself up again | Nothing |
| Fish | 2 | none | In shoals of 3 to 6, in the sea and wherever water is deep enough | Darts away from a swimmer for a moment: then it can be caught, two blows by hand or one with a sword | The fish |
| Shark | 28 | 4 | Alone, in water at least 9 deep; near shipwrecks four times as often | Circles for some seconds, comes in, bites, swims off, comes back. Flees when badly hurt. Nobody on land or in a boat is bitten | 1 to 3 fish, 1 or 2 teeth |

- **Ending a nest:** put a lamp or torch beside it or tear the webs down, and no spider comes back. Dead ones come back after ten minutes at the earliest. After a shark is killed there is none for ten minutes either.
- **Fish** fills 2, cooked 6, in a furnace or on a campfire. **Silk:** three with three sticks make a bow, four make white cloth. **Shark teeth:** builders buy them (7) and sell them (15).
- **Different from Minecraft:** spiders live at nests, not in every dark place, don't come out at night, and there are none with poison; no fishing rod, fish are caught by hand or with a weapon; all fish taste the same; Minecraft has no sharks; bats
  there are harmless too.
- Nests are made with the land (`nestIn` and `nest` in `src/gen/generate.ts`), so they must be in before the real world begins. The animals are in `src/sim/animals.ts` (`lives` says water or air) and `server/animals.ts` (`stir` brings them,
  `swim`, `stalk`, `flutter` and `climb` move them). Tests in `test/wild.test.ts` and `npm run playtest:wild`.

## Metals and economy

- **Ores (final, 2026-12-30):** coal, copper, iron, gold, emerald, diamond, silver, aluminium, nickel, and since 2026-12-30 sulphur. No platinum.
  **Sulphur** (the owner: the middle amount) is for TNT (see "Fire"), and for a summoning altar later: explored land never gets a new ore. About 13 in a chunk, in
  lumps of three to seven, only below height 20; a stone pickaxe or better gets one sulphur out of each. Until then it can only be sold to a hunter.
  Amounts raised 2026-12-25 after the owner's test (too few): about four times as much, in lumps instead of thin strings;
  in a cave you now see ore about 91% of the time, before 47% (`npm run ores` measures it).
  Compared with the friends' Minecraft save (2,488 chunks each, 2026-12-25), per chunk: coal 160 (Minecraft 90), iron 162 (83),
  copper 124 (93), gold 24 (23), diamond 9 (17).
  **Final amounts** (the owner, 2026-12-30), per chunk: coal 178, iron 166, copper 134, aluminium 36, silver 33, gold 24, sulphur 13, and raised: **diamond 12** (before 8.4), **nickel 11** (7.8),
  **emerald 1.2** (0.6; only in mountains). Deep caves (below y -32) were made less hollow the same day: 16% -> 8% (Minecraft 5%).
  No redstone replacement ore: electricity runs on copper wire (see "Electricity"). All are real minerals and free to use.
- What they're for: coal = fuel, and iron + coal → steel; copper = early tools, wire, roofs that turn green;
  copper + nickel → cupronickel coins; iron + nickel → nickel steel (a tool tier); gold and silver = coins, jewellery, trade;
  emerald and diamond = gems for trade (coins are the currency, not emeralds); diamond-tipped tools as the top tier;
  aluminium needs electricity to smelt (late game): light armour and the hang glider frame.
- **Alloys** (2026-12-28), one piece each, in the furnace: iron ingot + coal → steel; steel ingot + nickel ingot → nickel steel.
- **Diamond tools** (2026-12-29): **diamond** (diamonds and sticks) is about as good as nickel steel, a little slower and 800 uses instead of 950, but needs no
  furnace and no nickel. **Diamond-tipped** (a nickel steel tool and two diamonds laid together, 1700 uses) is the best there is, and keeps the wear the tool
  had. No block needs either of them yet. **Diamond armour** is the best suit and takes 24 diamonds ("Fighting").
- **Coin and prices** (2026-12-28): one coin, called "coin", 100 in a pile. It can't be crafted: it comes from selling to traders, and some lies in shipwrecks and
  buried treasure. The usual prices of a smith for one ingot, sell / buy: copper 2 / 4, iron 3 / 6, nickel 5 / 9, steel 5 / 9, nickel steel 12 / 20, silver 8 / 14,
  gold 15 / 25, diamond 25 / 45, emerald 30 / 55 (`src/sim/trade.ts`; numbers chosen by Claude, free to change). They always ask more than they give, and an alloy never sells for what its
  metals cost to buy, so nobody gets rich without digging (a test watches this).
- **Prices live** (the owner, 2026-12-30; moved forward from milestone 7; numbers chosen by Claude). Three things change the usual price, all in `src/sim/trade.ts`:
  - **Every village differs, always in the same way:** one pays up to a fifth more for iron, another for fur, or up to an eighth less. Traders and neighbours sometimes say
    where something is cheaper or worth more. The highest price is so little above the lowest that carrying things from one village to the next earns nothing (a test watches
    this). Only an alloy made of metal from a cheap village can bring a coin or so in a dear one (up to four for nickel steel that only one player knows), until the prices move.
  - **Selling a lot makes it cheap, buying a lot makes it dear:** down to half and up to half as much again. **Every stall has a real
    stock**, shown in the window ("32 here"): usually 800 coins' worth of each thing, so 32 gold, 133 iron, 18 diamonds, at most 400 pieces. When the last one is sold the price is
    at its highest, and there is nothing left to buy; with twice the usual stock it is at its lowest (they still take more). Half of the way back to normal passes in a day of the
    game (20 minutes), also while you sleep. It counts for all players together and is saved.
  - **What few players have found is worth more** (the owner, 2026-12-30): 20 % more in every village while only one has ever had it, 10 % with two of three, nothing more when all
    have. Buying it is dearer by as much. It counts whoever was here in the last seven days, also while they are away. A thing given by a friend counts as found.
    Decided against: a price that depends on how much somebody has. One could hide it in a chest first, and it would punish collecting or betray hidden piles.
  - Every single piece has a whole price of its own, so ten at once bring the same as ten times one. ▲ and ▼ in the window show what is dearer or cheaper than usual.
  - What traders take only a few of in a day (wheat, bread, leather...) doesn't bring less when you sell it, but goes into the stock.
  - In Minecraft prices also rise with demand, and a villager runs out of trades until they have worked again; here the stock comes back by itself.
- **Every stall has its own trade** (the owner, 2026-12-29), and its own colour of roof. The first stall of a village is always a smith; a second, third and
  fourth are a farmer, a hunter and a builder, in an order that differs from village to village.

  | Trade | Roof | Buys and sells | Only sells |
  |---|---|---|---|
  | Smith | blue and white | the metals, diamonds, emeralds | iron pickaxe and axe (24), steel pickaxe (36) |
  | Farmer | green and white | wheat, carrots, potatoes, apples (1 / 2), bread (2 / 5), cooked beef and boar (2 / 6), cooked mutton and chicken (2 / 5) | wheat seeds (1), oak saplings (3) |
  | Hunter | red and white | raw beef, boar, mutton and chicken (1 / 3), fur (4 / 9), tusks (5 / 11), leather (2 / 5), feathers (1 / 3), sulphur (2 / 5) | arrows (2), bows (14), crossbows (30) |
  | Builder | yellow and red | fossil bones (1 / 2), white cloth (1 / 4), a sarcophagus (50 / 90) | glass (2), bricks and roof tiles (3), marble (4), lanterns (8), obsidian (12), bells (32) |

  **What grows again they buy only a little of:** 8 a day of each kind from each player, 4 of bread and of each kind of meat; leather, feathers and cloth count too. The next
  morning they take more. So nobody gets rich from a field; metals, jewels, fur, tusks and fossils have no limit.
- **Open to everybody** (the owner, 2026-12-30): food and meat, wheat seeds, saplings, arrows, glass, bricks, roof tiles, white cloth and lanterns (`OPEN` in `src/sim/trade.ts`). These aren't worth
  more when few have found them.
- **Everything else you can buy only when you have had it before** (the owner, 2026-12-29): the metal, jewel, fur or tusk itself, or a tool, armour, shield or block of it. So a
  treasure full of coins doesn't buy nickel steel on the first day. Each player for themselves, for good, also after dying. The rest isn't shown; one line
  says how many there are ("5 more things you haven't found yet"). A smith's tools open up with their metal. A friend can open something up for you by handing you one. In Minecraft it depends on the villager's level.
- Tool tiers: copper → iron → steel → nickel steel or diamond → diamond-tipped. There's no bronze (that needs tin, which isn't in the list).
- Systems, in order of value for the owner: ~~live market prices~~ (built); geology (ores depend on rock type and biome; gold to pan in
  rivers); mining claims; processing chains (ore → crushed → smelted → ingot → alloy); minting coins at the
  players' bank; prospecting tools (replacing seed maps and x-ray); ore quality grades; deposits that run out;
  hell-only metal.

## Electricity (replaces redstone; decided 2026-12-23: copper wire, added later)

No ore of its own: copper wire carries power from water wheels, windmills and coal generators to machines (aluminium
smelting first). Added after the break in milestone 11, about 10–20 hours. Nothing about it is needed in the world
generator, so it doesn't conflict with keeping the real world.

## Hell (last milestone)

Where hell is (settled: H2, because the chosen way in is a gate):

| Option | What | Hours |
|---|---|---|
| H1. Under the floor of the same world | One world: below a hard floor lies a hell layer of caverns and lava seas. No fast travel. | 8–12 |
| H2. A separate world with fast travel | Like the Nether as a highway: 1 block in hell = 10 above | 15–20 |

Ways in (W4 chosen; the others are optional extras):

| Option | What | Hours |
|---|---|---|
| W1. Dig through the floor | Needs a nickel-steel or diamond-tipped pick; slow and dangerous | 2 |
| W2. Natural rifts and volcanoes | Rare deep chasms or volcano pipes that open into hell | 4–6 |
| W3. Drilling rig | An electric machine bores a shaft; a player's mining company can sell drilling | 6–10 |
| W4. A built gate | Our own gate: chosen as the hell well below (3×3 obsidian ring, gold block in the middle). Legal as long as it has our own look | 3–4 |
| W5. Mine lift | A cage lift players build down a deep shaft; the last stretch must be dug (W1) | 3–5 |
| W6. Summoning altar | Build an altar (obsidian, gold, sulphur; our own look) and offer gold: a rift opens next to it for a few minutes, then closes. Costly each time, so gold leaves the economy (the bank can lend for it) | 5–8 |
| W6b. Summon a demon trader | The same altar brings a demon merchant up to trade on the surface | +3–5 |

**Chosen: W4, a built gate.** A gate means travelling to another place, so hell is **H2, a separate world with fast
travel** (1 block in hell = 10 above).

**Design, decided 2026-12-23: the hell well.** Build a flat 3×3 ring of 8 obsidian on the ground and place a gold block
in the middle. The gold block is used up: it melts into a pool of fire, and that pool is the gate. Gold leaves the
economy, and a broken gate costs another gold block to reopen. Stand in the pool for 3 seconds to travel (no accidental
trips). A matching ring with a fire pool appears in hell.

Why about 3–4 hours:

| Part | Hours |
|---|---|
| Detection: when a gold block is placed, check the 8 blocks around it; turn the gold into a fire-pool block | 0.5 |
| Travel: the 3-second timer while standing in the pool, then move the player to hell and back, on the server so all players see it | 1 |
| Linking: find a gate within about 64 blocks on the other side (×10 / ÷10 coordinates) or build a matching ring there on safe ground | 1 |
| Look and sound: fire-pool texture, heat shimmer, travel sound | 0.5–1 |
| Breaking: removing any obsidian closes the gate; tests | 0.5 |

The hours assume hell already exists as a second world (the rest of milestone 12). Not included: the hell world itself.

Rules for any design: a gate links to the nearest gate on the other side within about 64 blocks, or builds one there.
Cost: obsidian (players make it by pouring water on lava) and gold (the bank can lend). The way back is a column of
light in hell that lifts you to the gate above. Our own look and sound (fire and heat shimmer); never Minecraft's
4×5 frame, flint and steel, purple swirl or portal sound. The other ways in (rifts, summoning, drilling rig, mine lift)
are optional extras.
- Layers like Dante's circles: each one down is hotter, richer and harder to escape.
- Fast travel: our own distance ratio (for example 1:10).
- Own names and creatures; demon traders tie into the economy (the bank can lend to them).

## Legal ground rules

General information, not legal advice.

- Our own code, world generator, textures, names and creature designs. Never port or decompile Minecraft code.
- Don't aim to recreate Minecraft worlds from a seed.
- Mechanics and genres (block building, villages, trading, a fiery underworld, fast travel) are free to use. Minecraft's look,
  names and specific designs are not.
- Players may load their own textures, but only locally (never sent to the server or other players), in our
  own simple format. We don't market Minecraft resource-pack support, and we never ship or link Mojang textures.

## Possible cuts (not decided)

- The owner: keep the economy social, as on the SMP (bank, stocks and newspaper run by players); the game only needs
  coins and traders. Smelting straight to ingots, no crushing step. Trader prices that drift slowly instead of a live
  market. Cut mining claims, prospecting, ore quality, deposits that run out. Saves about 20–30 h. (Dig sites are already dropped.)
- The fighter: simple combat (sword, axe, bow, one armour per metal). Saves about 5–10 h. (Bandit camps are already dropped.)
- **Hell: not simplified (decided 2026-12-23).** It comes last, after the break, so it doesn't affect v1; it keeps all
  its layers, demon markets, citadels and creatures. (The lost city is on the surface since 2026-12-28.)
- Structures: already decided (see "Structures").

## Risks

- Multiplayer sync for a 3D world: the milestone most likely to run over.
- Correct lighting when blocks change.
- Phone memory and speed: test on a real iPhone and Android phone at every playtest; keep the render distance low on phones. No Xbox.
- Hell can grow without limit: start with 2–3 layers.
- Running LorSpeed alongside stretches the calendar.
