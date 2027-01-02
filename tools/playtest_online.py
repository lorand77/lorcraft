"""Milestone 3 in real (headless) browsers: a PC and a phone (real touches) on the real server. Pictures shots/o-*.png.
Run: npm run playtest:online. Builds into a temporary folder and never touches dist/, designs/ or data/.
"""
import json, socket
import os
import socket
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
PORT = int(os.environ.get("PLAYTEST_PORT", 0)) or (5178 if "signs" in sys.argv[0] else 5184 if "vault" in sys.argv[0] else 5190 if "fight" in sys.argv[0] else 5186 if "weapons" in sys.argv[0] else 5193 if "horse" in sys.argv[0] else 5188 if "farm" in sys.argv[0] else 5192 if "metals" in sys.argv[0] else 5198 if "survival" in sys.argv[0] else 5194 if "water" in sys.argv[0] else (5206 if "cave" in sys.argv else 5207) if "wild" in sys.argv[0] else 5196)
URL = f"http://localhost:{PORT}/"
GPU = ["--use-gl=angle", "--use-angle=gl", "--ignore-gpu-blocklist"]
fails = []


def check(name, ok, info=""):
    print(("ok    " if ok else "FAIL  ") + name + (f"   [{info}]" if info != "" else ""), flush=True)
    if not ok:
        fails.append(name)


class Fingers:
    """Real touches, also several at once."""
    def __init__(self, page):
        self.cdp, self.down, self.page = page.context.new_cdp_session(page), {}, page

    def send(self, kind):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in self.down.items()]})

    def put(self, i, x, y):
        self.down[i] = (x, y); self.send("touchStart")

    def move(self, i, x, y, steps=6):
        a, b = self.down[i]
        for n in range(1, steps + 1):
            self.down[i] = (a + (x - a) * n / steps, b + (y - b) * n / steps); self.send("touchMove"); self.page.wait_for_timeout(16)

    def lift(self, i):
        x, y = self.down.pop(i); self.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": [{"x": x, "y": y, "id": i}]})          # Chromium lifts the ones that are named, not the others

    def tap(self, x, y, ms=60):
        self.put(9, x, y); self.page.wait_for_timeout(ms); self.lift(9); self.page.wait_for_timeout(120)


def tools(page):
    g = lambda js: page.evaluate(f"() => {{ const game = window.game; return {js}; }}")
    run = lambda js: page.evaluate(f"() => {{ const game = window.game; {js} }}")

    def until(js, limit=8):
        t = time.time()
        while time.time() - t < limit:
            if g(js):
                return True
            page.wait_for_timeout(40)
        return False
    return g, run, until


def block_ids():
    """The number of every block, by name."""
    return json.loads(subprocess.check_output(["node", "-e", "import('./src/world/blocks.ts').then(m => console.log(JSON.stringify(Object.fromEntries(m.BLOCKS.map(b => [b.name, b.id])))))"], cwd=ROOT))


