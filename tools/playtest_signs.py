"""Signs with own words, buttons and iron doors, the bark of logs, low walls, the smith who makes things better, the rule about graves and "no visitors", in
real (headless) browsers: a PC and a phone (real touches) on the real server. Pictures shots/b-*.png. Run: npm run playtest:signs. Temporary data only.
"""
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools

WALLS = ["cobblestone", "stone_bricks", "stone", "marble", "sandstone_bricks", "bricks", "plaster", "plaster_ochre", "polished_granite", "polished_basalt", "polished_limestone"]
WOODS = ["oak", "birch", "spruce", "maple"]


def show_room():
    """A design with everything new in it. Its floor is the lowest layer; the south side is open."""
    w, h, l = 25, 5, 10; cells = {}
    put = lambda x, y, z, t: cells.__setitem__((x, y, z), t)
    for x in range(w):
        for z in range(l):
            put(x, 0, z, "polished_limestone")
    for x in range(5):
        for y in (1, 2, 3):
            put(x, y, 1, "stone_bricks")
    put(2, 1, 1, "iron_door[facing=north,part=lower,open=no,hinge=left]"); put(2, 2, 1, "iron_door[facing=north,part=upper,open=no,hinge=left]"); put(3, 2, 2, "button[wall=north,on=no]")
    put(0, 1, 3, "iron_trapdoor[facing=west,half=bottom,open=no]"); put(4, 1, 5, "sign[facing=south,stand=yes,shows=coin]"); put(1, 2, 2, "sign[facing=south,stand=no,shows=blank]")
    for i, m in enumerate(WALLS):
        for a in (0, 1):
            put(6 + (i % 6) * 3 + a, 1, 2 + (i // 6) * 3, f"{m}_wall")
    for i, m in enumerate(WOODS):
        x = 7 + i * 4; put(x, 1, 8, f"{m}_log[axis=y]"); put(x + 1, 1, 8, f"bare_{m}_log[axis=y]"); put(x + 2, 1, 8, f"bare_{m}_log[axis=x]")
    names = ["air", *sorted(set(cells.values()))]; runs = []
    for y in range(h):
        for z in range(l):
            for x in range(w):
                i = names.index(cells.get((x, y, z), "air"))
                if runs and runs[-1] == i:
                    runs[-2] += 1
                else:
                    runs += [1, i]
    return {"format": 1, "name": "test-room", "site": "other", "size": [w, h, l], "palette": names, "runs": runs}


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"b-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    ID = block_ids(); name = {v: k for k, v in ID.items()}
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130)); tell = lambda text: (hrun(f"game.net.say({{t: 'say', text: '{text}'}})"), ph.wait_for_timeout(200))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)"); find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    fits = lambda page, sel, w, h: (lambda b: (b["x"] >= -1 and b["y"] >= -1 and b["x"] + b["width"] <= w + 1 and b["y"] + b["height"] <= h + 1, b))(page.locator(sel).bounding_box())
    hold = lambda who, run, i: run(f"const i = {find(who, i)}; if (i > 8) game.life.op(['bring', i, 0]); game.select(i > 8 ? 0 : i)")

    # ---------- the show room ----------
    status = pc.evaluate("d => fetch('/api/designs/test-room', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).then(r => r.status)", show_room()); check("the design is saved", status < 300, status)
    say("/time day"); say("/village"); pc.wait_for_timeout(700); puntil(SETTLED, 15); px, py, pz = pg("[Math.floor(game.player.x), Math.floor(game.player.y + .01), Math.floor(game.player.z)]")
    say("/design test-room 0"); pc.wait_for_timeout(700); X, Y, Z = px - 12, py - 1, pz - 1 - 10; cell = lambda get, x, y, z: get(f"game.world.get({X + x}, {Y + y}, {Z + z})"); is_ = lambda get, x, y, z: name[cell(get, x, y, z) & 1023]
    check("it stands there", puntil(f"(game.world.get({X + 4}, {Y + 1}, {Z + 5}) & 1023) === {ID['sign']}", 3), [is_(pg, 4, 1, 5), px, py, pz])
    go = lambda run, x, z, y=1: run(f"game.player.teleport({X + x}.5, {Y + y}.01, {Z + z}.5); game.life.landed()")

    def aim(run, page, x, y, z):
        run(f"const p = game.player, x = {X + x} - p.x, z = {Z + z} - p.z; game.controls.yaw = Math.atan2(x, -z); game.controls.pitch = Math.atan2({Y + y} - p.y - 1.62, Math.hypot(x, z))"); page.wait_for_timeout(150)
    go(hrun, 5, 9); go(prun, 14, 9); prun("game.controls.yaw = .2; game.controls.pitch = -.42"); pc.mouse.move(640, 360); pc.wait_for_timeout(700); puntil(SETTLED, 10); shot(pc, "01-walls"); go(prun, 13, 9); aim(prun, pc, 13.5, .9, 7); pc.wait_for_timeout(200); shot(pc, "02-logs")

    # ---------- the iron door ----------
    go(prun, 2, 4); door = f"(game.world.get({X + 2}, {Y + 1}, {Z + 1}) >> 13 & 1)"; opens = lambda get: get(door); aim(prun, pc, 2.5, 1.8, 2); shut = opens(pg)
    pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("no hand opens the iron door, and it says why", opens(pg) == shut and "button" in pc.inner_text("#notes"), pc.inner_text("#notes")); shot(pc, "03-iron-door")
    aim(prun, pc, 3.5, 2.5, 2); pc.mouse.click(640, 360, button="right"); check("the button opens it, for everybody", puntil(f"{door} !== {shut}", 2) and huntil(f"{door} !== {shut}", 2)); pc.wait_for_timeout(200); shot(pc, "04-button"); check("and lets go by itself", puntil(f"{door} === {shut}", 4))
    go(hrun, 2, 4); aim(hrun, ph, 3.5, 2.5, 2); f.tap(422, 195); check("a tap on the button too", huntil(f"{door} !== {shut}", 2)); huntil(f"{door} === {shut}", 4)

    # ---------- signs ----------
    go(prun, 6, 8); go(hrun, 4, 7); aim(hrun, ph, 4.5, 1.7, 5.5); f.tap(422, 195); ph.wait_for_timeout(300); check("a tap on a sign opens the window for writing", ph.is_visible("#sign")); ok, box = fits(ph, "#sign .panel", 844, 390); check("it fits on the phone", ok, box)
    lines = ph.locator("#sign input"); lines.nth(0).tap(); ph.keyboard.type("Bob's shop"); ph.keyboard.press("Enter"); ph.keyboard.type("Bread, 5 coins and more"); lines.nth(3).fill("Knock!"); shot(ph, "05-phone-writing"); check("no more than 15 letters in a line", lines.nth(1).input_value() == "Bread, 5 coins ", lines.nth(1).input_value())
    ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(250); ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(300); shot(ph, "06-phone-upright"); ok, box = fits(ph, "#sign .panel", 390, 844); check("and held upright", ok, box); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(250)
    ph.locator("#sign button:text-is('Done')").tap(); key = f"{X + 4},{Y + 1},{Z + 5}"; check("the PC gets the words", puntil(f"game.life.signs.get('{key}')?.[3].length === 4", 3), pg("[...game.life.signs.keys()]")); check("the coin is gone from it", cell(pg, 4, 1, 5) >> 13 == 0, cell(pg, 4, 1, 5) >> 13)
    check("the phone plays on", huntil("game.ui.screen === 'none'", 2), hg("game.ui.screen")); ph.wait_for_timeout(300); shot(ph, "07-phone-sign"); go(prun, 4, 7); aim(prun, pc, 4.5, 1.65, 5.5); go(hrun, 7, 7); pc.wait_for_timeout(300); shot(pc, "08-sign")
    say("/give sign 3"); hold(pg, prun, "sign"); go(prun, 1, 5); aim(prun, pc, 2.5, 1.02, 4.5); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(350); check("a new sign asks at once what to write", pc.is_visible("#sign") and pc.evaluate("document.activeElement.tagName") == "INPUT")
    pc.keyboard.type("To the"); pc.keyboard.press("Enter"); pc.keyboard.type("iron gate"); pc.keyboard.press("Enter"); pc.keyboard.press("Enter"); pc.keyboard.press("Enter"); check("Enter goes down and ends it", puntil(f"game.life.signs.get('{X + 2},{Y + 1},{Z + 4}')?.[3].join() === 'To the,iron gate'", 3) and not pc.is_visible("#sign"), pg("[...game.life.signs.values()]")); check("E and W are only letters while writing", pg("game.ui.screen") in ("none", "start"))
    pc.wait_for_timeout(300); shot(pc, "09-two-signs"); aim(prun, pc, 2.5, 1.7, 4.5); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); shot(pc, "10-writing"); pc.click("#sign button[title='Sword']"); check("a picture instead of words", puntil(f"!game.life.signs.has('{X + 2},{Y + 1},{Z + 4}') && (game.world.get({X + 2}, {Y + 1}, {Z + 4}) >> 13) === 4", 3), cell(pg, 2, 1, 4) >> 13)

    # ---------- bark ----------
    say("/give iron_axe"); hold(pg, prun, "iron_axe"); go(prun, 7, 9); prun("game.select(game.slot)"); go(prun, 6, 9); aim(prun, pc, 7.5, 1.5, 8.99); pc.mouse.click(640, 360, button="right"); check("the axe takes the bark off", puntil(f"(game.world.get({X + 7}, {Y + 1}, {Z + 8}) & 1023) === {ID['bare_oak_log']}", 2) and huntil(f"(game.world.get({X + 7}, {Y + 1}, {Z + 8}) & 1023) === {ID['bare_oak_log']}", 2), is_(pg, 7, 1, 8)); check("and wears by one", puntil("game.life.held?.[2] === 1", 2), pg("game.life.held"))

    # ---------- the smith ----------
    say("/kit"); say("/give coin 100"); say("/give iron_spear"); v = pg("(() => { const v = game.life.villagers.find(v => v.trade === 'smith'); return [v.x, v.y, v.z, v.yaw]; })()"); prun("game.select(0)"); check("there is a smith", bool(v))
    prun(f"game.player.teleport({v[0]} + Math.sin({v[3]}) * 2.2, {v[1]} + .1, {v[2]} - Math.cos({v[3]}) * 2.2); game.life.landed()"); pc.wait_for_timeout(1200); prun("game.life.speak(game.life.villagers.find(v => v.trade === 'smith'))"); pc.wait_for_timeout(400); check("the stall opens", pc.is_visible("#trade"))
    pc.click("#trade .tab"); pc.wait_for_timeout(150); check("what you hold is chosen", "Iron sword" in pc.inner_text(".forge"), pc.inner_text(".forge")); check("without experience the smith does nothing", pc.is_disabled(".jobs button >> nth=0") and "level 0" in pc.inner_text(".forge"), pc.inner_text(".forge")); shot(pc, "11-smith-level-0"); prun("game.net.say({t: 'say', text: '/xp 20'})"); puntil("game.life.me.xp === 550", 3); pc.wait_for_timeout(200); check("the bar shows the level", "Level 20" in pc.inner_text("#bars"), pc.inner_text("#bars")); shot(pc, "11-smith"); had = count(pg, "coin"); pc.click(".jobs button >> nth=0"); pc.wait_for_timeout(300); pc.click(".jobs button >> nth=0"); pc.wait_for_timeout(300); pc.click(".jobs button >> nth=1"); pc.wait_for_timeout(400)
    check("two steps sharper, one that lasts, paid with coins and 12 levels", pg("JSON.stringify(game.life.bag.s[0])") == '["iron_sword",1,0,6]' and count(pg, "coin") == had - 16 - 32 - 16 and "Level 8" in pc.inner_text("#bars"), [pg("game.life.bag.s[0]"), had, count(pg, "coin")]); shot(pc, "12-smith-better"); check("a third kind is refused", pc.is_disabled(".jobs button[data-what='hunt']") and "two already" in pc.inner_text(".jobs button[data-what='hunt']"), pc.inner_text(".forge"))
    say("/xp 10"); say("/give coin 60"); pc.wait_for_timeout(300); last = ".jobs button[data-what='edge']"; check("the last step also wants silver", pc.is_disabled(last) and "Step 3" in pc.inner_text(last), pc.inner_text(last)); shot(pc, "12-smith-no-silver"); say("/give silver_ingot 3"); puntil("game.life.bag.s.some(s => s?.[0] === 'silver_ingot')", 3); pc.wait_for_timeout(200); shot(pc, "12-smith-silver"); pc.click(last); pc.wait_for_timeout(400)
    check("with it the sword gets its last step", pg("JSON.stringify(game.life.bag.s[0])") == '["iron_sword",1,0,7]' and count(pg, "silver_ingot") == 1 and "Level 0" in pc.inner_text("#bars"), [pg("game.life.bag.s[0]"), count(pg, "silver_ingot"), pc.inner_text("#bars")])
    pc.locator(".forge .place", has=pc.locator("canvas")).nth(0).click()
    pc.locator(".forge .place").last.click(); pc.wait_for_timeout(150); shot(pc, "13-smith-shield"); pc.click("#trade .tab"); check("back to buying", pc.is_visible("#trade .goods") and not pc.is_visible(".forge")); pc.keyboard.press("e"); pc.wait_for_timeout(300); pc.keyboard.press("e"); pc.wait_for_timeout(300); shot(pc, "14-bag"); pc.keyboard.press("e")
    say("/give apple"); tell("/kit")
    hrun(f"game.player.teleport({v[0]} + Math.sin({v[3]}) * 2.4, {v[1]} + .1, {v[2]} - Math.cos({v[3]}) * 2.4); game.life.landed()"); ph.wait_for_timeout(1000); hrun("game.life.speak(game.life.villagers.find(v => v.trade === 'smith'))"); ph.wait_for_timeout(300); ph.locator("#trade .tab").tap(); ph.wait_for_timeout(200); check("the phone: nothing with you, it says so", "nothing with you" in ph.inner_text(".forge"), ph.inner_text(".forge"))
    hrun("game.life.bag.s[0] = ['steel_pickaxe', 1, 90]; game.life.bag.s[1] = ['iron_sword', 1, 0, 7]; game.life.bag.s[2] = ['bow', 1]; game.life.bag.s[3] = ['coin', 60]; game.life.bag.s[4] = ['iron_spear', 1, 0, 6]; game.life.bag.s[46] = ['iron_helmet', 1]; game.life.me.xp = 60; game.life.health(); game.life.redraw()"); ph.wait_for_timeout(150); shot(ph, "15-phone-smith"); ok, box = fits(ph, "#trade .panel", 844, 390); check("it fits on the phone", ok, box)
    ph.locator(".forge .place").nth(1).tap(); ph.wait_for_timeout(200); shot(ph, "15b-phone-sword"); ok, box = fits(ph, "#trade .panel", 844, 390); check("a sword's five rows fit too", ok and ph.locator(".jobs button").count() == 5, box); ph.locator(".forge .place").nth(3).tap(); ph.wait_for_timeout(200); shot(ph, "15c-phone-third-step"); ok, box = fits(ph, "#trade .panel", 844, 390); check("and a third step with everything it takes", ok and "Step 3" in ph.inner_text(".jobs"), box); ph.locator(".forge .place").nth(0).tap(); ph.wait_for_timeout(150); ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(300); ph.set_viewport_size({"width": 360, "height": 640}); ph.wait_for_timeout(200); q = ph.locator(".forge .place").nth(0).bounding_box(); check("held upright the things stay small", q["width"] < 60, q); shot(ph, "15d-smith-upright"); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(200)
    ph.locator(".jobs button").first.tap(); ph.wait_for_timeout(300); check("the server knows that these things were never there", huntil("!game.life.bag.s[0]", 2), hg("game.life.bag.s[0]")); ph.locator("#trade .close").tap(); ph.wait_for_timeout(250)

    # ---------- settings ----------
    settings = lambda what, to: (prun("document.exitPointerLock(); game.ui.show('settings')"), pc.wait_for_timeout(200), pc.click(f"#{what} button:text-is('{to}')"), pc.wait_for_timeout(200))
    settings("graves", "Only their owner"); settings("tp", "To players"); pc.locator("#visits").scroll_into_view_if_needed(); shot(pc, "16-settings"); check("graves have their rule", huntil("game.life.rules.graves === 'owner' && game.life.rules.tp === 'players'", 2))
    hrun("game.ui.show('settings')"); ph.wait_for_timeout(250); ph.locator("#visits").scroll_into_view_if_needed(); ph.locator("#visits input").tap(); ph.wait_for_timeout(250); shot(ph, "17-phone-visits"); check("no visitors for Bob", hg("game.life.visits") is False)
    prun("game.ui.show('none')"); say("/tp Bob"); pc.wait_for_timeout(200); check("he has his peace", "doesn't want visitors" in pc.inner_text("#notes"), pc.inner_text("#notes")); hrun("game.ui.show('settings')"); ph.locator("#visits input").tap(); ph.wait_for_timeout(200); say("/tp Bob"); check("until he wants company again", puntil("Math.hypot(game.player.x - [...game.net.others.values()][0].to[0], game.player.z - [...game.net.others.values()][0].to[2]) < 1", 3))


if __name__ == "__main__":
    main(play, "b", "survival", ("--test",))
