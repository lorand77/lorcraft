"""Dragging in the bag, the second hand, arrows that come back, mending, diamond tools, fields, crops and young animals, in real
(headless) browsers: a PC and a phone (real touches) on the real server. Pictures shots/g-*.png. Run: npm run playtest:farm. Temporary data only.
"""
import json, sys
from contextlib import contextmanager

from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


ONLY = sys.argv[1:]        # some parts only: npm run playtest:farm -- bag hands


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"g-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    ID = block_ids()
    ask = lambda run, page, text: (run(f"game.net.say({{t: 'say', text: '{text}'}})"), page.wait_for_timeout(130))
    say = lambda text: ask(prun, pc, text)
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    # /give only works for the first player: the phone gets its things out of the PC's hands
    place = lambda page, i: page.locator("#bag .hot .place").nth(i) if i < 9 else page.locator("#bag .sides > div:nth-child(2) > .places:first-child .place").nth(i - 9) if i < 36 else page.locator("#bag .craft .places .place").nth(i - 36) if i < 45 else page.locator("#bag .five .place").nth(i - 46)
    mid = lambda loc: (lambda b: (b["x"] + b["width"] / 2, b["y"] + b["height"] / 2))(loc.bounding_box())
    block = lambda x, y, z: pg(f"game.world.get({x}, {y}, {z}) & 1023")
    age = lambda x, y, z: pg(f"game.world.get({x}, {y}, {z}) >> 10")

    def empty(run, page):
        run("for (let i = 0; i < 51; i++) if (game.life.bag.s[i]) game.life.op(['throw', i, true])"); page.wait_for_timeout(100)

    def hold(item, slot, run=prun, get=pg):
        i = find(get, item)
        if i >= 0 and i != slot:
            run(f"game.life.op(['bring', {i}, {slot}])")
        run(f"game.select({slot})"); pc.wait_for_timeout(120)
    say("/village"); pc.wait_for_timeout(600); puntil(SETTLED, 15); huntil(SETTLED, 15); say("/time day")

    @contextmanager
    def part(name):
        """One part of the test. An error in it does not stop the others. (`run` below leaves it out if it was not asked for.)"""
        try:
            yield
        except Exception as e:
            check(f"part {name} ran to the end", False, str(e)[:500]); shot(pc, f"failed-{name}-pc"); shot(ph, f"failed-{name}-phone")
        for run, page, sel in ((prun, pc, "#bag"), (hrun, ph, "#bag")):
            if page.is_visible(sel):
                run("game.back()"); page.wait_for_timeout(200)
    # ---------- the bag on the PC ----------
    if not ONLY or "bag" in ONLY:
      with part("bag"):
            say("/give oak_planks 9"); pc.keyboard.press("e"); pc.wait_for_timeout(200); place(pc, 0).click()
            pc.mouse.move(*mid(place(pc, 36))); pc.mouse.down()
            for i in (37, 39, 40):
                pc.mouse.move(*mid(place(pc, i)), steps=4)
            pc.wait_for_timeout(100); shot(pc, "01-dragging"); told = place(pc, 40).inner_text(); before = pg("game.life.bag.s[40]"); pc.mouse.up(); pc.wait_for_timeout(200)
            check("dragging spreads evenly over the grid", pg("[36, 37, 39, 40].every(i => game.life.bag.s[i]?.[1] === 2) && game.life.bag.s[45]?.[1] === 1"), pg("game.life.bag.s.slice(36, 46)")); check("the numbers show while you drag", told == "2" and before is None, [told, before])
            place(pc, 12).click(); pc.wait_for_timeout(400); pc.locator("#bag .craft .result").click(); pc.wait_for_timeout(200); check("and makes a workbench", pg("game.life.bag.s[45]?.[0]") == "workbench"); place(pc, 1).click(); pc.wait_for_timeout(400)
            place(pc, 12).dblclick(); pc.wait_for_timeout(250); check("a double click takes all of a kind", pg("game.life.bag.s[45]?.[0] === 'oak_planks' && game.life.bag.s[45][1] === 5 && game.life.bag.s.filter(s => s?.[0] === 'oak_planks').length === 1"), pg("game.life.bag.s.filter(s => s)"))
            pc.mouse.move(*mid(place(pc, 14))); pc.mouse.down(button="right"); [pc.mouse.move(*mid(place(pc, i)), steps=4) for i in (15, 16, 15, 14)]; pc.mouse.up(button="right"); pc.wait_for_timeout(200)
            check("dragging with the right button drops one each, once", pg("[14, 15, 16].every(i => game.life.bag.s[i]?.[1] === 1) && game.life.bag.s[45]?.[1] === 2"), pg("game.life.bag.s.slice(14, 17)")); place(pc, 0).click(); pc.keyboard.press("e"); pc.wait_for_timeout(300)

    # ---------- a flat piece of grass ----------
    gx, gz = pg("Math.floor(game.maker.sites.spawn().x)"), pg("Math.floor(game.maker.sites.spawn().z)") + 22
    wild = json.dumps([ID[n] for n in ("tall_grass", "fern", "red_flower", "yellow_flower", "blue_flower", "white_flower", "pink_flower", "purple_flower", "orange_flower", "brown_mushroom", "red_mushroom")])
    spot = pg(f"""(() => {{ const w = game.world, wild = new Set({wild}), id = (x, y, z) => w.get(x, y, z) & 1023, top = (x, z) => {{ for (let y = 140; y > 40; y--) if (id(x, y, z) && !wild.has(id(x, y, z))) return y; }};
      for (let r = 0; r < 60; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {{ if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = {gx} + a, Z = {gz} + b, y = top(X, Z); let ok = !!y;
        for (let x = -3; x <= 4 && ok; x++) for (let z = -2; z <= 6 && ok; z++) ok = top(X + x, Z + z) === y && id(X + x, y, Z + z) === {ID['grass']} && (Math.abs(x) > 2 || z > 2 || z < -1 || id(X + x, y + 1, Z + z) === 0);
        if (ok) return [X, y, Z]; }} return null; }})()""")
    check("there is a flat meadow", spot is not None, spot); X, Y, Z = spot
    stand = lambda run, page, x, z, tx, tz, up=0: (run(f"game.player.teleport({x} + .5, {Y} + 1.01, {z} + .5); const p = game.player; game.controls.yaw = Math.atan2({tx} - {x}, -({tz} - {z})); game.controls.pitch = Math.atan2({Y} + 1 + {up} - p.y - 1.62, Math.hypot({tx} - {x}, {tz} - {z})); game.life.landed()"), page.wait_for_timeout(300))
    for run, page in ((prun, pc), (hrun, ph)):                                  # not further than 30 blocks at once
        x, z = pg("game.player.x"), pg("game.player.z"); far = max(abs(X - x), abs(Z - z)); n = int(far // 25) + 1
        for k in range(1, n):
            run(f"game.player.teleport({x} + ({X} - {x}) * {k} / {n}, {Y} + 12, {z} + ({Z} - {z}) * {k} / {n}); game.life.landed()"); page.wait_for_timeout(500)
    pc.mouse.move(640, 360); stand(prun, pc, X, Z + 3, X, Z); stand(hrun, ph, X - 3, Z + 3, X, Z); puntil(SETTLED, 10); huntil(SETTLED, 10); say("/animal none")          # a sheep in the way gets the click that was meant for the field

    def seen(x, y, z):
        return hg(f"(() => {{ for (let sy = -.9; sy < .9; sy += .04) for (let sx = -.6; sx < .6; sx += .04) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {x} && q.y === {y} && q.z === {z} && q.ny === 1 && document.elementFromPoint(px, py)?.tagName === 'CANVAS') return [px, py]; }} return null; }})()")

    def hand_over(*things):
        """The phone player gets things: thrown to them by the PC."""
        empty(prun, pc)
        for t in things:
            say(f"/give {t}")
        stand(hrun, ph, X - 3, Z + 4, X - 3, Z + 1); stand(prun, pc, X - 3, Z + 6, X - 3, Z + 3); prun("for (let i = 0; i < 36; i++) if (game.life.bag.s[i]) game.life.op(['throw', i, true])"); prun(f"game.player.teleport({X} + 4.5, {Y} + 1.01, {Z} + 5.5); game.life.landed()")
        want = [t.split()[0] for t in things]; ok = huntil(" && ".join(f"game.life.bag.s.some(s => s?.[0] === '{t}')" for t in want), 4); return ok
    # ---------- the middle button, and the second hand ----------
    if not ONLY or "hands" in ONLY:
      with part("hands"):
            say("/give grass 3"); i = find(pg, "grass"); prun(f"for (const q of [['click', {i}, false], ['click', 30, false], ['close']]) game.life.op(q)"); pc.wait_for_timeout(150)
            pc.mouse.click(640, 360, button="middle"); pc.wait_for_timeout(250); check("the middle button fetches the block from the bag", pg("game.life.held?.[0]") == "grass" and pg("game.life.bag.s[30]") is None, [pg("game.life.held"), pg("game.hit && game.hit.cell")])
            empty(prun, pc); say("/give torch 5"); prun("game.select(0)"); pc.wait_for_timeout(100); pc.keyboard.press("f"); pc.wait_for_timeout(200); say("/give diamond_sword"); hold("diamond_sword", 0); check("F puts torches into the second hand", pg("game.life.bag.s[50]?.[0]") == "torch" and pc.is_visible(".slot.off"))
            pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(350); at = pg("[...Array(7).keys()].flatMap(a => [...Array(7).keys()].map(b => [a, b])).find(([a, b]) => (game.world.get(%d + a, %d, %d + b) & 1023) === %d)" % (X - 3, Y + 1, Z - 3, ID["torch"])); check("with a sword in the right hand the torch comes from the left", at is not None and pg("game.life.bag.s[50]?.[1]") == 4, at); shot(pc, "02-second-hand")
            stand(hrun, ph, X, Z - 1, X, Z + 3, 1.2); prun("game.controls.yaw = 0; game.controls.pitch = 0"); ph.wait_for_timeout(500); shot(ph, "03-both-hands"); check("the other sees both hands", hg("[...game.life.looks.values()].some(l => l.held === 'diamond_sword' && l.off === 'torch')"))

    # ---------- arrows come back ----------
    if not ONLY or "arrows" in ONLY:
      with part("arrows"):
            empty(prun, pc); pc.wait_for_timeout(300); stand(hrun, ph, X + 4, Z + 4, X, Z); stand(prun, pc, X, Z + 4, X, Z - 2); prun("game.life.things.clear()"); say("/give bow"); say("/give arrow 3"); hold("bow", 0); prun("game.controls.yaw += .5")
            pc.mouse.down(button="right"); pc.wait_for_timeout(1000); pc.mouse.up(button="right"); pc.wait_for_timeout(700); check("an arrow sticks in the ground", count(pg, "arrow") == 2 and pg("[...game.life.arrows.values()].some(a => a.at)"), count(pg, "arrow")); shot(pc, "04-arrow")
            end = pg("[...game.life.arrows.values()].find(a => a.at)?.at"); prun(f"game.player.teleport({end[0]}, {Y} + 1.01, {end[2]} + .8); game.life.landed()"); check("walking there brings it back", puntil("game.life.bag.s.reduce((n, s) => n + (s?.[0] === 'arrow' ? s[1] : 0), 0) === 3 && game.life.arrows.size === 0", 3), count(pg, "arrow"))

    # ---------- a field, on the PC ----------
    if not ONLY or "field" in ONLY:
      with part("field"):
            say("/animal none")
            empty(prun, pc); say("/give water_bucket"); say("/give iron_shovel"); hold("iron_shovel", 2); stand(prun, pc, X, Z + 2, X, Z); pc.mouse.down(); dug = puntil(f"game.world.get({X}, {Y}, {Z}) === 0", 4); pc.mouse.up(); hold("water_bucket", 0)
            prun(f"game.controls.pitch = Math.atan2({Y} + .6 - game.player.y - 1.62, 2.5)"); pc.wait_for_timeout(200); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("a hole with water", dug and pg(f"game.world.get({X}, {Y}, {Z})") == ID["water"] and block(X, Y + 1, Z + 1) == 0, [dug, pg(f"game.world.get({X}, {Y}, {Z})")])
            say("/give iron_hoe"); hold("iron_hoe", 3); field = [(X - 1, Z), (X + 1, Z), (X - 1, Z - 1), (X, Z - 1), (X + 1, Z - 1)]
            for x, z in field:
                stand(prun, pc, x, z + 2, x, z); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(200)
            check("the hoe makes farmland", all(block(x, Y, z) in (ID["farmland"], ID["wet_farmland"]) for x, z in field), [block(x, Y, z) for x, z in field]); check("the hoe wears", pg("game.life.held?.[2]") == 5, pg("game.life.held"))
            check("water makes it dark", puntil(" && ".join(f"(game.world.get({x}, {Y}, {z}) & 1023) === {ID['wet_farmland']}" for x, z in field), 6)); shot(pc, "05-field")
            say("/give wheat_seeds 9"); say("/give carrot 4"); say("/give potato 4"); hold("wheat_seeds", 0)
            for k, (x, z) in enumerate(field):
                hold("wheat_seeds" if k < 3 else "carrot" if k == 3 else "potato", 0); stand(prun, pc, x, z + 2, x, z); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(200)
            crops = [ID["wheat_crop"]] * 3 + [ID["carrot_crop"], ID["potato_crop"]]; check("seeds, carrots and potatoes are planted", [block(x, Y + 1, z) for x, z in field] == crops, [block(x, Y + 1, z) for x, z in field])
            stand(prun, pc, X, Z + 3, X, Z); shot(pc, "06-sown"); say("/grow"); check("they grow", puntil(" && ".join(f"(game.world.get({x}, {Y} + 1, {z}) >> 10) === 7" for x, z in field), 5)); pc.wait_for_timeout(300); shot(pc, "07-ripe")

    # ---------- the phone: a hoe, seeds, harvest ----------
    if not ONLY or "phone" in ONLY:
      with part("phone"):
            say("/animal none")
            check("the phone gets a hoe and seeds", hand_over("iron_hoe", "wheat_seeds 5", "wheat 6", "carrot 3"), hg("game.life.bag.s.filter(s => s)"))
            a, b = X - 2, Z; stand(hrun, ph, X - 3, Z + 3, a, b); hold("iron_hoe", 0, hrun, hg); at = seen(a, Y, b); f.tap(*at) if at else None; ph.wait_for_timeout(300); check("a tap with the hoe makes farmland", block(a, Y, b) in (ID["farmland"], ID["wet_farmland"]), [at, block(a, Y, b)])
            hold("wheat_seeds", 1, hrun, hg); at = seen(a, Y, b); f.tap(*at) if at else None; ph.wait_for_timeout(300); check("a tap plants seeds", block(a, Y + 1, b) == ID["wheat_crop"], [at, block(a, Y + 1, b)]); shot(ph, "08-phone-field")
            say("/grow"); huntil(f"(game.world.get({a}, {Y} + 1, {b}) >> 10) === 7", 4); n = count(hg, "wheat"); at = hg(f"(() => {{ for (let sy = -.9; sy < .9; sy += .03) for (let sx = -.6; sx < .6; sx += .03) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {a} && q.y === {Y} + 1 && q.z === {b} && document.elementFromPoint(px, py)?.tagName === 'CANVAS') return [px, py]; }} return null; }})()")
            f.tap(*at, 700) if at else None; ph.wait_for_timeout(300); hrun(f"game.player.teleport({a} + .5, {Y} + 1.01, {b} + 1.2); game.life.landed()"); check("a finger held still harvests", at is not None and huntil(f"game.life.bag.s.reduce((n, s) => n + (s?.[0] === 'wheat' ? s[1] : 0), 0) === {n + 1}", 3), [at, n, count(hg, "wheat")])

    # ---------- the phone's bag: drag things ----------
    if not ONLY or "drag" in ONLY:
      with part("drag"):
            hold("wheat", 0, hrun, hg); ph.tap("#touch button:has-text('Bag')") if ph.locator("#touch button:has-text('Bag')").count() else hrun("game.life.press('bag')"); ph.wait_for_timeout(300); n = hg("game.life.bag.s[0]?.[1]")
            x, y = mid(place(ph, 0)); f.put(1, x, y); f.move(1, *mid(place(ph, 36))); ph.wait_for_timeout(80); shot(ph, "09-phone-dragging"); f.lift(1); ph.wait_for_timeout(250); check("a finger drags a pile to another place", hg("game.life.bag.s[36]?.[0]") == "wheat" and hg("game.life.bag.s[36][1]") == n and hg("!game.life.bag.s[45] && !game.life.bag.s[0]"), hg("game.life.bag.s.slice(36, 46)"))
            f.tap(*mid(place(ph, 36))); x, y = mid(place(ph, 36)); f.put(1, x, y); f.move(1, *mid(place(ph, 37))); f.move(1, *mid(place(ph, 40))); shot(ph, "10-phone-spreading"); f.lift(1); ph.wait_for_timeout(250); k = n // 3
            check("and spreads what it holds", hg(f"[36, 37, 40].every(i => game.life.bag.s[i]?.[1] === {k})"), hg("game.life.bag.s.slice(36, 46)"))
            f.tap(*mid(place(ph, 12))); f.tap(*mid(place(ph, 36)), 500); ph.wait_for_timeout(150); check("holding still takes half", hg("game.life.bag.s[45]?.[0]") == "wheat", hg("game.life.bag.s[45]")); ph.tap("#bag .close"); ph.wait_for_timeout(300)

    # ---------- the phone: making things, and buttons while the thumb walks ----------
    if not ONLY or "taps" in ONLY:
      with part("taps"):
            hand_over("oak_planks 20", "torch 3"); at = lambda sel: mid(ph.locator(sel)); tap = lambda loc: (f.tap(*mid(loc)), ph.wait_for_timeout(100)); hrun("game.select(8)")
            i = find(hg, "oak_planks"); f.tap(*at("#touch .bag")); ph.wait_for_timeout(300); check("a tap opens the bag", ph.is_visible("#bag")); tap(place(ph, i)); ph.wait_for_timeout(400); tap(place(ph, 36)); tap(place(ph, 39)); tap(ph.locator("#bag .craft .result"))
            check("a tap on the product puts it into the bag, though the hand is not empty", count(hg, "stick") == 4 and hg("game.life.bag.s[45]?.[0]") == "oak_planks", hg("game.life.bag.s.filter(s => s)")); check("and says so", "+4 Stick" in ph.inner_text("#bag .made") and "4 in your bag" in ph.inner_text("#bag .made"), ph.inner_text("#bag .made")); shot(ph, "19-phone-made")
            [tap(place(ph, k)) for k in (36, 36, 39, 39)]; f.tap(*at("#bag .craft .result"), 600); ph.wait_for_timeout(200); check("a finger that stays makes all of it", count(hg, "stick") >= 12 and hg("game.life.bag.result") is None, [count(hg, "stick"), hg("game.life.bag.s.slice(36, 41)")]); ph.tap("#bag .close"); ph.wait_for_timeout(300)
            cx, cy = at("#stick"); f.put(1, cx, cy); f.move(1, cx, cy - 40, 3); f.put(2, *mid(ph.locator("#bar .slot, .slot").nth(3))); f.lift(2); ph.wait_for_timeout(150); check("the hotbar answers while the thumb walks", hg("game.slot") == 3 and hg("game.touch.y") > .5, [hg("game.slot"), hg("game.touch.y")])
            f.put(2, *at("#touch .bag")); f.lift(2); ph.wait_for_timeout(300); check("the bag too", ph.is_visible("#bag") and hg("game.touch.y") == 0); f.lift(1); ph.tap("#bag .close"); ph.wait_for_timeout(300)
            f.put(1, cx, cy); f.move(1, cx, cy - 40, 3); check("and afterwards the stick still works", hg("game.touch.y") > .5); f.lift(1); ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(300); ph.set_viewport_size({"width": 360, "height": 640}); f.tap(*at("#touch .bag")); ph.wait_for_timeout(300); ph.tap("#bag .recipesbutton"); ph.wait_for_timeout(200); shot(ph, "20-small-phone")
            b = ph.locator("#bag .close").bounding_box(); check("on a small phone the bag's cross is on the glass", b["x"] + b["width"] <= 360, b); ph.tap("#bag .recipesbutton"); ph.tap("#bag .close"); ph.wait_for_timeout(200); ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(300); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(300)
            hrun("game.controls.pitch = -1.3"); f.put(1, 422, 150); huntil("game.touch.dig", 2); f.put(2, 600, 120); f.move(2, 640, 120); f.lift(2); ph.wait_for_timeout(80); check("a finger goes on digging when a second one is lifted", hg("!!game.touch.dig")); f.lift(1); ph.wait_for_timeout(80); check("and stops when it is lifted itself", hg("game.touch.dig") is None)
            back = lambda: (hrun("setTimeout(() => history.back(), 0)"), ph.wait_for_timeout(500)); f.tap(*at("#touch .bag")); ph.wait_for_timeout(300); back(); check("the phone's back button closes the bag", hg("game.ui.screen") == "none", hg("game.ui.screen")); back(); check("and then opens the menu", hg("game.ui.screen") == "start", hg("game.ui.screen"))
            ph.tap("button:text-is('Settings')"); ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(300); ph.set_viewport_size({"width": 360, "height": 640}); ph.wait_for_timeout(200); x, y = mid(ph.locator(".set.volume input")); was = hg("game.settings.volume"); f.put(1, x + 90, y); f.move(1, x + 90, y - 180, 12); f.lift(1); ph.wait_for_timeout(300); check("scrolling over a slider changes nothing", hg("game.settings.volume") == was, [was, hg("game.settings.volume")])
            ph.wait_for_timeout(300); x, y = mid(ph.locator(".set.volume input")); f.put(1, x, y); f.move(1, x - 90, y, 12); f.lift(1); check("but it can be moved", hg("game.settings.volume") < was, hg("game.settings.volume")); shot(ph, "21-settings-phone"); back(); check("back from the settings comes to the menu", hg("game.ui.screen") == "start"); ph.tap("button:text-is('Play')"); ph.wait_for_timeout(300)
            f.put(1, *at("#touch .big")); ph.wait_for_timeout(100); up = hg("game.touch.up"); hrun("Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden;"); check("everything is let go when another app comes to the front", up and not hg("game.touch.up")); f.lift(1)
            ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(300); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(300); f.tap(*at("#touch .bag")); ph.wait_for_timeout(300); ph.tap("#bag .recipesbutton"); ph.tap("#bag .find"); ph.keyboard.type("sword"); ph.wait_for_timeout(150); b = ph.locator("#bag .recipe").first.bounding_box(); check("searching, what is found shows above the keyboard", b["y"] + b["height"] < 180, b)
            f.tap(*mid(ph.locator("#bag .recipe").first)); ph.wait_for_timeout(450); check("a tap on it shows how it is made", "sword" in ph.inner_text("#bag .how").lower() and ph.is_visible("#bag .craft"), ph.inner_text("#bag .how")); ph.tap("#bag .recipesbutton"); ph.tap("#bag .close"); ph.wait_for_timeout(300)

    # ---------- bread at a workbench, mending ----------
    if not ONLY or "mend" in ONLY:
      with part("mend"):
            empty(prun, pc); [say(f"/give {t}") for t in ("workbench", "wheat 7")]; hold("workbench", 0); stand(prun, pc, X + 3, Z + 4, X + 3, Z + 2); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); stand(prun, pc, X + 3, Z + 4, X + 3, Z + 2, .5); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
            check("the workbench opens", pc.is_visible("#bag") and pc.inner_text("#bag h2") == "Workbench"); place(pc, find(pg, "wheat")).click(); pc.mouse.move(*mid(place(pc, 39))); pc.mouse.down(); [pc.mouse.move(*mid(place(pc, i)), steps=4) for i in (40, 41)]; pc.mouse.up(); pc.wait_for_timeout(200); pc.keyboard.down("Shift"); pc.locator("#bag .craft .result").click(); pc.keyboard.up("Shift"); pc.wait_for_timeout(200)
            check("three wheat in a row make bread, all at once with Shift", count(pg, "bread") == 2, pg("game.life.bag.s.filter(s => s)")); pc.keyboard.press("e"); pc.wait_for_timeout(300)
            empty(prun, pc); say("/give iron_hoe"); hold("iron_hoe", 0)
            for x in (X + 3, X + 4):
                stand(prun, pc, x, Z + 1, x, Z - 1); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(200)
            worn = pg("game.life.held?.[2]"); say("/give iron_ingot 2"); pc.keyboard.press("e"); pc.wait_for_timeout(200); pc.locator("#bag .hot .place").nth(0).click(); place(pc, 36).click(); place(pc, find(pg, "iron_ingot")).click(); place(pc, 37).click(button="right"); pc.wait_for_timeout(150); shot(pc, "11-mending")
            check("a worn hoe and an iron ingot make a whole hoe", (worn or 0) > 0 and pg("game.life.bag.result?.[0] === 'iron_hoe' && !game.life.bag.result[2]"), [worn, pg("game.life.bag.s.slice(36, 40)"), pg("game.life.bag.result")]); pc.keyboard.press("e"); pc.wait_for_timeout(200); empty(prun, pc)

    # ---------- a double chest ----------
    if not ONLY or "chest" in ONLY:
      with part("chest"):
            say("/animal none"); empty(prun, pc); prun("game.life.things.clear()"); say("/give chest 4"); say("/give emerald 5"); hold("chest", 0); far = Z + 5
            joins = lambda x: pg(f"(c => (c & 1023) === {ID['chest']} ? c >> 12 & 3 : -1)(game.world.get({x}, {Y} + 1, {far - 2}))")
            for x in (X, X + 1):
                stand(prun, pc, x, far, x, far - 2, -.4); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
            check("two chests side by side become one", [joins(X), joins(X + 1)] == [2, 1], [joins(X), joins(X + 1)])
            stand(prun, pc, X + 2, far, X + 2, far - 2); pc.keyboard.down("Shift"); pc.wait_for_timeout(250); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); pc.keyboard.up("Shift"); puntil(f"(game.world.get({X + 2}, {Y} + 1, {far - 2}) & 1023) === {ID['chest']}", 2)
            check("sneaking, one stays single", joins(X + 2) == 0, joins(X + 2)); stand(prun, pc, X + 1, far + 1, X + 1, far - 2, .4); pc.wait_for_timeout(600); shot(pc, "15-double-chest")
            boxes = lambda page: page.locator("#bag .sides > div:first-child .places.nine .place:visible")
            stand(prun, pc, X + 1, far, X + 1, far - 2, .3); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("it opens with 54 places", pc.is_visible("#bag") and pc.inner_text("#bag h2") == "Double chest" and boxes(pc).count() == 54, [pc.inner_text("#bag h2"), boxes(pc).count()])
            place(pc, find(pg, "emerald")).click(); boxes(pc).nth(53).click(); pc.wait_for_timeout(250); shot(pc, "16-double-chest-open"); check("the last place holds something", pg("game.life.bag.crate[53]?.[0]") == "emerald" and pg("!game.life.bag.s[45]"), pg("game.life.bag.crate[53]"))
            stand(hrun, ph, X, far, X, far - 2, .3); at = hg(f"(() => {{ for (let sy = -.9; sy < .9; sy += .03) for (let sx = -.6; sx < .6; sx += .03) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {X} && q.y === {Y} + 1 && q.z === {far - 2} && document.elementFromPoint(px, py)?.tagName === 'CANVAS') return [px, py]; }} return null; }})()")
            f.tap(*at) if at else None; ph.wait_for_timeout(500); check("the phone opens the other half and sees the same", ph.is_visible("#bag") and boxes(ph).count() == 54 and hg("game.life.bag.crate?.[53]?.[0]") == "emerald", [at, hg("game.life.bag.crate?.length")]); shot(ph, "17-double-chest-phone")
            last = boxes(ph).nth(53); last.scroll_into_view_if_needed(); b = last.bounding_box(); check("its last row can be reached", b["y"] >= 0 and b["y"] + b["height"] <= 390, b); f.tap(*mid(last)); ph.wait_for_timeout(200); f.tap(*mid(place(ph, 9))); ph.wait_for_timeout(300)
            check("taking it out by touch", count(hg, "emerald") == 5 and pg("game.life.bag.crate[53]") is None, [count(hg, "emerald"), pg("game.life.bag.crate[53]")]); ph.tap("#bag .close"); ph.wait_for_timeout(300)
            pc.keyboard.press("e"); pc.wait_for_timeout(300); say("/give iron_axe"); hold("iron_axe", 1); stand(prun, pc, X, far, X, far - 2, .3); pc.mouse.down(); gone = puntil(f"game.world.get({X}, {Y} + 1, {far - 2}) === 0", 5); pc.mouse.up(); pc.wait_for_timeout(300)
            check("breaking one half leaves a small chest", gone and joins(X + 1) == 0, [gone, joins(X + 1)]); stand(prun, pc, X + 1, far + 1, X + 1, far - 2, .4); shot(pc, "18-one-half-left"); empty(prun, pc)
            for x in (X + 1, X + 2):
                stand(prun, pc, x, far, x, far - 2, .3); pc.mouse.down(); puntil(f"game.world.get({x}, {Y} + 1, {far - 2}) === 0", 6); pc.mouse.up(); pc.wait_for_timeout(200)
            empty(prun, pc); prun("game.select(0)")

    # ---------- animals push each other, and you ----------
    if not ONLY or "push" in ONLY:
      with part("push"):
            say("/animal none"); stand(prun, pc, X, Z + 5, X, Z + 1); [say("/animal cow 4") for _ in range(4)]; cows = "[...game.life.mobs.values()].filter(m => m.kind === 0)"; apart = f"(() => {{ const l = {cows}; let d = 99; for (const a of l) for (const b of l) if (a !== b) d = Math.min(d, Math.hypot(a.to[0] - b.to[0], a.to[2] - b.to[2])); return l.length >= 4 ? d : 0; }})()"
            check("four cows put down in one place move apart", puntil(f"{apart} > .72", 6), pg(apart)); shot(pc, "11b-cows-apart")
            prun(f"const [x, y, z] = {cows}[0].to; game.player.teleport(x + .25, y + .01, z + .1); game.life.landed(); window.was = [game.player.x, game.player.z]; window.shoved = 0; const f = game.life.shoved.bind(game.life); game.life.shoved = t => {{ f(t); shoved = Math.max(shoved, Math.hypot(game.player.shoveX, game.player.shoveZ)); }}")
            check("standing in a cow: she is pushed, and so is the cow", puntil(f"Math.min(...{cows}.map(m => Math.hypot(m.to[0] - game.player.x, m.to[2] - game.player.z))) > .6 && shoved > .3 && Math.hypot(game.player.x - was[0], game.player.z - was[1]) > .03", 4), pg(f"[shoved, game.player.x - was[0], game.player.z - was[1], ...{cows}.map(m => Math.hypot(m.to[0] - game.player.x, m.to[2] - game.player.z))]")); say("/animal none")

    # ---------- animals have young ----------
    if not ONLY or "cows" in ONLY:
      with part("cows"):
            check("the phone gets wheat", hand_over("wheat 5")); say("/give wheat 12"); hold("wheat", 0); stand(prun, pc, X, Z + 5, X, Z + 1); say("/animal cow 4"); prun("game.controls.yaw += .5"); pc.wait_for_timeout(80); say("/animal cow 4"); mine = f"[...game.life.mobs].filter(([, m]) => m.kind === 0 && Math.hypot(m.x - {X}, m.z - {Z}) < 16)"; puntil(f"{mine}.length >= 2", 3)
            first = pg(f"{mine}.map(m => m[0])"); check("cows come to whoever holds wheat", puntil(f"{mine}.filter(([, m]) => Math.hypot(m.x - game.player.x, m.z - game.player.z) < 3).length >= 2", 8), pg(f"{mine}.map(([, m]) => Math.hypot(m.x - game.player.x, m.z - game.player.z))"))
            look = lambda run, i: run(f"const m = game.life.mobs.get({i}), p = game.player; if (m) {{ const [x, y, z] = game.life.where(m, performance.now()); game.controls.yaw = Math.atan2(x - p.x, -(z - p.z)); game.controls.pitch = Math.atan2(y + .7 - p.y - 1.62, Math.hypot(x - p.x, z - p.z)); }}")
            love = lambda i: f"!!game.life.mobs.get({i})?.love"
            for _ in range(12):
                look(prun, first[0]); pc.wait_for_timeout(60); pc.mouse.click(640, 360, button="right")
                if puntil("[...game.life.mobs.values()].some(m => m.love)", .8):
                    break
            fed = pg("[...game.life.mobs].filter(([, m]) => m.love).map(([i]) => i)"); check("a right click feeds a cow", len(fed) == 1 and count(pg, "wheat") == 11, [fed, count(pg, "wheat")]); shot(pc, "12-fed"); first = fed + [i for i in first if i not in fed]
            # the phone feeds the other one
            hold("wheat", 0, hrun, hg); tapped = False; had = count(hg, "wheat")
            hrun(f"const m = game.life.mobs.get({first[1]}); game.player.teleport(m.x + 2.4, {Y} + 1.01, m.z); game.life.landed()"); ph.wait_for_timeout(300)
            for _ in range(12):
                look(hrun, first[1]); ph.wait_for_timeout(60); q = hg(f"(() => {{ for (let sy = -.5; sy < .5; sy += .05) for (let sx = -.4; sx < .4; sx += .05) {{ const a = game.life.seen(game.ray(sx, sy)), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (a.mob === {first[1]} && document.elementFromPoint(px, py)?.tagName === 'CANVAS') return [px, py]; }} return null; }})()")
                if q:
                    f.tap(*q)
                if q and huntil(f"game.life.bag.s[0]?.[1] === {had - 1}", .8):
                    tapped = True; break
            check("a tap feeds the other one, and does not hit it", tapped and hg(f"game.life.mobs.get({first[1]}).hurt === 0"), [first, hg("game.life.bag.s[0]")])
            ok = puntil("[...game.life.mobs.values()].some(m => m.young)", 15); prun("const c = [...game.life.mobs.values()].find(m => m.young), p = game.player; if (c) { p.teleport(c.x, p.y, c.z + 3); game.controls.yaw = 0; game.controls.pitch = -.3; game.life.landed(); }"); pc.wait_for_timeout(500); shot(pc, "13-calf"); prun("const c = [...game.life.mobs.values()].find(m => m.young), p = game.player; if (c) { p.teleport(c.x - 2.5, p.y, c.z); game.controls.yaw = Math.PI / 2; game.controls.pitch = -.35; game.life.landed(); }"); pc.wait_for_timeout(400); prun("for (const [i, m] of game.life.mobs) if (!m.young) game.life.mobs.delete(i)"); shot(pc, "13b-calf");      # without its parents in front of it
            check("a calf is born", ok, pg("[...game.life.mobs.values()].map(m => [m.kind, m.young, m.love])"))
            say("/grow"); check("and grows up", puntil("![...game.life.mobs.values()].some(m => m.young)", 3))

            # what the new things look like
            empty(prun, pc); [say(f"/give {t}") for t in ("diamond_pickaxe", "diamond_axe", "diamond_hoe", "tipped_pickaxe", "tipped_axe", "tipped_shovel", "tipped_sword", "tipped_hoe", "bread 3", "baked_potato 3", "wheat 3", "wheat_seeds 3", "carrot 3", "potato 3", "steel_block 2", "nickel_steel_block 2", "diamond_helmet", "diamond_body_armour", "diamond_leg_armour", "diamond_boots")]
            pc.keyboard.press("e"); pc.wait_for_timeout(300); shot(pc, "14-things"); pc.click("#bag .recipesbutton"); pc.wait_for_timeout(200); shot(pc, "15-recipes"); pc.evaluate("[...document.querySelectorAll('.recipes h3')].at(-1).scrollIntoView()"); pc.wait_for_timeout(200); shot(pc, "16-mending-text"); pc.keyboard.press("e")


main(play, "g", "survival", ("--test",))
