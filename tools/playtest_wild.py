"""Who lives in the water and in caves: fish to catch, a shark, a nest of spiders, bats, and a saddle made by hand, in real (headless) browsers: a PC
and a phone (real touches) on the real server. Pictures shots/w2-*.png. Run: npm run playtest:wild. Temporary data only. One half: npm run playtest:wild -- sea (or cave).
"""
import sys
import time
from playtest_online import Fingers, SETTLED, SHOTS, URL, check, main, tools


ONLY = sys.argv[1:]


def play(browser, start_server, invite, watch):
    pc = watch(browser.new_context(viewport={"width": 1280, "height": 720}).new_page())
    ph = watch(browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page())
    pg, prun, puntil = tools(pc); hg, hrun, huntil = tools(ph); f = Fingers(ph); w, h = 844, 390
    shot = lambda page, name: page.screenshot(path=SHOTS / f"w2-{name}.png")
    for page, name in ((pc, "Ann"), (ph, "Bob")):
        page.goto(URL); page.wait_for_selector("#login"); page.click("text=I am new here"); page.fill("input[name=username]", name); page.fill("input[name=password]", "building"); page.fill("input[placeholder^=Invite]", invite); page.click("button:text-is('Join')")
        page.wait_for_selector("html[data-ready='1']", state="attached", timeout=15000)
    pc.click("button:text-is('Play')"); ph.tap("button:text-is('Play')"); puntil(SETTLED, 15); huntil(SETTLED, 15)
    notes = lambda page: page.inner_text("#notes"); say = lambda text, run=prun: (run(f"game.net.say({{t: 'say', text: '{text}'}})"), pc.wait_for_timeout(130))
    count = lambda who, i: who(f"game.life.bag.s.reduce((n, s) => n + (s && s[0] === '{i}' ? s[1] : 0), 0)")
    kind = lambda k: f"[...game.life.mobs.entries()].filter(([i, m]) => m.kind === {k})"
    # the nearest of a kind: where it is now, and how far away
    near = lambda k: f"{kind(k)}.map(([i, m]) => {{ const q = game.life.where(m, performance.now()), p = game.player; return [q[0], q[1], q[2], Math.hypot(q[0] - p.x, q[1] - p.y - 1, q[2] - p.z), i]; }}).sort((a, b) => a[3] - b[3])[0]"

    def pick(get, run, item, slot=0):
        i = get(f"game.life.bag.s.findIndex(s => s && s[0] === '{item}')"); run(f"if ({i} !== {slot}) game.life.op(['bring', {i}, {slot}]); game.select({slot})"); pc.wait_for_timeout(150)
    face = lambda k, up: f"const q = {near(k)}, p = game.player; if (q) {{ game.controls.yaw = Math.atan2(q[0] - p.x, -(q[2] - p.z)); game.controls.pitch = Math.atan2(q[1] + {up} - game.eyeAt[1], Math.hypot(q[0] - p.x, q[2] - p.z)); }}"

    def jump(X, Y, Z):
        """Both of them, however far: the one who runs the server may."""
        for run, until, d in ((prun, puntil, 0), (hrun, huntil, 1)):
            for _ in range(12):                                                 # one has to wait a little between two of them
                say(f"/tp {X + d} {Y} {Z}", run)
                if until(f"Math.hypot(game.player.x - {X + d}, game.player.z - {Z}) < 4", 1): break
        puntil(SETTLED, 20); huntil(SETTLED, 20)
    prun("game.net.say({t: 'rule', what: 'tp', to: 'anywhere'})"); say("/time day"); say("/animal none"); pc.mouse.move(640, 360)

    if not ONLY or "sea" in ONLY: sea(locals())
    if not ONLY or "cave" in ONLY: cave(locals())


