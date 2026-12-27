# LorCraft

A block-building game in the browser for a few friends: a realistic world of plains, hills, caves and mountains with real metals to dig for, villages,
old mines and meteorite craters. You begin alone in the wild, about 200 steps from a village. Find it.

- On **phones** (touch) and **PCs** (keyboard and mouse), together in one world. Nothing to install.
- Dig, build, craft in a grid, melt ore, find food; water and lava flow.
- Every world grows from its name; own textures, own code, own world generator.
- A designer for houses, which then stand in the villages.
- To come: steel and traders, fighting and wild animals, a market, vault ruins, and at the very end our own hell.

Will be at `lorcraft.lorand77.dev`.

## Trying it

Needs Node 24. `npm ci --ignore-scripts`, then `npm run online`, and open the address it prints. More in [docs/setup.md](docs/setup.md).

## Docs

- [docs/design.md](docs/design.md): what LorCraft is and every decision, with the reasons.
- [docs/plan.md](docs/plan.md): the milestones, what comes next, and the list for 4 January 2027, when the real world begins.
- [TODO.md](TODO.md): open fixes and wishes.
- [docs/setup.md](docs/setup.md): moving, installing, running, putting it online.
- [docs/operations.md](docs/operations.md): the live server: deploying, players, backups.
- [docs/recipes.md](docs/recipes.md): every recipe (made from the code).

## Stack

TypeScript and Vite, plain HTML and CSS, our own WebGL2 renderer; on the server Node 24 with its own SQLite and one package, `ws`.

## Licence

MIT, see [LICENSE](LICENSE).
