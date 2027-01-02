# LorCraft: Setup

How to move, install, run and put LorCraft online. Everyday work on the live server is in [operations.md](operations.md).

LorCraft is developed directly on the owner's **Ubuntu VM** (no dev container), like LorSpeed.

## Moving the project

LorCraft was planned and begun inside the `ai-assistant` folder and gets its own folder beside LorChess, LorCiv,
LorConquest and LorSpeed. Stop every LorCraft server first (Ctrl+C in its terminal), then:

```sh
cd ~/shares/programming
ls lorcraft                                               # must say "No such file": else mv would put it inside
mv OLD-FOLDER lorcraft                                    # everything goes along: test world, designs, node_modules
cd lorcraft
npm run typecheck && npm test                             # all pass
```

Then open the folder `lorcraft` in VS Code and start a new Claude session there. It reads `CLAUDE.md` by itself; what Claude remembered in the old
folder does not come along, so everything needed is in this folder's files. Nothing inside uses the old place: all paths follow the files.

**Git** (only after the owner's yes, who makes the empty repo `lorcraft` on github.com first, without a README):

```sh
git init -b main
git add -A && git status --short      # look: no data/, node_modules/, dist/, shots/, .env
git config user.name; git config user.email      # these two are public in every commit: the account name and GitHub's noreply address
git commit -m "LorCraft: milestones 1 to 4"
git remote add origin git@github.com:lorand77/lorcraft.git
git push -u origin main
```

`data/` (worlds, passwords, the invite code) is git-ignored and must stay so. `designs/` belongs in the repo.

## What must be installed

| What | For | On the VM |
|---|---|---|
| Node 24 | everything | there |
| npm with the safety settings, Socket | installing packages | there |
| Python 3 with Playwright and headless Chromium | the play tests, only on the VM | there |
| pm2, Caddy, rclone | only on the live server | there, from the other games |

Nothing new is needed. How they were set up is in LorSpeed's `docs/setup.md` ("Server setup", "Python and pip", "Playwright").

## The package rule: nothing younger than 7 days

As in LorSpeed. npm only installs versions published **at least 7 days ago** (`min-release-age=7` in `.npmrc`), and nobody works around that: no
`--min-release-age=0`, no `--before`, no `min-release-age-exclude`, no `npm_config_*` overrides, no git addresses or tarballs.

- **Every new package needs the owner's yes first.** Approved and installed: `ws` 8.23.2 (the game server's live connection); only for
  development `typescript` 7.0.2, `vite` 8.4.2, `@types/node` 24.19.5.