def sea(t):
    pc, ph, pg, prun, puntil, hg, hrun, huntil, f, w, h, shot, notes, say, count, kind, near, pick, face, jump = (t[k] for k in "pc, ph, pg, prun, puntil, hg, hrun, huntil, f, w, h, shot, notes, say, count, kind, near, pick, face, jump".split(", "))
    # ---------- fish ----------
    x, z = pg("""(() => { const m = game.maker, s = m.start(0), deep = (X, Z) => m.ground(X, Z) < 51; for (let r = 0; r < 120; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const X = Math.floor(s[0]) + a * 8, Z = Math.floor(s[2]) + b * 8; let ok = true; for (let i = -18; i <= 18 && ok; i += 6) for (let j = -18; j <= 18 && ok; j += 6) ok = deep(X + i, Z + j); if (ok) return [X, Z]; } return [0, 0]; })()""")
    check("deep water", x or z, [x, z]); jump(x, 63, z); pc.keyboard.down("Space"); say("/animal none")
    check("fish come by themselves, for both", puntil(f"{kind(9)}.length > 2", 20) and huntil(f"{kind(9)}.length > 2", 3), pg(f"{kind(9)}.length"))
    drop = lambda run, k, d, up: run(f"const q = {near(k)}; if (q) {{ game.player.teleport(q[0] + {d}, Math.min(q[1] - {up}, 61.2), q[2] + .4); game.life.landed(); }}")      # beside it, in the water
    def breath(get, run, page):
        """Up for air when it runs short: nobody is to drown in a test."""
        if get("game.life.me.air") > 6: return
        end = time.time() + 8
        while get("game.life.me.air") < 14 and time.time() < end: run(f"game.player.teleport({x} + .5, 61.9, {z} + .5); game.life.landed()"); page.wait_for_timeout(100)
    got = False; end = time.time() + 30
    while not got and time.time() < end:
        breath(hg, hrun, ph)
        far = hg(near(9) + "?.[3] ?? 99")
        if far > 2.6: drop(hrun, 9, 1.5, 1.2)
        if 4 < far < 40: ph.wait_for_timeout(int(far * 120)); drop(hrun, 9, 1.5, 1.2)                  # the server lets nobody go further than 9 blocks a second for long; meanwhile the fish swam on
        hrun(face(9, .15)); ph.wait_for_timeout(30); hrun(face(9, .15)); f.tap(w / 2, h / 2); ph.wait_for_timeout(330); got = count(hg, "fish") > 0
    check("Bob catches one with taps of a bare finger", got, [notes(ph), hg(near(9))]); hrun("game.controls.pitch = -.1"); shot(ph, "01-phone-fish")
    drop(prun, 9, 3.2, 1.2); pc.wait_for_timeout(120); prun(face(9, .1)); pc.wait_for_timeout(100); shot(pc, "02-fish")

    # ---------- a shark ----------
    home = pg("game.maker.start(0)"); end = time.time() + 14                    # Bob out of the water: the shark is for Ann
    while time.time() < end and hg(f"Math.hypot(game.player.x - {home[0]}, game.player.z - {home[2]})") > 6: say(f"/tp {int(home[0])} {int(home[2])}", hrun); ph.wait_for_timeout(700)
    say("/heal"); say("/give iron_sword"); pick(pg, prun, "iron_sword"); prun(f"game.player.teleport({x} + .5, 61, {z} + .5); game.life.landed()"); say("/animal shark 9"); 
    check("a shark", puntil(f"{kind(10)}.length > 0", 4)); seen = []; bitten = False; hits = 0; end = time.time() + 30
    while time.time() < end and not (bitten and hits > 1):
        d = pg(near(10) + "?.[3] ?? 99"); seen.append(d); prun(face(10, .4)); hp = pg("game.life.me.hp"); bitten = bitten or "shark" in notes(pc) or hp <= 16
        if len(seen) == 12: shot(pc, "03-shark")
        if d < 3.2 and bitten: pc.mouse.click(640, 360); hits += 1; shot(pc, "04-shark-near") if hits == 1 else None
        pc.wait_for_timeout(120)
        if hp <= 9: say("/heal")
    check("it circles first, then bites, and a sword reaches it", bitten and hits > 0 and max(seen[:20]) > 4, [bitten, hits, [round(q, 1) for q in seen[:30]], pg("game.life.me.hp")]); pc.keyboard.up("Space"); say("/animal none"); say("/heal")


