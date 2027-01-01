"""Horses: getting thrown off, taming, a saddle, riding, jumping a fence, ropes and a foal, in real (headless) browsers: a PC and a phone (real
touches) on the real server. Pictures shots/e-*.png. Run: npm run playtest:horse. Temporary data only.
"""
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph); w, h = 844, 390
    shot = lambda page, name: page.screenshot(path=SHOTS / f"e-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    ID = block_ids(); say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130)); notes = lambda page: page.inner_text("#notes")
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")

    def pick(page, get, run, item, slot=0):
        i = get(f"game.life.bag.s.findIndex(s => s && s[0] === '{item}')"); run(f"if ({i} !== {slot}) game.life.op(['bring', {i}, {slot}]); game.select({slot})"); page.wait_for_timeout(150)
    # a stone floor high in the air would be put back by the server, so: the most level place near the start, made free of everything that stands on it
    x, z = pg("(() => { const s = game.maker.start(0); return [s[0], s[2]]; })()"); bad = json.dumps([i for n, i in ID.items() if n.endswith(("_log", "_leaves")) or n in ("water", "sand", "gravel")])
    x, z = pg(f"""(() => {{ const w = game.world, m = game.maker, bad = new Set({bad}), free = (X, Z) => {{ const g = m.ground(X, Z); for (let a = -7; a <= 7; a++) for (let b = -8; b <= 8; b++) {{ if (!w.ready(X + a, Z + b) || Math.abs(m.ground(X + a, Z + b) - g) > (Math.abs(a) < 4 && Math.abs(b) < 6 ? 0 : 1)) return false; for (let u = 0; u < 5; u++) if (bad.has(w.get(X + a, g + u, Z + b) & 1023)) return false; }} return true; }};
      for (let r = 0; r < 90; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free({x} + a, {z} + b)) return [{x} + a, {z} + b]; return [0, 0]; }})()""")
    check("a level place", x or z); y = pg(f"game.maker.ground({x}, {z})") + 1; a, b = pg("game.player.x"), pg("game.player.z"); n = int(max(abs(x - a), abs(z - b)) // 25) + 1
    for k in range(1, n + 1):                                                    # not further than 30 blocks at once
        for run in (prun, hrun):
            run(f"const X = Math.floor({a} + ({x} - {a}) * {k} / {n}), Z = Math.floor({b} + ({z} - {b}) * {k} / {n}); game.player.teleport(X + .5, game.maker.ground(X, Z) + (Math.abs(X - {x}) > 2 ? 9 : 1), Z + .5); game.life.landed()")
        pc.wait_for_timeout(600)
    go = lambda run, X, Z: run(f"game.player.teleport({X} + .5, {y} + .01, {Z} + .5); game.life.landed()")
    horse = "[...game.life.mobs.values()].find(m => m.kind === 6)"; at = f"(m => m && game.life.where(m, performance.now()))({horse})"

    def aim(run, page, up=1.1, to=at):
        run(f"const p = game.player, q = {to}; if (q) {{ const X = q[0] - p.x, Z = q[2] - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2(q[1] + {up} - game.eyeAt[1], Math.hypot(X, Z)); }}"); page.wait_for_timeout(120)
    beside = lambda run, page: (run(f"const q = {at}, w = game.world; for (const [a, c] of [[0, 2.2], [2.2, 0], [-2.2, 0], [0, -2.2]]) {{ const X = q[0] + a, Z = q[2] + c, g = game.maker.ground(Math.floor(X), Math.floor(Z)) + 1; if (Math.abs(g - q[1]) < 1.6) {{ game.player.teleport(X, g + .01, Z); game.life.landed(); break; }} }}"), page.wait_for_timeout(250), aim(run, page))
    tap = lambda: (aim(hrun, ph), f.tap(w / 2, h / 2)); use = lambda: (aim(prun, pc), pc.mouse.click(640, 360, button="right"))
    pc.mouse.move(640, 360); say("/time day"); say("/animal none"); go(hrun, x + 5, z + 5); go(prun, x, z + 3); prun("game.controls.yaw = 0; game.controls.pitch = 0"); pc.wait_for_timeout(300)

    # ---------- a wild one ----------
    say("/animal horse 4"); check("a horse, for both", puntil(horse, 3) and huntil(horse, 3)); check("wild, without a saddle", pg(f"!{horse}.more.horse.tame && !{horse}.more.horse.saddle")); pc.wait_for_timeout(200); aim(prun, pc, .9); shot(pc, "01-wild")
    say("/give saddle"); pick(pc, pg, prun, "saddle"); beside(prun, pc); use(); pc.wait_for_timeout(400); check("no saddle on a wild one", count(pg, "saddle") == 1, notes(pc)); prun("game.select(8)")
    beside(hrun, ph); hrun("game.select(8)"); tap(); check("a tap, and Bob sits on it", huntil("game.life.mounted", 3), notes(ph)); go(prun, x, z + 6); aim(prun, pc, 1.4); ph.wait_for_timeout(350); aim(prun, pc, 1.4); shot(pc, "02-it-bucks"); shot(ph, "03-on-its-back")
    def home():
        """A wild horse runs where it wants, sometimes 60 blocks: Bob comes back in steps, because the server refuses more than about 40 at once."""
        for _ in range(14):
            far = hg(f"(() => {{ const p = game.player, a = {x} + 5.5 - p.x, b = {z} + 5.5 - p.z, d = Math.hypot(a, b), k = Math.min(1, 9 / d), X = p.x + a * k, Z = p.z + b * k; p.teleport(X, game.maker.ground(Math.floor(X), Math.floor(Z)) + (k < 1 ? 3 : 1.01), Z); game.life.landed(); return d; }})()"); ph.wait_for_timeout(600)
            if far <= 9: return True
        return False
    tries, tame = 1, f"{horse}.more.horse.tame"
    for _ in range(24):
        if huntil(f"!game.life.mounted || {tame}", 6) and hg(tame): break
        ph.wait_for_timeout(2200)                                               # after throwing somebody off it runs away for two seconds
        if not hg(f"(q => q && Math.abs(q[1] - game.maker.ground(Math.floor(q[0]), Math.floor(q[2])) - 1) < 1.6)({at})"): say("/animal none"); home(); say("/animal horse 4"); huntil(horse, 3)      # down in a cave, where beside() can't follow: another one
        beside(hrun, ph); tap(); huntil("game.life.mounted", 2); tries += 1
    check("after some falls it lets him stay", hg(tame) and tries > 0, f"{tries} tries"); check("no harm", hg("game.life.me.hp") == 20)
    down = ph.locator("button[title^=Sneak]").first.bounding_box(); jump = ph.locator("button[title^=Jump]").first.bounding_box(); mid = lambda q: (q["x"] + q["width"] / 2, q["y"] + q["height"] / 2)
    if hg("game.life.mounted"): f.put(2, *mid(down)); check("▼ gets him off", huntil("!game.life.mounted", 3)); f.lift(2)
    # ---------- a saddle, and off ----------
    check("Bob is back from where it took him", home())
    say("/animal none"); puntil(f"!({horse})", 3); go(prun, x, z + 6); prun("game.controls.yaw = 0; game.controls.pitch = 0"); pc.wait_for_timeout(250); say("/animal horse 3"); puntil(horse, 3); say("/animal none"); puntil(f"!({horse})", 3)
    say("/horse 6 8"); check("a tame one", puntil(f"{horse}?.more.horse.tame", 3) and huntil(f"{horse}?.more.horse.saddle", 3)); beside(prun, pc); prun("game.select(8)"); pc.keyboard.down("Shift"); pc.wait_for_timeout(150); use(); ok = puntil(f"!{horse}.more.horse.saddle", 3); pc.keyboard.up("Shift"); check("sneaking takes the saddle off", ok and count(pg, "saddle") == 2, notes(pc))
    pc.wait_for_timeout(350); pick(pc, pg, prun, "saddle"); use(); check("and a click puts it on", puntil(f"{horse}.more.horse.saddle", 3) and puntil("game.life.bag.s.reduce((n, s) => n + (s?.[0] === 'saddle' ? 1 : 0), 0) === 1", 2), notes(pc)); prun("game.select(8)"); pc.wait_for_timeout(300); aim(prun, pc, .9); shot(pc, "04-saddle")
    # ---------- riding, by touch ----------
    beside(hrun, ph); hrun("game.select(8)"); tap(); check("Bob rides", huntil("game.life.mounted && game.player.mount", 3), notes(ph)); first = notes(ph); check("he is told how fast it is", "10.0 blocks a second" in first, first)
    s = ph.locator("#stick").first.bounding_box(); sx, sy = mid(s); yaw, _ = max(((q, hg(f"(() => {{ let n = 0, g = game.maker.ground(Math.floor(game.player.x), Math.floor(game.player.z)); for (let k = 1; k < 60; k++) {{ const X = Math.floor(game.player.x + Math.sin({q}) * k), Z = Math.floor(game.player.z - Math.cos({q}) * k), G = game.maker.ground(X, Z); if (Math.abs(G - g) > 1 || G < 63 || !game.world.ready(X, Z) || [1, 2, 3].some(u => [-1, 0, 1].some(a => [-1, 0, 1].some(c => {bad}.includes(game.world.get(X + a, G + u, Z + c) & 1023))))) break; g = G; n++; }} return n; }})()")) for q in [i * .3927 for i in range(16)]), key=lambda q: q[1])
    hrun(f"game.controls.yaw = {yaw}; game.controls.pitch = -.12; window.path = []; window.seen = setInterval(() => window.path.push([performance.now(), game.player.x, game.player.z, Math.hypot(game.player.vx, game.player.vz)]), 50)"); go(prun, x, z + 6); f.put(1, sx, sy); f.move(1, sx, s["y"] + 5); ph.wait_for_timeout(900); shot(ph, "05-gallop"); aim(prun, pc, 1.3); shot(pc, "06-bob-rides"); ph.wait_for_timeout(1500); f.lift(1); hrun("clearInterval(window.seen)")
    top, far = hg("Math.max(...window.path.map(p => p[3]))"), hg("Math.hypot(window.path.at(-1)[1] - window.path[0][1], window.path.at(-1)[2] - window.path[0][2])"); check("the stick makes it run, faster than anybody on foot", top > 9 and far > 7, [top, far, _]); check("nobody put him back", "too far" not in notes(ph) and hg("game.life.mounted")); ph.wait_for_timeout(500)
    same = f"(q => q)({at})"; p, q = hg("[game.player.x, game.player.z]"), pg(same); check("Ann sees the horse where he is", q and abs(p[0] - q[0]) < .4 and abs(p[1] - q[2]) < .4, [p, q])
    hrun("window.high = 0; window.floor = game.player.y; window.seen = setInterval(() => window.high = Math.max(window.high, game.player.y - window.floor), 16)"); f.put(2, *mid(jump)); ph.wait_for_timeout(500); shot(ph, "07-ready-to-jump"); ph.wait_for_timeout(500); f.lift(2); ph.wait_for_timeout(330); shot(ph, "08-jump"); ph.wait_for_timeout(1000); hrun("clearInterval(window.seen)"); check("held and let go, it jumps high", 2.7 < hg("window.high") < 3.6, hg("window.high")); check("and lands softly", hg("game.life.me.hp") == 20)
    f.put(2, *mid(down)); off = huntil("!game.life.mounted", 3); f.lift(2); ph.wait_for_timeout(300); d = hg(f"(q => Math.hypot(q[0] - game.player.x, q[2] - game.player.z))({at})"); check("▼ gets him off, beside it", off and .7 < d < 1.5, d); ph.close()
    ph = watch(browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()); hg, hrun, huntil = tools(ph); f = Fingers(ph); w, h = 390, 844          # the same Bob on a phone held upright
    ph.goto(URL); ph.wait_for_selector("#login"); ph.fill("input[name=username]", "Bob"); ph.fill("input[name=password]", "building"); ph.click("button:text-is('Log in')"); ph.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000); ph.tap("button:text-is('Play')"); huntil(SETTLED, 15); huntil(horse, 3)
    beside(hrun, ph); hrun("game.select(8)"); tap(); ok = huntil("game.life.mounted", 3); ph.wait_for_timeout(500); shot(ph, "09-upright"); check("also with the phone upright", ok, notes(ph)); down = ph.locator("button[title^=Sneak]").first.bounding_box(); f.put(2, *mid(down)); huntil("!game.life.mounted", 3); f.lift(2)
    # ---------- on a PC ----------
    go(prun, x, z + 6); far = pg(f"(q => Math.hypot(q[0] - game.player.x, q[2] - game.player.z))({at})")
    if far > 24: go(prun, *pg(f"(q => [Math.floor((q[0] + game.player.x) / 2), Math.floor((q[2] + game.player.z) / 2)])({at})")); pc.wait_for_timeout(700)
    beside(prun, pc); use(); check("Ann rides too", puntil("game.life.mounted && game.player.mount", 3), notes(pc)); prun(f"game.controls.yaw = {yaw} + Math.PI; game.controls.pitch = -.25"); pc.wait_for_timeout(300); shot(pc, "10-from-the-saddle"); low = pg(f"{horse}.neck"); say("/give bow"); pick(pc, pg, prun, "bow", 2); ok = puntil(f"{horse}.neck.clear === .7", 2); shot(pc, "10b-aiming"); prun("game.select(8)"); check("its neck is low, and with a bow in the hand one sees through it", low["low"] > .9 and low["clear"] == 0 and ok and puntil(f"{horse}.neck.clear === 0", 2), low); pc.keyboard.down("w"); pc.wait_for_timeout(1300); pc.keyboard.up("w"); check("W makes it run", pg("Math.hypot(game.player.vx, game.player.vz)") > 4); pc.wait_for_timeout(600); pc.keyboard.down("Shift"); check("Shift gets her off", puntil("!game.life.mounted", 3)); pc.keyboard.up("Shift")
    # ---------- a rope, a fence ----------
    pc.wait_for_timeout(300); say("/give rope 2"); say("/give oak_fence 4"); pick(pc, pg, prun, "rope"); beside(prun, pc); use(); you = "game.net.world.you"; check("a rope around its neck", puntil(f"{horse}.more.rope === {you}", 3) and puntil("game.life.bag.s.find(s => s?.[0] === 'rope')[1] === 1", 2), notes(pc))
    px, pz = pg("[Math.floor(game.player.x), Math.floor(game.player.z)]"); spot = pg(f"""(() => {{ for (let r = 3; r < 9; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {{ if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = {px} + a, Z = {pz} + b, g = game.maker.ground(X, Z), q = {at}; if (Math.hypot(q[0] - X, q[2] - Z) > 4 && [0, 1, 2].every(c => game.maker.ground(X, Z + c) === g) && game.world.get(X, g, Z) && !({bad}.includes(game.world.get(X, g + 1, Z) & 1023))) return [X, g + 1, Z]; }} return null; }})()"""); X, Y, Z = spot
    go2 = lambda run, X, Y, Z: run(f"game.player.teleport({X} + .5, {Y} + .01, {Z} + .5); game.life.landed()"); go2(prun, X, Y, Z + 2); pc.wait_for_timeout(2200); check("it comes along", pg(f"(q => Math.hypot(q[0] - game.player.x, q[2] - game.player.z))({at})") < 5.5); prun(f"game.controls.yaw += .5"); aim(prun, pc, .8); shot(pc, "11-on-a-rope")
    pick(pc, pg, prun, "oak_fence", 1); block = f"[{X} + .5, {Y}, {Z} + .5]"
    for _ in range(4):                                                          # flowers and grass in the way
        aim(prun, pc, .3, block)
        if pg(f"(game.world.get({X}, {Y}, {Z}) & 1023) === 0"): break
        pc.mouse.click(640, 360); pc.wait_for_timeout(150)
    aim(prun, pc, -.02, block); pc.mouse.click(640, 360, button="right"); check("a fence post", puntil(f"(game.world.get({X}, {Y}, {Z}) & 1023) === {ID['oak_fence']}", 2), notes(pc)); pc.wait_for_timeout(300); aim(prun, pc, .6, block); pc.mouse.click(640, 360, button="right"); check("tied to it", puntil(f"Array.isArray({horse}.more.rope)", 3) and huntil(f"Array.isArray({horse}.more.rope)", 3), notes(pc)); go2(prun, X - 1, Y, Z + 4); aim(prun, pc, .8, block); pc.wait_for_timeout(300); shot(pc, "12-tied")
    far = hg(f"Math.hypot({X} - game.player.x, {Z} - game.player.z)")
    if far > 24: hrun(f"const X = Math.floor((game.player.x + {X}) / 2), Z = Math.floor((game.player.z + {Z}) / 2); game.player.teleport(X, game.maker.ground(X, Z) + 4, Z); game.life.landed()"); ph.wait_for_timeout(700)
    beside(hrun, ph); hrun("game.select(8)"); tap(); check("a tap takes the rope off, into the bag", huntil(f"!{horse}.more.rope", 3) and huntil("game.life.bag.s.some(s => s?.[0] === 'rope')", 2), notes(ph)); check("and he doesn't sit on it by that", not hg("game.life.mounted"))
    # ---------- a foal ----------
    say("/animal none"); puntil(f"!({horse})", 3); go(prun, x, z + 6); prun("game.controls.yaw = -.2; game.controls.pitch = -.1"); pc.wait_for_timeout(500); say("/horse"); prun("game.controls.yaw = .5"); pc.wait_for_timeout(200); say("/horse"); puntil("game.life.mobs.size >= 2", 3); say("/give carrot 4"); pick(pc, pg, prun, "carrot", 2); ids = pg("[...game.life.mobs].filter(m => m[1].kind === 6).map(m => m[0])")
    for i in ids: prun(f"game.life.greet; const m = game.life.mobs.get({i}), q = game.life.where(m, performance.now()), p = game.player, X = q[0] - p.x, Z = q[2] - p.z; game.controls.yaw = Math.atan2(X, -Z); game.controls.pitch = Math.atan2(q[1] + 1 - game.eyeAt[1], Math.hypot(X, Z))"); pc.wait_for_timeout(120); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250)
    foal = "[...game.life.mobs.values()].find(m => m.kind === 6 && m.young)"; ok = puntil(foal, 14); check("two carrots, and a foal", ok, notes(pc)); go(prun, x, z + 7); aim(prun, pc, .6, f"game.life.where({foal} ?? {horse}, performance.now())"); shot(pc, "13-foal"); say("/give saddle"); say("/give rope 3"); pc.keyboard.press("e"); pc.wait_for_timeout(400); shot(pc, "14-bag")


if __name__ == "__main__":
    main(play, "e", "survival", ("--test",))
