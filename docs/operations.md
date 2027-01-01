# LorCraft: Operations

Everything done again and again on the live server (installing it: [setup.md](setup.md), "Putting it online"). `sudo` commands run as `ubuntu`,
everything else as `lorcraft`, after `sudo -u lorcraft -i`, in `~/lorcraft`. LorCraft is online (a test world until 3 January 2027).

## Deploying new code

```sh
cd ~/lorcraft && git pull && npm ci --ignore-scripts && npm run build && pm2 restart lorcraft
```

A restart takes a few seconds. Open pages come back by themselves, load the new version, and send the blocks built in that moment afterwards. Still,
better not in the middle of a fight. If the build fails, `dist/` may be half empty: go back with `git checkout <last good commit>` and the same
command without `git pull`; later `git checkout main`.

**Before a deploy that changes `src/gen/` once the real world exists: stop.** The land must never change (`npm test` checks the fingerprints).

`git pull` does not touch the server's own designs, and a world keeps the houses it began with. New village and pyramid designs need both: copy them
(`cp designs/{long-house,square-house,churchwithbell,well,maya-pyramid,ship,treasure,egyptian-tomb-2,biggercastle,smith,farmer,hunter,builder,wheatfarm,carrotfarm,potatofarm}.json data/designs/`) and begin a new world ("Starting the real world"; a test world with `--test`).

## pm2

```sh
pm2 list                          # "online"
pm2 logs lorcraft --lines 100      # also shows the invite code after each start
pm2 restart lorcraft               # saves first
pm2 monit
```

Memory, swap, updating Node and pm2, rebooting the machine: LorSpeed's `docs/operations.md`; add `lorcraft` to its lists of games.

## Players

- **A new player** opens the address, "I am new here", chooses a name and a password and types the **invite code** (needed once).
  At most 6 new accounts an hour from one internet address. A login lasts 60 days. After 10 wrong passwords: 15 minutes' wait.