SETTLED = "game.stream.around(game.player.x, game.player.z, game.settings.far - 1) && ![...game.world.dirty.values()].some(p => Math.hypot(p[0]*16+8-game.player.x, p[2]*16+8-game.player.z) < game.settings.far * 16 - 24)"


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    phone_look = dict(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ph = watch(browser.new_context(**phone_look).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    ready = "html[data-ready='1']"

    # logging in
    pc.goto(URL); pc.wait_for_selector("#login"); pc.screenshot(path=SHOTS / "o-1-login.png")
    pc.fill("input[name=username]", "Ann"); pc.fill("input[name=password]", "building"); pc.click("text=Log in >> nth=-1"); pc.wait_for_selector("#login .bad")
    check("a wrong name is refused", "Wrong" in pc.inner_text("#login .bad"))
    pc.click("text=I am new here"); pc.fill("input[placeholder^=Invite]", invite); pc.click("button:text-is('Join')")
    t = time.time(); pc.wait_for_selector(ready, state="attached", timeout=15000); check("PC: joined and in the world", True, f"{time.time() - t:.1f} s")
    ph.goto(URL); ph.wait_for_selector("#login"); ph.tap("text=I am new here"); ph.fill("input[name=username]", "Bob"); ph.fill("input[name=password]", "phone-pass"); ph.fill("input[placeholder^=Invite]", invite)
    ph.tap("[title='Shirt: White']"); ph.screenshot(path=SHOTS / "o-2-phone-login.png"); ph.tap("button:text-is('Join')"); t = time.time(); ph.wait_for_selector(ready, state="attached", timeout=15000); check("phone: joined and in the world", True, f"{time.time() - t:.1f} s")
    ph.screenshot(path=SHOTS / "o-3-phone-start.png")
    ph.tap("button:text-is('Settings')"); ph.wait_for_timeout(150); ph.screenshot(path=SHOTS / "o-4-phone-settings.png")
    check("a phone starts on medium", "main" in (ph.get_attribute("#settings button:text-is('Medium')", "class") or "")); ph.tap("button:text-is('Low')"); check("presets work", hg("game.settings.far") == 5 and hg("game.renderer.sharp") == 1); ph.tap("button:text-is('Medium')")
    check("at most 60 pictures a second at first", "main" in (ph.get_attribute("#fps button:text-is('60')", "class") or "")); ph.tap("#fps button:text-is('30')"); check("30 can be chosen, and the browser remembers it", hg("game.settings.fps === 30 && JSON.parse(localStorage.getItem('lorcraft-settings')).fps === 30") and "main" in ph.get_attribute("#fps button:text-is('30')", "class")); ph.locator("#fps").scroll_into_view_if_needed(); ph.screenshot(path=SHOTS / "o-4c-phone-fps.png"); ph.tap("#fps button:text-is('60')")
    worn = lambda g: g("game.net.clothes.get('Bob')"); check("the shirt chosen when joining", (worn(pg) or [0])[0] == 8 and worn(hg) == worn(pg), worn(pg)); ph.locator("[title='Hair: Blue']").scroll_into_view_if_needed(); ph.tap("[title='Hair: Blue']"); check("blue hair from the settings, and the others see it at once", puntil("game.net.clothes.get('Bob')?.[2] === 7", 3) and "on" in ph.get_attribute("[title='Hair: Blue']", "class"), worn(pg)); ph.screenshot(path=SHOTS / "o-4b-phone-clothes.png"); ph.tap("button:text-is('Done')")
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); ph.wait_for_timeout(300)
    check("phone: playing without a mouse", hg("game.controls.locked && game.controls.touching") and ph.is_visible("#stick"))
    w, h = hg("innerWidth"), hg("innerHeight")
    puntil(SETTLED, 15); huntil(SETTLED, 15)

    # they see each other
    sx, sz = pg("Math.floor(game.maker.sites.spawn().x)"), pg("Math.floor(game.maker.sites.spawn().z)")
    # a clean stage in the air over the village: a stone floor, made by the PC, seen by the phone
    fy = pg(f"game.maker.ground({sx}, {sz})") + 30
    prun(f"game.player.flying = true; game.player.teleport({sx}.5, {fy + 1}, {sz + 6}.5); game.controls.yaw = 0; game.controls.pitch = -.2"); pc.wait_for_timeout(300)
    stage = f"""const e = [], to = {{ id: 0 }}; const stone = {block_ids()['stone']};
      for (let x = {sx - 9}; x <= {sx + 9}; x++) for (let z = {sz - 9}; z <= {sz + 9}; z++) e.push({{ x, y: {fy}, z, from: game.world.get(x, {fy}, z), to: stone }}); game.history.do(e);"""
    prun(stage)
    check("the phone sees what the PC builds", huntil(f"[[-9,-9],[9,9],[0,0]].every(([a, b]) => game.world.get({sx} + a, {fy}, {sz} + b) !== 0)"))
    hrun(f"game.player.flying = false; game.player.teleport({sx}.5, {fy + 1.01}, {sz}.5); game.controls.yaw = Math.PI; game.controls.pitch = 0")
    prun("game.player.flying = false"); pc.wait_for_timeout(700)
    check("both see one friend with a name", pc.inner_text("#names") == "Bob" and ph.inner_text("#names") == "Ann", [pc.inner_text("#names"), ph.inner_text("#names")])
    pc.screenshot(path=SHOTS / "o-5-pc-sees-phone.png"); ph.screenshot(path=SHOTS / "o-6-phone-sees-pc.png")

    # fingers: walk, run, look and walk together, jump
    z0 = hg("game.player.z"); hrun("game.controls.yaw = 0")
    s = ph.locator("#stick").bounding_box(); cx, cy = s["x"] + s["width"] / 2, s["y"] + s["height"] / 2
    f.put(1, cx, cy); f.move(1, cx, cy - 26, 2); ph.wait_for_timeout(600); f.put(2, w * .7, h * .4); y0 = hg("game.controls.yaw"); f.move(2, w * .7 + 60, h * .4); yaw = hg("game.controls.yaw"); f.lift(2); pc.screenshot(path=SHOTS / "o-7-walking.png"); f.lift(1); ph.wait_for_timeout(200)
    z1 = hg("game.player.z"); ph.wait_for_timeout(200)
    check("thumb walks, other finger looks", z0 - z1 > 1.2 and yaw - y0 > .15, [round(z0 - z1, 2), round(yaw - y0, 2)]); check("letting go stops", abs(hg("game.player.z") - z1) < .05)
    b = ph.locator("#touch .big").bounding_box(); f.put(3, b["x"] + 30, b["y"] + 30); ph.wait_for_timeout(180); up = hg("game.player.y"); f.lift(3); ph.wait_for_timeout(600)
    check("the jump button jumps", up > fy + 1.4 and hg("game.player.onGround"), round(up - fy - 1, 2))

    # tap breaks, hold places, exactly under the finger
    hrun(f"game.player.teleport({sx}.5, {fy + 1.01}, {sz}.5); game.controls.yaw = 0; game.controls.pitch = -.5"); ph.wait_for_timeout(200)
    tx, ty = w * .62, h * .6
    hit = hg(f"(() => {{ const q = game.hitAt({tx} / innerWidth * 2 - 1, 1 - {ty} / innerHeight * 2); return [q.x, q.y, q.z]; }})()"); mid = hg("[game.hit.x, game.hit.y, game.hit.z]")
    f.put(4, tx, ty); ph.wait_for_timeout(480); ph.screenshot(path=SHOTS / "o-8-phone-placing.png"); f.lift(4); ph.wait_for_timeout(150)
    above = f"game.world.get({hit[0]}, {hit[1] + 1}, {hit[2]})"
    check("holding a finger still places a block there", hg(above) != 0 and hit != mid, [hit, mid]); check("the PC gets it", puntil(above + " !== 0", 2))
    q = hg(f"(() => {{ const q = game.hitAt({tx} / innerWidth * 2 - 1, 1 - {ty} / innerHeight * 2); return [q.x, q.y, q.z]; }})()")
    f.tap(tx, ty); check("a tap breaks the block", hg(f"game.world.get({q[0]}, {q[1]}, {q[2]})") == 0 and puntil(f"game.world.get({q[0]}, {q[1]}, {q[2]}) === 0", 2), q)
    ph.tap("#touch .mode"); f.tap(tx, ty); check("the button swaps the two", hg("game.settings.tapPlaces") and hg(f"game.world.get({q[0]}, {q[1]}, {q[2]})") != 0); ph.tap("#touch .mode")
    ph.tap("button:text-is('Undo')"); ph.wait_for_timeout(150); check("undo on the phone", puntil(f"game.world.get({q[0]}, {q[1]}, {q[2]}) === 0", 2))

    # walking up a block by itself
    hrun(f"game.player.teleport({sx + 4}.5, {fy + 1.01}, {sz + 4}.5); game.controls.yaw = 0; game.controls.pitch = 0; game.world.get(0,0,0);")
    prun(f"game.history.do([{{ x: {sx + 4}, y: {fy + 1}, z: {sz + 2}, from: 0, to: game.hotbar[0] }}])"); huntil(f"game.world.get({sx + 4}, {fy + 1}, {sz + 2}) !== 0", 2)
    f.put(1, cx, cy); f.move(1, cx, cy - 30, 2); high = huntil(f"game.player.y > {fy + 1.9}", 3); f.lift(1); check("phone: jumps up a block by itself", high)

    # a door and a bed: placed on the PC, opened with a tap
    prun(f"game.player.teleport({sx}.5, {fy + 1.01}, {sz + 6}.5); game.controls.yaw = 0; game.controls.pitch = -.42"); pc.wait_for_timeout(400)
    pc.keyboard.press("6"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(200)
    door = pg("(() => { for (let z = game.hit.z - 2; z < game.hit.z + 3; z++) if (game.world.get(game.hit.x, game.player.y | 0, z)) return [game.hit.x, game.player.y | 0, z]; return null; })()")
    check("a door on the PC", door is not None, door)
    pc.keyboard.press("e"); pc.wait_for_timeout(200); pc.keyboard.type("bed"); pc.wait_for_timeout(100); check("the bed is in the list of blocks", pc.locator(".cell[title=Bed]:visible").count() == 1); pc.click(".cell[title=Bed]"); pc.wait_for_timeout(300)
    prun("game.controls.yaw = .75; game.controls.pitch = -.45"); pc.wait_for_timeout(150); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); beds = pg(f"(() => {{ let n = 0; for (let x = {sx - 9}; x <= {sx + 9}; x++) for (let z = {sz - 9}; z <= {sz + 9}; z++) if ((game.world.get(x, {fy + 1}, z) & 1023) === (game.hotbar[game.slot])) n++; return n; }})()"); check("the bed stands on two blocks", beds == 2, beds)
    prun(f"game.player.flying = true; game.player.teleport({sx + 2}.5, {fy + 3}, {sz + 8}.5); game.controls.yaw = .05; game.controls.pitch = -.5"); pc.wait_for_timeout(300); pc.screenshot(path=SHOTS / "o-9-door-and-bed.png"); prun(f"game.player.flying = false; game.player.teleport({sx}.5, {fy + 1.01}, {sz + 6}.5)")
    hrun(f"game.player.teleport({door[0]}.5, {fy + 1.01}, {door[2] + 3}.5); game.controls.yaw = 0; game.controls.pitch = -.1"); ph.wait_for_timeout(300)
    is_open = f"(game.world.get({door[0]}, {door[1]}, {door[2]}) >> 13) & 1"; a = hg(is_open); f.tap(w * .5, h * .52); check("a tap opens the door for everybody", hg(is_open) != a and puntil(f"({is_open}) !== {a}", 2)); ph.screenshot(path=SHOTS / "o-10-phone-door.png")

    # a bell: placed on the PC, rung by the phone, the PC hears of it
    pc.keyboard.press("e"); pc.wait_for_timeout(200); pc.keyboard.type("bell"); pc.wait_for_timeout(100); pc.click(".cell[title=Bell]"); pc.wait_for_timeout(300)
    bell = f"{sx + 7}, {fy + 1}, {sz - 7}"; prun(f"game.history.do([{{ x: {sx + 7}, y: {fy + 1}, z: {sz - 7}, from: game.world.get({bell}), to: game.hotbar[game.slot] }}])"); huntil(f"game.world.get({bell}) !== 0", 2)
    hrun(f"game.player.teleport({sx + 7}.5, {fy + 1.01}, {sz - 5}.5); game.controls.yaw = 0; game.controls.pitch = -.62"); ph.wait_for_timeout(300); a = pg(f"game.world.get({bell})"); f.tap(w * .5, h * .5)
    check("the phone rings the bell, the PC gets it", puntil(f"game.world.get({bell}) !== {a}", 2) and hg(f"game.world.get({bell}) & 1023") == a & 1023, [a, hg(f"game.world.get({bell})"), hg("game.hit && [game.hit.x, game.hit.y, game.hit.z]")]); ph.screenshot(path=SHOTS / "o-10b-phone-bell.png")
    hrun(f"game.player.teleport({door[0]}.5, {fy + 1.01}, {door[2] + 3}.5); game.controls.yaw = 0; game.controls.pitch = -.1"); ph.wait_for_timeout(200)

    # block list, designs, back button
    ph.tap("#touch >> text=Blocks"); ph.wait_for_timeout(250); ph.screenshot(path=SHOTS / "o-11-phone-blocks.png"); ph.tap(".cell[title=Marble]"); ph.wait_for_timeout(250); check("phone: choosing a block", ph.inner_text("#name") == "Marble" and hg("game.controls.locked"))
    ph.tap("#touch >> text=Designs"); ph.wait_for_timeout(400); ph.tap("text=placeholder-house"); huntil("!!game.held", 4); hrun("game.controls.pitch = -.35"); ph.wait_for_timeout(300); ph.screenshot(path=SHOTS / "o-12-phone-held.png")
    before = hg("game.world.edited.size"); ph.tap("button:text-is('Turn')"); ph.tap("text=Place here"); ph.wait_for_timeout(400); c = hg("game.corners"); check("phone: placing a design", len(c) == 2 and not hg("!!game.held"), c)
    hrun("const [a, b] = game.corners, e = game.eyeAt, [x, y, z] = [0, 1, 2].map(i => (a[i] + b[i] + 1) / 2 - e[i]); game.controls.yaw = Math.atan2(x, -z); game.controls.pitch = Math.atan2(y, Math.hypot(x, z));"); ph.wait_for_timeout(150); d = hg("game.corners"); q = hg("game.side()"); ph.tap("button:text-is('Bigger')"); ph.tap("button:text-is('Bigger')"); ph.wait_for_timeout(100); ph.screenshot(path=SHOTS / "o-12b-phone-box.png"); e = hg("game.corners")
    grown = sum(abs(e[0][i] - e[1][i]) - abs(d[0][i] - d[1][i]) for i in range(3)) if q else 0; ph.tap("button:text-is('Smaller')"); ph.tap("button:text-is('Smaller')"); ph.wait_for_timeout(100)
    check("phone: Bigger and Smaller move a side of the box", grown == 2 and hg("game.corners") == d, [d, q, e]); hrun("game.controls.yaw = 0; game.controls.pitch = -.35")
    mid = [(c[0][i] + c[1][i]) // 2 for i in (0, 2)]; check("the PC gets the whole design", puntil(f"game.world.get({mid[0]}, {c[0][1]}, {mid[1]}) !== 0", 3), before)
    ph.go_back(); ph.wait_for_timeout(200); check("the phone's back button opens the menu", ph.is_visible("#start") and hg("!game.controls.locked")); ph.tap("button:text-is('Play')"); ph.wait_for_timeout(200)

    # held upright
    ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(200)
    ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(400); ph.screenshot(path=SHOTS / "o-13-phone-upright.png"); ph.set_viewport_size({"width": 844, "height": 390})
    n = hg("(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); n++; } return n; })()"); print("phone-size pictures per second here:", n)

    # both change the same block at once: both end with the same
    same = f"game.world.get({sx - 5}, {fy + 1}, {sz - 5})"
    prun(f"game.history.do([{{ x: {sx - 5}, y: {fy + 1}, z: {sz - 5}, from: 0, to: game.hotbar[0] }}])"); hrun(f"game.history.do([{{ x: {sx - 5}, y: {fy + 1}, z: {sz - 5}, from: 0, to: game.hotbar[3] }}])"); pc.wait_for_timeout(500)
    check("two at the same block: both see the same", pg(same) == hg(same) != 0, [pg(same), hg(same)])

    # the connection breaks: building goes on, and both catch up
    hrun("game.net.connect = () => Promise.reject(new Error('no signal')); game.net.ws.close()"); huntil("!game.net.connected", 3); check("phone: says that the connection is gone", huntil("!document.getElementById('offline').hidden", 3)); ph.screenshot(path=SHOTS / "o-14-offline.png")
    hrun(f"game.history.do([{{ x: {sx - 6}, y: {fy + 1}, z: {sz - 5}, from: 0, to: game.hotbar[0] }}])"); prun(f"game.history.do([{{ x: {sx - 7}, y: {fy + 1}, z: {sz - 5}, from: 0, to: game.hotbar[0] }}])"); ph.wait_for_timeout(300)
    check("the PC doesn't have it yet", pg(f"game.world.get({sx - 6}, {fy + 1}, {sz - 5})") == 0); hrun("delete game.net.connect; game.net.again(0)"); t = time.time()
    check("back again: nothing is lost on either side", huntil(f"game.net.connected && game.world.get({sx - 7}, {fy + 1}, {sz - 5}) !== 0", 12) and puntil(f"game.world.get({sx - 6}, {fy + 1}, {sz - 5}) !== 0", 3), f"{time.time() - t:.1f} s")

    # the server restarts: pages load again by themselves, everything is there
    prun("window.old = true"); start_server(); t = time.time()
    ok = False
    while time.time() - t < 20 and not ok:
        try:
            ok = pc.evaluate("!window.old && document.documentElement.dataset.ready === '1'")
        except Exception:
            pass
        pc.wait_for_timeout(100)
    check("after a server restart the page comes back by itself", ok, f"{time.time() - t:.1f} s"); puntil(SETTLED, 15)
    check("and all blocks are there, and you stand where you stood", pg(f"[[-5],[-6],[-7]].every(([a]) => game.world.get({sx} + a, {fy + 1}, {sz - 5}) !== 0) && game.world.get({door[0]}, {door[1]}, {door[2]}) !== 0 && Math.abs(game.player.y - {fy + 1}) < 1"), pg("[game.player.x, game.player.y, game.player.z]"))

    # whoever runs the server, now on a phone: a new code for joining, and banning Bob
    ap = watch(browser.new_context(**{**phone_look, "viewport": {"width": 390, "height": 844}}).new_page()); ag, arun, auntil = tools(ap); ap.goto(URL); ap.wait_for_selector("#login"); ap.fill("input[name=username]", "Ann"); ap.fill("input[name=password]", "building"); ap.tap("button:text-is('Log in')"); ap.wait_for_selector(ready, state="attached", timeout=15000)
    ap.tap("button:text-is('Settings')"); ap.wait_for_selector("#players .people b"); code = lambda: ap.input_value("#invite"); people = lambda: ap.inner_text("#players .people").split("\n"); check("she sees the code and everybody", code() == invite and "Ann" in people() and "Bob" in people() and "playing now" in people(), [people()])
    button = ap.locator("button:text-is('New code')"); button.scroll_into_view_if_needed(); button.tap(); ap.wait_for_selector("#players p:has-text('no longer works')"); second = code(); check("another code", second != invite and len(second) == 8); ap.locator("#players").screenshot(path=SHOTS / "o-15-players.png"); ap.screenshot(path=SHOTS / "o-16-players-phone.png")
    hrun("window.old = true"); ap.tap("#players button:text-is('Ban')"); ap.wait_for_timeout(200); ap.screenshot(path=SHOTS / "o-17-really.png"); check("one tap only asks", "playing now" in people() and not ph.is_visible("#login"), people())
    ap.tap("button:text-is('Really ban Bob?')"); ph.wait_for_selector("#login", timeout=8000); ph.wait_for_timeout(300); check("Bob is out, and is told why", "banned" in ph.inner_text("#login .bad"), ph.inner_text("#login p")); ph.screenshot(path=SHOTS / "o-18-banned.png")
    ap.wait_for_selector("button:text-is('Let back in')"); check("she sees it, and there is a new code", "banned" in people() and code() not in (invite, second), people()); ap.screenshot(path=SHOTS / "o-19-after.png")
    enter = lambda: (ph.fill("input[name=username]", "Bob"), ph.fill("input[name=password]", "phone-pass"), ph.tap("button:text-is('Log in')")); enter(); ph.wait_for_timeout(900); check("he can't log in", ph.is_visible("#login") and "banned" in ph.inner_text("#login .bad"))
    ap.tap("button:text-is('Let back in')"); ap.wait_for_selector("#players button:text-is('Ban')"); enter(); ph.wait_for_selector(ready, state="attached", timeout=15000); check("let back in, he plays again", hg("game.net.connected") and not ph.is_visible("#login"))
    ph.tap("button:text-is('Settings')"); ph.wait_for_timeout(200); check("Bob has no such list", ph.locator("#players").count() == 0)
    return pc, ph


def main(play=play, title="o", mode="build", flags=()):
    SHOTS.mkdir(exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="lorcraft-online-")); shutil.copytree(ROOT / "designs", tmp / "designs")
    env = {**os.environ, "PORT": str(PORT), "LORCRAFT_DATA": str(tmp / "data"), "LORCRAFT_DESIGNS": str(tmp / "designs"), "LORCRAFT_DIST": str(tmp / "dist"), "LORCRAFT_WORLD": "lorcraft", "LORCRAFT_MODE": mode}
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--mode", "test", "--outDir", str(tmp / "dist"), "--logLevel", "error"], cwd=ROOT, check=True)
    log = open(tmp / "server.log", "w+"); running = []

    def start_server():
        if running:
            running[0].terminate(); check("the server stops cleanly", running.pop().wait(10) == 0)
        with socket.socket() as q:
            if q.connect_ex(("127.0.0.1", PORT)) == 0:
                raise SystemExit(f"FAIL  port {PORT} is taken by another program: try again later")
        running.append(subprocess.Popen(["node", "server/main.ts", *flags], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT))
        for _ in range(300):                          # the first start of a world without --test takes its fingerprints: seven seconds, more beside another test
            try:
                urllib.request.urlopen(URL + "api/health", timeout=1); break
            except OSError:
                time.sleep(.1)

    start_server.data = tmp / "data"                 # for tests that look into the database
    problems = []

    def watch(page):
        page.set_default_timeout(4000)
        page.on("console", lambda m: problems.append(m.text) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: problems.append(str(e)))
        return page
    try:
        start_server(); invite = re.search(r"new players: (\w+)", (tmp / "server.log").read_text())[1]
        with sync_playwright() as p:
            b = p.chromium.launch(args=GPU); pages = []
            try:
                play(b, start_server, invite, lambda q: pages.append(watch(q)) or q)
            except Exception as e:
                check("the test ran to the end", False, str(e)[:700])
                for i, q in enumerate(pages):
                    q.screenshot(path=SHOTS / f"{title}-failed-{i}.png")
            # expected: the wrong password (400), and the connection that we broke ourselves
            real = [t for t in problems if not re.search(r"status of 400|WebSocket|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED", t)]
            check("no errors in the browser console", not real, real[:4] or ""); b.close()
        text = (tmp / "server.log").read_text(); check("no errors on the server", "rror" not in text and "failed" not in text, text[-1500:] if "rror" in text else "")
    finally:
        for s in running:
            s.terminate(); s.wait()
        shutil.rmtree(tmp)
    print("\nALL OK" if not fails else f"\n{len(fails)} FAILED: {fails}")
    raise SystemExit(bool(fails))


if __name__ == "__main__":
    main()
