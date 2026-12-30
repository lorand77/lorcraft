"""Milestone 5 in real (headless) browsers: the furnace window, steel, the trader's window and saplings, with a PC and a phone
(real touches) on the real server. Pictures shots/m-*.png. Run: npm run playtest:metals. Temporary data only.
"""
from playtest_online import Fingers, SETTLED, SHOTS, URL, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"m-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    where = lambda page, i: page.locator("#bag .hot .place").nth(i) if i < 9 else page.locator("#bag .sides > div:nth-child(2) > .places:first-child .place").nth(i - 9)
    fits = lambda page, sel, w, h: (lambda b: (b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["width"] <= w + 1 and b["y"] + b["height"] <= h + 1, b))(page.locator(sel).bounding_box())
    seen = lambda x, y, z: hg(f"(() => {{ for (let sy = -0.9; sy < .9; sy += .04) for (let sx = -.6; sx < .6; sx += .04) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {x} && q.y === {y} && q.z === {z} && [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([i, j]) => document.elementFromPoint(px + i, py + j)?.tagName === 'CANVAS')) return [px, py]; }} return null; }})()")

    def upright(name, sel):
        ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(250); ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(300); shot(ph, name)
        ok, box = fits(ph, sel, 390, 844); check(f"{name}: and held upright", ok, box); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(250)
    say("/village"); pc.wait_for_timeout(600); puntil(SETTLED, 15); huntil(SETTLED, 15); check("everybody is in the village", puntil("game.life.villagers.length > 3", 4) and huntil("game.life.villagers.length > 3", 4))
    pc.wait_for_timeout(1500)
    gx, gz = pg("Math.floor(game.maker.sites.spawn().x)"), pg("Math.floor(game.maker.sites.spawn().z)") + 12
    gy = pg(f"game.maker.ground({gx}, {gz})") + 1
    stand = lambda who, page, x, z, pitch: (who(f"game.player.teleport({x}.5, {gy}, {z}.5); game.controls.yaw = 0; game.controls.pitch = {pitch}; game.life.landed()"), page.wait_for_timeout(350))

    # the PC: a furnace, ore and coal in it
    stand(prun, pc, gx, gz, -.72); say("/give furnace"); prun(f"game.select({find(pg, 'furnace')})"); pc.wait_for_timeout(100); pc.mouse.move(640, 360)
    puntil("!game.life.aim.mob && !game.life.aim.who", 10); h = pg("[game.hit.x, game.hit.y + 1, game.hit.z]"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
    say("/give iron_ore 6"); say("/give coal 20"); say("/give nickel_ingot 3"); say("/give oak_sapling 2"); stand(prun, pc, gx, gz, -.6); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400)
    check("the furnace opens a window", pc.is_visible("#bag .oven") and pc.inner_text("#bag h2") == "Furnace" and not pc.is_visible("#bag .craft"), pg("[game.hit.x, game.hit.y, game.hit.z]")); shot(pc, "01-furnace-empty")
    where(pc, find(pg, "iron_ore")).click(); pc.locator(".oven .result").click(); check("nothing goes in where the result comes out", pg("game.life.bag.s[45]?.[1]") == 6); pc.locator(".oven .melt").click(); pc.wait_for_timeout(150)
    check("it says that it needs a fire", "needs a fire" in pc.inner_text(".oven p") and not pc.locator(".burning.on").count(), pc.inner_text(".oven p"))
    where(pc, find(pg, "coal")).click(modifiers=["Shift"]); pc.wait_for_timeout(1500); wide = pc.locator(".ready i").bounding_box()["width"]; shot(pc, "02-furnace-burning")
    check("the fire burns and the arrow fills", pc.locator(".burning.on").count() == 1 and 5 < wide < 36, wide); check("iron comes out while the window is open", puntil("game.life.bag.crate && game.life.bag.crate[3]", 5), pg("game.life.bag.crate"))
    pc.keyboard.press("e"); pc.wait_for_timeout(300); check("E closes it", not pc.is_visible("#bag")); shot(pc, "03-furnace-label"); check("a label says what is in it", "Iron ore" in pc.inner_text("#names"), pc.inner_text("#names"))

    # the phone: the same furnace, steel with fingers
    stand(prun, pc, gx - 5, gz + 2, -.3); stand(hrun, ph, gx, gz, -.55); at = seen(*h); check("the phone sees the furnace", at is not None, h)
    prun("game.net.say({t: 'say', text: '/time day'})"); f.tap(*at); ph.wait_for_timeout(450); check("a tap opens it", ph.is_visible("#bag .oven")); ok, box = fits(ph, "#bag .panel", 844, 390); check("it fits on the phone", ok, box)
    check("all six iron are ready", huntil("game.life.bag.crate && game.life.bag.crate[3]?.[1] === 6", 25), hg("game.life.bag.crate"))
    ph.locator(".oven .result").tap(); ph.wait_for_timeout(120); ph.locator(".oven .melt").tap(); ph.wait_for_timeout(200); check("iron alone: it says what is missing", "steel" in ph.inner_text(".oven p"), ph.inner_text(".oven p"))
    # fuel: half of the coal goes beside the iron (a long press takes half)
    b = ph.locator(".oven .fuel").bounding_box(); f.tap(b["x"] + 20, b["y"] + 20, 500); ph.wait_for_timeout(100); ph.locator(".oven .mix").tap(); ph.wait_for_timeout(1700); shot(ph, "04-phone-steel")
    check("iron and coal make steel", "steel" in ph.inner_text(".oven p") and huntil("game.life.bag.crate[3]?.[0] === 'steel_ingot'", 6), hg("game.life.bag.crate")); upright("05-phone-furnace-upright", "#bag .panel")
    check("three steel", huntil("game.life.bag.crate[3]?.[1] >= 3", 12)); ph.locator(".oven .result").tap(); ph.wait_for_timeout(120); ph.locator("#bag .hot .place").nth(0).tap(); ph.wait_for_timeout(250); check("and into the bag", count(hg, "steel_ingot") >= 3, hg("game.life.bag.s.filter(s => s)")); ph.tap("#bag .close"); ph.wait_for_timeout(250)

    # a sapling: not on cobblestone, but on earth, and then a tree
    say("/give dirt 12"); say("/give cobblestone 1")

    def lay(i):
        prun(f"game.select({find(pg, i)})"); pc.wait_for_timeout(100); at = pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]"); n = count(pg, i); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); return at, count(pg, i) == n - 1
    for dx in range(11, 22):                           # a free place: not into a house
        stand(prun, pc, gx + dx, gz + 4, -.8); low, ok = lay("dirt")
        if ok and pg(f"[2, 3, 4, 5, 6, 7, 8].every(u => game.world.get({low[0]}, {low[1]} + u, {low[2]}) === 0)"):
            break
    prun("game.controls.yaw = .9"); pc.wait_for_timeout(150); lay("cobblestone"); prun("game.controls.pitch = -.52"); pc.wait_for_timeout(150); _, wrong = lay("oak_sapling"); check("not on stone, and it says why", not wrong and "needs grass or dirt" in pc.inner_text("#notes"), pc.inner_text("#notes"))
    prun("game.controls.yaw = 0; game.controls.pitch = -.52"); pc.wait_for_timeout(150); d = pg("[game.hit.x, game.hit.y, game.hit.z]")
    prun(f"const p = game.player; game.controls.pitch = Math.atan2({d[1]} + 1 - p.y - 1.62, Math.hypot({d[0]} + .5 - p.x, {d[2]} + .5 - p.z))"); pc.wait_for_timeout(150); q, planted = lay("oak_sapling"); check("a sapling can be planted on dirt", ok and planted, [low, q]); shot(pc, "06-sapling")
    stand(prun, pc, q[0], q[2] - 9, .12); prun("game.controls.yaw = Math.PI"); say("/grow 1");      # tree 1 is an ordinary oak: a big one has branches, and those hold its leaves
    top = f"game.world.get({q[0]}, {q[1]} + 5, {q[2]})"; check("and becomes a tree", puntil(f"{top} !== 0", 8), pg(top)); pc.wait_for_timeout(500); shot(pc, "07-tree")

    # cut it down: the leaves go by themselves
    log = pg(f"game.world.get({q[0]}, {q[1]} + 1, {q[2]})"); near = f"(() => {{ let n = 0; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) for (let y = 3; y < 14; y++) {{ const c = game.world.get({q[0]} + x, {q[1]} + y, {q[2]} + z); if (c && c !== {log}) n++; }} return n; }})()"
    leaves = pg(near); say("/give nickel_steel_axe"); prun(f"game.life.landed(); game.select({find(pg, 'nickel_steel_axe')})"); prun(f"game.player.teleport({q[0]} + .5, {q[1]}.01, {q[2]} + 2.6)"); pc.wait_for_timeout(350)
    pc.mouse.down()
    for u in (1, 2):
        prun(f"const p = game.player; game.controls.yaw = 0; game.controls.pitch = Math.atan2({q[1]} + {u} + .5 - p.y - 1.62, 2.1)"); puntil(f"game.world.get({q[0]}, {q[1]} + {u}, {q[2]}) === 0", 4)
    prun(f"game.player.teleport({q[0]} + .5, {q[1]} + 1.01, {q[2]} + .5); game.controls.pitch = 1.55; game.life.landed()"); up = lambda: pg(f"[3, 4, 5, 6, 7, 8, 9].filter(u => game.world.get({q[0]}, {q[1]} + u, {q[2]}) === {log}).length")
    for _ in range(60):
        if not up():
            break
        pc.wait_for_timeout(100)
    pc.mouse.up(); shot(pc, "07b-cut"); check("the trunk is cut from below", up() == 0, up())
    prun("game.player.teleport(game.player.x, game.player.y, game.player.z - 8); game.controls.yaw = Math.PI; game.controls.pitch = .12"); left = puntil(f"{near} < {leaves} * .35", 14); check("the leaves go by themselves", left, [leaves, pg(near)]); shot(pc, "07c-leaves-gone")

    # sand on the dirt; dig the dirt away and it falls
    say("/give sand 1"); s = find(pg, "sand"); under = f"game.world.get({q[0]}, {q[1]}, {q[2]})"; over = f"game.world.get({q[0]}, {q[1]} + 1, {q[2]})"
    aim = lambda up: (prun(f"const p = game.player; p.teleport({q[0]} + .5, {q[1]}.01, {q[2]} + 2.8); game.controls.yaw = 0; game.controls.pitch = Math.atan2({q[1]} + {up} - p.y - 1.62, 2.3); game.life.landed()"), pc.wait_for_timeout(350))
    aim(1); prun(f"game.select({s})"); pc.wait_for_timeout(100); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); sand = pg(over)
    aim(.4); pc.mouse.down(); ok = puntil(f"{under} === {sand} && {over} === 0", 5); pc.mouse.up(); check("sand falls when you dig away what holds it", sand != 0 and ok, [sand, pg(under), pg(over)])
    # it falls smoothly, and onto people: Bob stands under it
    prun("game.player.flying = true"); say("/give sand 8"); say("/give torch 2"); say("/give dirt 9")
    def lay_on(item, u, up=None):                      # puts something on the side towards her of the block u above, or on top of it
        prun(f"const p = game.player; p.flying = true; game.life.landed(); p.teleport({q[0]} + .5, {q[1]} + {u} + {.9 if up else -.9}, {q[2]} + 3.2); game.controls.yaw = 0; game.controls.pitch = Math.atan2({u} + {1 if up else .5} - {u} - {.9 if up else -.9} - 1.62, {2.5 if up else 2.2}); game.select({find(pg, item)})"); pc.wait_for_timeout(300); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(120)
    for u in range(5):
        lay_on("dirt", u, True)
    high = f"game.world.get({q[0]}, {q[1]} + 5, {q[2]})"; check("a pillar of earth", puntil(f"{high} !== 0", 3), pg(high))
    hrun(f"game.player.teleport({q[0]} + .5, {q[1]}.01 + 0, {q[2]} + 1.5); game.controls.yaw = Math.PI; game.controls.pitch = 0; game.life.landed()"); ph.wait_for_timeout(500); foot = hg("Math.floor(game.player.y + .01)")
    prun("window.fell = []; const old = game.renderer.draw.bind(game.renderer); game.renderer.draw = (...a) => { for (const g of game.life.grains.values()) fell.push(g.now); return old(...a); }"); lay_on("sand", 5); pc.wait_for_timeout(230); shot(pc, "07d-sand-falls")
    check("the sand falls smoothly, faster and faster", puntil("game.life.grains.size === 0 && fell.length > 4", 4) and pg("new Set(fell.map(y => y.toFixed(3))).size > 5 && fell.every((y, i) => !i || y <= fell[i - 1] + .001)"), pg("fell.map(y => +y.toFixed(2)).slice(0, 40)"))
    hp = hg("game.life.me.hp"); check("one block of sand buries nobody", not hg("game.life.buried")); lay_on("sand", 5); check("two do", huntil("game.life.buried", 4), [foot, hg("game.player.y")]); ph.wait_for_timeout(700); shot(ph, "07e-phone-buried")
    check("it is dark, and it hurts", ph.is_visible("#water.sand") and huntil(f"game.life.me.hp < {hp}", 3), hg("game.life.me.hp")); f.put(9, 422, 150); free = huntil("!game.life.buried", 6); f.lift(9); check("a finger digs the head free", free); say("/heal"); prun("game.player.flying = false; game.life.landed()"); shot(ph, "07f-phone-free")
    hrun(f"game.player.teleport({q[0]} + 6, {foot} + 1, {q[2]} + 5); game.life.landed()")

    # the trader, on the PC and on the phone
    v = pg("(() => { const v = game.life.villagers.find(v => v.trade === 'smith'); return [v.x, v.y, v.z, v.yaw]; })()"); row = lambda page, name, k: page.locator(f"xpath=//div[contains(@class, 'goods')]/div[span='{name}']/following-sibling::button[{k}]")                                                          # 1 sells, 2 buys
    front = lambda run, side: run(f"game.player.teleport({v[0]} + Math.sin({v[3]} + {side}) * 2.6, {v[1]} + .1, {v[2]} - Math.cos({v[3]} + {side}) * 2.6); game.controls.yaw = {v[3]} + {side} + Math.PI; game.controls.pitch = -.12; game.life.landed()")
    pc.wait_for_timeout(2500); front(prun, 0); pc.wait_for_timeout(900); say("/give copper_ingot 25"); say("/give gold_ingot 4"); shot(pc, "08-trader"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400)
    check("a trader opens the window", pc.is_visible("#trade") and "0" == pc.inner_text(".purse b"), pg("game.ui.screen")); shot(pc, "09-trade")
    goods = pc.inner_text("#trade .goods"); check("what she never had isn't shown, only how many things there are", "Diamond" not in goods and "Copper ingot" in goods and "Gold ingot" in goods and "more things you haven't found yet" in pc.inner_text("#trade .more") and ", smith" in pc.inner_text("#trade h2"), [goods.replace("\n", " "), pc.inner_text("#trade .more")])
    price = lambda button: int(button.locator("b").inner_text()[1:])                                    # every village has its own prices, and they move
    pc.click(".amounts button:text-is('10 at a time')"); ten = pc.locator(".goods button:has-text('Sell 10')").first; earned = price(ten); ten.click(); pc.wait_for_timeout(250); check("ten copper bring what the button says", 10 <= earned <= 30 and count(pg, "coin") == earned and count(pg, "copper_ingot") == 15, [earned, count(pg, "coin"), count(pg, "copper_ingot")])
    pc.click(".amounts button:text-is('1 at a time')"); iron = row(pc, "Iron ingot", 2); check("no iron for her: she never had any", iron.count() == 0); say("/give iron_boots"); pc.wait_for_timeout(300); check("with iron boots she can buy it at once, and a pickaxe", iron.count() == 1 and iron.is_enabled() and "Iron pickaxe" in pc.inner_text("#trade .goods"))
    cost = price(iron); iron.click(); pc.wait_for_timeout(300); check("one iron costs what the button says", 5 <= cost <= 9 and count(pg, "coin") == earned - cost and pc.inner_text(".purse b") == str(earned - cost), [cost, count(pg, "coin")]); shot(pc, "10-traded")
    say("/give gold_ingot 40"); pc.click(".amounts button:text-is('10 at a time')"); sell = row(pc, "Gold ingot", 1); offers = []
    for _ in range(4):
        offers.append(price(sell)); sell.click(); pc.wait_for_timeout(250)
    here = lambda page, thing: int(page.locator(f"xpath=//div[contains(@class, 'goods')]/div[span='{thing}']/small").inner_text().split(" here")[0]); check("the window says how much the stall has: more gold now, one iron less", here(pc, "Gold ingot") >= 60 and 125 <= here(pc, "Iron ingot") <= 133, [here(pc, "Gold ingot"), here(pc, "Iron ingot")])
    check("much gold makes gold cheap, and the arrow says so", offers == sorted(offers, reverse=True) and offers[-1] < offers[0] * .8 and "▼" in pc.inner_text("#trade .goods") and "cheaper" in pc.inner_text("#trade .legend"), offers); check("both sides count the same coins", count(pg, "coin") == earned - cost + sum(offers), [count(pg, "coin"), offers]); shot(pc, "10b-gold-cheap"); pc.click(".amounts button:text-is('1 at a time')")
    pc.keyboard.press("e"); pc.wait_for_timeout(300); check("E closes the window", not pc.is_visible("#trade") and pg("game.controls.locked"))
    prun(f"game.player.teleport(game.player.x + 3, game.player.y, game.player.z)"); front(hrun, .5); ph.wait_for_timeout(900)
    at = hg("(() => { for (let sy = -.7; sy < .8; sy += .05) for (let sx = -.3; sx < .3; sx += .03) { const a = game.life.seen(game.ray(sx, sy)), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (a.who?.trader && document.elementFromPoint(px, py)?.tagName === 'CANVAS') return [px, py]; } return null; })()"); check("the phone sees the trader", at is not None)
    f.tap(*at); ph.wait_for_timeout(400); check("a tap opens the window", ph.is_visible("#trade")); shot(ph, "11-phone-trade"); ok, box = fits(ph, "#trade .panel", 844, 390); check("it fits on the phone", ok, box)
    check("without scrolling", ph.evaluate("(() => { const p = document.querySelector('#trade .panel'); return p.scrollHeight <= p.clientHeight + 1; })()"))
    check("the phone knows that gold is cheap here now", hg("[...game.life.markets.values()].some(p => p.get('gold_ingot') > 5000)") and hg("game.life.few.get('diamond') === 20 && !game.life.few.has('steel_ingot')") == pg("game.life.few.get('diamond') === 20 && !game.life.few.has('steel_ingot')"), hg("[...game.life.markets].map(([h, p]) => [h, [...p]])")); n = count(hg, "steel_ingot"); pays = price(row(ph, "Steel ingot", 1)); row(ph, "Steel ingot", 1).tap(); ph.wait_for_timeout(300); check("a tap sells steel", count(hg, "steel_ingot") == n - 1 and count(hg, "coin") == pays and 4 <= pays <= 7, [n, count(hg, "coin")]); upright("12-phone-trade-upright", "#trade .panel"); ph.tap("#trade .close"); ph.wait_for_timeout(250); check("back in the game", hg("game.controls.touching"))
    # what the villagers know: she sold copper here, and it gets night
    say("/time night"); pc.wait_for_timeout(400); heard = pg("(() => { const L = game.life, v = L.villagers.find(v => !v.trade), out = []; for (let k = 0; k < 40; k++) { const q = { ...v, seed: v.seed + k }; L.speak(q); out.push(L.talk.get(q).text); L.talk.delete(q); } return out; })()"); say("/time day")
    check("a neighbour knows what she sold, and that it is night", any("your gold" in t for t in heard) and any("bed" in t or "stars" in t or "wolves" in t.lower() or "quiet" in t for t in heard) and not any("undefined" in t for t in heard), heard[:6])
    # the other stalls: bread for the farmer, but not without end
    say("/give bread 9"); say("/give fur 2"); say("/give arrow 5"); say("/give lantern"); say("/give glass 3"); say("/give carrot 3"); say("/give bow")
    stalls = pg("game.life.villagers.filter(v => v.trade && v.trade !== 'smith').map(v => [v.x, v.y, v.z, v.yaw, v.trade])"); check("there are other stalls", len(stalls) > 0)
    for s in stalls:
        pc.mouse.move(640, 360); pc.wait_for_timeout(80)
        prun(f"game.player.teleport({s[0]} + Math.sin({s[3]}) * 2.6, {s[1]} + .1, {s[2]} - Math.cos({s[3]}) * 2.6); game.controls.yaw = {s[3]} + Math.PI; game.controls.pitch = -.12; game.life.landed()"); pc.wait_for_timeout(700); shot(pc, f"13-{s[4]}-stall")
        pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400); check(f"the {s[4]} opens", pc.is_visible("#trade") and s[4] in pc.inner_text("#trade h2") and "Iron ingot" not in pc.inner_text("#trade .goods"), pc.inner_text("#trade h2")); shot(pc, f"14-{s[4]}")
        goods = pc.inner_text("#trade .goods"); free, locked = {"farmer": ("Carrot", "Copper"), "hunter": ("Raw beef", "Tusk"), "builder": ("Glass", "Sarcophagus")}[s[4]]; had = count(pg, "coin"); row(pc, free, 2).click(); pc.wait_for_timeout(250); check(f"the {s[4]} sells {free.lower()} to everybody, and says nothing of a {locked.lower()}", count(pg, "coin") < had and locked not in goods, goods.replace("\n", " "))
        if s[4] == "farmer":
            had = count(pg, "coin"); pc.click(".amounts button:text-is('10 at a time')"); loaves = price(row(pc, "Bread", 1)); row(pc, "Bread", 1).click(); pc.wait_for_timeout(300); check("the farmer takes four loaves a day", count(pg, "bread") == 5 and 8 <= loaves <= 12 and count(pg, "coin") == had + loaves and "enough for today" in pc.inner_text("#trade .goods") and row(pc, "Bread", 1).is_disabled(), [count(pg, "bread"), count(pg, "coin")]); shot(pc, "15-enough"); say("/time day"); pc.wait_for_timeout(400); prun("game.life.redraw()"); check("and more the next day", row(pc, "Bread", 1).is_enabled() and "Sell 4" in row(pc, "Bread", 1).inner_text(), row(pc, "Bread", 1).inner_text())
        pc.keyboard.press("e"); pc.wait_for_timeout(300)

    # what the new things look like
    for i in ("steel_pickaxe", "steel_axe", "steel_shovel", "steel_sword", "nickel_steel_pickaxe", "nickel_steel_axe", "nickel_steel_shovel", "nickel_steel_sword", "steel_ingot 5", "nickel_steel_ingot 5", "iron_pickaxe", "birch_sapling", "spruce_sapling"):
        say(f"/give {i}")
    pc.keyboard.press("e"); pc.wait_for_timeout(300); shot(pc, "13-things"); pc.click("#bag .recipesbutton"); pc.evaluate("document.querySelector('.fires').scrollIntoView()"); pc.wait_for_timeout(200); shot(pc, "14-recipes"); pc.keyboard.press("e")


main(play, "m", "survival", ("--test",))
