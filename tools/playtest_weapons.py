"""Spear, crossbow, shears and sulphur in real (headless) browsers: a PC and a phone (real touches) on the real server.
Pictures shots/x-*.png. Run: npm run playtest:weapons. Temporary data only.
"""
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"x-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    ID = block_ids()
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    notes = lambda page: page.inner_text("#notes")

    def pick(get, run, item, slot=0):
        i = find(get, item); run(f"if ({i} !== {slot}) game.life.op(['bring', {i}, {slot}]); game.select({slot})"); pc.wait_for_timeout(150)
    # a strip without trees, nearly level
    x, y, z = pg("(() => { const s = game.maker.start(0); return [s[0], s[1], s[2]]; })()"); trees = json.dumps([i for n, i in ID.items() if n.endswith(("_log", "_leaves"))])
    x, z = pg(f"""(() => {{ const w = game.world, m = game.maker, trees = new Set({trees}), free = (X, Z) => {{ const g = m.ground(X, Z); for (let a = -2; a <= 2; a++) for (let b = -9; b <= 6; b++) {{ const h = m.ground(X + a, Z + b); if (Math.abs(h - g) > 1) return false; for (let u = 1; u < 5; u++) if (trees.has(w.get(X + a, h + u, Z + b) & 1023)) return false; }} return true; }};
      for (let r = 0; r < 30; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free({x} + a, {z} + b)) return [{x} + a, {z} + b]; return [{x}, {z}]; }})()""")
    to = lambda run, a, b, yaw, pitch=0: run(f"const y = game.maker.ground({a}, {b}) + 1; game.player.teleport({a} + .5, y, {b} + .5); game.controls.yaw = {yaw}; game.controls.pitch = {pitch}; game.life.landed()")
    aim = "const p = game.player, o = [...game.net.others.values()][0], q = o.to; game.controls.yaw = Math.atan2(q[0] - p.x, -(q[2] - p.z)); game.controls.pitch = Math.atan2(q[1] + 1.1 - p.y - 1.62, Math.hypot(q[0] - p.x, q[2] - p.z))"
    look = lambda run, page: (run(aim), page.wait_for_timeout(150))
    beast = lambda kind: f"[...game.life.mobs.values()].filter(m => m.kind === {kind}).sort((a, b) => Math.hypot(a.x - game.player.x, a.z - game.player.z) - Math.hypot(b.x - game.player.x, b.z - game.player.z))[0]"
    at_beast = lambda run, page, kind: (run(f"const m = {beast(kind)}, p = game.player; if (m) {{ game.controls.yaw = Math.atan2(m.x - p.x, -(m.z - p.z)); game.controls.pitch = Math.atan2(m.to[1] + .6 - p.y - 1.62, Math.hypot(m.x - p.x, m.z - p.z)); }}"), page.wait_for_timeout(60))
    near_beast = lambda run, kind, d: run(f"const m = {beast(kind)}; if (m) {{ game.player.teleport(m.to[0], m.to[1] + .05, m.to[2] + {d}); game.life.landed(); }}")
    pc.mouse.move(640, 360); say("/time day"); began = time.time()
    a, b = pg("game.player.x"), pg("game.player.z"); n = int(max(abs(x - a), abs(z - b)) // 25) + 1
    for k in range(1, n + 1):                                                    # not further than 30 blocks at once
        for run in (prun, hrun):
            run(f"const X = Math.floor({a} + ({x} - {a}) * {k} / {n}), Z = Math.floor({b} + ({z} - {b}) * {k} / {n}); game.player.teleport(X + .5, game.maker.ground(X, Z) + (Math.abs(X - {x}) > 2 ? 9 : 1), Z + .5); game.life.landed()")
        pc.wait_for_timeout(600)
    say("/animal none"); to(hrun, x + 2, z + 6, 3.14); to(prun, x, z, 0); pc.wait_for_timeout(300)

    # ---------- the spear on the PC ----------
    say("/give iron_spear"); pick(pg, prun, "iron_spear"); to(prun, x, z, .9); pc.wait_for_timeout(500); shot(pc, "01-spear")
    to(prun, x, z - 1, 0); say("/animal cow 5"); puntil(beast(0), 3); pc.wait_for_timeout(300); near_beast(prun, 0, 5.3); pc.wait_for_timeout(150); at_beast(prun, pc, 0); at_beast(prun, pc, 0); d = pg("game.life.aim.mob"); prun("game.select(8)"); pc.wait_for_timeout(120); at_beast(prun, pc, 0); bare = pg("game.life.aim.mob"); prun("game.select(0)"); pc.wait_for_timeout(100)
    check("a spear reaches further than a hand", d > 0 and bare == 0, [d, bare, pg(f"[game.player.x, game.player.y, game.player.z, {beast(0)}?.to, game.hit]")]); at_beast(prun, pc, 0); pc.mouse.click(640, 360); pc.wait_for_timeout(110); shot(pc, "02-stab"); check("and stabs a cow from there", puntil(f"performance.now() - {beast(0)}.hurt < 1500", 2) and puntil("game.life.bag.s[0]?.[2] === 1", 2), pg("game.life.bag.s[0]")); say("/animal none")
    to(prun, x, z, 0, -.25); pc.wait_for_timeout(300); pc.mouse.down(button="right"); pc.wait_for_timeout(120); pc.mouse.up(button="right"); pc.wait_for_timeout(200); check("a short press does not throw it", count(pg, "iron_spear") == 1)
    pc.mouse.down(button="right"); ok = puntil("game.life.drawn >= 1", 4) and pc.is_visible("#ring"); pc.wait_for_timeout(150); shot(pc, "03-raised"); check("holding the right button raises it", ok)
    pc.evaluate("() => { window.flew = null; const t = setInterval(() => { const a = [...window.game.life.arrows.values()][0]; if (a) { window.flew = a.item; clearInterval(t); } }, 10); }"); pc.mouse.up(button="right"); pc.wait_for_timeout(90); shot(pc, "04-flies"); check("letting go throws it, and the hand is empty", puntil("window.flew === 'iron_spear'", 2) and count(pg, "iron_spear") == 0, pg("window.flew"))
    ok = puntil("[...game.life.arrows.values()].some(a => a.at)", 4); check("it sticks in the ground", ok); at = pg("[...game.life.arrows.values()].find(a => a.at)?.at"); prun(f"const p = game.player; p.teleport({at[0]} + 2.2, {at[1]} + .4, {at[2]} + 1.6); game.controls.yaw = Math.atan2(-2.2, 1.6); game.controls.pitch = -.5; game.life.landed()"); pc.wait_for_timeout(250); shot(pc, "05-stuck")
    prun(f"game.player.teleport({at[0]} + .8, {at[1]} + .4, {at[2]} + .8); game.life.landed()"); check("walking there brings it back, with its wear", puntil("game.life.bag.s.some(s => s?.[0] === 'iron_spear' && s[2] === 2)", 3), pg("game.life.bag.s.filter(s => s)"))
    pc.wait_for_timeout(max(0, 8500 - 1000 * (time.time() - began)))                 # nobody can be hurt just after joining
    to(prun, x, z, 0); to(hrun, x, z - 7, 3.14); pc.wait_for_timeout(500); pick(pg, prun, "iron_spear"); look(prun, pc); prun("game.controls.pitch += .05"); say("/heal"); hp = hg("game.life.me.hp"); pc.mouse.down(button="right"); pc.wait_for_timeout(900); pc.mouse.up(button="right")
    check("thrown at the phone it hurts", huntil(f"game.life.me.hp <= {hp} - 4", 3), [hp, hg("game.life.me.hp")]); check("and lies at their feet: they have it now", huntil("game.life.bag.s.some(s => s?.[0] === 'iron_spear')", 4), hg("game.life.bag.s.filter(s => s)"))

    # ---------- the crossbow on the PC ----------
    say("/give crossbow"); say("/give arrow 12"); pick(pg, prun, "crossbow"); to(prun, x, z, .9); pc.wait_for_timeout(500); shot(pc, "06-crossbow"); to(prun, x, z, 0); pc.wait_for_timeout(300); pc.mouse.down(button="right"); ok = puntil("game.life.drawn > .6", 4) and pc.is_visible("#ring"); shot(pc, "07-loading"); check("holding the right button loads it", ok)
    ok = puntil("game.life.held?.[0] === 'loaded_crossbow'", 4); pc.wait_for_timeout(500); check("then it is loaded, and waits while the button is still down", ok and pg("game.life.held?.[0]") == "loaded_crossbow" and count(pg, "arrow") == 11, pg("game.life.held")); pc.mouse.up(button="right"); pc.wait_for_timeout(300); shot(pc, "08-loaded")
    prun("game.select(5)"); pc.wait_for_timeout(200); prun("game.select(0)"); pc.wait_for_timeout(200); check("it stays loaded in the bag", pg("game.life.held?.[0]") == "loaded_crossbow"); prun("game.net.say({t: 'say', text: '/heal'})")
    huntil("game.life.me.hp >= 14", 20); look(prun, pc); prun("game.controls.pitch += .02"); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(60); shot(pc, "09-shot"); check("one click shoots, and it hits", huntil(f"game.life.me.hp <= {hp} - 5", 2), [hp, hg("game.life.me.hp")]); check("it is empty again, and worn by one", puntil("game.life.held?.[0] === 'crossbow' && game.life.held[2] === 1", 2), pg("game.life.held")); n = count(pg, "arrow")
    pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); check("a click without loading does nothing", count(pg, "arrow") == n and pg("game.life.held?.[0]") == "crossbow")

    # ---------- both on the phone ----------
    w, h = hg("innerWidth"), hg("innerHeight"); to(prun, x, z - 5, 0); pc.wait_for_timeout(300); look(prun, pc)
    prun("for (const i of ['crossbow', 'arrow']) game.life.op(['throw', game.life.bag.s.findLastIndex(s => s && s[0] === i), true])"); check("the phone picks up the crossbow and arrows", huntil("['crossbow', 'arrow'].every(i => game.life.bag.s.some(s => s?.[0] === i))", 6), hg("game.life.bag.s.filter(s => s)"))
    to(prun, x, z, 0); to(hrun, x, z - 7, 3.14); ph.wait_for_timeout(500); look(hrun, ph); pick(hg, hrun, "crossbow"); f.tap(w * .5, h * .5); ph.wait_for_timeout(200); check("a tap explains the crossbow", "load the crossbow" in notes(ph), notes(ph)); n = count(hg, "arrow")
    f.put(3, w * .5, h * .5); ph.wait_for_timeout(900); shot(ph, "10-phone-loading"); ok = huntil("game.life.held?.[0] === 'loaded_crossbow'", 4); ph.wait_for_timeout(300); f.lift(3); ph.wait_for_timeout(300); shot(ph, "11-phone-loaded"); check("a finger that stays loads it; lifting it does not shoot", ok and hg("game.life.held?.[0]") == "loaded_crossbow" and count(hg, "arrow") == n - 1, hg("game.life.held"))
    bob = "[...game.life.looks.entries()].find(e => game.net.others.has(e[0]))[1]"; to(prun, x, z - 4, 0); pc.wait_for_timeout(500); look(prun, pc); hrun("game.controls.yaw = 2.2"); pc.wait_for_timeout(300); check("Ann sees that it is loaded", puntil(f"{bob}.held === 'loaded_crossbow'", 2), pg(bob)); shot(pc, "12-sees-crossbow"); to(prun, x, z, 0); pc.wait_for_timeout(500); look(hrun, ph); say("/heal")
    hrun("game.controls.pitch += .02"); ph.wait_for_timeout(100); hp = pg("game.life.me.hp"); f.tap(w * .5, h * .5); check("one tap shoots, and it hits", puntil(f"game.life.me.hp <= {hp} - 5", 3) and huntil("game.life.held?.[0] === 'crossbow'", 2), [hp, pg("game.life.me.hp"), hg("game.life.held")])
    pick(hg, hrun, "iron_spear"); to(prun, x, z - 4, 0); pc.wait_for_timeout(500); look(prun, pc); look(hrun, ph); hrun("game.controls.yaw = 2.2"); ph.wait_for_timeout(300); shot(ph, "13-phone-spear"); shot(pc, "14-sees-spear"); f.put(3, w * .5, h * .5); ok = puntil(f"{bob}.does === 2 && {bob}.draw >= 1", 4); ph.wait_for_timeout(500); shot(pc, "15-sees-raised"); shot(ph, "16-phone-raised"); check("Ann sees the spear raised", ok, pg(bob))
    look(hrun, ph); hp = pg("game.life.me.hp"); f.lift(3); check("lifting the finger throws it, and it hits", puntil(f"game.life.me.hp < {hp}", 3) and count(hg, "iron_spear") == 0, [hp, pg("game.life.me.hp")]); check("Ann has it now", puntil("game.life.bag.s.some(s => s?.[0] === 'iron_spear')", 4)); say("/heal")
    prun("game.life.op(['throw', game.life.bag.s.findLastIndex(s => s?.[0] === 'iron_spear'), true])"); huntil("game.life.bag.s.some(s => s?.[0] === 'iron_spear')", 6); to(prun, x, z - 2, 0); pc.wait_for_timeout(600); look(hrun, ph); pick(hg, hrun, "iron_spear"); hp = pg("game.life.me.hp"); f.tap(w * .5, h * .5); check("a tap stabs from five steps away", puntil(f"game.life.me.hp < {hp}", 2), [hp, pg("game.life.me.hp"), notes(ph)])

    # ---------- the running stab: from the top of the strip down to the other one ----------
    say("/heal"); to(prun, x, z + 4, 0); to(hrun, x, z - 8, 3.14); pc.wait_for_timeout(700); look(hrun, ph); look(prun, pc); huntil("game.life.me.food > 0", 1); hp = pg("game.life.me.hp"); s = ph.locator("#stick").bounding_box(); cx, cy = s["x"] + s["width"] / 2, s["y"] + s["height"] / 2
    f.put(1, cx, cy); f.move(1, cx, cy - 60, 2); huntil("game.life.lowered >= 1", 3); shot(pc, "23-sees-running"); f.lift(1)            # taking a picture takes a while: a run for each, and one for the blow
    to(hrun, x, z - 8, 3.14); ph.wait_for_timeout(500); f.put(1, cx, cy); f.move(1, cx, cy - 60, 2); huntil("game.life.lowered >= 1", 3); shot(ph, "22-phone-running"); f.lift(1)
    to(hrun, x, z - 8, 3.14); ph.wait_for_timeout(700); look(hrun, ph); f.put(1, cx, cy); f.move(1, cx, cy - 60, 2); ok = huntil("game.life.lowered >= 1 && Math.hypot([...game.net.others.values()][0].to[0] - game.player.x, [...game.net.others.values()][0].to[2] - game.player.z) < 4.8", 3); look(hrun, ph); aimed = hg("[game.life.aim.man, game.life.ran]"); hp = pg("game.life.me.hp"); f.tap(w * .5, h * .5); hit = puntil(f"game.life.me.hp <= {hp} - 5", 2); f.lift(1); check("running on the phone lowers the spear, and a tap hurts more", ok and hit, [ok, hp, pg("game.life.me.hp"), aimed, hg("[game.player.x, game.player.z, game.life.ran]")])
    say("/heal"); say("/give iron_spear"); pick(pg, prun, "iron_spear"); to(hrun, x, z + 4, 0); to(prun, x, z - 8, 3.14); pc.wait_for_timeout(700); say("/time day"); huntil("game.life.me.hp >= 10", 20); look(prun, pc); hp = hg("game.life.me.hp")
    pc.keyboard.down("w"); pc.keyboard.down("r"); puntil("game.life.lowered >= 1", 3); shot(pc, "24-running"); ok = puntil("game.life.lowered >= 1 && Math.hypot([...game.net.others.values()][0].to[0] - game.player.x, [...game.net.others.values()][0].to[2] - game.player.z) < 4.8", 3); look(prun, pc); hp = hg("game.life.me.hp"); aimed = pg("[game.life.aim.man, game.life.ran, game.life.rest]"); pc.mouse.click(640, 360); hit = huntil(f"game.life.me.hp <= {hp} - 5", 2); pc.keyboard.up("w"); pc.keyboard.up("r"); check("and on the PC", ok and hit, [ok, hp, aimed, hg("game.life.me.hp"), pg("[game.player.x, game.player.z, game.life.ran]")]); prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'iron_spear'), true])")

    # ---------- the jump hit and the sweep ----------
    say("/heal"); say("/give iron_sword"); say("/animal none"); pick(pg, prun, "iron_sword"); to(hrun, x, z - 3, 3.14); to(prun, x, z, 0); pc.wait_for_timeout(700); say("/heal"); huntil("game.life.me.hp >= 20", 3)
    falls = "game.player.vy < -1.5 && !game.player.onGround"; near = "Math.hypot(...[0, 2].map(i => [...game.net.others.values()][0].to[i] - (i ? game.player.z : game.player.x)))"
    look(prun, pc); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360); ok = huntil(f"game.life.me.hp < {hp}", 2); plain = hp - hg("game.life.me.hp"); check("a plain blow of an iron sword", ok and plain == 4, plain)
    to(hrun, x, z - 3, 3.14); pc.wait_for_timeout(900); say("/heal"); huntil("game.life.me.hp >= 20", 3); look(prun, pc); hp = hg("game.life.me.hp"); pc.keyboard.down("Space"); pc.wait_for_timeout(60); pc.keyboard.up("Space"); ok = puntil(falls, 2); prun(aim); pc.wait_for_timeout(35); pc.mouse.click(640, 360); pc.wait_for_timeout(70); shot(pc, "25-jump-hit"); huntil(f"game.life.me.hp < {hp}", 2); n = hp - hg("game.life.me.hp"); check("a blow while falling hurts more", ok and n in (5, 6), [n, pg(near)])          # 6, and perhaps one healed since
    say("/give iron_sword"); prun("game.life.op(['throw', game.life.bag.s.findLastIndex(s => s?.[0] === 'iron_sword'), true])"); huntil("game.life.bag.s.some(s => s?.[0] === 'iron_sword')", 6); pick(hg, hrun, "iron_sword"); to(prun, x, z, 0); to(hrun, x, z - 3, 3.14); pc.wait_for_timeout(900); say("/heal"); puntil("game.life.me.hp >= 20", 3); look(hrun, ph); hp = pg("game.life.me.hp")
    b = ph.locator("#thumb button", has_text="▲").bounding_box(); f.put(2, b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); ph.wait_for_timeout(70); f.lift(2); ok = huntil(falls, 2); hrun(aim); ph.wait_for_timeout(35); f.tap(w * .5, h * .5, 30); puntil(f"game.life.me.hp < {hp}", 2); shot(ph, "26-phone-jump-hit"); n = hp - pg("game.life.me.hp"); check("the same on the phone: ▲, then a tap", ok and n in (5, 6), [n, hg(near)])
    to(hrun, x + 2, z + 6, 0); to(prun, x, z, 0); pc.wait_for_timeout(500); [say("/animal cow 3") for _ in range(3)]; puntil("[...game.life.mobs.values()].filter(m => m.kind === 0).length >= 3", 3); near_beast(prun, 0, 2.6); pc.wait_for_timeout(500); at_beast(prun, pc, 0); at_beast(prun, pc, 0); pc.mouse.click(640, 360); pc.wait_for_timeout(90); shot(pc, "27-sweep")
    check("a sword also hits the cows beside the first", puntil("[...game.life.mobs.values()].filter(m => performance.now() - m.hurt < 1500).length >= 2", 2), pg("[...game.life.mobs.values()].map(m => [m.kind, m.to[0], m.to[2], performance.now() - m.hurt])")); say("/animal none")
    prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'iron_sword'), true])")

    # ---------- shears and sheep ----------
    say("/heal"); say("/animal none"); to(hrun, x + 1, z + 5, 0); to(prun, x, z, 0); say("/give shears"); pick(pg, prun, "shears"); pc.wait_for_timeout(200); say("/animal sheep 3"); puntil(beast(1), 3); near_beast(prun, 1, 2.6); at_beast(prun, pc, 1); shot(pc, "17-sheep"); hp = pg("game.life.bag.s[0]"); at_beast(prun, pc, 1); pc.mouse.click(640, 360, button="right")
    check("a right click shears the sheep", puntil(f"{beast(1)}?.bare", 2), pg(beast(1))); pc.wait_for_timeout(150); at_beast(prun, pc, 1); shot(pc, "18-bare"); prun(f"const m = {beast(1)}; game.player.teleport(m.to[0] + 1, m.to[1] + .05, m.to[2]); game.life.landed()"); check("and its wool is there to take", puntil("game.life.bag.s.some(s => s?.[0] === 'white_cloth')", 4)); near_beast(prun, 1, 2.2); at_beast(prun, pc, 1); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250); check("a second time it has none", "grow again" in notes(pc), notes(pc)); say("/animal none")
    prun("game.life.op(['throw', game.life.bag.s.findIndex(s => s?.[0] === 'shears'), true])"); to(hrun, x, z - 1, 3.14); huntil("game.life.bag.s.some(s => s?.[0] === 'shears')", 6); to(prun, x, z + 1, 0); say("/animal sheep 4"); huntil(beast(1), 3); pick(hg, hrun, "shears"); ok = False
    for _ in range(3):                                                           # it may walk away just then
        near_beast(hrun, 1, 2.4); at_beast(hrun, ph, 1); at_beast(hrun, ph, 1); f.tap(w * .5, h * .5); ok = huntil(f"{beast(1)}?.bare", 1.5)
        if ok:
            break
    check("a tap does it on the phone", ok, notes(ph)); ph.wait_for_timeout(150); at_beast(hrun, ph, 1); shot(ph, "19-phone-bare")
    say("/animal none")

    # ---------- sulphur ----------
    for i in ("sulphur_ore 2", "gold_ore", "iron_pickaxe"):
        say(f"/give {i}")
    to(hrun, x + 3, z + 5, 0); to(prun, x, z, 0, -.62); pc.wait_for_timeout(400)
    for item in ("sulphur_ore", "gold_ore"):
        pick(pg, prun, item, 3); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300); prun("game.controls.yaw += .55")
    pc.wait_for_timeout(200); prun("game.controls.yaw = .25"); pc.wait_for_timeout(300); shot(pc, "20-sulphur"); prun("game.controls.yaw = 0"); pick(pg, prun, "iron_pickaxe"); pc.wait_for_timeout(200); aimed = pg("game.hit && (game.hit.cell & 1023)"); pc.mouse.down(); pc.wait_for_timeout(1000); pc.mouse.up(); prun("const p = game.player; p.teleport(p.x, p.y + .05, p.z - .8); game.life.landed()")
    check("a pickaxe gets sulphur out of its ore", aimed == ID["sulphur_ore"] and puntil("game.life.bag.s.some(s => s?.[0] === 'sulphur')", 4), [aimed, pg("game.life.bag.s.filter(s => s)")])
    for i in ("loaded_crossbow", "tipped_spear", "shears", "wooden_spear", "diamond_spear"):
        say(f"/give {i}")
    pc.keyboard.press("e"); pc.wait_for_timeout(300); shot(pc, "21-bag"); pc.keyboard.press("e")


main(play, "x", "survival", ("--test",))