- **The first player to join is the admin** (may replace anybody's design, use test commands on a `--test` server).
- **Forgotten password:** `npm run password -- NAME NEWPASSWORD`. Works while the server runs. A password typed like this stays in the
  shell's history, so give a simple one for the moment.

## Starting the real world

On 3 January 2027, once, and only after the list in [plan.md](plan.md) ("3 January 2027") is done:

```sh
pm2 delete lorcraft                              # saves and stops. Not `pm2 stop`: pm2 remembers `--test` and would start with it again
mv data/online data/online-test-$(date +%F)      # keeps the test world; the next start makes a new, empty one
sed -i '/^LORCRAFT_WORLD=/d' .env                 # no name: the server draws a secret one, and nobody can draw a map of the world
ls data/designs                                  # long-house, square-house, churchwithbell, well, maya-pyramid, ship, treasure, egyptian-tomb-2, biggercastle, the stalls smith, farmer, hunter and builder, and the fields wheatfarm, carrotfarm and potatofarm must be there; the log warns if one is missing
pm2 start node --name lorcraft --kill-timeout 10000 -- --env-file-if-exists=.env server/main.ts      # without --test
pm2 save                                         # or a reboot brings back the old command with --test
pm2 logs lorcraft --lines 20                     # a NEW invite code and "a world with a secret name"; no "TEST COMMANDS ON"
```

Everybody makes a new account; the owner first. The world's name and its houses are fixed at that first start: later changes to a design don't touch it.

## A new test world on the live server

When the old one may go. As `lorcraft`, in `~/lorcraft`, after the new code is on GitHub:

```sh
git pull && npm ci --ignore-scripts && npm run build
cp designs/{long-house,square-house,churchwithbell,well,maya-pyramid,ship,treasure,egyptian-tomb-2,biggercastle,smith,farmer,hunter,builder,wheatfarm,carrotfarm,potatofarm}.json data/designs/     # a world gets its houses at its first start, and never again
sed -i 's/^LORCRAFT_WORLD=.*/LORCRAFT_WORLD=test2/' .env                                    # other land
pm2 stop lorcraft                                                                            # saves first; `stop` keeps --test
mv data/online data/online-old-$(date +%F)                                                   # out of the way, not yet deleted
pm2 start lorcraft
pm2 logs lorcraft --lines 30                                                                 # "TEST COMMANDS ON", the name test2, no WARNING, and the new invite code
```

Everybody makes a new account with that code; **whoever joins first is the admin**. When the new world runs well: `rm -r data/online-old-DATE` with the date it
got (the hourly copies of that world are in it too; the nightly ones stay in `~/backups` and B2).

## Trying a new world here

On your own computer. A world keeps the designs it had at its first start: an older one has a lost city without pyramids, and the old houses. To look at a new one without
touching the old one, stop the server (Ctrl+C) and start it with another folder. It asks for a new account; the invite code is in the terminal.

```sh
LORCRAFT_DATA=data/online-new LORCRAFT_WORLD=lorcraft npm run online -- --host --test
```

Without those two words in front, the old world is back.

## Test commands

Only when the server was started with `--test`, and only for the admin, in the chat: `/give iron_ingot 10`, `/time night`, `/time day`, `/heal`, `/hurt 5`, `/xp 20` (makes you level 20),
`/animal cow`, `/animal bear 10` (ten blocks away), `/animal wolf 4` (a pack of four; by day they run away), `/animal spider`, `/animal bat`, `/animal fish`, `/animal shark 20` (20 blocks away; fish and sharks only when you are in the water), `/animal none` (sends away all within 60 blocks), `/village` (takes everybody to the first village), `/city` (to the nearest lost city), `/ship` (into the water beside the nearest shipwreck), `/treasure` (beside the nearest buried treasure), `/tomb` (before the door of an Egyptian tomb), `/castle` (to the nearest abandoned castle), `/ghost` (to the nearest ghost town), `/nest` (into the cave of the nearest spider nest), `/horse` (a tame one with a saddle; `/horse 10 10` the fastest and highest jumper), `/grow` (every sapling becomes a tree; `/grow 1` always the same one), `/design example-vault 3` (puts a saved design north of you, 3 blocks deep in the ground, its traps working). Never in the real world.

`/tp NAME` is no test command: everybody has it once the admin allows it (Settings, "Teleporting").

## Backups and going back

By hand, any time: `scripts/backup.sh`, or only here: `node --env-file-if-exists=.env tools/backup.ts ~/backups`.

```sh
ls data/online/backups ~/backups                 # hourly ones; nightly ones (or: rclone ls b2:lorcraft-backups/)
pm2 stop lorcraft
mkdir -p data/broken && mv data/online/lorcraft.db* data/broken/          # all three files; never delete them right away
cp ~/backups/lorcraft-backup-DATE/lorcraft.db data/online/lorcraft.db       # or one from data/online/backups/
pm2 start lorcraft
```

Everything since that copy is lost, for everybody. From B2: `rclone copy b2:lorcraft-backups/lorcraft-backup-DATE ~/backups/lorcraft-backup-DATE`.

## Monitoring

`/api/health` answers `{"ok":true}` when the game runs, the database reads, more than 10 % of the disk is free, the built game is there, and neither saving nor
the game itself has been failing for 20 seconds. Otherwise 503, with the reason in `pm2 logs lorcraft` (`health.failed`):

| Reason | What it means, what to do |
|---|---|
| `save_failing` | What players build is only in memory. **Don't restart yet:** the server gets only one more try when it stops (all together, and if that fails the blocks alone), and what it can't save then is lost. Ask everybody to stop building, look at the error after "Saving failed" in the log and put its cause right (a full disk: `df -h /`). It tries again by itself; restart only when `curl localhost:3004/api/health` says `{"ok":true}` again |
| `game_stalled` | Animals, night, hunger or fights fail at every step. The error is in the log. The world is still saved, so a restart is safe, and going back to the last good version too |
| `disk_low` | `df -h /`, then `sudo du -xh / \| sort -h \| tail -30`. All the games share this disk |
| `no_build` | The page or its script has been missing from `dist/` for over a minute: the last build failed. "Deploying new code" has the way back. The alert comes at the second check that finds it so |
| `error` | The database can't be read; the error is in the same line. "Backups and going back" |

- Better Stack monitor alert: the game, Caddy or the machine is down, or one of these. Start with `pm2 list` and `pm2 logs lorcraft --lines 100`.
- Heartbeat alert: the nightly backup failed or didn't run; see `~/backups/backup.log`.

While nobody plays there is nothing to save, so a broken save only shows once somebody does.

## Something is wrong

| | |
|---|---|
| The page doesn't open | `pm2 list`, `pm2 logs lorcraft`, `systemctl is-active caddy` |
| Holes or cracks in the land that others don't see | A browser and the server make different land: old page open? Reload. Else the generator changed: go back to the last version |
| Somebody destroyed something | The table `log` in `lorcraft.db` has who changed which block, when |
| A phone is slow | Settings: "Low". Less far to see and fewer pixels |
| "The server put you back: that was too far, too fast" | A bad connection, or somebody cheating |
