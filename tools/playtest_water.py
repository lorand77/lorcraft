"""Running water and lava, buckets, the recipe book, things on the ground, and light in caves and mines, in real (headless)
browsers: a PC and a phone on the real server. Pictures shots/f-*.png. Run: npm run playtest:water. Temporary data only.
"""
import subprocess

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
    pc.click("#bag .recipe[title='Bucket']"); pc.wait_for_timeout(150); shot(pc, "08-bucket-recipe"); check("it says what is missing", "at a workbench" in pc.inner_text("#bag .how") and "3 iron ingot" in pc.inner_text("#bag .how"), pc.inner_text("#bag .how")); pc.click("#bag .recipesbutton"); check("the bag is back", pc.is_visible("#bag .hot")); pc.keyboard.press("e"); pc.wait_for_timeout(250)

    # and on the phone
    # the highest roof may be the church's, almost 40 blocks away: wait until the server allows that much again (it refills at running speed)
    pc.wait_for_timeout(5000); prun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 9}.5)"); pc.wait_for_timeout(500)
    back = pg(f"Math.hypot(game.player.x - {gx + 2.5}, game.player.z - {gz + 9.5})"); check("the PC is back at the square", back < 3, round(back, 1))
    hrun("game.net.say({t: 'at', p: [game.player.x, game.player.y, game.player.z, 0, 0, 0]})"); say("/give birch_log 5"); prun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 9}.5)"); hrun(f"game.player.teleport({gx + 2}.5, {gy}, {gz + 6.5})"); pc.wait_for_timeout(300); prun("game.controls.yaw = 0; game.life.op(['throw', game.life.bag.s.findIndex(s => s && s[0] === 'birch_log'), true])"); check("the phone picks up what the PC threw", huntil("game.life.bag.s.some(s => s && s[0] === 'birch_log')", 4))
    ph.tap("#touch .bag"); ph.wait_for_timeout(250); ph.tap("#bag .recipesbutton"); ph.wait_for_timeout(250); shot(ph, "09-phone-recipes"); w, h = 844, 390; b = ph.locator("#bag .panel").bounding_box(); check("the book fits on the phone", b["y"] >= 0 and b["y"] + b["height"] <= h + 1 and b["x"] >= 0 and b["x"] + b["width"] <= w + 1, b)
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
    m = pg("(() => { const s = game.maker.sites, p = s.spawn(), l = s.near('mine', p.x - 500, p.z - 500, p.x + 500, p.z + 500).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); return l.length ? [l[0].x, l[0].y, l[0].z] : null; })()"); print("mine:", m)
    n = pg("(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise(requestAnimationFrame); n++; } return n; })()"); print("pictures per second (PC size):", n)
    return m


if __name__ == "__main__":
    main(play, "f", "survival", ("--test",))
