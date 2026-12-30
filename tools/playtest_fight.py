"""Milestone 8 in real (headless) browsers: bow, sword, wolves, a bear, a boar and an angry village, with a PC and a phone (real
touches) on the real server. Pictures shots/k-*.png. Run: npm run playtest:fight. Temporary data only.
"""
import json, time
from playtest_online import Fingers, SETTLED, SHOTS, URL, block_ids, check, main, tools


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph)
    shot = lambda page, name: page.screenshot(path=SHOTS / f"k-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    say = lambda text: (prun(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    find = lambda who, i: who(f"game.life.bag.s.findIndex(s => s && s[0] === '{i}')")
    pick = lambda who, run, i: run(f"game.select({find(who, i)})")
    notes = lambda page: page.inner_text("#notes")
    # a flat, open place outside the village: where the game begins
    x, y, z = pg("(() => { const s = game.maker.start(0); return [s[0], s[1], s[2]]; })()")
    away = pg("(() => { const s = game.maker.sites.spawn(), p = game.maker.start(0); return Math.hypot(s.x - p[0], s.z - p[2]); })()")
    # and nothing in the way of an arrow: a strip of 3 x 15 blocks without trees, nearly level, as close as there is one
    trees = json.dumps([i for n, i in block_ids().items() if n.endswith(("_log", "_leaves"))])
    x, z = pg(f"""(() => {{ const w = game.world, m = game.maker, trees = new Set({trees}), free = (X, Z) => {{ const g = m.ground(X, Z); for (let a = -1; a <= 1; a++) for (let b = -8; b <= 6; b++) {{ const h = m.ground(X + a, Z + b); if (Math.abs(h - g) > 1) return false; for (let u = 1; u < 5; u++) if (trees.has(w.get(X + a, h + u, Z + b) & 1023)) return false; }} return true; }};
      for (let r = 0; r < 30; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free({x} + a, {z} + b)) return [{x} + a, {z} + b]; return [{x}, {z}]; }})()""")
    print("a clear strip at", x, z)
    # clear view: Bob the phone stands 3 blocks from Ann, both with things to fight with
    to = lambda run, a, b, yaw, pitch=0: run(f"const y = game.maker.ground({a}, {b}) + 1; game.player.teleport({a} + .5, y, {b} + .5); game.controls.yaw = {yaw}; game.controls.pitch = {pitch}; game.life.landed()")
    look = lambda run, page: (run("const p = game.player, o = [...game.net.others.values()][0], q = o.to; game.controls.yaw = Math.atan2(q[0] - p.x, -(q[2] - p.z)); game.controls.pitch = Math.atan2(q[1] + 1.1 - p.y - 1.62, Math.hypot(q[0] - p.x, q[2] - p.z))"), page.wait_for_timeout(150))
    say("/time day"); say("/give iron_sword"); say("/give bow"); say("/give arrow 30")
    check("the start is outside the village", away > 100, round(away)); pc.mouse.move(640, 360); pc.wait_for_timeout(100)

    # Ann's sword and Bob
    to(hrun, x, z, 0); to(prun, x, z + 2, 0); pc.wait_for_timeout(8200); look(prun, pc)                       # nobody can be hurt just after joining
    prun("game.select(8)"); pc.mouse.click(640, 360); pc.wait_for_timeout(250); check("a bare hand hurts nobody and reaches past them", hg("game.life.me.hp") == 20 and pg("game.life.aim.man") == 0, pg("game.life.aim.man"))
    pick(pg, prun, "iron_sword"); pc.wait_for_timeout(500); look(prun, pc); check("with a sword you aim at them", pg("game.life.aim.man") > 0); was = hg("[game.player.x, game.player.z]"); hrun("window.low = 20; window.lowTimer = setInterval(() => window.low = Math.min(window.low, game.life.me.hp), 50)"); pc.mouse.click(640, 360); pc.wait_for_timeout(110); shot(pc, "01-hit"); check("a sword does", huntil("window.low <= 16", 2), hg("window.low")); hrun("clearInterval(window.lowTimer)")      # the lowest: they heal while a slow picture is taken
    ph.wait_for_timeout(500); now = hg("[game.player.x, game.player.z]"); far = ((now[0] - was[0]) ** 2 + (now[1] - was[1]) ** 2) ** .5; check("and throws the phone back", .5 < far < 5, round(far, 2)); shot(ph, "02-phone-hurt")

    # the bow on the PC: hold right, let go
    say("/heal"); to(hrun, x, z - 7, 3.14); pc.wait_for_timeout(500); look(prun, pc); prun("game.controls.pitch += .05"); pick(pg, prun, "bow"); hp = hg("game.life.me.hp"); n = count(pg, "arrow")
    shot(pc, "03-bow"); pc.mouse.down(button="right"); puntil("game.life.pull > .45", 4); shot(pc, "03-half"); check("the bow is drawn", puntil("game.life.pull > .9", 4) and pc.is_visible("#ring"), pg("game.life.pull")); pc.wait_for_timeout(150); shot(pc, "03-drawn"); pc.evaluate("() => { window.flew = false; const t = setInterval(() => { if (window.game.life.arrows.size) { window.flew = true; clearInterval(t); } }, 10); }"); pc.mouse.up(button="right"); check("letting go kicks it", puntil("game.life.kick > 0", 1)); shot(pc, "03-shot"); flew = puntil("window.flew", 2); hit = huntil(f"game.life.me.hp < {hp}", 3)
    check("an arrow flies and hits", flew and hit and count(pg, "arrow") == n - 1, [flew, hp, hg("game.life.me.hp"), count(pg, "arrow")])
    prun("game.controls.pitch = -.35; game.controls.yaw += .7"); pc.mouse.down(button="right"); pc.wait_for_timeout(700); pc.mouse.up(button="right"); check("one sticks in the ground", puntil("[...game.life.arrows.values()].some(a => a.at)", 3)); prun("const a = [...game.life.arrows.values()].find(a => a.at).at, p = game.player; const d = Math.hypot(a[0] - p.x, a[2] - p.z), k = Math.max(0, d - 1.8) / d; p.teleport(p.x + (a[0] - p.x) * k, p.y, p.z + (a[2] - p.z) * k); game.controls.pitch = -.7"); pc.wait_for_timeout(250); shot(pc, "04-stuck")

    # the phone: a finger that stays draws, lifting it shoots
    for i in ("bow", "arrow 9", "iron_sword"):                       # Bob is no admin: Ann throws them to him
        say(f"/give {i}")
    to(prun, x, z, 0, -.2); to(hrun, x, z - 2, 3.14); pc.wait_for_timeout(400)
    prun("for (const i of ['bow', 'arrow', 'iron_sword']) game.life.op(['throw', game.life.bag.s.findLastIndex(s => s && s[0] === i), true])"); ok = huntil("['bow', 'arrow', 'iron_sword'].every(i => game.life.bag.s.some(s => s && s[0] === i))", 5); check("the phone picks up a bow, arrows and a sword", ok, hg("game.life.bag.s.filter(s => s)")); say("/give bow"); say("/give iron_sword"); say("/give arrow 20"); say("/heal")
    to(prun, x, z + 5, 0); to(hrun, x, z - 2, 3.14); ph.wait_for_timeout(500); look(hrun, ph); pick(hg, hrun, "bow"); w, h = hg("innerWidth"), hg("innerHeight"); n = count(hg, "arrow")
    f.tap(w * .5, h * .5); ph.wait_for_timeout(200); check("a tap explains the bow", "Hold your finger" in notes(ph), notes(ph))
    f.put(3, w * .5, h * .5); ph.wait_for_timeout(1300); shot(ph, "05-phone-drawn"); drawn = hg("game.life.pull"); hp = pg("game.life.me.hp"); f.lift(3); check("a finger draws the bow, lifting it shoots, and it hits", drawn > .8 and puntil(f"game.life.me.hp < {hp}", 3) and count(hg, "arrow") == n - 1, [drawn, hp, pg("game.life.me.hp"), count(hg, "arrow"), n])
    to(prun, x, z + 1, 0); ph.wait_for_timeout(400); look(hrun, ph); pick(hg, hrun, "iron_sword"); hp = pg("game.life.me.hp"); f.tap(w * .5, h * .5); check("a tap with a sword hits", puntil(f"game.life.me.hp < {hp}", 2), pg("game.life.me.hp"))

    # what the others see: things in the hand, a blow, a drawn bow, armour
    to(prun, x, z + 3, 0); to(hrun, x, z, 3.6); pc.wait_for_timeout(500); look(prun, pc); bob = "[...game.life.looks.entries()].find(e => game.net.others.has(e[0]))[1]"
    check("Ann sees Bob's sword", puntil(f"{bob}.held === 'iron_sword'", 2), pg(bob)); shot(pc, "13-sees-sword"); hrun("game.controls.yaw += 1.6; game.controls.pitch = -.5"); ph.wait_for_timeout(200)
    f.put(3, w * .5, h * .5); ok = puntil(f"{bob}.does === 1 && {bob}.swing > .3 && {bob}.swing < .7", 4); shot(pc, "14-sees-blow"); f.lift(3); check("and his arm when he digs", ok, pg(bob)); hrun("game.controls.yaw = 1.8; game.controls.pitch = .1"); pick(hg, hrun, "bow"); ph.wait_for_timeout(300)
    f.put(3, w * .5, h * .5); ok = puntil(f"{bob}.held === 'bow' && {bob}.nock >= 1", 4); shot(pc, "15-sees-bow"); f.lift(3); check("and a bow being drawn", ok, pg(bob)); check("with an arrow on it, and gone after the shot", puntil(f"!{bob}.nock", 2), pg(bob)); hrun("game.controls.yaw = 3.6; game.controls.pitch = 0")
    for i in ("steel_helmet", "steel_body_armour", "steel_leg_armour", "steel_boots"):
        say(f"/give {i}")
    prun("for (const i of ['steel_helmet', 'steel_body_armour', 'steel_leg_armour', 'steel_boots']) game.life.op(['throw', game.life.bag.s.findLastIndex(s => s && s[0] === i), true])"); check("the phone picks up a suit", huntil("game.life.bag.s.filter(s => s && s[0].startsWith('steel_')).length === 4", 6), hg("game.life.bag.s.filter(s => s)"))
    k = find(hg, "steel_helmet"); hrun(f"if ({k} > 8) for (const i of [{k}, 8, {k}]) game.life.op(['click', i, false]); game.life.op(['close'])"); pick(hg, hrun, "steel_helmet"); ph.wait_for_timeout(200); f.tap(w * .5, h * .5); ph.wait_for_timeout(250); check("a tap puts the helmet on", hg("game.life.bag.s[46]?.[0]") == "steel_helmet" and "stops" in notes(ph), notes(ph))
    ph.tap("#touch .bag"); ph.wait_for_timeout(300)
    for i, name in enumerate(("body_armour", "leg_armour", "boots")):
        ph.locator(f"#bag .place[title='Steel {name.replace('_', ' ')}']").first.tap(); ph.wait_for_timeout(120); ph.locator("#bag .worn").nth(i + 1).tap(); ph.wait_for_timeout(120)
    check("three more in the bag, with a finger", hg("game.life.bag.s.slice(46, 50).every(s => s)") and "43" in ph.inner_text("#bag .suit"), ph.inner_text("#bag .suit")); shot(ph, "16-phone-bag"); box = ph.locator("#bag .panel").bounding_box(); check("the bag still fits on the phone", box["y"] >= 0 and box["y"] + box["height"] <= 391 and box["x"] >= 0 and box["x"] + box["width"] <= 845, box)
    ph.evaluate("document.fullscreenElement && document.exitFullscreen()"); ph.wait_for_timeout(200); ph.set_viewport_size({"width": 390, "height": 844}); ph.wait_for_timeout(300); shot(ph, "17-phone-bag-upright"); box = ph.locator("#bag .panel").bounding_box(); check("and held upright", box["x"] >= 0 and box["x"] + box["width"] <= 391 and box["y"] >= 0 and box["y"] + box["height"] <= 845, box); ph.set_viewport_size({"width": 844, "height": 390}); ph.wait_for_timeout(300); ph.tap("#bag .close"); ph.wait_for_timeout(250)
    check("Ann sees the suit", puntil(f"{bob}.worn.every(s => s.startsWith('steel_'))", 2), pg(bob)); pick(hg, hrun, "iron_sword"); pc.wait_for_timeout(300); look(prun, pc); shot(pc, "18-sees-suit")
    pick(pg, prun, "iron_sword"); pc.wait_for_timeout(300); hrun("game.net.say({t: 'fall', h: 4.2})"); say("/heal"); ph.wait_for_timeout(200); to(prun, x, z + 2, 0); pc.wait_for_timeout(200); look(prun, pc); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360); check("a blow on steel hurts less, and wears it", huntil(f"game.life.me.hp < {hp} && game.life.me.hp >= {hp} - 3 && game.life.bag.s[47][2] > 0", 2), [hp, hg("game.life.me.hp"), hg("game.life.bag.s.slice(46)")])
    # the shield: hold a finger to hide behind it
    say("/give iron_shield"); prun("game.life.op(['throw', game.life.bag.s.findLastIndex(s => s && s[0] === 'iron_shield'), true])"); check("the phone picks up a shield", huntil("game.life.bag.s.findIndex(s => s && s[0] === 'iron_shield') >= 0", 6)); k = find(hg, "iron_shield"); hrun(f"if ({k} > 8) {{ for (const i of [{k}, 8, {k}]) game.life.op(['click', i, false]); game.life.op(['close']); }}"); pick(hg, hrun, "iron_shield")
    to(hrun, x, z, 0); to(prun, x, z + 2, 0); pc.wait_for_timeout(600); look(prun, pc); look(hrun, ph); shot(ph, "23-phone-shield"); shot(pc, "23-sees-shield"); f.put(3, w * .5, h * .5); ok = puntil(f"{bob}.held === 'iron_shield' && {bob}.guard >= 1", 4); ph.wait_for_timeout(200); shot(ph, "24-phone-shield-up"); shot(pc, "24-sees-shield-up"); check("Ann sees the shield go up", ok, pg(bob))
    pick(pg, prun, "iron_sword"); hp = hg("game.life.me.hp"); pc.wait_for_timeout(300); look(prun, pc); pc.mouse.click(640, 360); check("it stops her sword", huntil("game.life.bag.s.find(s => s && s[0] === 'iron_shield')[2] > 0", 2) and hg("game.life.me.hp") >= hp, [hp, hg("game.life.me.hp")]); f.lift(3); check("and goes down again", puntil(f"{bob}.guard === 0", 2))
    # the second hand on the phone: a tap puts the shield there, a button holds it up, and the same finger turns you
    f.tap(w * .5, h * .5); ok = huntil("game.life.bag.s[50]?.[0] === 'iron_shield'", 2); pick(hg, hrun, "iron_sword"); ph.wait_for_timeout(300); check("a tap puts the shield into the second hand", ok and ph.is_visible("#touch .shield") and not ph.is_visible("#bar .off"), hg("game.life.bag.s[50]")); shot(ph, "25-phone-both")
    check("Ann sees both", puntil(f"{bob}.held === 'iron_sword' && {bob}.off === 'iron_shield'", 3), pg(bob)); shot(pc, "25-sees-both"); b = ph.locator("#touch .shield").bounding_box(); bx, by = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    f.put(4, bx, by); ok = puntil(f"{bob}.guard >= 1", 3); ph.wait_for_timeout(300); shot(ph, "26-phone-both-up"); shot(pc, "26-sees-both-up"); check("the button holds it up", ok and hg("game.life.guard"), pg(bob)); yaw = hg("game.controls.yaw"); f.move(4, bx - 60, by); ph.wait_for_timeout(100); turned = hg("game.controls.yaw") - yaw; f.move(4, bx, by); check("sliding turns you meanwhile", abs(turned) > .1 and hg("game.life.guard"), turned); ph.wait_for_timeout(100); look(hrun, ph)
    hp = hg("game.life.me.hp"); was = hg("game.life.bag.s[50][2] || 0"); look(prun, pc); pc.mouse.click(640, 360); check("it stops her sword too", huntil(f"game.life.bag.s[50][2] > {was}", 2) and hg("game.life.me.hp") >= hp, [hp, hg("game.life.me.hp")])
    say("/give iron_axe"); pick(pg, prun, "iron_axe"); to(prun, x, z + 2, 0); to(hrun, x, z, 0); pc.wait_for_timeout(500); look(hrun, ph); look(prun, pc); pc.mouse.click(640, 360); ok = huntil("game.life.downUntil > performance.now()", 2); ph.wait_for_timeout(150); shot(ph, "27-phone-knocked"); check("an axe knocks it down, while the button is still held", ok and not hg("game.life.guard") and "knocked" in notes(ph) and puntil(f"{bob}.does !== 3", 2), notes(ph))
    look(prun, pc); hp = hg("game.life.me.hp"); pc.wait_for_timeout(300); puntil("game.life.rest <= 0", 2); pc.mouse.click(640, 360); check("then a blow gets through", huntil(f"game.life.me.hp < {hp}", 2), hg("game.life.me.hp")); check("after five seconds it goes up again", huntil("game.life.guard", 6)); f.lift(4); check("the button lets go", huntil("!game.life.guard", 2)); say("/heal")
    ph.tap("#touch .bag"); ph.wait_for_timeout(300); shot(ph, "28-phone-bag-second-hand"); box = ph.locator("#bag .panel").bounding_box(); check("the bag still fits with the fifth place", box["x"] >= 0 and box["x"] + box["width"] <= 845 and box["y"] >= 0 and box["y"] + box["height"] <= 391, box); ph.tap("#bag .close"); ph.wait_for_timeout(250)
    # and on the PC: F, and the right button with the sword in the hand
    say("/give wooden_shield"); k = find(pg, "wooden_shield"); prun(f"if ({k} > 8) {{ for (const i of [{k}, 7, {k}]) game.life.op(['click', i, false]); game.life.op(['close']); }}"); pick(pg, prun, "wooden_shield"); pc.keyboard.press("f"); pc.wait_for_timeout(200); check("F puts it into the second hand", pg("game.life.bag.s[50]?.[0]") == "wooden_shield" and pc.is_visible("#bar .off")); pick(pg, prun, "iron_sword"); pc.wait_for_timeout(200); shot(pc, "29-both"); pc.keyboard.press("f"); pc.wait_for_timeout(150); check("F again: the two change hands", puntil("game.life.held[0] === 'wooden_shield' && game.life.bag.s[50]?.[0] === 'iron_sword'", 2)); pc.keyboard.press("f"); check("and back", puntil("game.life.held[0] === 'iron_sword' && game.life.bag.s[50]?.[0] === 'wooden_shield'", 2))
    pc.mouse.down(button="right"); pc.wait_for_timeout(500); shot(pc, "30-both-up"); ok = pg("game.life.guard"); rest = pg("game.life.swing"); pc.mouse.down(); pc.wait_for_timeout(150); still = pg("game.life.guard && game.life.swing") == 1; pc.mouse.up(); pc.mouse.up(button="right"); pc.wait_for_timeout(120); check("the right button holds it up, and nobody hits meanwhile", ok and rest == 1 and still and not pg("game.life.guard"), [ok, rest, still])
    say("/give cobblestone 5"); k = find(pg, "cobblestone"); prun(f"if ({k} > 8) {{ for (const i of [{k}, 7, {k}]) game.life.op(['click', i, false]); game.life.op(['close']); }}"); pick(pg, prun, "cobblestone"); n = count(pg, "cobblestone"); prun("game.controls.yaw = 1.57; game.controls.pitch = -.8"); pc.wait_for_timeout(200); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(250); check("with a block in the hand the right button still builds", count(pg, "cobblestone") == n - 1 and not pg("game.life.guard"), [n, count(pg, "cobblestone")])
    prun("for (const s of ['wooden_shield']) { game.life.op(['throw', 50, true]); }")
    say("/give roman_shield"); k = find(pg, "roman_shield"); prun(f"if ({k} > 8) {{ for (const i of [{k}, 7, {k}]) game.life.op(['click', i, false]); game.life.op(['close']); }}"); pick(pg, prun, "roman_shield"); pc.wait_for_timeout(250); shot(pc, "31-roman"); pc.mouse.down(button="right"); pc.wait_for_timeout(500); shot(pc, "32-roman-up"); check("the Roman shield goes up like the others", pg("game.life.guard")); pc.mouse.up(button="right"); pc.wait_for_timeout(120); pick(pg, prun, "iron_sword")
    # every suit once, only drawn in Ann's browser
    to(prun, x, z + 2, 0); to(hrun, x, z, 3.6); pc.wait_for_timeout(500); look(prun, pc); prun("game.controls.pitch -= .05"); keep = pg(bob)
    for i, (s, item) in enumerate((("leather", "stone_axe"), ("copper", "bow"), ("iron", "iron_pickaxe"), ("steel", "torch"), ("nickel_steel", "oak_planks"), ("diamond", "diamond_sword"))):
        prun(f"Object.assign({bob}, {{ held: '{item}', worn: ['helmet', 'body_armour', 'leg_armour', 'boots'].map(p => '{s}_' + p) }})"); pc.wait_for_timeout(80); shot(pc, f"19-suit-{i}")
    prun(f"Object.assign({bob}, {{ held: '{keep['held']}', worn: {keep['worn']} }})")

    # the animals: pictures from close by, then they attack
    say("/heal"); to(hrun, x + 25, z + 25, 0)
    for kind, name, d in ((3, "wolf", 3), (4, "bear", 5), (5, "boar", 3)):
        say("/heal"); to(prun, x, z, 0, -.12); pc.wait_for_timeout(200); say(f"/animal {name}" + ("" if kind == 3 else f" {d}")); puntil(f"[...game.life.mobs.values()].some(m => m.kind === {kind})", 3)
        prun(f"const m = [...game.life.mobs.values()].find(m => m.kind === {kind}), p = game.player; game.controls.yaw = Math.atan2(m.to[0] - p.x, -(m.to[2] - p.z)); game.controls.pitch = -.2"); pc.wait_for_timeout(120); shot(pc, f"06-{name}")
        check(f"the {name} attacks", puntil("game.life.me.hp < 20", 12), pg("game.life.me.hp")); shot(pc, f"07-{name}-bites")
        pick(pg, prun, "iron_sword"); dead = False
        for _ in range(60):
            pg(f"(() => {{ const g = game, p = g.player, m = [...g.life.mobs.values()].find(m => m.kind === {kind}); if (!m) return; g.controls.yaw = Math.atan2(m.x - p.x, -(m.z - p.z)); g.controls.pitch = Math.atan2(m.to[1] + .5 - p.y - 1.62, Math.hypot(m.x - p.x, m.z - p.z)); }})()"); pc.wait_for_timeout(40); pc.mouse.click(640, 360); pc.wait_for_timeout(180)
            if pg("game.life.me.hp") < 9:
                say("/heal")
            if not pg(f"[...game.life.mobs.values()].some(m => m.kind === {kind})"):
                dead = True; break
            if pg(f"(() => {{ const p = game.player, m = [...game.life.mobs.values()].find(m => m.kind === {kind}); return m && Math.hypot(m.x - p.x, m.z - p.z) > 7; }})()"):         # a wounded boar runs away: after it
                prun(f"const p = game.player, m = [...game.life.mobs.values()].find(m => m.kind === {kind}); if (m) p.teleport(m.to[0] + 1.6, m.to[1] + .1, m.to[2])"); pc.wait_for_timeout(120)
        check(f"and can be killed: {name}", dead)
    say("/time night"); say("/heal"); to(prun, x, z, 0, -.1); pc.wait_for_timeout(300); say("/animal wolf 4"); pc.wait_for_timeout(1500); prun("const l = [...game.life.mobs.values()].filter(m => m.kind === 3), p = game.player; if (l.length) game.controls.yaw = Math.atan2(l[0].x - p.x, -(l[0].z - p.z))"); pc.wait_for_timeout(100); shot(pc, "08-pack"); check("a pack at night", pg("[...game.life.mobs.values()].filter(m => m.kind === 3).length") >= 2, pg("[...game.life.mobs.values()].filter(m => m.kind === 3).length"))
    say("/time day"); say("/heal"); check("gone in the morning", puntil("![...game.life.mobs.values()].some(m => m.kind === 3)", 20))

    # the village remembers
    say("/village"); pc.wait_for_timeout(600); puntil(SETTLED, 15); huntil(SETTLED, 15); puntil("game.life.villagers.length > 3", 4)
    t = pg("(() => { const v = game.life.villagers.find(v => v.trade === 'smith'); return [v.x, v.y, v.z, v.yaw, v.name]; })()"); face = lambda: (pc.mouse.move(640, 360), pc.wait_for_timeout(80), prun(f"game.player.teleport({t[0]} + Math.sin({t[3]}) * 2.7, {t[1]} + .1, {t[2]} - Math.cos({t[3]}) * 2.7); game.controls.yaw = {t[3]} + Math.PI; game.controls.pitch = -.15"), pc.wait_for_timeout(500)); face()
    pick(pg, prun, "iron_sword"); all_ = pg("game.life.villagers.length"); pc.wait_for_timeout(300); pc.mouse.click(640, 360); pc.wait_for_timeout(300); check("the first blow at a villager is only a warning", "doesn't like that" in notes(pc) and pg("game.life.moods.size") == 0, notes(pc))
    pc.wait_for_timeout(300); puntil("game.life.rest <= 0", 6); pc.mouse.click(640, 360); check("the second one counts", puntil("game.life.moods.size === 1", 2)); shot(pc, "09-villager-hurt")
    pc.wait_for_timeout(400); say("/give coin 50"); say("/give copper_ingot"); pc.mouse.click(640, 360, button="right"); check("the trader asks more now", puntil("game.ui.screen === 'trade'", 4) and "costs more" in pc.inner_text("#trade p") and "−6" in pc.inner_text("#trade .goods") and "−9" in pc.inner_text("#trade .goods"), pc.inner_text("#trade .goods").replace("\n", " ")); shot(pc, "10-dearer"); pc.keyboard.press("Escape"); pc.wait_for_timeout(300)
    if pc.is_visible("#start"):
        pc.click("button:text-is('Play')"); pc.wait_for_timeout(200)
    face()
    for _ in range(8):
        pc.mouse.click(640, 360); pc.wait_for_timeout(480)
        if pg("game.life.villagers.length") < all_:
            break
    check("killed: gone for everybody, and everybody reads it", pg("game.life.villagers.length") < all_ and huntil(f"game.life.gone.size === 1", 2) and f"{t[4]}, a smith, was killed by Ann" in ph.text_content("#log"), ph.text_content("#log")[-60:]); shot(pc, "11-killed")
    v = pg("(() => { const v = game.life.villagers.find(v => !v.sitting); return [v.x, v.y, v.z, v.yaw]; })()"); prun(f"game.player.teleport({v[0]} + Math.sin({v[3]}) * 2.7, {v[1]} + .1, {v[2]} - Math.cos({v[3]}) * 2.7); game.controls.yaw = {v[3]} + Math.PI; game.controls.pitch = -.15"); pc.wait_for_timeout(500); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
    check("nobody talks to you", not pc.is_visible("#trade") and pg("[...game.life.moods.values()][0]") == 2 and any(q in pc.inner_text("#names") for q in ("nothing to say", "Go away", "what you did", "step nearer")), pc.inner_text("#names")); shot(pc, "12-angry")
    # players may fight here too, until Ann chooses otherwise in the settings
    to(prun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 11]; })()"), 0); to(hrun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 9]; })()"), 0); t0 = time.time()
    came = puntil("(() => { const p = game.player, q = [...game.net.others.values()][0].to; return Math.abs(Math.hypot(q[0] - p.x, q[2] - p.z) - 2) < .3; })()", 6); t1 = round(time.time() - t0, 2); pc.wait_for_timeout(900)      # Ann must see him there before she aims
    pc.mouse.move(640, 360); pc.wait_for_timeout(80); look(prun, pc); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360); check("players can fight in a village", came and huntil(f"game.life.me.hp < {hp}", 2), [t1, hp, hg("game.life.me.hp"), notes(pc)])
    prun("document.exitPointerLock()"); pc.wait_for_timeout(300); pc.click("button:text-is('Settings')"); pc.click("#pvp button:text-is('Not in villages')"); pc.wait_for_timeout(300); shot(pc, "20-rule"); check("the one who runs the server can switch it", pg("game.life.rules.pvp") == "villages" and "not in villages" in pc.inner_text("#settings") and huntil("game.life.rules.pvp === 'villages'", 2)); pc.click("button:text-is('Done')"); pc.click("button:text-is('Play')"); pc.wait_for_timeout(300)
    hrun("game.ui.show('settings')"); ph.wait_for_timeout(200); check("the other one only reads it", "not in villages" in ph.inner_text("#settings") and ph.locator("#pvp button").count() == 0); shot(ph, "21-phone-rule"); hrun("game.ui.show('none')")
    to(prun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 11]; })()"), 0); to(hrun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 9]; })()"), 0); pc.wait_for_timeout(900); pc.mouse.move(640, 360); pc.wait_for_timeout(80); look(prun, pc); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360); pc.wait_for_timeout(500); check("now no fighting between players in a village", hg("game.life.me.hp") >= hp and "in a village" in notes(pc), notes(pc))

    # the other two rules: keeping your things, and teleporting from the chat of the phone
    settings = lambda what, to: (prun("document.exitPointerLock(); game.ui.show('settings')"), pc.wait_for_timeout(200), pc.click(f"#{what} button:text-is('{to}')"), pc.wait_for_timeout(200))
    def tp(text):
        if not ph.is_visible("#touch .chat"): hrun("game.ui.show('none')"); ph.wait_for_timeout(200)
        ph.tap("#touch .chat"); ph.wait_for_timeout(250); ph.keyboard.type(text); ph.tap("#chat button"); ph.wait_for_timeout(500)
    near = "(() => { const p = game.player, q = [...game.net.others.values()][0].to; return Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); })()"
    to(hrun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x + 14, s.z + 9]; })()"), 0); ph.wait_for_timeout(500); tp("/tp Ann"); check("teleporting is off at first", hg(near) > 8 and "switched off" in ph.text_content("#log") + notes(ph), [hg(near), notes(ph)])
    settings("tp", "To players"); settings("death", "Keep everything"); pc.locator("#tp").scroll_into_view_if_needed(); shot(pc, "22-rules"); check("dying and teleporting have their rules", huntil("game.life.rules.tp === 'players' && game.life.rules.death === 'keep'", 2))
    tp("/tp Ann"); check("the phone teleports to Ann", huntil(near + " < 1.5", 3), hg(near)); shot(ph, "23-phone-tp"); check("and everybody reads it", "Bob teleported to Ann" in pc.text_content("#log"), pc.text_content("#log")[-80:])
    hrun("game.ui.show('settings')"); ph.wait_for_timeout(250); ph.locator("#tp + p").scroll_into_view_if_needed(); check("the phone reads all three rules", "Type /tp and a name" in ph.inner_text("#settings") and "You keep all your things" in ph.inner_text("#settings") and ph.locator(".rule button").count() == 0); shot(ph, "24-phone-rules"); hrun("game.ui.show('none')")
    pc.click("button:text-is('Done')"); pc.click("button:text-is('Play')"); pc.wait_for_timeout(200); had = pg("JSON.stringify(game.life.bag.s)"); say("/hurt 20"); check("dead, and it says you keep your things", puntil("game.ui.screen === 'dead'", 4) and "You keep your things" in pc.inner_text("#dead"), pc.inner_text("#dead")); shot(pc, "25-dead-keep")
    pc.wait_for_timeout(1200); pc.locator("#dead button").first.click(); check("and has them all again", puntil("!game.life.me.dead", 4) and pg("JSON.stringify(game.life.bag.s)") == had and had.count("[") > 1)


main(play, "k", "survival", ("--test",))
