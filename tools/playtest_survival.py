"""Milestone 4 in real (headless) browsers: survival with a PC and a phone on the real server. Pictures shots/s-*.png.
Run: npm run playtest:survival. Temporary data only; uses the server's test commands (--test).
"""
import sqlite3
import time

from playtest_online import Fingers, SETTLED, SHOTS, URL, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"s-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    shot(pc, "01-start"); pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    s0 = pg("(() => { const s = game.maker.sites.spawn(), p = game.player; return [Math.round(Math.hypot(p.x - s.x, p.z - s.z)), game.life.villagers.length]; })()"); check("you start about 200 blocks from the village", 140 < s0[0] < 260 and s0[1] == 0, s0); check("both read that there is a village", all("There is a village" in p.text_content("#log") for p in (pc, ph))); shot(pc, "01-alone"); shot(ph, "01-phone-alone")
    say("/village"); pc.wait_for_timeout(600); puntil(SETTLED, 15); huntil(SETTLED, 15); check("everybody is in the village", puntil("game.life.villagers.length > 3", 4) and huntil("game.life.villagers.length > 3", 4))
    shot(pc, "02-village"); shot(ph, "03-phone-village")
    check("you start with an empty bag, full health", pg("game.life.bag.s.every(s => !s) && game.life.me.hp === 20"))
    check("there are villagers", pg("game.life.villagers.length") > 3, pg("game.life.villagers.length"))

    # no flying
    pc.keyboard.press("f"); pc.keyboard.press("Space"); pc.keyboard.press("Space"); check("no flying in survival", not pg("game.player.flying")); pc.wait_for_timeout(700)

    # a villager says something
    pc.mouse.move(640, 360)
    v = pg("(() => { const v = game.life.villagers.find(v => !v.trader); return [v.x, v.y, v.z, v.yaw]; })()")
    prun(f"game.player.teleport({v[0]} + Math.sin({v[3]}) * 2.9, {v[1]} + .1, {v[2]} - Math.cos({v[3]}) * 2.9); game.controls.yaw = {v[3]} + Math.PI; game.controls.pitch = -.12"); pc.wait_for_timeout(1200)
    pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); shot(pc, "04-villager"); check("villagers talk", ":" in pc.inner_text("#names"), pc.inner_text("#names"))

    # a flat place to try things: near the start
    gx, gz = pg("Math.floor(game.maker.sites.spawn().x)"), pg("Math.floor(game.maker.sites.spawn().z)") + 10
    gy = pg(f"game.maker.ground({gx}, {gz})") + 1
    for gz in range(gz, gz + 5):                    # not at cobblestone (13): that needs a pickaxe, and the village square differs from world to world
        prun(f"game.player.teleport({gx}.5, {gy}, {gz}.5); game.controls.yaw = 0; game.controls.pitch = -.75"); pc.wait_for_timeout(400)
        if pg("(game.world.get(game.hit.x, game.hit.y, game.hit.z) & 1023) !== 13"):
            break
    look = pg("[game.hit.x, game.hit.y, game.hit.z]"); cell = f"game.world.get({look[0]}, {look[1]}, {look[2]})"; t = time.time()
    pc.mouse.move(640, 360); pc.mouse.down(); pc.wait_for_timeout(350); mid = pg(cell); bits = pg("game.chips.all.length"); shot(pc, "05-digging"); puntil(cell + " === 0", 6); burst = pg("game.chips.all.length"); shot(pc, "05-broken"); took = time.time() - t; pc.mouse.up(); pc.wait_for_timeout(150); prun(f"game.player.teleport({gx}.5, {gy}, {gz - 1}.3)"); puntil("game.life.bag.s.some(s => s)", 3); prun(f"game.player.teleport({gx}.5, {gy}, {gz}.5)"); pc.wait_for_timeout(300)
    check("digging takes time, and the block is in the bag", mid != 0 and took > .4 and pg("game.life.bag.s.some(s => s)"), [round(took, 2), pg("game.life.bag.s.filter(s => s)")])
    check("pieces fly while digging and when it breaks", bits > 0 and burst >= 20, [bits, burst])
    pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("and can be put back", pg("game.life.bag.s.every(s => !s)") and huntil(cell + " !== 0", 2), pg("game.life.bag.s.filter(s => s)"))

    # crafting by hand: log -> planks -> workbench
    say("/give oak_log 6"); pc.keyboard.press("e"); pc.wait_for_timeout(200); check("E opens the bag", pc.is_visible("#bag"))
    slot = lambda area, n: pc.locator(f"#bag .{area} .place").nth(n)
    slot("hot", 0).click(); pc.mouse.move(400, 300); pc.locator("#bag .craft .places .place").nth(0).click(button="right"); pc.wait_for_timeout(150); check("one log in the grid makes planks", "Oak planks" in (pc.get_attribute("#bag .craft .result", "title") or ""), pc.get_attribute("#bag .craft .result", "title")); shot(pc, "06-bag")
    slot("hot", 0).click(); pc.locator("#bag .craft .result").click(); pc.locator("#bag .sides > div:nth-child(2) > .places:first-child .place").nth(0).click(); pc.wait_for_timeout(100)
    planks = pc.locator("#bag .sides > div:nth-child(2) > .places:first-child .place").nth(0); planks.click()
    for i in (0, 1, 3, 4):
        pc.locator("#bag .craft .places .place").nth(i).click(button="right")
    pc.locator("#bag .craft .result").click(modifiers=["Shift"]); pc.wait_for_timeout(200); check("four planks make a workbench", count(pg, "workbench") == 1, pg("game.life.bag.s.filter(s => s)"))
    pc.keyboard.press("e"); pc.wait_for_timeout(300); check("E closes it again", not pc.is_visible("#bag") and pg("game.controls.locked"))
    pc.keyboard.press(str(pg("game.life.bag.s.findIndex(s => s && s[0] === 'workbench')") + 1)); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250)
    say("/give stick 10"); say("/give cobblestone 20"); say("/give iron_ingot 20"); say("/give wooden_pickaxe"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(350)
    check("the workbench opens with 9 places", pc.is_visible("#bag") and pc.inner_text("#bag h2") == "Workbench" and pc.locator("#bag .craft .places .place:visible").count() == 9); shot(pc, "07-workbench")
    find = lambda i: pg(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    ops = lambda *o: [prun(f"game.life.op({q})") for q in o]
    ops(f"['click', {find('cobblestone')}, false]", *[f"['click', {36 + i}, true]" for i in (0, 1, 2)], "['click', 30, false]", f"['click', {find('stick')}, false]", "['click', 40, true]", "['click', 43, true]", "['click', 31, false]"); pc.wait_for_timeout(150); shot(pc, "08-pickaxe"); pc.locator("#bag .craft .result").click(modifiers=["Shift"]); pc.wait_for_timeout(200)
    check("a stone pickaxe", count(pg, "stone_pickaxe") == 1); pc.keyboard.press("Escape"); pc.wait_for_timeout(400); pc.click("button:text-is('Play')") if pc.is_visible("#start") else None; pc.wait_for_timeout(200)

    # a crate (furnace and trader: playtest_metals.py)
    # an animal that walked in between would get the click
    free = lambda: puntil("!game.life.aim.mob && !game.life.aim.who", 12)

    def place(i, dx, dz):
        say(f"/give {i}"); s = find(i)
        if s > 8:
            ops(f"['click', {s}, false]", "['click', 4, false]", f"['click', {s}, false]", "['close']"); s = 4
        pc.mouse.move(640, 360); pc.wait_for_timeout(80)                  # moving there turns the view: before looking, not after
        prun(f"game.select({s}); game.player.teleport({gx + dx}.5, {gy}, {gz + dz + 2}.5); game.controls.yaw = 0; game.controls.pitch = -.72"); pc.wait_for_timeout(200); free()
        h = pg("[game.hit.x, game.hit.y + 1, game.hit.z]"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250); return h if pg(f"game.world.get({h[0]}, {h[1]}, {h[2]})") else [h[0], h[1] - 1, h[2]]
    cr = place("crate", 5, 0); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(350); check("a crate opens", pc.inner_text("#bag h2") == "Crate" and pc.locator("#bag .place:visible").count() == 63); pc.locator("#bag .hot .place").nth(0).click(modifiers=["Shift"]); pc.wait_for_timeout(200); shot(pc, "10-crate")
    pc.keyboard.press("e"); pc.wait_for_timeout(300)

    prun(f"game.player.teleport({gx - 6}.5, {gy + 1}, {gz + 3}.5)")
    # the phone: the same crate, the bag, digging and building with fingers
    w, h = hg("innerWidth"), hg("innerHeight")
    hrun(f"game.player.teleport({cr[0]}.5, {gy}, {cr[2] + 2}.5); game.controls.yaw = 0; game.controls.pitch = -.55"); ph.wait_for_timeout(500)
    spot = lambda x, y, z: hg(f"(() => {{ for (let sy = -0.9; sy < .9; sy += .04) for (let sx = -.6; sx < .6; sx += .04) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {x} && q.y === {y} && q.z === {z} && [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([i, j]) => document.elementFromPoint(px + i, py + j)?.tagName === 'CANVAS')) return [px, py]; }} return null; }})()")
    at = spot(*cr); check("the phone sees the crate", at is not None)
    f.tap(*at); ph.wait_for_timeout(400); check("a tap opens the crate, with what the PC put in", ph.is_visible("#bag") and hg("game.life.bag.crate && game.life.bag.crate.some(s => s)")); shot(ph, "11-phone-crate")
    box = ph.locator("#bag .panel").bounding_box(); check("the crate window fits on the phone", box["y"] >= 0 and box["y"] + box["height"] <= h + 1 and box["x"] >= 0 and box["x"] + box["width"] <= w + 1, box)
    first = hg("game.life.bag.crate.findIndex(s => s)"); ph.locator("#bag .sides > div:nth-child(1) > .places.nine .place").nth(first).tap(); ph.wait_for_timeout(100); ph.locator("#bag .hot .place").nth(2).tap(); ph.wait_for_timeout(200); check("tap a thing, tap a place: it moves", hg("!!game.life.bag.s[2] && !game.life.bag.s[45]"), hg("game.life.bag.s[2]"))
    ph.tap("#bag .close"); ph.wait_for_timeout(250); check("back in the game", hg("game.controls.touching"))
    ph.tap("#touch .bag"); ph.wait_for_timeout(250); shot(ph, "12-phone-bag"); box = ph.locator("#bag .panel").bounding_box(); check("the bag fits on the phone", box["y"] >= 0 and box["y"] + box["height"] <= h + 1, box)
    ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(250); ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(300); shot(ph, "13-phone-bag-upright"); box = ph.locator("#bag .panel").bounding_box(); check("and held upright", box["x"] >= 0 and box["x"] + box["width"] <= 391 and box["height"] <= 844, box); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(200)
    ph.tap("#bag .close"); ph.wait_for_timeout(250)
    hrun(f"game.select(8); game.player.teleport({gx - 3}.5, {gy}, {gz + 4}.5); game.controls.yaw = 0; game.controls.pitch = -.6"); ph.wait_for_timeout(400)
    x, y = w * .56, h * .5; q = hg(f"(() => {{ const q = game.hitAt({x} / innerWidth * 2 - 1, 1 - {y} / innerHeight * 2); return [q.x, q.y, q.z]; }})()"); n0 = hg("game.life.bag.s.reduce((n, s) => n + (s ? s[1] : 0), 0)")
    f.put(4, x, y); ph.wait_for_timeout(750); bits = hg("game.chips.all.length"); shot(ph, "14-phone-digging"); ok = huntil(f"game.world.get({q[0]}, {q[1]}, {q[2]}) === 0", 4); f.lift(4); ph.wait_for_timeout(300)
    hrun(f"window.was = [game.player.x, game.player.y, game.player.z]; game.player.teleport({q[0]}.5, {gy}, {q[2] + 1}.5)"); huntil(f"game.life.bag.s.reduce((n, s) => n + (s ? s[1] : 0), 0) > {n0}", 3); hrun("game.player.teleport(...window.was)"); ph.wait_for_timeout(250)
    check("pieces fly on the phone too", bits > 0, bits)
    check("holding a finger digs", ok and hg("game.life.bag.s.reduce((n, s) => n + (s ? s[1] : 0), 0)") > n0, q)
    hrun("game.select(game.life.bag.s.findIndex(s => s && s[0] !== null && game.life.bag.s.indexOf(s) !== 2))"); f.tap(x, y); ph.wait_for_timeout(300); check("a tap builds", hg("game.life.bag.s.reduce((n, s) => n + (s ? s[1] : 0), 0)") == n0, hg("game.life.bag.s.filter(s => s)"))

    # animals
    prun(f"game.player.teleport({gx - 6}.5, {gy}, {gz + 6}.5); game.controls.yaw = .3; game.controls.pitch = -.25"); pc.wait_for_timeout(400)
    for a in ("cow", "sheep", "chicken"):
        say(f"/animal {a}"); prun("game.controls.yaw += .5; game.net.place([game.player.x, game.player.y, game.player.z, game.controls.yaw, 0, 0])"); pc.wait_for_timeout(200)
    prun("game.controls.yaw = .8; game.player.teleport(game.player.x - 1.5, game.player.y, game.player.z + 1.5)"); pc.wait_for_timeout(500); shot(pc, "15-animals"); check("animals", pg("game.life.mobs.size") >= 3, pg("game.life.mobs.size"))
    say("/give iron_sword"); s = find("iron_sword"); ops(f"['click', {s}, false]", "['click', 6, false]", f"['click', {s}, false]", "['close']") if s > 8 else None; prun(f"game.select({6 if s > 8 else s})")
    aim = "(() => { const g = game, p = g.player; let b = null, d = 1e9; for (const m of g.life.mobs.values()) { const q = Math.hypot(m.x - p.x, m.z - p.z); if (q < d) { d = q; b = m; } } if (!b) return; if (d > 2.6) p.teleport(b.x - (b.x - p.x) / d * 2.4, Math.max(b.to[1], p.y - 1) + .02, b.z - (b.z - p.z) / d * 2.4); g.controls.yaw = Math.atan2(b.x - p.x, -(b.z - p.z)); g.controls.pitch = Math.atan2(b.to[1] + .5 - p.y - 1.62, Math.hypot(b.x - p.x, b.z - p.z)); })()"
    n = pg("game.life.mobs.size")
    for k in range(14):
        prun(aim); pc.wait_for_timeout(60); pc.mouse.click(640, 360); pc.wait_for_timeout(420 if k else 120)
        if k == 0:
            shot(pc, "16-hit")
        if pg("game.life.mobs.size") < n:
            break
    check("an animal gives meat", pg("game.life.mobs.size") < n, k); pc.wait_for_timeout(700); shot(pc, "17-drops")

    # eating
    say("/give cooked_beef 3"); say("/give apple 5"); s = find("cooked_beef"); prun(f"game.net.say({{t:'say', text:'/hurt 9'}})"); pc.wait_for_timeout(300); check("being hurt shows", pg("game.life.me.hp") == 11, pc.inner_text("#bars"))
    hearts = pg("[...document.querySelectorAll('.signs.hp i')].map(e => e.style.backgroundImage)"); check("and in the hearts: five full, half a one, four empty", len(set(hearts[:5])) == 1 and len(set(hearts[6:])) == 1 and len({hearts[0], hearts[5], hearts[9]}) == 3 and pc.get_attribute(".signs.hp", "title") == "Health 11 of 20", pc.get_attribute(".signs.hp", "title"))
    if s > 8:
        ops(f"['click', {s}, false]", "['click', 3, false]", f"['click', {s}, false]", "['close']"); s = 3
    prun(f"game.select({s}); game.controls.pitch = 1.2"); n0 = count(pg, "cooked_beef"); pc.mouse.down(button="right"); pc.wait_for_timeout(700); shot(pc, "18-eating"); pc.wait_for_timeout(700); pc.mouse.up(button="right"); pc.wait_for_timeout(250); check("holding right eats one", count(pg, "cooked_beef") == n0 - 1, count(pg, "cooked_beef"))

    # chat
    ph.tap("#touch .chat"); ph.wait_for_timeout(250); ph.keyboard.type("Hi from the phone"); shot(ph, "19-phone-chat"); ph.tap("#chat button"); ph.wait_for_timeout(300); check("chat", "Bob: Hi from the phone" in pc.inner_text("#log"), pc.inner_text("#log")); pc.keyboard.press("t"); pc.wait_for_timeout(150); pc.keyboard.type("hello e t q"); pc.keyboard.press("Enter"); pc.wait_for_timeout(300); check("and back", "Ann: hello e t q" in ph.inner_text("#log") and pg("game.ui.screen") in ("none", "start")); pc.click("button:text-is('Play')") if pc.is_visible("#start") else None

    # night, torch, bed
    prun(f"game.player.teleport({gx}.5, {gy}, {gz + 6}.5); game.controls.yaw = 0; game.controls.pitch = -.05"); say("/time night"); pc.wait_for_timeout(900); shot(pc, "20-night"); shot(ph, "21-phone-night"); check("night is dark", pg("game.renderer.dim") < .45, pg("game.renderer.dim"))
    # a torch in the hand lights up what is around you, for the others too
    hrun(f"game.player.teleport({gx}.5, {gy}, {gz + 10}.5); game.controls.yaw = 0; game.controls.pitch = -.25"); near, dark = f"game.lightAt({gx}.5, {gy}.5, {gz + 5}.5)", pg(f"game.lightAt({gx}.5, {gy}.5, {gz + 5}.5)"); prun("game.controls.pitch = -.4")
    say("/give torch"); s = find("torch"); ops(f"['click', {s}, false]", "['click', 50, false]", "['close']"); ok = puntil(f"{near} > {dark} + .3", 3); pc.wait_for_timeout(200); shot(pc, "20-torch"); check("a torch in the second hand lights up the night", ok, [dark, pg(near)])
    ok = huntil(f"{near} > {dark} + .3", 3); ph.wait_for_timeout(200); shot(ph, "21-phone-sees-torch"); check("the other one sees that light", ok, [dark, hg(near)])
    ops("['click', 50, false]", f"['click', {s}, false]", "['close']"); check("put away: dark again", puntil(f"{near} < {dark} + .1", 3) and huntil(f"{near} < {dark} + .1", 3), [dark, pg(near), hg(near)])
    b = place("bed", -3, 3); prun(f"game.net.say({{t:'say', text:'night'}})"); free(); pc.mouse.click(640, 360, button="right"); check("lying down", puntil("game.life.me.asleep", 3), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]")); pc.wait_for_timeout(400); hrun(f"game.player.teleport({b[0]}.5, {gy}, {b[2] + 4}.5); game.controls.yaw = 0; game.controls.pitch = -.3"); ph.wait_for_timeout(500); shot(ph, "22-phone-sees-sleeper"); shot(pc, "23-asleep")
    check("one of two is enough: morning", puntil("!game.life.me.asleep && game.renderer.dim > .3", 8), pg("game.life.time"))

    # dying
    say("/hurt 99"); pc.wait_for_timeout(500); check("the screen says so", pc.is_visible("#dead") and "grave" in pc.inner_text("#dead")); shot(pc, "24-dead"); huntil("true", 1); shot(ph, "25-phone-sees-grave")
    pc.click("button:text-is('Go on')"); check("back at your bed", puntil(f"!game.life.me.dead && Math.hypot(game.player.x - {b[0]} - .5, game.player.z - {b[2]}) < 3", 4)); check("with an empty bag", pg("game.life.bag.s.every(s => !s)"))
    pc.wait_for_timeout(300); pc.click("button:text-is('Play')") if pc.is_visible("#start") else None
    text = pg("[...document.querySelectorAll('#notes div')].map(d => d.textContent).join('|')")
    import re
    m = re.search(r"grave at X (-?\d+), Y (-?\d+), Z (-?\d+)", text)
    if m:
        grave = [int(v) for v in m.groups()]
        prun(f"game.life.n++; game.net.say({{t: 'touch', n: game.life.n, x: {grave[0]}, y: {grave[1]}, z: {grave[2]}, slot: 0}})"); pc.wait_for_timeout(400)
    check("the grave gives everything back", bool(m) and count(pg, "stone_pickaxe") == 1, text)

    # the sun glides, and at most 60 or 30 pictures a second
    say("/time day"); pc.wait_for_timeout(300); q = pg("(async () => { const s = new Set(), c = new Set(); let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); s.add(game.renderer.light.sun[0]); c.add(game.renderer.light.cast[0]); n++; } return [n, s.size, c.size]; })()")
    check("the sun moves at every picture, its shadows in steps", q[1] > q[0] * .8 and q[2] <= 2, q)
    speed = lambda run, get, page, n: (run(f"game.settings.fps = {n}"), page.wait_for_timeout(1300), round(get("game.fps")))[2]; rates = [speed(hrun, hg, ph, n) for n in (30, 60)]; check("30 pictures a second, and 60", 27 <= rates[0] <= 32 and rates[1] > 40 and rates[1] <= 64, rates)
    say("/time night"); prun("game.life.setClock(game.life.clock - 75); game.controls.yaw = -Math.PI / 2; game.controls.pitch = -.05"); pc.wait_for_timeout(500); shot(pc, "20-evening"); say("/time day")

    # falling
    prun("game.player.teleport(game.player.x, game.player.y + 9, game.player.z)"); pc.wait_for_timeout(1500); check("falling hurts", pg("game.life.me.hp") < 20, pg("game.life.me.hp"))

    # connection lost and back
    hrun("game.net.connect = () => Promise.reject(new Error('no signal')); game.net.ws.close()"); ph.wait_for_timeout(500); hrun("delete game.net.connect; game.net.again(0)"); check("the phone comes back after losing the signal", huntil("game.net.connected", 6)); ph.wait_for_timeout(300)
    hrun("game.controls.pitch = -.6"); q = hg("(() => { const q = game.hitAt(.1, 0); return q && [q.x, q.y, q.z]; })()"); f.put(4, w * .55, h * .5); ok = huntil(f"game.world.get({q[0]}, {q[1]}, {q[2]}) === 0", 12); f.lift(4); ph.wait_for_timeout(400); check("and can dig on", ok and hg(f"game.world.get({q[0]}, {q[1]}, {q[2]})") == 0, q)

    # an old mine with its tracks
    m = pg("(() => { const s = game.maker.sites, p = s.spawn(); const l = s.near('mine', p.x - 500, p.z - 500, p.x + 500, p.z + 500); return l.length ? [l[0].x, l[0].y, l[0].z] : null; })()")
    print("mine:", m)
    n = pg("(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); n++; } return n; })()"); print("pictures per second (PC size):", n)

    # restart
    before = count(pg, "stone_pickaxe"); prun("window.old = true"); start_server(); t = time.time(); ok = False
    while time.time() - t < 20 and not ok:
        try:
            ok = pc.evaluate("!window.old && document.documentElement.dataset.ready === '1'")
        except Exception:
            pass
        pc.wait_for_timeout(100)
    check("after a restart the bag is still there", ok and count(pg, "stone_pickaxe") == before == 1)

    # what both did is counted (server/deeds.ts); nobody sees it yet
    db = sqlite3.connect(f"file:{start_server.data / 'lorcraft.db'}?mode=ro", uri=True); did = {1: {}, 2: {}}
    for who, what, n in db.execute("SELECT player, what, n FROM deeds"):
        did[who][what] = n
    db.close(); print("Ann:", did[1]); print("Bob:", did[2]); start = lambda who, kind: sum(1 for k in did[who] if k.startswith(kind))
    check("the server counted what Ann did", did[1].get("time", 0) > 20 and did[1].get("went:foot", 0) > 1 and did[1].get("made:stone_pickaxe") == 1 and start(1, "dug:") and start(1, "placed:") and start(1, "found:village:") == 1 and start(1, "been:"), did[1])
    check("and what Bob did", did[2].get("time", 0) > 20 and start(2, "dug:") and start(2, "found:village:") == 1, did[2])


main(play, "s", "survival", ("--test",))
