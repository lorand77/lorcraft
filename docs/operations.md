# LorCraft: Operations

Everything done again and again on the live server (installing it: [setup.md](setup.md), "Putting it online"). `sudo` commands run as `ubuntu`,
everything else as `lorcraft`, after `sudo -u lorcraft -i`, in `~/lorcraft`. LorCraft is online (a test world until 3 January 2027).

## Deploying new code

```sh
cd ~/lorcraft && git pull && npm ci --ignore-scripts && npm run sameland && npm run build && pm2 restart lorcraft
```

Or, as `ubuntu`, with the other games: `cd ~/lorgames-server && git pull && bash deploy-games.sh lorcraft` ([lorgames-server](https://github.com/lorand77/lorgames-server)). It does the same, and puts the old version
back by itself if `sameland` or the build fails. **By hand only:** copying designs, `--accept` (both below), and a version whose `"start"` in `package.json` changed.

**When not to:** between 03:00 and 03:30 UTC (the backups run), and while the machine reboots or somebody runs `pm2 update`: both stop LorCraft too.

A restart takes a few seconds. Open pages come back by themselves, load the new version, and send the blocks built in that moment afterwards. Still,
better not in the middle of a fight. If the build fails, `dist/` may be half empty: go back with `git checkout <last good commit>` and the same
command without `git pull`; later `git checkout main`.

`npm run sameland` checks that the new code still makes the land of this world as it was, and says "The land is the same". It takes some seconds, only reads, and never shows
the world's name or where anything is. If the land differs, it stops the line before anything is built, and the running game stays as it is: see the next part.

### When the land has changed

`npm run sameland` says "THE LAND OF THIS WORLD IS NO LONGER THE SAME", or the server doesn't start and `pm2 logs lorcraft` says "NOT STARTED". Nothing in the world is damaged.

1. **Go back at once**, because the new code is already on the disk and a server that restarts by itself would not start: `git checkout <last good commit>`, then
   the line above without `git pull`.
2. Find out what did it: the list names the kinds (village, castle, desert...). `npm test` on your own computer also says where, in a practice world.
3. Undo that change, push, `git checkout main`, deploy.

Only when it is **meant**, for example a new structure on one of the places kept free (`spare_...`, `vault`): nothing else may be in the list. "Somebody changed blocks in or
beside" must not be there either, or something would be put into what they built; it only speaks of the compared pieces, so ask the players too. Then
`npm run sameland -- --accept`, and the rest of the line from `npm run build` on. Never use `--accept` only to get rid of the message.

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
- **A new code for joining, or banning somebody:** the admin does it in the game, Settings, "Players" (also on a phone). The old code stops working at once; who has
  an account never needs one again. A banned player is out at once and can't log in, but their things, their place and what they built stay, and "Let back in" undoes it. A ban also makes
  a new code, because they know the old one. The log only shows the code of the last start. After going back to an older backup, its code and its bans count again.
- **The first player to join is the admin** (may replace anybody's design, use test commands on a `--test` server).
- **Forgotten password:** `npm run password -- NAME NEWPASSWORD`. Works while the server runs. A password typed like this stays in the
  shell's history, so give a simple one for the moment.

## Starting the real world

On 3 January 2027, once, and only after the list in [plan.md](plan.md) ("3 January 2027") is done. Not between 03:00 and 03:30 UTC: the backups run then.

**First the newest code.** The land follows the code that runs at the first start, and is kept from then on. Everything must be committed and pushed. Then, still with the test world:

```sh
cd ~/lorcraft && git pull && npm ci --ignore-scripts && npm run sameland && npm run build && pm2 restart lorcraft
git status -sb && git log --oneline -1           # "## main...origin/main", nothing "behind", and the newest version on GitHub
curl -s localhost:3004/api/health; echo          # {"ok":true}
cp designs/{long-house,square-house,churchwithbell,well,maya-pyramid,ship,treasure,egyptian-tomb-2,biggercastle,smith,farmer,hunter,builder,wheatfarm,carrotfarm,potatofarm}.json data/designs/     # the newest designs: a world gets its houses at its first start, and never again
```

(`deploy-games.sh` does the first line too, but not the rest.) Play on it for a few minutes. Only then the real world:

```sh
pm2 delete lorcraft                              # saves and stops. Not `pm2 stop`: pm2 remembers `--test` and would start with it again
mv data/online data/online-test-$(date +%F)      # keeps the test world; the next start makes a new, empty one
sed -i '/^LORCRAFT_WORLD=/d' .env                 # no name: the server draws a secret one, and nobody can draw a map of the world
ls data/designs                                  # long-house, square-house, churchwithbell, well, maya-pyramid, ship, treasure, egyptian-tomb-2, biggercastle, the stalls smith, farmer, hunter and builder, and the fields wheatfarm, carrotfarm and potatofarm must be there; the log warns if one is missing
pm2 start node --name lorcraft --kill-timeout 10000 -- --env-file-if-exists=.env server/main.ts      # without --test
pm2 save                                         # or a reboot brings back the old command with --test
pm2 logs lorcraft --lines 20                     # a NEW invite code and "a world with a secret name"; no "TEST COMMANDS ON", no WARNING. Ctrl+C ends it
npm run sameland                                 # "The land is the same"
scripts/backup.sh                                # "backup OK": the kept world has its first copy away from the server
```

The first start takes some seconds longer than others: the server makes some hundred pieces of the land and keeps their fingerprints, and from then on the land is checked
at every deploy and every start. A world started with `--test` has no fingerprints.

Everybody makes a new account; the owner first. **Nightly copies from before that day, and the one of that night, are of the test world.** The last line above replaces the one of that night. The world's name and its houses are fixed at that first start: later changes to a design don't touch it.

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

A backup by hand, any time: `scripts/backup.sh`, or only here: `node --env-file-if-exists=.env tools/backup.ts ~/backups`.

```sh
ls data/online/backups ~/backups                 # hourly ones; nightly ones (or: rclone ls b2:lorcraft-backups/)
pm2 stop lorcraft
mkdir -p data/broken && mv data/online/lorcraft.db* data/broken/          # all three files; never delete them right away
cp ~/backups/lorcraft-backup-DATE/lorcraft.db data/online/lorcraft.db       # or one from data/online/backups/
pm2 start lorcraft
curl -s localhost:3004/api/health; echo          # {"ok":true}; then `npm run sameland`, and look at the world yourself
```

Everything since that copy is lost, for everybody. From B2: `rclone copy b2:lorcraft-backups/lorcraft-backup-DATE ~/backups/lorcraft-backup-DATE`. The designs are in the nightly copies too, in `designs/`;
they go to `data/designs/`, and only if those are lost. `.env` is in no backup; the secret name of the world is, inside `lorcraft.db`.

### Trying a restore

A backup nobody has restored is only a hope. This starts a copy from B2 beside the running game, on another port that only the server itself reaches, and touches nothing of the real one. It needs
about 250 MB of memory for a few minutes (`free -m`, "available").

```sh
cd ~/lorcraft && rclone lsf b2:lorcraft-backups/                                       # which ones are there
rclone copy b2:lorcraft-backups/lorcraft-backup-DATE ~/trial
PORT=3014 LORCRAFT_DATA=$HOME/trial LORCRAFT_DESIGNS=$HOME/trial/designs node --env-file-if-exists=.env server/main.ts      # keep it running
```

In a second terminal, as `lorcraft`:

```sh
cd ~/lorcraft && curl -s localhost:3014/api/health; echo                                # {"ok":true}
LORCRAFT_DATA=$HOME/trial npm run sameland                                             # "The land is the same"
node -e "const {DatabaseSync}=require('node:sqlite');for(const f of process.argv.slice(1)){const d=new DatabaseSync(f,{readOnly:true});console.log(f,...['players','sections','things'].map(t=>t+' '+d.prepare('SELECT count(*) n FROM '+t).get().n))}" ~/trial/lorcraft.db data/online/lorcraft.db
```

The last line shows both worlds: as many players, and about as many changed sections and things as a day ago. Then Ctrl+C in the first terminal and `rm -r ~/trial` (it has everybody's accounts in it).

Tried on 2 January 2027 on the VM, with a copy of a test world made by `tools/backup.ts`: it came back whole. **Not yet tried:** a copy from B2, on the server.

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

**Memory:** `pm2 list` showed about 256 MB on 2 January 2027, steady for a day. If it keeps growing in the real world, look for the cause.

While nobody plays there is nothing to save, so a broken save only shows once somebody does.

## Something is wrong

| | |
|---|---|
| The page doesn't open | `pm2 list`, `pm2 logs lorcraft`, `systemctl is-active caddy` |
| Holes or cracks in the land that others don't see | A browser and the server make different land: old page open? Reload. Else the generator changed: go back to the last version |
| Somebody destroyed something | The table `log` in `lorcraft.db` has who changed which block, when |
| What has somebody done so far? | The table `deeds` in `lorcraft.db` (`server/deeds.ts`); no page shows it yet |
| A phone is slow | Settings: "Low". Less far to see and fewer pixels |
| "The server put you back: that was too far, too fast" | A bad connection, or somebody cheating |
