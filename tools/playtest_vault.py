"""Pressure plates, levers, arrow slits, vault chests and keys, a pedestal, spikes, a floor that breaks, a clay jar, and the telescope in
real (headless) browsers: a PC and a phone (real touches) on the real server. Pictures shots/v-*.png. Run: npm run playtest:vault. Temporary data only.
"""
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"v-{name}.png")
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

    def lay(item, X, Y, Z, side=2.4, give=True):
        """Puts it on the block below with a real click, standing south of it (side < 0: north)."""
        if give:
            say(f"/give {item}")
        pick(pg, prun, item); prun(f"game.player.teleport({X} + .5, {y} + .01, {Z} + .5 + {side}); game.life.landed()")
        if cell(pg, X, Y, Z):                                                   # a flower in the way
            aim(prun, pc, X + .5, Y + .3, Z + .5); pc.mouse.click(640, 360); puntil(f"game.world.get({X}, {Y}, {Z}) === 0", 2)
        aim(prun, pc, X + .5, Y - .02, Z + .5); pc.mouse.click(640, 360, button="right"); ok = puntil(f"(game.world.get({X}, {Y}, {Z}) & 1023) === {ID[item]}", 2)
        if not ok:
            check(f"{item} is placed", False, [is_(pg, X, Y, Z), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]"), notes(pc)])
        return ok
    opened = lambda X, Z: f"(() => {{ const c = game.world.get({X}, {y}, {Z}); return c >> 10; }})()"
    pc.mouse.move(640, 360); say("/time day"); say("/animal none"); go(hrun, x + 3, z + 5); go(prun, x, z); pc.wait_for_timeout(300)

    # ---------- a plate, a lever, a door, an arrow slit ----------
    lay("oak_door", x, y, z - 2); lay("pressure_plate", x, y, z); lay("arrow_slit", x + 1, y, z - 3); lay("stone", x - 2, y, z - 2); lay("lever", x - 2, y + 1, z - 2)
    shut = pg(opened(x, z - 2)); go(prun, x + 2, z + 3); aim(prun, pc, x + .5, y + .6, z - 1); pc.wait_for_timeout(300); shot(pc, "01-door-shut")
    go(hrun, x, z); hrun("game.controls.yaw = 0; game.controls.pitch = -.2"); check("a foot on the plate opens the door, for everybody", puntil(f"{opened(x, z - 2)} !== {shut}", 3) and huntil(f"{opened(x, z - 2)} !== {shut}", 3), pg(opened(x, z - 2))); pc.wait_for_timeout(400); shot(pc, "02-door-open"); shot(ph, "03-phone-plate")
    go(hrun, x + 3, z + 5); check("it closes when the foot is gone", puntil(f"{opened(x, z - 2)} === {shut}", 4))
    go(prun, x - 2, z); aim(prun, pc, x - 1.5, y + 1.2, z - 1.5); pc.mouse.click(640, 360, button="right"); check("the lever opens it", puntil(f"{opened(x, z - 2)} !== {shut}", 2)); shot(pc, "04-lever")
    go(hrun, x - 2, z); hrun(f"const p = game.player, X = {x} - 1.5 - p.x, Z = {z} - 1.5 - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2({y} + 1.2 - p.y - 1.62, Math.hypot(X, Z))"); go(prun, x + 3, z + 3); ph.wait_for_timeout(400); w, h = hg("innerWidth"), hg("innerHeight"); f.tap(w / 2, h / 2); check("a tap on the phone closes it again", puntil(f"{opened(x, z - 2)} === {shut}", 3), notes(ph))
    say("/give arrow 9"); pick(pg, prun, "arrow"); go(prun, x + 1, z - 1); aim(prun, pc, x + 1.5, y + .5, z - 2); pc.mouse.click(640, 360, button="right"); ok = puntil("game.life.bag.crate", 3); check("the slit opens like a crate, and an own one is empty", ok and pg("game.life.bag.crate.every(s => !s)")); prun("game.life.op(['quick', 0])"); pc.wait_for_timeout(200); shot(pc, "05-slit-window"); pc.keyboard.press("e"); pc.wait_for_timeout(300)
    say("/heal"); pc.wait_for_timeout(max(0, 8500 - 1000 * (time.time() - began))); go(prun, x + 3, z + 3); aim(prun, pc, x + .5, y + .6, z - 1); go(hrun, x + 1, z + 2); pc.wait_for_timeout(300); hp = hg("game.life.me.hp"); go(prun, x, z); check("the slit shoots whoever stands before it", huntil(f"game.life.me.hp < {hp}", 3), [hp, hg("game.life.me.hp")]); shot(ph, "06-phone-shot"); go(prun, x + 3, z + 3); go(hrun, x + 3, z + 5); say("/heal")

    # ---------- the vault chest ----------
    X, Z = x - 3, z + 2; lay("copper_vault_chest", X, y, Z); lay("gold_vault_chest", X + 1, y, Z); prun("game.select(5)"); look = lambda: (go(prun, X, Z + 2), aim(prun, pc, X + .5, y + .5, Z + .9)); look(); pc.wait_for_timeout(200); shot(pc, "07-locked"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400); check("without a key it stays shut, and says why", not pg("!!game.life.bag.crate") and "copper key" in notes(pc).lower(), notes(pc))
    say("/give diamond_pickaxe"); pick(pg, prun, "diamond_pickaxe"); look(); pc.mouse.down(); pc.wait_for_timeout(1500); pc.mouse.up(); check("nobody can break it", is_(pg, X, y, Z) == "copper_vault_chest" and "break" in notes(pc), notes(pc)); lay("vault_stone", X, y, Z - 1, -2.4); pick(pg, prun, "diamond_pickaxe"); go(prun, X, Z - 3); aim(prun, pc, X + .5, y + .5, Z - .9); pc.wait_for_timeout(200); pc.mouse.down(); pc.wait_for_timeout(1500); pc.mouse.up(); check("nor vault stone", is_(pg, X, y, Z - 1) == "vault_stone" and "vault stone" in notes(pc).lower(), [is_(pg, X, y, Z - 1), notes(pc), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]")]); shot(pc, "07-vault-stone"); say("/give copper_key 2"); pick(pg, prun, "copper_key"); look()
    pc.mouse.click(640, 360, button="right"); check("the key opens it and is used up", puntil("game.life.bag.crate && game.life.bag.crate.some(s => s?.[0] === 'coin')", 3) and count(pg, "copper_key") == 1, [notes(pc), count(pg, "copper_key")]); pc.wait_for_timeout(300); shot(pc, "08-vault-open"); hers = pg("JSON.stringify(game.life.bag.crate)"); pc.keyboard.press("e"); pc.wait_for_timeout(300)
    look(); pc.mouse.click(640, 360, button="right"); check("it stays open for Ann, without another key", puntil("!!game.life.bag.crate", 3) and count(pg, "copper_key") == 1); pc.keyboard.press("e"); pc.wait_for_timeout(300); go(prun, x + 3, z + 3)
    face = f"const p = game.player, X = {X} + .5 - p.x, Z = {Z} + .9 - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2({y} + .5 - p.y - 1.62, Math.hypot(X, Z))"; go(hrun, X, Z + 2); hrun(face); ph.wait_for_timeout(500); shot(ph, "09-phone-locked"); f.tap(w / 2, h / 2); ph.wait_for_timeout(400); check("for the phone it is still locked", not hg("!!game.life.bag.crate") and "copper key" in notes(ph).lower(), notes(ph))
    go(prun, X, Z + 4); aim(prun, pc, X + .5, y + 1, Z + 2.5); prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'copper_key'), true])"); got = huntil("game.life.bag.s.some(s => s?.[0] === 'copper_key')", 6); go(prun, x + 3, z + 3); pick(hg, hrun, "copper_key"); hrun(face); ph.wait_for_timeout(400); f.tap(w / 2, h / 2); check("a tap with the key opens it, with other things in it", got and huntil("!!game.life.bag.crate", 3) and hg("JSON.stringify(game.life.bag.crate)") != hers, notes(ph)); ph.wait_for_timeout(400); shot(ph, "09-phone-open"); hrun("game.back()"); ph.wait_for_timeout(300); go(hrun, x + 3, z + 5)

    # ---------- pedestal, spikes, jar, a floor that breaks ----------
    X, Z = x + 3, z - 1; lay("pedestal", X, y, Z); say("/give diamond_sword"); pick(pg, prun, "diamond_sword"); aim(prun, pc, X + .5, y + .7, Z + .5); pc.mouse.click(640, 360, button="right"); check("the sword stands on the pedestal, for both", puntil("[...game.life.things.values()].some(t => t.item === 'diamond_sword')", 3) and huntil("[...game.life.things.values()].some(t => t.item === 'diamond_sword')", 3) and count(pg, "diamond_sword") == 0); pc.wait_for_timeout(500); shot(pc, "10-pedestal")
    go(prun, X, Z, y + 1); pc.wait_for_timeout(1200); check("walking past does not pick it up", count(pg, "diamond_sword") == 0); hrun(f"game.player.teleport({X} + .5, {y} + .01, {Z} + 2.6); game.life.landed(); const p = game.player; game.controls.yaw = 0; game.controls.pitch = Math.atan2({y} + .7 - p.y - 1.62, 1.6)"); go(prun, x, z + 4); ph.wait_for_timeout(500); shot(ph, "11-phone-pedestal"); f.tap(w / 2, h / 2); check("a tap on the phone takes it", huntil("game.life.bag.s.some(s => s?.[0] === 'diamond_sword')", 3), notes(ph))
    lay("spikes", x, y, z + 3); lay("fire_bowl", x - 1, y, z + 3); say("/heal"); go(prun, x, z + 5); aim(prun, pc, x + .5, y + .3, z + 3.5); pc.wait_for_timeout(300); shot(pc, "12-spikes"); go(prun, x, z + 3); check("spikes prick", puntil("game.life.me.hp <= 17", 2)); go(prun, x, z + 5); say("/heal")
    lay("clay_jar", x + 1, y, z + 2); say("/give iron_pickaxe"); pick(pg, prun, "iron_pickaxe"); aim(prun, pc, x + 1.5, y + .4, z + 2.5); pc.mouse.click(640, 360); check("a tool smashes the jar, one hit", puntil(f"game.world.get({x} + 1, {y}, {z} + 2) === 0", 2)); shot(pc, "13-jar"); pc.wait_for_timeout(700); check("nothing of it is left", count(pg, "clay_jar") == 0)
    lay("crumbling_planks", x - 1, y, z + 5, side=-2.4); go(prun, x - 1, z + 5, y + 1); there = pg(f"game.world.get({x} - 1, {y}, {z} + 5)"); check("rotten planks break under the feet", there != 0 and puntil(f"game.world.get({x} - 1, {y}, {z} + 5) === 0", 3) and puntil(f"game.player.y < {y} + .2", 2), pg("game.player.y")); broke = time.time(); go(prun, x + 2, z)

    # ---------- the telescope ----------
    say("/give telescope"); pick(pg, prun, "telescope"); go(prun, x, z - 5); prun("game.controls.pitch = 0"); pc.wait_for_timeout(400); shot(pc, "14-telescope-in-hand"); prun("game.player.flying = true"); go(prun, x, z - 5, y + 30)      # from high up one sees something
    best = pg("""(() => { const m = game.maker, p = game.player, e = p.y + 1.62; let best = [0, 0, -.1]; for (let k = 0; k < 64; k++) { const yaw = k * Math.PI / 32; let high = -9; for (let d = 16; d < 480; d += 8) { const g = Math.max(m.ground(Math.floor(p.x + Math.sin(yaw) * d), Math.floor(p.z - Math.cos(yaw) * d)), 62) + 1 - e; if (d > 240 && g / d > high + .02 && d > best[1]) best = [yaw, d, g / d - .02]; high = Math.max(high, (g + 13) / d); } } return best; })()""")      # the furthest hill above the trees before it
    prun(f"game.controls.yaw = {best[0]}; game.controls.pitch = Math.max(-.1, Math.min(.35, Math.atan({best[2]})))"); pc.wait_for_timeout(400); shot(pc, "15-without"); far, land = pg("game.renderer.fogEnd"), pg("game.world.columns.size"); t = time.time(); pc.mouse.down(button="right"); ok = puntil("game.fov < .23 && !document.getElementById('scope').hidden", 3); check("the right button looks through it, six times closer", ok, pg("game.fov"))
    ok = puntil("game.stream.seen >= 32", 40); t = time.time() - t; puntil("game.renderer.fogEnd > 480", 4); pc.wait_for_timeout(1500); shot(pc, "16-telescope"); check("land 500 blocks away is loaded where it points", ok, [pg("game.stream.seen"), pg("game.renderer.fogEnd")]); print(f"      it took {t:.1f} s; columns {land} -> {pg('game.world.columns.size')}; {pg('Math.round(game.fps)')} fps; the furthest ground in sight: {best[1]} blocks")
    yaw = pg("game.controls.yaw"); prun("game.controls.turn(100 * .0022 * game.controls.calm, 0)"); check("turning is calmer", pg("game.controls.calm") < .2 and abs(pg("game.controls.yaw") - yaw) < .05)
    prun("game.player.flying = false"); go(prun, x, z - 5); go(hrun, x, z - 9); hrun("game.controls.yaw = Math.PI; game.controls.pitch = 0"); ph.wait_for_timeout(600); bob = "[...game.life.looks.entries()].find(e => game.net.others.has(e[0]))?.[1]"; check("the phone sees it at Ann's eye", huntil(f"{bob}?.held === 'telescope' && {bob}.does === 2", 3), hg(bob)); shot(ph, "17-phone-sees")
    pc.mouse.up(button="right"); check("letting go ends it", puntil("document.getElementById('scope').hidden && game.fov > 1.1", 3) and pg("game.renderer.fogEnd") == far, pg("game.renderer.fogEnd")); prun("game.stream.until = 0"); pc.wait_for_timeout(700); after = pg("game.world.columns.size"); check("the far land is forgotten again", after <= land + 60, [land, after])
    go(prun, x, z - 5); go(hrun, x, z - 7); pc.wait_for_timeout(300); aim(prun, pc, x + .5, y + 1, z - 6.5); prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'telescope'), true])"); check("thrown to the phone", huntil("game.life.bag.s.some(s => s?.[0] === 'telescope')", 6)); go(prun, x + 3, z + 3)
    pick(hg, hrun, "telescope"); hrun("game.player.flying = true"); go(hrun, x, z - 5, y + 30); hrun(f"game.controls.yaw = {best[0]}; game.controls.pitch = Math.max(-.1, Math.min(.35, Math.atan({best[2]})))"); ph.wait_for_timeout(300); f.tap(w / 2, h / 2); ph.wait_for_timeout(200); check("a tap explains it", "finger still" in notes(ph), notes(ph)); f.put(3, w * .5, h * .5); ok = huntil("game.fov < .23 && !document.getElementById('scope').hidden", 4); t = time.time()
    ok = ok and huntil("game.stream.seen >= 24", 40); t = time.time() - t; ph.wait_for_timeout(1500); shot(ph, "18-phone-telescope"); check("a finger that stays looks through it on the phone", ok, [hg("game.fov"), hg("game.stream.seen")]); print(f"      phone: {t:.1f} s"); yaw = hg("game.controls.yaw"); f.move(3, w * .5 + 90, h * .5); turned = abs(hg("game.controls.yaw") - yaw); check("and moving it turns slowly", .02 < turned < .2, turned); f.lift(3); check("lifting it ends it", huntil("document.getElementById('scope').hidden", 2)); hrun("game.player.flying = false"); go(hrun, x, z - 5)
    pc.wait_for_timeout(max(0, 1000 * (32 - time.time() + broke))); check("the rotten planks are whole again", puntil(f"game.world.get({x} - 1, {y}, {z} + 5) === {there}", 6))


if __name__ == "__main__":
    main(play, "v", "survival", ("--test",))
