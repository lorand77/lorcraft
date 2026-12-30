"""Trying out a design from the designer, in real (headless) browsers: a PC and a phone (real touches). Pictures shots/t-*.png.
Run: npm run playtest:try. A design server of its own on port 5182, a copy of the designs, temporary data only.
"""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright
from playtest_online import GPU, ROOT, SETTLED, SHOTS, block_ids, check, fails, tools

PORT = 5182
URL = f"http://localhost:{PORT}/"
READY = "html[data-ready='1']"


def children(tmp):
    return [l for l in subprocess.run(["pgrep", "-af", "server/trial.ts"], capture_output=True, text=True).stdout.splitlines() if str(tmp) in l]


def play(b, tmp, watch):
    notes = lambda p: p.inner_text("#notes"); ids = block_ids(); desk = b.new_context(viewport={"width": 1280, "height": 720}); d = watch(desk.new_page()); dg, drun, duntil = tools(d)
    d.goto(URL); d.wait_for_selector(READY, state="attached", timeout=15000); d.click("button:text-is('Play')"); d.wait_for_timeout(200); d.keyboard.press("b"); d.wait_for_selector(".list button:text-is('Try it')")
    check("every saved design can be tried", d.locator(".list button:text-is('Try it')").count() == len(list((tmp / "designs").glob("*.json")))); d.locator(".list .two", has_text="example-vault").scroll_into_view_if_needed(); d.screenshot(path=SHOTS / "t-01-designs.png")
    t = time.time()
    with desk.expect_page() as opened:
        d.locator(".list .two", has_text="example-vault").locator("button:text-is('Try it')").click()
    pc = watch(opened.value); pc.bring_to_front(); pc.wait_for_selector(READY, state="attached", timeout=20000); pg, prun, puntil = tools(pc); shot = lambda p, n: p.screenshot(path=SHOTS / f"t-{n}.png")
    print("ready after", round(time.time() - t, 1), "s"); puntil(SETTLED, 15); shot(pc, "02-panel")
    check("it opens in survival, with its panel", pg("!!game.life") and "Trying out \"example-vault\"" in pc.inner_text("#start") and pc.is_visible("#trial"))
    pc.click("button:text-is('Tools and armour')"); check("tools and armour", puntil("game.life.bag.s[0] && game.life.bag.s[0][0] === 'iron_sword' && game.life.bag.s[47]", 3)); pc.click("button:text-is('Play')"); pc.wait_for_timeout(500); shot(pc, "03-in-front")
    # walk in: the plate behind the entrance opens the first door
    near = lambda name: f"(() => {{ const p = game.player, l = []; for (let x = -7; x <= 7; x++) for (let y = -2; y <= 6; y++) for (let z = -20; z <= 8; z++) {{ const c = game.world.get(Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z); if ((c & 1023) === {ids[name]}) l.push([Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z, c]); }} return l; }})()"
    z0 = pg("game.player.z"); before = pg("(() => { let n = 0; const p = game.player; for (let y = 0; y < 3; y++) for (let z = 0; z < 26; z++) n += game.world.get(Math.floor(p.x), Math.floor(p.y) + y, Math.floor(p.z) - z) * (z + 1) % 9973; return n; })()"); xz = pg("[Math.floor(game.player.x), Math.floor(game.player.y), Math.floor(game.player.z)]")
    pc.keyboard.down("w"); walked = puntil(f"game.player.z < {z0} - 11.8", 8); pc.keyboard.up("w"); pc.wait_for_timeout(300); now = f"(() => {{ let n = 0; for (let y = 0; y < 3; y++) for (let z = 0; z < 26; z++) n += game.world.get({xz[0]}, {xz[1]} + y, {xz[2]} - z) * (z + 1) % 9973; return n; }})()"
    check("you walk in, and the plate opens the door", walked and pg(now) != before, round(z0 - pg("game.player.z"), 1)); shot(pc, "04-inside")

    # the phone comes in as somebody else
    ph = watch(b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()); ph.goto(URL + "?try=example-vault"); ph.wait_for_selector(READY, state="attached", timeout=20000); hg, hrun, huntil = tools(ph); huntil(SETTLED, 15); shot(ph, "05-phone-panel")
    check("a phone comes along as somebody else", hg("game.net.world.name") == "Tester 2" and hg("game.net.others.size") == 1 and puntil("game.net.others.size === 1", 3)); ph.locator("#trial button:text-is('Send all away')").scroll_into_view_if_needed(); shot(ph, "06-phone-panel-down")
    ph.tap("button:text-is('Tools and armour')"); ph.tap("button:text-is('Night')"); check("buttons by finger", huntil("game.life.bag.s[0] && game.life.night", 3) if hg("'night' in game.life") else huntil("game.life.bag.s[0]", 3)); ph.tap("button:text-is('Day')"); ph.tap("button:text-is('Bear')"); check("a bear comes", huntil("[...game.life.mobs.values()].length > 0", 4)); ph.wait_for_timeout(300); shot(ph, "07-phone-bear")
    hrun("game.controls.unlock()"); ph.wait_for_timeout(200); ph.tap("button:text-is('Send all away')")

    # break something, and put it back as new; one deeper
    wall = [xz[0] + 9, xz[1] - 1, xz[2]]; at = f"game.world.get({wall[0]}, {wall[1]}, {wall[2]})"; to = lambda run, x, y, z, yaw, pitch: run(f"game.player.teleport({x}, {y}, {z}); game.controls.yaw = {yaw}; game.controls.pitch = {pitch}; game.life && game.life.landed()")
    pc.mouse.move(640, 360); pc.wait_for_timeout(100); to(prun, wall[0] + .5, xz[1], wall[2] + 1.6, 0, -.95); pc.wait_for_timeout(300); prun("game.select(4)"); was = pg(at); pc.mouse.down(); broke = puntil(f"{at} === 0", 5); pc.mouse.up(); check("digging works as in the game", broke, [was, pg(at), pg('game.hit && [game.hit.x, game.hit.y, game.hit.z]'), wall])
    prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('Put back as new')"); check("put back as new, and everybody in front again", puntil(f"{at} === {was} && Math.abs(game.player.z - {z0}) < 1", 4) and pg(now) == before, [pg(at), pg("game.player.z"), z0]); shot(pc, "08-as-new")
    prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('1 deeper')"); check("one block deeper", puntil(f"{now} !== {before}", 4) and "4 blocks deep" in pc.inner_text("#notes"), pc.inner_text("#notes")); pc.wait_for_timeout(500); shot(pc, "09-deeper"); prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('1 higher')"); puntil(f"{now} === {before}", 4)

    # build freely in the same world, and back
    prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('Heal')"); puntil("game.life.me.hp === 20", 3); pc.click("button:text-is('Build freely')"); pc.wait_for_timeout(300); pc.wait_for_selector(READY, state="attached", timeout=20000); puntil(SETTLED, 15); check("building freely, everything else stays", pg("!game.life") and pg(now) == before); shot(pc, "10-free")
    pc.click("button:text-is('Play')"); pc.mouse.move(640, 360); pc.wait_for_timeout(200); to(prun, wall[0] + .5, xz[1], wall[2] + 2.6, 0, -.6); pc.wait_for_timeout(300); hit = pg("game.hit && [game.hit.x, game.hit.y + 1, game.hit.z]"); pc.mouse.click(640, 360, button="right"); put = f"game.world.get({hit[0]}, {hit[1]}, {hit[2]}) !== 0"; pc.wait_for_timeout(300); check("a block, and the phone sees it", pg(put) and huntil(put, 3), hit)
    pc.keyboard.press("f"); pc.keyboard.down("Space"); pc.wait_for_timeout(900); pc.keyboard.up("Space"); flew = pg("game.player.y") > xz[1] + 3; prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('Survival')"); pc.wait_for_timeout(300); pc.wait_for_selector(READY, state="attached", timeout=20000); check("back in survival: on the ground, with the same bag", flew and pg("!!game.life") and puntil(f"Math.abs(game.player.y - {xz[1]}) < .1", 3) and pg("game.life.me.hp") == 20 and pg("game.life.bag.s[0][0]") == "iron_sword", [flew, pg("game.player.y"), xz[1], pg("[!!game.life, game.life?.me, game.life?.bag.s[0], location.search]")])

    # a newer save is there when the window is opened again
    f = tmp / "designs" / "example-vault.json"; j = json.loads(f.read_text()); old = dict(j); j.update(size=[1, 3, 1], palette=["marble"], runs=[3, 0]); f.write_text(json.dumps(j)); pc.reload(); pc.wait_for_selector(READY, state="attached", timeout=20000); puntil(SETTLED, 15); marble = ids["marble"]
    check("saved again: the new one stands there", puntil(near("marble") + ".length === 3", 4), [pg(near("marble")), pg("[game.player.x, game.player.y, game.player.z, location.search]"), notes(pc)]); f.write_text(json.dumps(old))
    drun("document.exitPointerLock(); game.ui.show('designs')"); d.wait_for_timeout(300); d.fill("input[placeholder^=Name]", "castle"); check("a button beside Save", d.is_visible("button:text-is('Try the saved \"castle\"')")); d.fill("input[placeholder^=Name]", "nothing like that"); check("only for what is saved", not d.locator("button", has_text="Try the saved").is_visible()); 
    pc.evaluate("setTimeout(() => [...document.querySelectorAll('#start button')].find(b => b.textContent === 'Close').click(), 50)"); d.wait_for_timeout(800); check("Close closes the window", pc.is_closed()); check("one process for both players", len(children(tmp)) == 1, children(tmp))
    bad = b.new_page(); bad.goto(URL + "?try=no-such-design"); bad.wait_for_selector("html[data-ready='error']", state="attached", timeout=8000); check("an unknown name is explained", "There is no saved design called" in bad.inner_text("body"), bad.inner_text("body")[:120]); bad.close()


