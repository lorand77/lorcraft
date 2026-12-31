"""Running water and lava, buckets, the recipe book, things on the ground, and light in caves and mines, in real (headless)
browsers: a PC and a phone on the real server. Pictures shots/f-*.png. Run: npm run playtest:water. Temporary data only.
"""
import json, subprocess

from playtest_online import ROOT, Fingers, SETTLED, SHOTS, URL, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"f-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    look = lambda x, y, z, yaw, pitch: (prun(f"game.player.teleport({x}, {y}, {z}); game.controls.yaw = {yaw}; game.controls.pitch = {pitch}; game.life.landed()"), pc.wait_for_timeout(350))

    def hold(item, slot, page_run=prun, page_get=pg):
        i = page_get(f"game.life.bag.s.findIndex(s => s && s[0] === '{item}')")
        if i != slot:
            for q in (f"['click', {i}, false]", f"['click', {slot}, false]", f"['click', {i}, false]", "['close']"):
                page_run(f"game.life.op({q})")
        page_run(f"game.select({slot})"); pc.wait_for_timeout(120)
    say("/village"); pc.wait_for_timeout(600); puntil(SETTLED, 15); huntil(SETTLED, 15); check("everybody is in the village", puntil("game.life.villagers.length > 3", 4) and huntil("game.life.villagers.length > 3", 4))
    # which block numbers are water and lava: from a filled place next to the start (the names are not reachable from outside)
    water, lava = 9, 10

    gx, gz = pg("Math.floor(game.maker.sites.spawn().x)"), pg("Math.floor(game.maker.sites.spawn().z)") + 10
    gy = pg(f"game.maker.ground({gx}, {gz})") + 1
    near = lambda b, r=9: pg(f"(() => {{ let n = 0; for (let x = -{r}; x <= {r}; x++) for (let z = -{r}; z <= {r}; z++) for (let y = -5; y <= 5; y++) if ((game.world.get({gx} + x, {gy} + y, {gz} + z) & 1023) === {b}) n++; return n; }})()")

    # things pop out and lie there until you walk over them
    pc.mouse.move(640, 360); look(gx + .5, gy, gz + 9.5, 3.1416, -.42); hit = pg("[game.hit.x, game.hit.y, game.hit.z]"); pc.mouse.down(); ok = puntil(f"game.world.get({hit[0]}, {hit[1]}, {hit[2]}) === 0", 5); pc.mouse.up(); pc.wait_for_timeout(200); shot(pc, "01-popped")
    check("what you dig lies on the ground", ok and puntil("game.life.things.size > 0", 1) and pg("game.life.bag.s.every(s => !s)"), [ok, pg("[...game.life.things.values()].map(t => t.item)"), pg("game.life.bag.s.filter(s => s)"), hit])
    look(hit[0] + .5, gy, hit[2] - .6, 3.1416, -.5); check("walking there picks it up", puntil("game.life.bag.s.some(s => s) && game.life.things.size === 0", 3), pg("game.life.bag.s.filter(s => s)"))

    # water
    say("/give water_bucket"); hold("water_bucket", 3); look(gx + .5, gy, gz + 4.5, 0, -.45); w0 = near(water); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("a bucket pours", count(pg, "bucket") == 1 and near(water) > w0, pg("game.life.bag.s.filter(s => s)"))
    pc.wait_for_timeout(2200); n = near(water); shot(pc, "02-water"); check("and the water runs", n > w0 + 12, n - w0); check("the phone sees the same", hg("(() => { let n = 0; for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) for (let y = -5; y <= 5; y++) if ((game.world.get(%d + x, %d + y, %d + z) & 1023) === 9) n++; return n; })()" % (gx, gy, gz)) == n)
    # something thrown into it goes along
    run = pg(f"(() => {{ for (let l = 1; l < 5; l++) for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) for (let y = -2; y <= 2; y++) if (game.world.get({gx} + x, {gy} + y, {gz} + z) === (9 | l << 10) && game.world.get({gx} + x, {gy} + y - 1, {gz} + z) % 1024 !== 9 && Math.hypot(x, z - 2) > 1) return [{gx} + x, {gy} + y, {gz} + z]; return null; }})()")
    say("/give apple 1"); hold("apple", 5); spot0 = pg("[game.player.x, game.player.y, game.player.z, game.controls.yaw, game.controls.pitch]"); look(run[0] + .5, run[1] + .1, run[2] + 2.1, 0, -.7); prun("game.life.op(['throw', 5, false])"); lie = "[...game.life.things.values()].filter(t => t.item === 'apple').map(t => [t.x, t.z])[0]"
    began = puntil(lie, 2) and pg(lie); look(run[0] + .5, run[1] + .1, run[2] + 6.5, 0, -.35); pc.wait_for_timeout(1300); shot(pc, "02b-drifts"); now = pg(lie); check("an apple in running water drifts along", began and now and ((now[0] - began[0]) ** 2 + (now[1] - began[1]) ** 2) ** .5 > .8, [run, began, now])
    prun("game.select(3)"); look(*spot0)
    prun("game.player.teleport(game.player.x - 3, game.player.y + 3.4, game.player.z + 1); game.controls.pitch = -.8"); pc.wait_for_timeout(120); shot(pc, "03-water-above"); pc.wait_for_timeout(500)
    spring = pg(f"(() => {{ for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) for (let y = -5; y <= 5; y++) if (game.world.get({gx} + x, {gy} + y, {gz} + z) === 9) {{ const e = [{gx} + x, {gy} + y, {gz} + z]; if (Math.abs(x) < 4 && z > -3) return e; }} return null; }})()"); print("spring", spring)
    look(spring[0] + .5, gy, spring[2] + 2.6, 0, -.5); prun(f"game.controls.pitch = -Math.atan2(game.player.y + 1.62 - {spring[1]} - .8, 2.2)"); pc.wait_for_timeout(250); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("the bucket takes the spring back", count(pg, "water_bucket") == 1, pg("game.life.bag.s.filter(s => s)")); pc.wait_for_timeout(1900); check("and it dries up", near(water) == w0, near(water) - w0)

    # lava, and water on it
    say("/give lava_bucket 1"); say("/give lava_bucket 1"); hold("lava_bucket", 4); look(gx - 5.5, gy, gz + 4.5, 0, -.45); l0 = near(lava, 14); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(3000); shot(pc, "05-lava"); check("lava runs slowly, 3 blocks", near(lava, 14) > l0 + 5, near(lava, 14) - l0)
    l1, c0 = near(lava, 14), near(13, 14); hold("water_bucket", 3); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(2500); shot(pc, "06-obsidian"); check("water turns lava into stone", near(lava, 14) < l1 and near(13, 14) > c0, [l1, near(lava, 14), near(13, 14) - c0])

    # a waterfall from a roof (after the lava: its water would run into it)
    say("/give water_bucket"); hold("water_bucket", 3); e0 = count(pg, "bucket")
    top = pg(f"(() => {{ let b = null; for (let x = -40; x <= 40; x++) for (let z = -50; z <= 30; z++) {{ const a = {gx} + x, c = {gz} + z, g = game.maker.ground(a, c); for (let y = g + 12; y > g + 4; y--) if (game.world.get(a, y, c)) {{ if (!b || y > b[1]) b = [a, y, c]; break; }} }} return b; }})()")
    look(top[0] + .5, top[1] + 1.1, top[2] + .5, 0, -1.4); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250); check("water on a roof", count(pg, "bucket") == e0 + 1, top); pc.wait_for_timeout(2600)
    g = pg(f"game.maker.ground({top[0] + 9}, {top[2] + 11})") + 1; look(top[0] + 9.5, g, top[2] + 11.5, -.69, .12); shot(pc, "04-waterfall")

    # the recipe book on the PC
    say("/give oak_log 4"); say("/give iron_ingot 6"); say("/give cobblestone 20"); pc.keyboard.press("e"); pc.wait_for_timeout(250); pc.click("#bag .recipesbutton"); pc.wait_for_timeout(250); shot(pc, "07-recipes"); check("the book opens with what you can make now", pc.locator("#bag .recipe.can").count() >= 1 and "You can make now" in pc.inner_text("#bag .recipes"))
    p0 = count(pg, "oak_planks"); pc.click("#bag .recipe[title='Oak planks']"); pc.wait_for_timeout(200); check("a tap lays it out", "Oak planks" in (pc.get_attribute("#bag .result", "title") or "")); pc.click("#bag .result"); pc.wait_for_timeout(200); check("and it goes straight into the bag", count(pg, "oak_planks") == p0 + 4)
    pc.click("#bag .find"); pc.keyboard.type("telesc"); pc.wait_for_timeout(150); found = "[...document.querySelectorAll('#bag .recipes .recipe')].map(e => e.title)"; check("searching finds the telescope", pc.evaluate(found) == ["Telescope"], pc.evaluate(found)); pc.fill("#bag .find", ""); pc.keyboard.type("iron ingot"); pc.wait_for_timeout(150); l = pc.evaluate(found); check("and what is made with a thing, also in the furnace; E is only a letter there", "Bucket" in l and "Telescope" not in l and pc.locator("#bag .recipes .fires > div").count() == 2 and pc.is_visible("#bag"), [len(l), pc.locator("#bag .recipes .fires > div").count()]); shot(pc, "07b-search"); pc.fill("#bag .find", ""); pc.wait_for_timeout(100); check("empty again, everything is there", len(pc.evaluate(found)) > 200 and pc.locator("#bag .recipes .fires > div").count() > 12, len(pc.evaluate(found)))
    pc.click("#bag .recipe[title='Bucket']"); pc.wait_for_timeout(150); shot(pc, "08-bucket-recipe"); check("it says what is missing", "at a workbench" in pc.inner_text("#bag .how") and "3 iron ingot" in pc.inner_text("#bag .how"), pc.inner_text("#bag .how")); pc.click("#bag .recipesbutton"); check("the bag is back", pc.is_visible("#bag .hot")); pc.keyboard.press("e"); pc.wait_for_timeout(250)

    # and on the phone
    # the highest roof may be the church's, almost 40 blocks away: wait until the server allows that much again (it refills at running speed)
    pc.wait_for_timeout(5000); prun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 9}.5)"); pc.wait_for_timeout(500)
    back = pg(f"Math.hypot(game.player.x - {gx + 2.5}, game.player.z - {gz + 9.5})"); check("the PC is back at the square", back < 3, round(back, 1))
    hrun("game.net.say({t: 'at', p: [game.player.x, game.player.y, game.player.z, 0, 0, 0]})"); say("/give birch_log 5"); prun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 9}.5); game.controls.yaw = 0"); hrun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 6.5})"); pc.wait_for_timeout(300); prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s && s[0] === 'birch_log'), true])"); check("the phone picks up what the PC threw", huntil("game.life.bag.s.some(s => s && s[0] === 'birch_log')", 4))
    ph.tap("#touch .bag"); ph.wait_for_timeout(250); ph.tap("#bag .recipesbutton"); ph.wait_for_timeout(250); shot(ph, "09-phone-recipes"); w, h = 844, 390; b = ph.locator("#bag .panel").bounding_box(); check("the book fits on the phone", b["y"] >= 0 and b["y"] + b["height"] <= h + 1 and b["x"] >= 0 and b["x"] + b["width"] <= w + 1, b)
    ph.tap("#bag .find"); ph.keyboard.type("lantern"); ph.wait_for_timeout(200); shot(ph, "09b-phone-search"); check("searching on the phone", ph.evaluate("document.querySelector('#bag .recipes .recipe')?.title") == "Lantern"); ph.fill("#bag .find", ""); ph.keyboard.press("Enter"); ph.wait_for_timeout(150)
    ph.tap("#bag .recipe[title='Birch planks']"); ph.wait_for_timeout(200); ph.tap("#bag .result"); ph.wait_for_timeout(250); check("two taps make planks", count(hg, "birch_planks") == 4, hg("game.life.bag.s.filter(s => s)"))
    y0 = hg("document.querySelector('#bag .recipes').scrollTop"); r = ph.locator("#bag .recipes").bounding_box(); f.put(1, r["x"] + 90, r["y"] + 160); f.move(1, r["x"] + 90, r["y"] + 20); f.lift(1); ph.wait_for_timeout(300); check("a finger scrolls the list", hg("document.querySelector('#bag .recipes').scrollTop") > y0)
    ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(250); ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(300); shot(ph, "10-phone-recipes-upright"); b = ph.locator("#bag .panel").bounding_box(); check("and held upright", b["x"] >= 0 and b["x"] + b["width"] <= 391 and b["height"] <= 844, b); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(200); ph.tap("#bag .close"); ph.wait_for_timeout(200)
    prun("game.net.say({t: 'say', text: '/heal'})"); pc.wait_for_timeout(100)

    # a cave with moss, and an old mine
    moss = pg(f"(() => {{ const l = []; for (let x = -24; x <= 24; x++) for (let z = -24; z <= 24; z++) for (let y = -10; y < 45; y++) if (game.world.ready({gx} + x, {gz} + z)) {{ const a = {gx} + x, c = {gz} + z; if (game.world.get(a, y, c) === 0 && game.world.get(a, y + 1, c) === 0 && game.world.get(a, y - 1, c) !== 0 && (game.world.get(a, y - 1, c) & 1023) !== 10) {{ for (let q = 0; q < 8; q++) {{ const yaw = q * Math.PI / 4; let open = 0; while (open < 14 && !game.world.get(Math.floor(a + .5 + Math.sin(yaw) * open), y + 1, Math.floor(c + .5 - Math.cos(yaw) * open))) open++; if (open > 9 && open < 14) l.push([a, y, c, yaw]); }} }} }} return [l.length, l[Math.floor(l.length * .5)], l[Math.floor(l.length * .8)]]; }})()"); print("caves:", moss)
    for i, q in enumerate(moss[1:]):
        pc.wait_for_timeout(1500); look(q[0] + .5, q[1] + .05, q[2] + .5, q[3], -.05); puntil(SETTLED, 6); shot(pc, f"11-cave-{i}")
    worms, moss_id = map(int, subprocess.run(["node", "-e", "import('./src/world/blocks.ts').then(b => console.log(b.blockId('glow_worms'), b.blockId('glow_moss')))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split())
    for name, want, dy, pitch, near, far in (("worms", worms, 4, .62, 3, 9), ("moss", moss_id, 1, -.4, 2, 6)):      # stand a few steps away, with a free view, where most of it is in front of you
        q = pg(f"(() => {{ const g = game.world, id = (x, y, z) => g.get(x, y, z) & 1023; let best = null, most = 0; for (let x = -24; x <= 24; x++) for (let z = -24; z <= 24; z++) for (let y = -45; y < 50; y++) {{ const a = {gx} + x, c = {gz} + z; if (Math.hypot(a - game.player.x, c - game.player.z) > 34 || id(a, y, c) || id(a, y + 1, c) || !id(a, y - 1, c) || id(a, y - 1, c) === 10) continue; let free = 0; while (free < 6 && !id(a, y + 1, c - free)) free++; if (free < 6) continue; let n = 0; for (let u = -4; u <= 4; u++) for (let v = {near}; v < {far}; v++) for (let h = 0; h < {dy} + 3; h++) if (id(a + u, y + h, c - v) === {want}) n++; if (n > most) {{ most = n; best = [a, y, c, n]; }} }} return best; }})()")
        print(name, q); check(f"there are {name}", q and q[3] > 3); pc.wait_for_timeout(6000); look(q[0] + .5, q[1] + .05, q[2] + .5, 0, pitch); puntil(SETTLED, 6); check("and the server lets me go there", pg(f"Math.hypot(game.player.x - {q[0]}, game.player.z - {q[2]}) < 3"));      # the wait: the server only allows as much way as there was time for
        shot(pc, f"12-{name}")
    wrecks(pc, ph, f, shot, say, hold)
    tomb(pc, ph, f, shot, say)
    plants(pc, ph, f, shot, say, hold)
    m = pg("(() => { const s = game.maker.sites, p = s.spawn(), l = s.near('mine', p.x - 500, p.z - 500, p.x + 500, p.z + 500).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); return l.length ? [l[0].x, l[0].y, l[0].z] : null; })()"); print("mine:", m)
    n = pg("(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); n++; } return n; })()"); print("pictures per second (PC size):", n)
    return m


def wrecks(pc, ph, f, shot, say, hold):
    """A shipwreck and a buried treasure: the phone dives and opens a crate, the PC digs."""
    crate, chest = map(int, subprocess.run(["node", "-e", "import('./src/world/blocks.ts').then(b => console.log(b.blockId('crate'), b.blockId('chest')))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); water = 9
    say("/time day"); say("/ship"); pc.wait_for_timeout(1500); puntil(SETTLED, 20); huntil(SETTLED, 20)
    site = lambda k, far: hg(f"(() => {{ const s = game.maker.sites.closest('{k}', game.player.x, game.player.z, {far}); return s && [s.x, s.y, s.z]; }})()")
    s = site("ship", 40); check("everybody is taken to a shipwreck", s and pg(f"Math.hypot(game.player.x - {s[0]}, game.player.z - {s[2]}) < 30"), s)
    # a free place in the water with a crate two or three blocks in front of it, and nothing in between
    q = hg(f"(() => {{ const g = game.world, id = (x, y, z) => g.get(x, y, z) & 1023; for (let y = {s[1]}; y < {s[1]} + 9; y++) for (let x = {s[0]} - 14; x < {s[0]} + 15; x++) for (let z = {s[2]} - 14; z < {s[2]} + 15; z++) if (id(x, y, z) === {crate}) for (const [i, a, c] of [[0, 0, 1], [1, 1, 0], [2, 0, -1], [3, -1, 0]]) for (const far of [3, 2]) {{ let ok = true; for (let n = 1; n <= far; n++) for (const u of [0, 1]) if (id(x + a * n, y + u, z + c * n) !== {water}) ok = false; if (ok) return [x, y, z, x + a * far + .5, z + c * far + .5, [0, -Math.PI / 2, Math.PI, Math.PI / 2][i]]; }} return null; }})()")
    check("a crate in the ship can be reached", q is not None, q)
    hrun("window.up = setInterval(() => game.player.teleport(game.player.x, 63, game.player.z), 30)"); check("a head above the water breathes", huntil("game.life.me.air === 15", 4)); hrun("clearInterval(window.up)")
    hrun(f"game.player.teleport({q[3]}, {q[1]}.05, {q[4]}); game.controls.yaw = {q[5]}; game.controls.pitch = -.35"); ph.wait_for_timeout(500); shot(ph, "13-phone-ship")
    spot = lambda x, y, z: hg(f"(() => {{ for (let sy = -0.9; sy < .9; sy += .04) for (let sx = -.6; sx < .6; sx += .04) {{ const q = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (q && q.x === {x} && q.y === {y} && q.z === {z} && [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([i, j]) => document.elementFromPoint(px + i, py + j)?.tagName === 'CANVAS')) return [px, py]; }} return null; }})()")
    at = spot(*q[:3]); check("the phone sees it under water", at is not None and hg("game.renderer.under"), q); f.tap(*at); check("a tap opens it", huntil("game.life.bag.crate", 3)); ph.wait_for_timeout(200); shot(ph, "14-phone-ship-crate")
    check("the breath runs out down there", huntil("game.life.me.air < 15 && game.life.me.air > 0", 4), hg("game.life.me")); ph.tap("#bag .close"); ph.wait_for_timeout(200)
    say("/heal"); say("/give iron_shovel"); say("/give iron_pickaxe"); say("/treasure"); pc.wait_for_timeout(1500); puntil(SETTLED, 20); huntil(SETTLED, 20)
    s = site("treasure", 20); top = pg(f"game.maker.ground({s[0]}, {s[2]})") if s else 0; check("and to a treasure", s and pg(f"Math.hypot(game.player.x - {s[0]}, game.player.z - {s[2]}) < 12"), s)
    prun(f"const p = game.player; p.teleport({s[0]} + 3.6, {top} + 2.2, {s[2]} + 4.2); game.controls.yaw = Math.atan2(-3.1, 3.7); game.controls.pitch = -.4"); pc.wait_for_timeout(500); shot(pc, "15-cairn")
    c = pg(f"(() => {{ for (let y = {top}; y > {top} - 6; y--) if ((game.world.get({s[0]}, y, {s[2]}) & 1023) === {chest}) return y; return null; }})()"); check("the chest lies under the cairn", c is not None and c < top, [c, top])
    def aim(y):                                                        # from a side where one can stand and sees the block
        for a, b in ((1.32, .5), (-.32, .5), (.5, 1.32), (.5, -.32)):
            prun(f"const p = game.player, x = {s[0]} + {a}, z = {s[2]} + {b}, g = game.world; let y = {top} + 4; while (y > {top} - 1 && g.get(Math.floor(x), y - 1, Math.floor(z)) === 0) y--; p.teleport(x, y, z)"); pc.wait_for_timeout(250)
            for up in (.95, .25):                                       # .25: a slab is only half as high
                prun(f"const p = game.player, x = {s[0]} + .5 - p.x, z = {s[2]} + .5 - p.z; game.controls.yaw = Math.atan2(x, -z); game.controls.pitch = Math.atan2({y} + {up} - p.y - 1.62, Math.hypot(x, z))"); pc.wait_for_timeout(120)
                if pg(f"game.hit && game.hit.x === {s[0]} && game.hit.y === {y} && game.hit.z === {s[2]}"):
                    return True
        return False
    pc.mouse.move(640, 360); pc.wait_for_timeout(80)
    for y in range(top + 4, c, -1):                                    # from the top of the cairn down to the chest, by really digging
        if pg(f"game.world.get({s[0]}, {y}, {s[2]})") == 0:
            continue
        hold("iron_pickaxe" if y > top else "iron_shovel", 1 if y > top else 2); seen = aim(y)
        pc.mouse.down(); ok = puntil(f"game.world.get({s[0]}, {y}, {s[2]}) === 0", 6); pc.mouse.up(); pc.wait_for_timeout(150); check(f"dug {top + 1 - y} below the sand's top" if y <= top else "a stone of the cairn is gone", seen and ok, pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]"))
    prun(f"game.player.teleport({s[0]} + .5, {c + 1}.02, {s[2]} + .5); game.controls.pitch = -1.5"); pc.wait_for_timeout(300)      # into the hole, like anybody would
    check("the chest is at the bottom of the hole", pg(f"game.hit && game.hit.x === {s[0]} && game.hit.y === {c} && game.hit.z === {s[2]}")); shot(pc, "16-dug"); pc.mouse.click(640, 360, button="right"); check("the treasure opens, with coins in it", puntil("game.life.bag.crate && game.life.bag.crate.some(s => s && s[0] === 'coin' && s[1] >= 12)", 3), pg("[game.life.bag.crate, game.hit && [game.hit.x, game.hit.y, game.hit.z]]")); pc.wait_for_timeout(200); shot(pc, "17-treasure"); pc.keyboard.press("e") if pg("!!game.life.bag.crate") else None; pc.wait_for_timeout(200)


def tomb(pc, ph, f, shot, say):
    """An Egyptian tomb: the PC looks at the door, the phone walks in with a thumb and opens the chest in the chamber."""
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); say("/heal"); say("/tomb"); pc.wait_for_timeout(1500); puntil(SETTLED, 20); huntil(SETTLED, 20)
    here = "const m = game.maker, p = game.player, t = m.sites.near('tombs', p.x - 125, p.z - 125, p.x + 125, p.z + 125).flatMap(s => m.tombs(s)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0], [dx, dz] = t ? [[0, -1], [1, 0], [0, 1], [-1, 0]][t.way] : [0, 0]; window.tomb = t; window.at = (a, k) => [t.x + dz * (a - t.door) + dx * (t.court + k) + .5, t.z - dx * (a - t.door) + dz * (t.court + k) + .5]"
    prun(here); hrun(here); near = "window.tomb && Math.hypot(game.player.x - window.tomb.x, game.player.z - window.tomb.z) < 6"; check("everybody is taken to a tomb", pg(near) and hg(near), pg("[game.player.x, game.player.y, game.player.z]")); shot(pc, "18-tomb"); shot(ph, "18-phone-tomb")
    along = "(() => { const t = window.tomb, [x, z] = window.at(0, 0), p = game.player; return [[0, -1], [1, 0], [0, 1], [-1, 0]][t.way].reduce((s, d, i) => s + d * (i ? p.z - z : p.x - x), 0); })()"
    hrun("const [x, z] = window.at(window.tomb.door + 1, -1); game.player.teleport(x, window.tomb.y + 1, z); game.controls.yaw = window.tomb.way * Math.PI / 2; game.controls.pitch = 0"); ph.wait_for_timeout(300)
    f.put(1, 120, 290); f.move(1, 120, 230); ok = huntil(f"{along} > 9", 6); f.lift(1); check("a thumb walks into the hall", ok, hg(along)); ph.wait_for_timeout(300); shot(ph, "19-phone-hall")
    ph.wait_for_timeout(3000); hrun("const [x, z] = window.at(4, 19), t = window.tomb; game.player.teleport(x, t.y + 1, z); game.controls.yaw = (t.way + 1) * Math.PI / 2; game.controls.pitch = -.55"); ph.wait_for_timeout(700); shot(ph, "20-phone-chamber")
    q = hg("(() => { const [x, z] = window.at(2, 19); return [Math.floor(x), window.tomb.y + 1, Math.floor(z)]; })()")
    at = hg(f"(() => {{ for (let sy = -0.9; sy < .9; sy += .04) for (let sx = -.6; sx < .6; sx += .04) {{ const h = game.hitAt(sx, sy), px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (h && h.x === {q[0]} && h.y === {q[1]} && h.z === {q[2]} && [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([i, j]) => document.elementFromPoint(px + i, py + j)?.tagName === 'CANVAS')) return [px, py]; }} return null; }})()")
    check("the phone sees the chest", at is not None, q)
    if at:
        f.tap(*at); check("a tap opens it, with gold in it", huntil("game.life.bag.crate && game.life.bag.crate.some(s => s && s[0] === 'gold_ingot' && s[1] >= 3)", 3), hg("game.life.bag.crate && game.life.bag.crate.filter(s => s)")); ph.wait_for_timeout(200); shot(ph, "21-phone-chest"); ph.tap("#bag .close"); ph.wait_for_timeout(200)


def plants(pc, ph, f, shot, say, hold):
    """With fingers: a lily on the water, reeds on the bank, ivy on a wall and up it."""
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); water = 9
    ids = json.loads(subprocess.run(["node", "-e", "import('./src/world/blocks.ts').then(b => console.log(JSON.stringify(Object.fromEntries(b.BLOCKS.map(q => [q.name, q.id])))))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    # a small pond of our own: flat ground, two blocks dug out, two buckets of water
    q = pg(f"(() => {{ const g = game.world, id = (x, y, z) => g.get(x, y, z) & 1023, X = Math.floor(game.player.x), Z = Math.floor(game.player.z), soil = [{ids['sand']}, {ids['grass']}, {ids['dirt']}]; let best = null, near = 30; for (let x = X - 28; x < X + 29; x++) for (let z = Z - 28; z < Z + 29; z++) {{ const d = Math.hypot(x - X, z - Z); if (d > near) continue; for (let y = 62; y < 90; y++) {{ let ok = true; for (let k = -3; k < 5 && ok; k++) for (let i = -1; i < 2 && ok; i++) {{ if (!soil.includes(id(x + i, y, z + k)) || !id(x + i, y - 1, z + k)) ok = false; for (let u = 1; u < 4; u++) if (id(x + i, y + u, z + k)) ok = false; }} if (ok) {{ best = [x, y, z]; near = d; }} }} }} return best; }})()")
    check("there is flat ground for a pond", q is not None, q); x, y, z = q
    for i in ("iron_shovel", "water_bucket", "water_bucket", "water_lily 2", "reeds 3", "ivy 4", "stone 8"):
        say(f"/give {i}")
    pc.wait_for_timeout(3000); pc.mouse.move(640, 360); pc.wait_for_timeout(80); prun(f"game.player.teleport({x} + .5, {y + 1}.02, {z} + .5); game.controls.yaw = 0"); pc.wait_for_timeout(400); hold("iron_shovel", 1)
    for d in (1, 2):
        prun(f"game.controls.pitch = Math.atan2(-1.6, {d})"); pc.wait_for_timeout(200); pc.mouse.down(); puntil(f"game.world.get({x}, {y}, {z - d}) === 0", 5); pc.mouse.up(); pc.wait_for_timeout(150)
    for d in (1, 2):
        hold("water_bucket", 1 + d); prun(f"game.controls.pitch = Math.atan2(-2.6, {d})"); pc.wait_for_timeout(200); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
    check("a pond", puntil(f"game.world.get({x}, {y}, {z - 1}) === {water} && game.world.get({x}, {y}, {z - 2}) === {water}", 3), pg(f"[1, 2].map(d => game.world.get({x}, {y}, {z} - d))"))
    pc.wait_for_timeout(500); prun(f"game.player.teleport({x} + .5, {y + 1}.02, {z} + 2.5); game.controls.yaw = 0; game.controls.pitch = -1.4"); hrun(f"game.player.teleport({x} + .5, {y + 1}.02, {z} + 1.6); game.controls.yaw = 0; game.controls.pitch = -.75"); pc.wait_for_timeout(600)
    for i in ("water_lily", "reeds", "ivy", "stone"):
        prun(f"game.life.op(['throw', game.life.bag.s.findIndex(s => s && s[0] === '{i}'), true])"); pc.wait_for_timeout(150)
    check("the phone has the plants", all(huntil(f"game.life.bag.s.some(s => s && s[0] === '{i}')", 6) for i in ("water_lily", "reeds", "ivy", "stone")), hg("game.life.bag.s.filter(s => s)")); prun(f"game.player.teleport({x} + .5, {y + 1}.02, {z} + 5.5)")

    def hand(i):
        k = hg(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')"); hrun(f"for (const o of [['click', {k}, false], ['click', 0, false], ['click', {k}, false], ['close']]) if ({k}) game.life.op(o); game.select(0)"); ph.wait_for_timeout(250)

    def tap(seen, cond, name):                                          # a free place on the screen where the finger points at what `seen` asks for
        at = hg(f"(() => {{ for (let sy = -.85; sy < .9; sy += .05) for (let sx = -.5; sx < .5; sx += .05) {{ const h = {seen}, px = (sx + 1) / 2 * innerWidth, py = (1 - sy) / 2 * innerHeight; if (h && ({cond}) && [[0, 0], [-10, 0], [10, 0], [0, -10], [0, 10]].every(([i, j]) => document.elementFromPoint(px + i, py + j)?.tagName === 'CANVAS')) return [px, py]; }} return null; }})()")
        check(f"the finger can point at {name}", at is not None); f.tap(*at); ph.wait_for_timeout(350)
    hand("water_lily"); tap("game.cast(game.ray(sx, sy), true)", f"h.x === {x} && h.z === {z - 2} && h.ny === 1", "the water"); check("a tap lays a lily on the water", huntil(f"(game.world.get({x}, {y + 1}, {z - 2}) & 1023) === {ids['water_lily']}", 3) and puntil(f"(game.world.get({x}, {y + 1}, {z - 2}) & 1023) === {ids['water_lily']}", 3))
    hand("reeds"); tap("game.hitAt(sx, sy)", f"h.x === {x} && h.y === {y} && h.z === {z} && h.ny === 1", "the bank"); check("and plants reeds beside it", huntil(f"(game.world.get({x}, {y + 1}, {z}) & 1023) === {ids['reeds']}", 3)); shot(ph, "18-phone-plants")
    say("/grow"); check("reeds grow", huntil(f"(game.world.get({x}, {y + 2}, {z}) & 1023) === {ids['reeds']}", 5))
    hrun(f"game.player.teleport({x} + .5, {y + 1}.2, {z} - 1.5)"); ph.wait_for_timeout(700); check("a lily carries you", hg(f"game.player.onGround && Math.abs(game.player.y - {y + 1}.0625) < .02"), hg("[game.player.x, game.player.y, game.player.z]"))
    # a wall of two stones with ivy on it, to climb
    hrun(f"game.player.teleport({x} + .5, {y + 1}.02, {z} + 2.5); game.controls.yaw = Math.PI; game.controls.pitch = -.75"); prun(f"game.player.teleport({x} + 3.5, {y + 1}.02, {z} + 2.5)"); ph.wait_for_timeout(400); hand("stone")
    w = hg(f"(() => {{ const h = game.hitAt(0, 0); return h && h.ny === 1 ? [h.x, h.y + 1, h.z] : null; }})()"); check("a place for a wall", w is not None, w); a, b, c = w
    for k in range(3):
        hrun(f"game.controls.pitch = Math.atan2({b + k} - game.player.y - 1.62 - .02, {c} + .5 - game.player.z)"); ph.wait_for_timeout(150); tap("game.hitAt(sx, sy)", f"h.x === {a} && h.y === {b + k - 1} && h.z === {c} && h.ny === 1" if k < 2 else f"h.x === {a} && h.y === {b + 1} && h.z === {c}", f"stone {k + 1}") if k < 2 else None
    check("two stones stand", hg(f"game.world.get({a}, {b}, {c}) !== 0 && game.world.get({a}, {b + 1}, {c}) !== 0")); hand("ivy")
    for k in (0, 1):
        hrun(f"game.controls.pitch = Math.atan2({b + k} + .5 - game.player.y - 1.62, {c} - game.player.z)"); ph.wait_for_timeout(150); tap("game.hitAt(sx, sy)", f"h.x === {a} && h.y === {b + k} && h.z === {c} && h.nz === -1", "the wall")
    check("ivy hangs on it", hg(f"[0, 1].every(k => (game.world.get({a}, {b} + k, {c - 1}) & 1023) === {ids['ivy']})")); shot(ph, "19-phone-ivy")
    hrun(f"game.player.teleport({a} + .5, {b}.02, {c} - .45); game.controls.yaw = Math.PI"); ph.wait_for_timeout(200); y0 = hg("game.player.y");
    j = ph.locator("#touch .big").bounding_box(); f.put(6, j["x"] + j["width"] / 2, j["y"] + j["height"] / 2); up = huntil(f"game.player.onLadder && game.player.y > {y0} + 1.3", 3); f.lift(6); check("and one can climb it", up, [y0, hg("game.player.y")])


if __name__ == "__main__":
    main(play, "f", "survival", ("--test",))
