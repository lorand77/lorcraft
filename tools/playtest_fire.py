"""Fire: flint and steel, a campfire that roasts meat, a fire that spreads, burning, TNT and the settings for the admin, in real
(headless) browsers: a PC and a phone (real touches) on the real server. Pictures shots/h-*.png. Run: npm run playtest:fire. Temporary data only.
"""
import math
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"h-{name}.png")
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

    # ---------- the campfire ----------
    say("/rules"); say("/give flint"); say("/give powder_keg"); lay("campfire", x, y, z); go(prun, x, z + 2); look(x + .5, z + .5, .2); shot(pc, "01-campfire-out"); say("/give beef 9"); pick(pg, prun, "beef"); look(x + .5, z + .5, .2); use(); pc.wait_for_timeout(400); check("it says that it is out", "out" in notes(pc) and count(pg, "beef") == 9, notes(pc))
    say("/give flint_and_steel"); pick(pg, prun, "flint_and_steel"); look(x + .5, z + .5, .2); use(); check("flint and steel lights it, for both", puntil(lit(x, z), 3) and huntil(lit(x, z), 3), notes(pc)); pick(pg, prun, "beef"); look(x + .5, z + .5, .2)
    for _ in range(4):
        use(); pc.wait_for_timeout(250)
    check("four pieces of meat lie on it", puntil("game.life.bag.s.reduce((n, s) => n + (s && s[0] === 'beef' ? s[1] : 0), 0) === 5", 3), count(pg, "beef")); laid = time.time(); pc.wait_for_timeout(300); shot(pc, "02-campfire"); go(hrun, x, z + 2); go(prun, x + 2, z + 2); hlook(x + .5, z + .5, .2); shot(ph, "03-phone-campfire")
    pc.keyboard.press("e"); pc.wait_for_timeout(400); shot(pc, "04-bag"); pc.keyboard.press("e"); pc.wait_for_timeout(200)

    # ---------- a house that burns ----------
    X, Z = x, z - 5; say("/give oak_planks 64")
    for a, b in ((-1, 0), (0, 0), (1, 0), (-1, 1), (0, 1), (1, 1)):
        lay("oak_planks", X + a, y + b, Z, give=False)
    planks = f"(() => {{ let n = 0; for (let a = -1; a < 2; a++) for (let b = 0; b < 2; b++) if ((game.world.get({X} + a, {y} + b, {Z}) & 1023) === {ID['oak_planks']}) n++; return n; }})()"; had = pg(planks); check("a wooden wall", had >= 5, had)
    pick(pg, prun, "flint_and_steel"); began2 = time.time()
    for a in (0, 1, -1):                                                        # one spark sometimes goes out again
        go(prun, X + a, Z + 2); look(X + a + .5, Z + 1, .6); use(); pc.wait_for_timeout(200)
    check("the wall catches fire", puntil("true", 1) and fires(pg) > 0, [fires(pg), notes(pc)]); go(prun, X + 1, Z + 5); look(X + 1, Z + .5, 1); shot(pc, "05-fire")
    say("/time night"); pc.wait_for_timeout(700); shot(pc, "06-fire-at-night"); most = 1
    for _ in range(60):
        most = max(most, fires(pg)); pc.wait_for_timeout(500)
        if pg(planks) < had and most > 2: break
    shot(pc, "07-it-spreads"); check("it spreads and eats the wood", most > 2 and pg(planks) < had, [most, pg(planks), had, round(time.time() - began2)])
    go(hrun, x + 4, z + 4); say("/time day"); pc.wait_for_timeout(max(0, 1000 * (17 - time.time() + laid))); go(prun, x, z + 1); check("and is roasted", hg("game.life.bag.s.some(s => s?.[0] === 'cooked_beef')") or puntil("game.life.bag.s.some(s => s?.[0] === 'roast_beef' || s?.[0] === 'cooked_beef' || s?.[0] === 'steak')", 5), pg("game.life.bag.s.filter(s => s).map(s => s[0])"))

    # ---------- somebody burns ----------
    say("/heal"); lay("hay_bale", x + 3, y, z + 2); pick(pg, prun, "flint_and_steel"); go(prun, x + 3, z + 4); look(x + 3.5, z + 2.5, 1); use(); pc.wait_for_timeout(300); burning = pg(f"(game.world.get({x} + 3, {y} + 1, {z} + 2) & 1023) === {ID['fire']} || (game.world.get({x} + 3, {y}, {z} + 3) & 1023) === {ID['fire']}"); check("hay burns", burning, notes(pc))
    side = pg(f"(game.world.get({x} + 3, {y}, {z} + 3) & 1023) === {ID['fire']}"); go(hrun, x + 3, z + 3 if side else z + 2, y if side else y + 1); check("who stands in it burns, and sees it", huntil("game.life.me.hot && !document.getElementById('flames').hidden", 4), hg("game.life.me")); ph.wait_for_timeout(300); shot(ph, "08-phone-burning")
    go(hrun, x - 3, z + 5); check("still for a while after", hg("game.life.me.hot")); check("then it stops", huntil("!game.life.me.hot && document.getElementById('flames').hidden", 9)); say("/heal")

    # ---------- the settings, and a keg on the phone ----------
    prun("game.net.say({t: 'rule', what: 'fire', to: 'off'})"); check("no fire: what burns goes out", puntil("game.life.rules.fire === 'off'", 3) and (pc.wait_for_timeout(1500) or fires(pg) == 0), fires(pg)); prun("game.net.say({t: 'rule', what: 'kegs', to: 'on'})"); puntil("game.life.rules.kegs === 'on'", 3)
    pick(pg, prun, "flint_and_steel"); go(prun, x - 3, z + 5); look(x - 2.5, z + 3.5, -.02); use(); pc.wait_for_timeout(300); check("and nobody makes a new one", fires(pg) == 0 and "off" in notes(pc), notes(pc))
    lay("stone_bricks", x - 3, y, z - 1); lay("powder_keg", x - 2, y, z - 1); lay("powder_keg", x - 1, y, z - 1); go(prun, x - 2, z + 1); look(x - 1.5, z - .5, .6); shot(pc, "09-kegs")
    prun(f"game.player.teleport({x} - 1.5, {y} + .01, {z} + 3.5)"); say("/give flint_and_steel"); go(hrun, x - 2, z + 2); go(prun, x - 2, z + 3); look(x - 1.5, z + 2.5, 1); prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'flint_and_steel'), true])"); check("thrown to the phone", huntil("game.life.bag.s.some(s => s?.[0] === 'flint_and_steel')", 6)); go(prun, x + 3, z + 7); look(x - 1.5, z - .5, .6)
    pick(hg, hrun, "flint_and_steel"); go(hrun, x - 2, z + 1); hlook(x - 1.5, z - .2, .5); f.tap(w / 2, h / 2); check("a tap lights the keg", huntil(lit(x - 2, z - 1), 3) and puntil(lit(x - 2, z - 1), 2), hg("document.getElementById('notes').innerText")); go(hrun, x - 4, z + 7); hlook(x - 1.5, z - .5, .5); shot(ph, "10-phone-fuse"); shot(pc, "11-fuse")
    check("it goes off", puntil(f"(game.world.get({x} - 2, {y}, {z} - 1) & 1023) !== {ID['powder_keg']}", 6)); shot(pc, "12-bang"); pc.wait_for_timeout(1500); go(prun, x - 2, z + 5, y + 2); look(x - 1.5, z - .5, -1); shot(pc, "13-hole")
    check("and leaves a hole, for both", pg(f"game.world.get({x} - 2, {y} - 1, {z} - 1)") == 0 and huntil(f"game.world.get({x} - 2, {y} - 1, {z} - 1) === 0", 3)); check("the second keg went too", puntil(f"(game.world.get({x} - 1, {y}, {z} - 1) & 1023) !== {ID['powder_keg']}", 4))

    # ---------- a villager in the fire, and lava beside wood ----------
    prun("game.net.say({t: 'rule', what: 'fire', to: 'still'})"); say("/village"); pc.wait_for_timeout(800); puntil(SETTLED, 15); huntil(SETTLED, 15); say("/time day"); say("/animal none"); puntil("game.life.villagers.length > 2", 5); say("/give flint_and_steel"); pick(pg, prun, "flint_and_steel")
    who = pg("(() => { const v = game.life.villagers.find(v => v.sitting) ?? game.life.villagers[0]; return [v.at[0], v.at[1], v.at[2], v.at[3], v.home + '/' + v.n, v.sitting]; })()"); vx, vy, vz = who[:3]; them = f"game.life.villagers.find(v => v.home + '/' + v.n === '{who[4]}')"; far = f"Math.hypot({them}.x - {vx}, {them}.z - {vz})"
    ax, az = vx + math.sin(who[3]) * 4.2, vz - math.cos(who[3]) * 4.2; face = f"{{ const v = {them}, p = game.player; game.controls.yaw = Math.atan2(v.x - p.x, -(v.z - p.z)); game.controls.pitch = -.12; }}"
    for run, d in ((prun, 0), (hrun, 1.2)): run(f"game.player.teleport({ax} + {d}, {vy} + .01, {az}); game.life.landed(); {face}")
    pc.wait_for_timeout(500); shot(pc, "15-villager"); Y = vy if not who[5] else vy + 1
    prun(f"const X = Math.floor({vx}), Z = Math.floor({vz}); game.life.act('put', {{x: X, y: {Y} - 1, z: Z, nx: 0, ny: 1, nz: 0, cell: game.world.get(X, {Y} - 1, Z), dist: 3, fy: .5}}, [{{x: X, y: {Y}, z: Z, from: 0, to: {ID['fire']}}}], game.slot)")
    ran = puntil(f"{far} > .3", 3); pc.wait_for_timeout(100); prun(face); pc.wait_for_timeout(60); shot(pc, "16-villager-runs"); check("a villager in the fire runs, seen by both", ran and puntil(f"{far} > 2", 4) and huntil(f"{far} > 2", 3), pg(far)); prun(face); pc.wait_for_timeout(60); shot(pc, "19-villager-burns"); hrun(face); ph.wait_for_timeout(150); shot(ph, "17-phone-villager"); said = pg("document.body.innerText"); check("and shouts", any(t in said for t in ("Fire! Fire!", "it burns!", "Bring water!")))
    prun("game.net.say({t: 'rule', what: 'fire', to: 'off'})"); check("and comes back when it is out", puntil(f"{far} === 0 && !game.life.fled.size", 20) and huntil(f"{far} === 0", 3), pg(far)); prun(face); pc.wait_for_timeout(150); shot(pc, "18-villager-back")
    prun("document.exitPointerLock(); game.ui.show('settings')"); pc.wait_for_timeout(300); pc.locator("#kegs").scroll_into_view_if_needed(); shot(pc, "14-settings"); pc.click("#fire button:text-is('Not in villages')"); check("the admin chooses in the settings", huntil("game.life.rules.fire === 'villages'", 3))


if __name__ == "__main__":
    main(play, "h", "survival", ("--test",))
