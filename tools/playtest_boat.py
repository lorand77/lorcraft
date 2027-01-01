"""Boats, plants of the sea, a beehive, and a vault ruin that nobody takes apart, in real (headless) browsers: a PC and a phone (real touches) on the
real server. Pictures shots/a-*.png. Run: npm run playtest:boat. Temporary data only.
"""
import time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"a-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    ID = block_ids(); notes = lambda page: page.inner_text("#notes"); w, h = 844, 390
    say = lambda text, run=prun: (run(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    cell = lambda get, X, Y, Z: get(f"game.world.get({X}, {Y}, {Z})")

    def pick(get, run, item, slot=0):
        i = get(f"game.life.bag.s.findIndex(s => s && s[0] === '{item}')"); run(f"if ({i} !== {slot}) game.life.op(['bring', {i}, {slot}]); game.select({slot})"); pc.wait_for_timeout(150)

    def aim(run, page, X, Y, Z):
        run(f"const p = game.player, X = {X} - p.x, Z = {Z} - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2({Y} - p.y - 1.62, Math.hypot(X, Z))"); page.wait_for_timeout(200)

    def jump(X, Y, Z):
        """Both of them, however far: the one who runs the server may."""
        for run, until, d in ((prun, puntil, 0), (hrun, huntil, 1.5)):
            for _ in range(12):                                                 # one has to wait a little between two of them
                say(f"/tp {X + d} {Y} {Z}", run)
                if until(f"Math.hypot(game.player.x - {X + d}, game.player.z - {Z}) < 4", 1): break
        puntil(f"Math.hypot(game.player.x - {X}, game.player.z - {Z}) < 3", 4); huntil(f"Math.hypot(game.player.x - {X}, game.player.z - {Z}) < 4", 4); puntil(SETTLED, 20); huntil(SETTLED, 20)
    prun("game.net.say({t: 'rule', what: 'tp', to: 'anywhere'})"); say("/time day"); say("/animal none"); pc.wait_for_timeout(300)

    # ---------- open water ----------
    hurt = lambda: (say("/heal"), pc.wait_for_timeout(200))
    x, z = pg("""(() => { const m = game.maker, s = m.start(0), deep = (X, Z) => m.ground(X, Z) < 57; for (let r = 0; r < 120; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const X = Math.floor(s[0]) + a * 8, Z = Math.floor(s[2]) + b * 8; let ok = true; for (let i = -24; i <= 24 && ok; i += 6) for (let j = -24; j <= 24 && ok; j += 6) ok = deep(X + i, Z + j); if (ok) return [X, Z]; } return [0, 0]; })()""")
    check("open water", x or z, [x, z]); jump(x, 63, z); level = 62; say("/animal none")
    hurt(); say("/give boat"); pick(pg, prun, "boat"); prun(f"game.player.teleport({x} + .5, 62.5, {z} + .5); game.life.landed()"); aim(prun, pc, x + .5, 62.9, z - 2.2); pc.mouse.click(640, 360, button="right"); one = "[...game.life.ships.values()][0]"
    check("a boat lies on the water, for both", puntil("game.life.ships.size === 1", 3) and huntil("game.life.ships.size === 1", 3) and count(pg, "boat") == 0, notes(pc)); pc.wait_for_timeout(300)
    b = pg(f"{one}.at"); prun(f"game.player.teleport({b[0]}, 62.5, {b[2]} + 2); game.life.landed()"); aim(prun, pc, *pg(f"{one}.at.slice(0, 3).map((v, i) => v + (i === 1 ? .3 : 0))")); pc.mouse.click(640, 360, button="right"); check("a click, and Ann sits in it", puntil("game.life.sailing && game.player.mount", 3), notes(pc))
    floats = puntil("game.player.afloat && !game.player.eyesInWater && Math.abs(game.player.vy) < .05", 3); prun("game.controls.pitch = -.45"); pc.wait_for_timeout(400); shot(pc, "01-in-the-boat"); check("it floats, with a dry head", floats, pg("[game.player.y, game.eyeAt[1]]"))
    b = pg(f"{one}.at"); hrun(f"game.player.teleport({b[0]} + 1.6, 62.4, {b[2]} + .6); game.life.landed()"); aim(hrun, ph, b[0], b[1] + .4, b[2]); f.tap(w / 2, h / 2)
    hp = [pg("game.life.me.hp"), 0]; check("a tap, and Bob sits behind her", huntil("game.life.sailing && !game.player.mount", 3) and puntil(f"{one}.riders.length === 2", 2), [notes(ph), hg(f"{one}.riders")]); ph.wait_for_timeout(400); shot(ph, "02-phone-behind"); ph.wait_for_timeout(400); hp[1] = hg("game.life.me.hp")
    prun("game.controls.pitch = -.1; window.way = [game.player.x, game.player.z]; window.shake = 0; let last = null; window.seen = setInterval(() => { const p = window.game.player; if (last) window.shake = Math.max(window.shake, Math.hypot(p.x - last[0], p.z - last[1])); last = [p.x, p.z]; }, 16)")
    hrun("window.apart = 0; window.seen = setInterval(() => { const q = [...window.game.life.ships.values()][0], p = window.game.player; window.apart = Math.max(window.apart, Math.hypot(q.at[0] - p.x, q.at[2] - p.z)); }, 16)")
    pc.keyboard.down("w"); fast = puntil("Math.hypot(game.player.vx, game.player.vz) > 7", 5); shot(pc, "03-rowing"); shot(ph, "04-phone-rowing"); yaw = pg("game.life.bow"); pc.keyboard.down("d"); pc.wait_for_timeout(700); pc.keyboard.up("d"); pc.keyboard.up("w"); turned = pg("game.life.bow") - yaw
    check("W rows, up to 8 blocks a second", fast, pg("Math.hypot(game.player.vx, game.player.vz)")); check("D turns it to the right, and her view with it", .6 < turned < 2, turned); went = pg("Math.hypot(game.player.x - window.way[0], game.player.z - window.way[1])")
    check("it glides out", puntil("Math.hypot(game.player.vx, game.player.vz) < 1", 5)); pc.wait_for_timeout(500); prun("clearInterval(window.seen)"); hrun("clearInterval(window.seen)"); check("smooth: no jumps, and the phone keeps its seat", went > 8 and pg("window.shake") < 1.2 and hg("window.apart") < 1.2, [went, pg("window.shake"), hg("window.apart")])
    check("both see it in the same place, pointing the same way", hg(f"(() => {{ const a = {one}.at; return [a[0], a[2], a[3]]; }})()") is not None and all(abs(p - q) < .4 for p, q in zip(pg(f"{one}.at"), hg(f"{one}.at"))), [pg(f"{one}.at"), hg(f"{one}.at")])
    check("no harm on the way", pg("game.life.me.hp") >= hp[0] and hg("game.life.me.hp") >= hp[1], hp)
    pc.keyboard.down("Shift"); out = puntil("!game.life.sailing && !game.player.mount", 3); pc.keyboard.up("Shift"); check("Shift gets her out", out); pc.wait_for_timeout(300)
    # ---------- the phone steers ----------
    check("now Bob steers", huntil("game.player.mount && game.player.mount.boat", 3)); hrun("game.controls.pitch = -.15"); s = ph.locator("#stick").first.bounding_box(); cx, cy = s["x"] + s["width"] / 2, s["y"] + s["height"] / 2; f.put(1, cx, cy); f.move(1, cx, s["y"] + 6); ok = huntil("Math.hypot(game.player.vx, game.player.vz) > 6", 5); shot(ph, "05-phone-steers"); yaw = hg("game.life.bow")
    f.move(1, s["x"] + 12, s["y"] + 14); ph.wait_for_timeout(700); left = hg("game.life.bow") - yaw; f.lift(1); check("the stick rows and turns", ok and left < -.3, [ok, left]); huntil("Math.hypot(game.player.vx, game.player.vz) < .6", 6)
    b = hg(f"{one}.at"); d = pg(f"Math.hypot(game.player.x - {b[0]}, game.player.z - {b[2]})"); n = int(d // 20) + 1; a = pg("[game.player.x, game.player.z]")
    for k in range(1, n + 1): prun(f"game.player.teleport({a[0]} + ({b[0]} + 3 - {a[0]}) * {k} / {n}, 63.2, {a[1]} + ({b[2]} + 2 - {a[1]}) * {k} / {n}); game.life.landed()"); pc.wait_for_timeout(200)
    aim(prun, pc, b[0], b[1] + .5, b[2]); shot(pc, "06-bob-in-the-boat")
    down = ph.locator("button[title^=Sneak]").first.bounding_box(); f.put(2, down["x"] + down["width"] / 2, down["y"] + down["height"] / 2); out = huntil("!game.life.sailing", 3); f.lift(2); check("▼ gets him out", out)
    hrun(f"game.player.teleport({b[0]} - 2, 62.4, {b[2]}); game.life.landed()"); pc.wait_for_timeout(200); shot(pc, "07-empty"); prun("game.select(8)")
    for _ in range(6):
        if pg("game.life.ships.size") == 0: break
        q = pg(f"{one}.at"); prun(f"game.player.teleport({q[0]} + 1.6, 62.3, {q[2]} + 1)"); aim(prun, pc, q[0], q[1] + .35, q[2]); pc.mouse.click(640, 360); pc.wait_for_timeout(420)
    check("a few blows, and it is a thing again", puntil("game.life.ships.size === 0", 2) and huntil("game.life.ships.size === 0", 2)); q = b; prun(f"game.player.teleport({q[0]}, 62.5, {q[2]}); game.life.landed()"); check("which goes into the bag", puntil("game.life.bag.s.some(s => s?.[0] === 'boat')", 5))

    # ---------- on land: a beehive, and a ruin ----------
    x, z = pg("""(() => { const m = game.maker, s = m.sites.spawn(); for (let r = 0; r < 60; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = Math.floor(s.x) + 130 + a * 6, Z = Math.floor(s.z) + b * 6, g = m.ground(X, Z); if (g < 63 || m.sites.biome(X, Z) !== 3) continue;
      let ok = true; for (let i = -12; i <= 12 && ok; i += 4) for (let j = -26; j <= 8 && ok; j += 4) ok = Math.abs(m.ground(X + i, Z + j) - g) < 2; if (ok) return [X, Z]; } return [0, 0]; })()"""); y = pg(f"game.maker.ground({x}, {z})") + 1
    jump(x + .5, y + 1, z + .5); say("/animal none"); say("/design example-vault 3"); check("a ruin to try", puntil("game.life.sealed.length === 1", 4) and huntil("game.life.sealed.length === 1", 2)); pc.wait_for_timeout(600); box = pg("game.life.sealed[0]")
    at = pg(f"""(() => {{ const b = {box}, w = game.world, out = {{}}; for (let Y = b[1] + 3; Y <= b[4]; Y++) for (let X = b[0]; X <= b[3]; X++) {{ const c = w.get(X, Y, b[5]); if (c && !w.get(X, Y, b[5] + 1) && Y >= {y} && Y < {y} + 3) return [X, Y, b[5], c]; }} return null; }})()"""); check("its outer wall", bool(at), box)
    ay = at[1]; say("/give diamond_pickaxe"); pick(pg, prun, "diamond_pickaxe"); prun(f"game.player.teleport({at[0]} + .5, {y} + .01, {at[2]} + 2.4); game.life.landed()"); aim(prun, pc, at[0] + .5, ay + .5, at[2] + 1); pc.wait_for_timeout(300); pc.mouse.down(); pc.wait_for_timeout(1600); pc.mouse.up()
    check("nobody digs into it", cell(pg, *at[:3]) == at[3] and "sealed" in notes(pc), [cell(pg, *at[:3]), at, notes(pc), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z]")]); shot(pc, "08-sealed")
    say("/give stone 5"); pick(pg, prun, "stone"); n = count(pg, "stone"); aim(prun, pc, at[0] + .5, ay + .5, at[2] + 1); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("outside one builds as always", count(pg, "stone") == n - 1, [notes(pc), pg("game.hit && [game.hit.x, game.hit.y, game.hit.z, game.hit.nx, game.hit.ny, game.hit.nz]"), at, pg("game.life.bag.s.slice(0, 4)")])
    hrun(f"game.player.teleport({at[0]} + 2.5, {y} + .01, {at[2]} + 2.6); game.life.landed()"); aim(hrun, ph, at[0] + 1.5, ay + .5, at[2] + 1); 
    for _ in range(3):                                                          # grass in the way
        c = hg("game.hit && [game.hit.x, game.hit.y, game.hit.z, game.hit.cell]")
        if c and c[2] <= at[2]: break
        f.put(3, w / 2, h / 2); ph.wait_for_timeout(500); f.lift(3); ph.wait_for_timeout(300)
    f.put(3, w / 2, h / 2); ph.wait_for_timeout(1800); f.lift(3); check("nor does a finger", c and cell(hg, *c[:3]) == c[3] and "sealed" in notes(ph), [c, notes(ph)]); shot(ph, "09-phone-sealed")
    free = [i for n, i in ID.items() if n.endswith("grass") and n != "grass" or n in ("air",) or "flower" in n or "mushroom" in n or n in ("bush", "berry_bush", "fern")] + [0]
    hx, hz = pg(f"""(() => {{ const w = game.world, m = game.maker, ok = new Set({free}), b = {box}, good = (X, Z) => {{ const g = m.ground(X, Z); for (let i = -3; i <= 3; i++) for (let j = -4; j <= 2; j++) {{ const A = X + i, B = Z + j; if (A >= b[0] - 1 && A <= b[3] + 1 && B >= b[2] - 1 && B <= b[5] + 1) return false; if (m.ground(A, B) !== g || !w.ready(A, B) || (w.get(A, g, B) & 1023) !== {ID['grass']}) return false; for (let u = 1; u < 4; u++) if (!ok.has(w.get(A, g + u, B) & 1023)) return false; }} return true; }};
      for (let r = 0; r < 40; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.max(Math.abs(a), Math.abs(c)) === r && good({x} + a, {z} + c)) return [{x} + a, {z} + c]; return [0, 0]; }})()"""); check("level grass", hx or hz); y = pg(f"game.maker.ground({hx}, {hz})") + 1
    for run in (prun, hrun):
        a = (pg if run is prun else hg)("[game.player.x, game.player.z]")
        for k in range(1, 4): run(f"game.player.teleport({a[0]} + ({hx} + .5 - {a[0]}) * {k} / 3, {y} + {0 if k == 3 else 9}, {a[1]} + ({hz} + .5 - {a[1]}) * {k} / 3); game.life.landed()"); pc.wait_for_timeout(500)
    say("/give beehive"); say("/give pink_flower"); say("/give pumpkin_lamp"); say("/give pumpkin")

    def put(item, X, Z):
        pick(pg, prun, item); Y = pg(f"(() => {{ let Y = {y} + 6; while (!game.world.get({X}, Y - 1, {Z}) || /weed|plant/.test('')) Y--; return Y; }})()"); prun(f"game.player.teleport({X} + .5, {y} + .01, {Z} + 2.5); game.life.landed()"); aim(prun, pc, X + .5, Y - .05, Z + .5); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(200); return Y
    put("beehive", hx, hz - 2); put("pink_flower", hx + 2, hz - 2); put("pumpkin_lamp", hx - 1, hz - 3); put("pumpkin", hx - 2, hz - 2); prun(f"game.player.teleport({hx} + .5, {y} + .01, {hz} + 2.2); game.life.landed()"); find = lambda get, n: get(f"(() => {{ for (let X = {hx} - 4; X < {hx} + 5; X++) for (let Y = {y} - 4; Y < {y} + 6; Y++) for (let Z = {hz} - 5; Z < {hz} + 3; Z++) if ((game.world.get(X, Y, Z) & 1023) === {ID[n]}) return [X, Y, Z]; return null; }})()")
    hive = find(pg, "beehive"); check("a beehive, a pumpkin and a pumpkin lamp", hive and find(pg, "pumpkin") and find(pg, "pumpkin_lamp"), [hive, find(pg, "pumpkin"), find(pg, "pumpkin_lamp"), notes(pc)]); say("/grow"); full = f"(game.world.get({', '.join(map(str, hive))}) >> 12 & 1) === 1"; check("flowers near it: it fills with honey", huntil(full, 5), cell(pg, *hive)); aim(prun, pc, hive[0] + .5, hive[1] + .5, hive[2] + .5); shot(pc, "10-hive")
    hrun(f"game.player.teleport({hive[0]} + .5, {hive[1]} + .01, {hive[2]} + 2.6); game.life.landed(); game.select(7)"); aim(hrun, ph, hive[0] + .5, hive[1] + .4, hive[2] + .8); f.tap(w / 2, h / 2); check("a tap takes two honey, and the bees sting", huntil("game.life.bag.s.some(s => s?.[0] === 'honey' && s[1] === 2)", 3) and huntil("game.life.me.hp === 17", 2), [hg("game.life.me.hp"), notes(ph)]); ph.wait_for_timeout(250); shot(ph, "11-phone-honey")


if __name__ == "__main__":
    main(play, "a", "survival", ("--test",))