- Exact versions, `package-lock.json` belongs in the repo, install scripts are off.
- Adding one: `socket npm install --save-exact NAME@VERSION` (Claude's shell has no Socket alias, so with `socket` in front).
- **No `npx`:** the VMware shared folder has no symlinks (`bin-links=false`), so `npx tsc` would download a wrong package. Use the npm scripts.
- No JavaScript from CDNs.
- On the live server only `npm ci --ignore-scripts`: exactly the lockfile. Never `npm install`, `npm update` or `npm audit fix` there.

`node_modules` missing? `socket npm ci`.

## Running it on the VM

```sh
npm run design -- --host      # the designer, port 5175: every block, flying, saving designs; "Try it" (B) walks through a saved one in survival
npm run online -- --host      # builds the game, then the game server, port 5180
npm run online -- --host --test      # the same with test commands in the chat (see operations.md)
npm run dev                   # for coding, port 5174, reloads on every change
```

- **From Windows:** the addresses are printed at the start; for the VM `http://192.168.250.128:5175` and `:5180`. In a browser inside the VM the
  mouse does not work for looking around, and WebGL needs switches, so play in Windows.
- **Phones can't reach the VM** (it is hidden behind Windows). They need the live server.
- A running server does not notice new code: Ctrl+C, start it again, reload the page.
- The invite code is printed at the start. **Whoever joins first runs the server** (admin).
- GitHub runs `npm run typecheck` and `npm test` after every push (`.github/workflows/test.yml`): a green tick or a red cross beside the commit,
  the details under the repo's Actions tab. The play tests run only on the VM.
- The shared folder doesn't report changes, so `vite.config.ts` looks every 300 ms.

## Settings

From the environment, or from a file `.env` in the project folder (git-ignored; `npm start` and `npm run online` read it).

| Name | Usual | |
|---|---|---|
| `PORT` | 5180 | on the live server 3004 |
| `LORCRAFT_HOST` | 127.0.0.1 | `--host` = 0.0.0.0. On the live server leave it: only Caddy may reach the game |
| `LORCRAFT_DATA` | `data/online` | the world, players, bags, animals, chat, hourly backups |
| `LORCRAFT_DESIGNS` | `designs` | saved designs. On the live server `data/designs`, so that `git pull` never meets players' files |
| `LORCRAFT_WORLD` | a secret one | the world's name = its seed: whoever knows it can draw a map of everything. Without this line the server draws a long one by lot when a world begins, keeps it in its database and never prints it. Give a name only to a world for testing; only used when a world begins |
| `LORCRAFT_MODE` | survival | `build` (or `--build`): everybody builds freely, no survival |
| `LORCRAFT_DEATH` | `grave` | your things wait in a grave when you die. `keep`: you keep them. Only until the one who runs the server chooses in the game's settings |
| `LORCRAFT_PVP` | `on` | where players can hurt each other: `on` everywhere, `villages` not near villages, `off` nowhere. Only until the one who runs the server chooses in the game's settings |

## Putting it online

**Done: online since 27 December 2026 at the latest**, with the nightly backup and the monitor. The steps follow LorSpeed, which runs on the same machine (AWS EC2 t4g.small, ARM64,
2 GB; LorChess has port 3000, LorCiv 3001, LorConquest 3002, LorSpeed 3003). LorCraft gets **3004**, its own user, its own pm2 and
`.env`. Needed first: the repo on GitHub, and the owner's yes. Commands with `sudo` run as `ubuntu`, everything else as `lorcraft`.

LorCraft needs about 135 MB of memory with players, and up to about 230 MB for a moment while building.

### The user and the code

```sh
ssh ubuntu@IP_ADDRESS
free -m; swapon --show             # some 300 MB "available", and the swap file from LorSpeed's setup
sudo ss -ltnp | grep 3004          # prints nothing: the port is free
sudo adduser --disabled-password --gecos "" lorcraft
sudo -u lorcraft -i
git clone https://github.com/lorand77/lorcraft.git      # a private repo needs a deploy key or a token
cd lorcraft
npm ci --ignore-scripts
npm run build                      # makes dist/
mkdir -p data && cp -r designs data/designs            # the players' designs live here from now on
```

### Configure

`nano .env`, then `chmod 600 .env`:

```
PORT=3004
LORCRAFT_DESIGNS=data/designs
LORCRAFT_WORLD=test1
```

The name decides the land. For the real world leave `LORCRAFT_WORLD` out: the server draws a secret name, so it has land nobody has seen.

Try it: `npm start`; in a second terminal `curl localhost:3004/api/health` answers `{"ok":true}`; Ctrl+C. **This first start already begins a
world** in `data/online` (see operations.md, "Starting the real world"). Port 3004 must stay **closed** in the EC2 firewall.

### Run it under pm2

```sh
# node directly: `npm start` would keep npm in memory. When "start" in package.json changes: pm2 delete, start with the new command, pm2 save.
# --test: test commands for the admin, only for the test world. The real one starts without it (operations.md, "Starting the real world").
pm2 start node --name lorcraft --kill-timeout 10000 -- --env-file-if-exists=.env server/main.ts --test      # 10 s to save when it stops
pm2 save
pm2 startup      # prints a `sudo env PATH=... pm2 startup ... -u lorcraft --hp /home/lorcraft` line: run that as ubuntu
systemctl is-enabled pm2-lorcraft     # "enabled", or the game won't come back after a reboot
pm2 logs lorcraft --lines 20          # shows the invite code
```

Logs: the newest 14 old files are kept. Ubuntu's logrotate does it for all five games: [lorgames-server](https://github.com/lorand77/lorgames-server), `logrotate.conf` and
`docs/setup.md`. Don't install pm2-logrotate.

### The address

name.com: an **A record, host `lorcraft`**, to the server's elastic IP. Then in `/etc/caddy/Caddyfile`:

```
lorcraft.lorand77.dev {
    header Strict-Transport-Security "max-age=31536000"
    encode zstd gzip
    reverse_proxy localhost:3004
}
```

`sudo systemctl reload caddy`. Caddy gets the certificate by itself and passes the live connection (WebSocket) on. Login cookies are then https-only.

**Check, in this order:** `https://lorcraft.lorand77.dev/api/health`; **the owner joins first** (the first one becomes the admin); then a phone over
mobile data: join, walk, dig, "Add to Home Screen" (from there it opens in full screen, on an iPhone the only way); then two players at once.

### Monitoring

What the address checks, and what to do when it fails: [operations.md](operations.md), "Monitoring".

A Better Stack monitor on `https://lorcraft.lorand77.dev/api/health`, every 3 minutes, and a daily heartbeat for the nightly backup (its address
stays out of the repo).

### Backups

The game copies its world every hour and at every stop into `data/online/backups/` (the newest 48, and one a day for 60 days). Those are on the same
disk, so a nightly job sends one away: a bucket `lorcraft-backups` in Backblaze B2 with its own key, then as `lorcraft`:

```sh
mkdir -p ~/backups
rclone config                      # a remote named b2, with the bucket's key
scripts/backup.sh                  # by hand once: prints "backup OK"
rclone ls b2:lorcraft-backups/      # the world and the designs are there
crontab -e                         # add the line below
```

```
0 3 * * * /home/lorcraft/lorcraft/scripts/backup.sh >> /home/lorcraft/backups/backup.log 2>&1 && curl -fsS -m 10 --retry 3 -o /dev/null <heartbeat URL>
```

Kept: 7 days in `~/backups`, 90 days in B2.

## How much load is it?

Measured on the VM on 26 December 2026 with simulated players that walk and dig (`npm run load -- 3 20`). Browsers make the land and the picture
themselves; the server only passes on changes. Loading places where a lot was built comes on top. Not measured: the live server, real phones.

| Players | Processor (one core) | Memory | Each player, down / up | Each player, an hour |
|---|---|---|---|---|
| 0 | about 0 | 103 MB | | |
| 3 | 5 % | 134 MB | 2.1 / 0.7 KB a second | 10 MB |
| 10 | 5 % | 129 MB | 4.6 / 0.7 KB a second | 18 MB |
| 20 | 6 % | 135 MB | 7.9 / 0.7 KB a second | 30 MB |

Opening the page for the first time: 277 KB, about 105 KB packed by Caddy. After that the browser keeps it.