def main():
    SHOTS.mkdir(exist_ok=True); tmp = Path(tempfile.mkdtemp(prefix="lorcraft-trytest-")); shutil.copytree(ROOT / "designs", tmp / "designs"); vite = ["node", "node_modules/vite/bin/vite.js"]
    env = {**os.environ, "LORCRAFT_DATA": str(tmp)}; subprocess.run([*vite, "build", "--mode", "test", "--logLevel", "warn", "--outDir", str(tmp / "dist")], cwd=ROOT, check=True, env=env)
    server = subprocess.Popen([*vite, "preview", "--port", str(PORT), "--outDir", str(tmp / "dist")], cwd=ROOT, env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(URL, timeout=1); break
            except OSError:
                time.sleep(.1)
        with sync_playwright() as p:
            b = p.chromium.launch(args=GPU); problems = []

            def watch(page):
                page.set_default_timeout(5000); page.on("console", lambda m: problems.append(m.text) if m.type in ("error", "warning") else None); page.on("pageerror", lambda e: problems.append(str(e))); page.on("dialog", lambda x: x.accept()); return page
            try:
                play(b, tmp, watch)
            except Exception as e:
                check("the test ran to the end", False, str(e)[:600])
                for i, c in enumerate(b.contexts):
                    for j, q in enumerate(c.pages): q.screenshot(path=SHOTS / f"t-failed-{i}{j}.png")
            check("no errors in the browser console", not problems, problems[:4] or ""); b.close()
    finally:
        server.terminate(); server.wait(); time.sleep(1); check("no process is left behind", not children(tmp), children(tmp)); shutil.rmtree(tmp)
    print("\nALL OK" if not fails else f"\n{len(fails)} FAILED: {fails}"); raise SystemExit(bool(fails))


main()
