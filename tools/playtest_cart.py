"""Minecarts: rails up and down a hill, riding, curves, pushing, taking one off, in real (headless) browsers: a PC and a phone (real touches) on the
real server. Pictures shots/r-*.png. Run: npm run playtest:cart. Temporary data only.
"""
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"r-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15); began = time.time()
    ID = block_ids()
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    notes = lambda page: page.inner_text("#notes")

    def pick(get, run, item, slot=0):
        i = find(get, item); run(f"if ({i} !== {slot}) game.life.op(['bring', {i}, {slot}]); game.select({slot})"); pc.wait_for_timeout(120)
    # a level place without trees and water, 9 wide and 13 long
    x, z = pg("(() => { const s = game.maker.start(0); return [s[0], s[2]]; })()"); trees = json.dumps([i for n, i in ID.items() if n.endswith(("_log", "_leaves")) or n in ("water", "sand", "gravel")])
    x, z = pg(f"""(() => {{ const w = game.world, m = game.maker, bad = new Set({trees}), free = (X, Z) => {{ const g = m.ground(X, Z); for (let a = -4; a <= 4; a++) for (let b = -6; b <= 6; b++) {{ if (m.ground(X + a, Z + b) !== g || !w.ready(X + a, Z + b)) return false; for (let u = 0; u < 6; u++) if (bad.has(w.get(X + a, g + u, Z + b) & 1023)) return false; }} return true; }};
      for (let r = 0; r < 90; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free({x} + a, {z} + b)) return [{x} + a, {z} + b]; return [0, 0]; }})()""")
    check("a level place", x or z); y = pg(f"game.maker.ground({x}, {z})") + 1
    a, b = pg("game.player.x"), pg("game.player.z"); n = int(max(abs(x - a), abs(z - b)) // 25) + 1
    for k in range(1, n + 1):                                                    # not further than 30 blocks at once
        for run in (prun, hrun):
            run(f"const X = Math.floor({a} + ({x} - {a}) * {k} / {n}), Z = Math.floor({b} + ({z} - {b}) * {k} / {n}); game.player.teleport(X + .5, game.maker.ground(X, Z) + (Math.abs(X - {x}) > 2 ? 9 : 1), Z + .5); game.life.landed()")
        pc.wait_for_timeout(600)
    cell = lambda get, X, Y, Z: get(f"game.world.get({X}, {Y}, {Z})"); name = {v: k for k, v in ID.items()}; is_ = lambda get, X, Y, Z: name.get(cell(get, X, Y, Z) & 1023)
    go = lambda run, X, Z, Y=y: run(f"game.player.teleport({X} + .5, {Y} + .01, {Z} + .5); game.life.landed()")

    def aim(run, page, X, Y, Z):
        run(f"const p = game.player, x = {X} - p.x, z = {Z} - p.z; game.controls.yaw = Math.atan2(x, -z); game.controls.pitch = Math.atan2({Y} - p.y - 1.62, Math.hypot(x, z))"); page.wait_for_timeout(130)

    def lay(item, X, Y, Z, side=1.3, give=True):
        """Puts it on the block below with a real click, standing south of it (side < 0: north)."""
        if give:
            say(f"/give {item}")
        pick(pg, prun, item); prun(f"game.player.teleport({X} + .5, {y} + .01, {Z} + .5 + {side}); game.life.landed()")
        for _ in range(4):                                                      # flowers and grass in the way
            aim(prun, pc, X + .5, Y - .02, Z + .5)
            if pg(f"!game.hit || game.hit.y < {Y} || game.hit.cell === 0"): break
            pc.mouse.click(640, 360); pc.wait_for_timeout(120)
        aim(prun, pc, X + .5, Y - .02, Z + .5); pc.mouse.click(640, 360, button="right"); ok = puntil(f"(game.world.get({X}, {Y}, {Z}) & 1023) === {ID[item]}", 2)
        if not ok:
            check(f"{item} is placed", False, [is_(pg, X, Y, Z), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]"), notes(pc)])
        return ok
    opened = lambda X, Z: f"(() => {{ const c = game.world.get({X}, {y}, {Z}); return c >> 10; }})()"
    pc.mouse.move(640, 360); say("/time day"); say("/animal none"); go(hrun, x + 3, z + 5); go(prun, x, z); pc.wait_for_timeout(300)

    w, h = 844, 390
    look = lambda X, Z, Y=.5: (aim(prun, pc, X, y + Y, Z), pc.wait_for_timeout(150))
    hlook = lambda X, Z, Y=.5: (hrun(f"const p = game.player, X = {X} - p.x, Z = {Z} - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2({y} + {Y} - p.y - 1.62, Math.hypot(X, Z))"), ph.wait_for_timeout(250))
    lit = lambda X, Z, Y=0: f"(game.world.get({X}, {y} + {Y}, {Z}) >> 10 & 1) === 1"; use = lambda: pc.mouse.click(640, 360, button="right")
    fires = lambda get: get(f"(() => {{ let n = 0; for (let a = -12; a <= 12; a++) for (let b = -2; b < 12; b++) for (let c = -12; c <= 12; c++) if ((game.world.get({x} + a, {y} + b, {z} + c) & 1023) === {ID['fire']}) n++; return n; }})()")

    # ---------- a track: east, up a hill, down again, a curve to the south ----------
    say("/give rail 64"); say("/give stone 64"); go(prun, x, z); high = {-1: 0, 0: 0, 1: 1, 2: 1, 3: 0}
    path = [(-4, 0, 3), (-3, 0, 3), (-2, 0, 3), (-1, 1, 3), (0, 1, 3), (1, 0, 3), (2, 0, 3), (3, 0, 3), (3, 0, 4), (3, 0, 5)]
    for a, u, b in path:
        for _ in range(3):                                                      # nothing may stand in the way
            if cell(pg, x + a, y, z + b): prun(f"game.player.teleport({x} + {a} + .5, {y} + .01, {z} + {b} + 1.8)"); aim(prun, pc, x + a + .5, y + .3, z + b + .5); pc.mouse.click(640, 360); pc.wait_for_timeout(150)
        if u: lay("stone", x + a, y, z + b, give=False)
        lay("rail", x + a, y + u, z + b, give=False)
    states = pg("[" + ",".join(f"game.world.get({x + a}, {y + u}, {z + b}) >> 10" for a, u, b in path) + "]"); climbs = [s >> 3 for s in states]
    check("the rails go up and down by themselves, and round the corner", climbs == [0, 0, 2, 0, 0, 4, 0, 0, 0, 0] and states[7] & 7 == 4, states)
    # ---------- a cart ----------
    say("/give minecart"); pick(pg, prun, "minecart"); go(prun, x - 4, z + 5); aim(prun, pc, x - 3.5, y - .1, z + 3.5); pc.mouse.click(640, 360, button="right"); one = "[...game.life.wagons.values()][0]"
    check("a cart stands on the rail, for both", puntil("game.life.wagons.size === 1", 3) and huntil("game.life.wagons.size === 1", 3) and count(pg, "minecart") == 0, notes(pc)); go(prun, x, z + 7); aim(prun, pc, x - 1, y + .8, z + 3.5); pc.wait_for_timeout(300); shot(pc, "01-track")
    go(prun, x - 4, z + 5); aim(prun, pc, x - 3.5, y + .4, z + 3.5); pc.mouse.click(640, 360, button="right"); check("a click, and Ann sits in it", puntil("game.life.riding", 3), notes(pc)); go(hrun, x, z + 7); hrun(f"game.controls.yaw = -.5; game.controls.pitch = -.15"); prun("game.controls.yaw = Math.PI / 2; game.controls.pitch = -.1"); ph.wait_for_timeout(500); shot(ph, "02-phone-sees-her"); shot(pc, "03-inside")
    top = f"{one}.c"; prun("window.path = []; window.seen = setInterval(() => { const p = window.game.player; window.path.push([performance.now(), p.x, p.y, p.z]); }, 16)"); pc.keyboard.down("w"); ok = puntil(f"{top}.y === {y} + 1", 6); shot(pc, "04-uphill"); ph.wait_for_timeout(60); shot(ph, "05-phone-on-the-hill"); check("up the hill", ok, pg(top))
    ok = puntil(f"{top}.x === {x} + 3 && {top}.z === {z} + 5 && Math.abs({top}.v) < .1", 8); pc.keyboard.up("w"); prun("clearInterval(window.seen)"); check("down again, round the corner, to the end of the line", ok, pg(top)); jumps = pg("Math.max(...window.path.slice(1).map((p, i) => Math.hypot(p[1] - window.path[i][1], p[2] - window.path[i][2], p[3] - window.path[i][3]) / Math.max(16, p[0] - window.path[i][0]) * 1000))"); check("smooth: never faster than a cart can be", jumps < 14, jumps)
    turned = pg("Math.sin(game.controls.yaw) * 0 - Math.cos(game.controls.yaw)"); check("the view turned with the curve", turned > .8, turned); pc.wait_for_timeout(500); shot(pc, "06-end"); check("no harm on the way", pg("game.life.me.hp") == 20)
    check("both see it in the same place", huntil(f"{top}.x === {x} + 3 && {top}.z === {z} + 5", 2), hg(top)); pc.keyboard.down("Shift"); out = puntil("!game.life.riding", 3); pc.keyboard.up("Shift"); pc.wait_for_timeout(300); check("Shift gets her out, beside it", out and .7 < pg(f"Math.hypot(game.player.x - {x} - 3.5, game.player.z - {z} - 5.9)") < 1.6, pg("[game.player.x, game.player.z]"))
    # ---------- the phone ----------
    w, h = 844, 390; go(prun, x - 1, z + 7); aim(prun, pc, x + 2, y + .5, z + 4.5); go(hrun, x + 1, z + 5); face = f"const p = game.player, X = {x} + 3.5 - p.x, Z = {z} + 5.8 - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2({y} + .4 - p.y - 1.62, Math.hypot(X, Z))"; hrun(face); ph.wait_for_timeout(250); f.tap(w / 2, h / 2)
    check("a tap, and Bob sits in it", huntil("game.life.riding", 3), hg("document.getElementById('notes').innerText")); hrun("game.controls.yaw = 0; game.controls.pitch = -.1"); ph.wait_for_timeout(400); shot(ph, "07-phone-inside"); shot(pc, "08-bob-in-the-cart")
    s = ph.locator("#stick").first.bounding_box(); f.put(1, s["x"] + s["width"] / 2, s["y"] + s["height"] / 2); f.move(1, s["x"] + s["width"] / 2, s["y"] + 6); ok = huntil(f"{top}.x < {x} - 3", 12); f.lift(1); check("the stick drives it back over the hill", ok, hg(top))
    down = ph.locator("button[title^=Sneak]").first.bounding_box(); f.put(2, down["x"] + down["width"] / 2, down["y"] + down["height"] / 2); out = huntil("!game.life.riding", 3); f.lift(2); check("▼ gets him out", out)
    # ---------- pushing it, and taking it off ----------
    was = pg(f"{top}.x"); go(hrun, x + 1, z + 7); prun(f"const c = {top}, q = game.life.cartAt({one}).at; game.player.teleport(q[0] - .6, {y} + .01, q[2]); game.life.landed()"); check("walking into it pushes it", puntil(f"Math.abs({top}.v) > 1", 3), pg(top)); go(prun, x + 1, z + 7); puntil(f"{top}.v === 0", 12)
    c = pg(f"game.life.cartAt({one}).at"); prun(f"game.player.teleport({c[0]}, {y} + .01, {c[2]} + 2); game.life.landed()"); aim(prun, pc, c[0], c[1] + .4, c[2]); prun("game.select(8)")
    for _ in range(5):
        if pg("game.life.wagons.size") == 0: break
        pc.mouse.click(640, 360); pc.wait_for_timeout(420)
    check("a few blows, and it is a thing again", puntil("game.life.wagons.size === 0", 2) and huntil("game.life.wagons.size === 0", 2)); prun(f"game.player.teleport({c[0]}, {y} + .01, {c[2]} + .6)"); check("which goes into the bag", puntil("game.life.bag.s.some(s => s?.[0] === 'minecart')", 5))


if __name__ == "__main__":
    main(play, "r", "survival", ("--test",))
