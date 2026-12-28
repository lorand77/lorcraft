"""Milestone 8 in real (headless) browsers: bow, sword, wolves, a bear, a boar and an angry village, with a PC and a phone (real
touches) on the real server. Pictures shots/k-*.png. Run: npm run playtest:fight. Temporary data only.
"""
from playtest_online import Fingers, SETTLED, SHOTS, URL, check, main, tools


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
    # clear view: Bob the phone stands 3 blocks from Ann, both with things to fight with
    to = lambda run, a, b, yaw, pitch=0: run(f"const y = game.maker.ground({a}, {b}) + 1; game.player.teleport({a} + .5, y, {b} + .5); game.controls.yaw = {yaw}; game.controls.pitch = {pitch}; game.life.landed()")
    look = lambda run, page: (run("const p = game.player, o = [...game.net.others.values()][0], q = o.to; game.controls.yaw = Math.atan2(q[0] - p.x, -(q[2] - p.z)); game.controls.pitch = Math.atan2(q[1] + 1.1 - p.y - 1.62, Math.hypot(q[0] - p.x, q[2] - p.z))"), page.wait_for_timeout(150))
    say("/time day"); say("/give iron_sword"); say("/give bow"); say("/give arrow 30")
    check("the start is outside the village", away > 100, round(away)); pc.mouse.move(640, 360); pc.wait_for_timeout(100)

    # Ann's sword and Bob
    to(hrun, x, z, 0); to(prun, x, z + 2, 0); pc.wait_for_timeout(8200); look(prun, pc)                       # nobody can be hurt just after joining
    prun("game.select(8)"); pc.mouse.click(640, 360); pc.wait_for_timeout(250); check("a bare hand hurts nobody and reaches past them", hg("game.life.me.hp") == 20 and pg("game.life.aim.man") == 0, pg("game.life.aim.man"))
    pick(pg, prun, "iron_sword"); pc.wait_for_timeout(500); look(prun, pc); check("with a sword you aim at them", pg("game.life.aim.man") > 0); was = hg("[game.player.x, game.player.z]"); pc.mouse.click(640, 360); pc.wait_for_timeout(110); shot(pc, "01-hit"); check("a sword does", huntil("game.life.me.hp <= 16", 2), hg("game.life.me.hp"))
    ph.wait_for_timeout(500); now = hg("[game.player.x, game.player.z]"); far = ((now[0] - was[0]) ** 2 + (now[1] - was[1]) ** 2) ** .5; check("and throws the phone back", .5 < far < 5, round(far, 2)); shot(ph, "02-phone-hurt")

    # the bow on the PC: hold right, let go
    say("/heal"); to(hrun, x, z - 7, 3.14); pc.wait_for_timeout(500); look(prun, pc); prun("game.controls.pitch += .05"); pick(pg, prun, "bow"); hp = hg("game.life.me.hp"); n = count(pg, "arrow")
    pc.mouse.down(button="right"); pc.wait_for_timeout(1000); check("the bow is drawn", pg("game.life.pull") > .85 and pc.is_visible("#ring"), pg("game.life.pull")); shot(pc, "03-drawn"); pc.mouse.up(button="right"); flew = puntil("game.life.arrows.size > 0", 2); hit = huntil(f"game.life.me.hp < {hp}", 3)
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
    t = pg("(() => { const v = game.life.villagers.find(v => v.trader); return [v.x, v.y, v.z, v.yaw, v.name]; })()"); face = lambda: (pc.mouse.move(640, 360), pc.wait_for_timeout(80), prun(f"game.player.teleport({t[0]} + Math.sin({t[3]}) * 2.7, {t[1]} + .1, {t[2]} - Math.cos({t[3]}) * 2.7); game.controls.yaw = {t[3]} + Math.PI; game.controls.pitch = -.15"), pc.wait_for_timeout(500)); face()
    pick(pg, prun, "iron_sword"); all_ = pg("game.life.villagers.length"); pc.wait_for_timeout(300); pc.mouse.click(640, 360); pc.wait_for_timeout(300); check("the first blow at a villager is only a warning", "doesn't like that" in notes(pc) and pg("game.life.moods.size") == 0, notes(pc))
    pc.wait_for_timeout(1100); pc.mouse.click(640, 360); check("the second one counts", puntil("game.life.moods.size === 1", 2)); shot(pc, "09-villager-hurt")
    pc.wait_for_timeout(400); say("/give coin 50"); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400); check("the trader asks more now", pc.is_visible("#trade") and "costs more" in pc.inner_text("#trade p") and "−6" in pc.inner_text("#trade .goods") and "−9" in pc.inner_text("#trade .goods"), pc.inner_text("#trade .goods").replace("\n", " ")); shot(pc, "10-dearer"); pc.keyboard.press("Escape"); pc.wait_for_timeout(300)
    if pc.is_visible("#start"):
        pc.click("button:text-is('Play')"); pc.wait_for_timeout(200)
    face()
    for _ in range(8):
        pc.mouse.click(640, 360); pc.wait_for_timeout(480)
        if pg("game.life.villagers.length") < all_:
            break
    check("killed: gone for everybody, and everybody reads it", pg("game.life.villagers.length") < all_ and huntil(f"game.life.gone.size === 1", 2) and f"{t[4]}, a trader, was killed by Ann" in ph.text_content("#log"), ph.text_content("#log")[-60:]); shot(pc, "11-killed")
    v = pg("(() => { const v = game.life.villagers.find(v => !v.sitting); return [v.x, v.y, v.z, v.yaw]; })()"); prun(f"game.player.teleport({v[0]} + Math.sin({v[3]}) * 2.7, {v[1]} + .1, {v[2]} - Math.cos({v[3]}) * 2.7); game.controls.yaw = {v[3]} + Math.PI; game.controls.pitch = -.15"); pc.wait_for_timeout(500); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(300)
    check("nobody talks to you", not pc.is_visible("#trade") and pg("[...game.life.moods.values()][0]") == 2 and any(q in pc.inner_text("#names") for q in ("nothing to say", "Go away", "what you did", "step nearer")), pc.inner_text("#names")); shot(pc, "12-angry")
    # and friends are safe here
    to(prun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 11]; })()"), 0); to(hrun, *pg("(() => { const s = game.maker.sites.spawn(); return [s.x, s.z + 9]; })()"), 0); pc.wait_for_timeout(900); pc.mouse.move(640, 360); pc.wait_for_timeout(80); look(prun, pc); hp = hg("game.life.me.hp"); pc.mouse.click(640, 360); pc.wait_for_timeout(500); check("no fighting between players in a village", hg("game.life.me.hp") >= hp and "in a village" in notes(pc), notes(pc))


main(play, "k", "survival", ("--test",))