def cave(t):
    pc, ph, pg, prun, puntil, hg, hrun, huntil, f, w, h, shot, notes, say, count, kind, near, pick, face, jump = (t[k] for k in "pc, ph, pg, prun, puntil, hg, hrun, huntil, f, w, h, shot, notes, say, count, kind, near, pick, face, jump".split(", "))
    # ---------- a saddle, made at a workbench ----------
    say("/give leather 3"); say("/give iron_ingot"); say("/give workbench"); pick(pg, prun, "workbench"); prun("game.controls.pitch = -.9"); pc.wait_for_timeout(150); pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400)
    pc.mouse.click(640, 360, button="right"); pc.wait_for_timeout(400); pc.click("#bag .recipesbutton"); pc.wait_for_timeout(200); pc.click("#bag .find"); pc.keyboard.type("saddle"); pc.wait_for_timeout(200); pc.click("#bag .recipe[title='Saddle']"); pc.wait_for_timeout(250); shot(pc, "09-saddle")
    pc.click("#bag .result"); pc.wait_for_timeout(300); check("three leather and an iron ingot make a saddle", count(pg, "saddle") == 1 and count(pg, "leather") == 0, pg("game.life.bag.s.filter(s => s)")); pc.keyboard.press("Escape"); pc.wait_for_timeout(200)

    # ---------- a nest ----------
    nest = pg("""(() => { const m = game.maker, s = m.start(0), cx = s[0] >> 4, cz = s[2] >> 4; let tried = 0; for (let r = 1; r < 40; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r || !m.nestIn(cx + a, cz + b)) continue; if (++tried > 90) return null; const X = (cx + a) * 16, Z = (cz + b) * 16, c = [m.column(cx + a, cz + b).cells], get = (x, y, z) => c[0][x | z << 4 | (y + 64) << 8] ?? 0; const webs = [];
      for (let y = -50; y < 60; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) if ((get(x, y, z) & 1023) === %d) webs.push([x, y, z]); if (webs.length < 14) continue; const [wx, wy, wz] = webs[webs.length >> 1];
      const made = new Map(), at = (x, y, z) => { const k = (x >> 4) + ',' + (z >> 4); let q = made.get(k); if (!q) made.set(k, q = m.column(x >> 4, z >> 4).cells); return q[(x & 15) | (z & 15) << 4 | (y + 64) << 8] ?? 0; };
      // walk through the cave from the nest until far enough away, so that there is a way back
      const seen = new Set(), todo = [[X + wx, wy, Z + wz]]; let by = null; for (let i = 0; i < todo.length && i < 6000; i++) { const [x, y, z] = todo[i], far = Math.hypot(x - X - wx, y - wy, z - Z - wz); if (!by && far > 4 && far < 9 && !at(x, y, z) && !at(x, y + 1, z) && at(x, y - 1, z) && (at(x, y - 1, z) & 1023) !== 1) by = [x, y, z]; if (by && far > 13 && far < 20 && Math.abs(y - wy) < 5 && !at(x, y, z) && !at(x, y + 1, z) && at(x, y - 1, z) && (at(x, y - 1, z) & 1023) !== 1 && m.ground(x, z) > y + 9) return [x, y, z, X + wx, wy, Z + wz, ...by];
        for (const [d, e, f] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) { const p = [x + d, y + e, z + f], k = p.join(); if (seen.has(k) || Math.abs(p[0] - X - wx) > 20 || Math.abs(p[2] - Z - wz) > 20) continue; const q = at(...p); if (q && (q & 1023) !== %d) continue; seen.add(k); todo.push(p); } } }
      return null; })()""" % ((WEB := block("cobweb")), WEB)); check("a nest in a cave, and a place to come from", bool(nest), nest)
    say("/give torch 20"); say("/give iron_sword"); pick(pg, prun, "iron_sword"); prun("game.life.swap(game.life.bag.s.findIndex(s => s && s[0] === 'torch'))"); jump(nest[0] + .5, nest[1], nest[2] + .5); prun(f"game.life.landed(); game.controls.yaw = Math.atan2({nest[3]} - game.player.x, -({nest[5]} - game.player.z))")
    check("spiders wait there", puntil(f"{kind(7)}.length > 0", 12) and huntil(f"{kind(7)}.length > 0", 3), pg("[game.player.x, game.player.y, game.player.z]")); first = pg(near(7)); pc.wait_for_timeout(600)
    prun(f"game.player.teleport({nest[6]} + .5, {nest[7]}, {nest[8]} + .5); game.life.landed()"); came = puntil(f"({near(7)})?.[3] < 6", 14); prun(face(7, .4)); pc.wait_for_timeout(80); shot(pc, "05-spider"); check("one comes running", came or first[3] < 8, [first, pg(near(7))])
    dead = False; end = time.time() + 20; hits = 0
    while time.time() < end and not dead:
        d = pg(near(7) + "?.[3] ?? 99"); prun(face(7, .35))
        if d < 3.4: pc.mouse.click(640, 360); hits += 1; shot(pc, "06-spider-near") if hits == 1 else None
        pc.wait_for_timeout(200); dead = "silk" in str(pg("[...game.life.things.values()].map(t => t.item)")) or count(pg, "silk") > 0
        if pg("game.life.me.hp") < 9: say("/heal")
    check("a sword ends it, and it leaves silk", dead, [hits, pg(near(7)), pg("game.life.me.hp")]); say("/animal none")
    prun(f"game.player.teleport({nest[3]} + .5, {nest[4]} + .5, {nest[5]} + .5); game.life.landed()"); pc.wait_for_timeout(300); say("/heal"); pc.wait_for_timeout(500); prun("game.controls.pitch = -.1"); shot(pc, "07-nest")
    say("/animal bat 3"); check("a bat flies about", puntil(f"{kind(8)}.length > 0", 4) and puntil(f"{kind(8)}.some(([i, m]) => m.walked > 2)", 6)); prun(face(8, .2)); pc.wait_for_timeout(60); shot(pc, "08-bat")


def block(name):
    from playtest_online import block_ids
    return block_ids()[name]


if __name__ == "__main__":
    main(play, "w2", "survival", ("--test",))
