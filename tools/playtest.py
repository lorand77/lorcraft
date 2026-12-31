"""Plays the game in a real (headless) browser with real keys and clicks, checks milestone 1's features, and
saves pictures in shots/. Run: npm run playtest

It starts its own dev server on port 5199 (beside yours, if that runs: hence --bypass-lock and its own cache) and saves into a temporary folder, never into designs/ or data/.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
WORLD = "world" in sys.argv[1:]                # npm run playtest:world tests the generated world instead of the building ground
PORT = 5195 if WORLD else 5199
URL = f"http://localhost:{PORT}/"
GPU = ["--use-gl=angle", "--use-angle=gl", "--ignore-gpu-blocklist"]          # the VM's real graphics card
SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
fails = []


def check(name, ok, info=""):
    print(("ok    " if ok else "FAIL  ") + name + (f"   [{info}]" if info != "" else ""))
    if not ok:
        fails.append(name)


def play(page):
    g = lambda js: page.evaluate(f"() => {{ const game = window.game; return {js}; }}")
    run = lambda js: page.evaluate(f"() => {{ const game = window.game; {js} }}")
    kb, mouse = page.keyboard, page.mouse
    shot = lambda n: page.screenshot(path=SHOTS / f"{n}.png")
    wait = page.wait_for_timeout

    def look(yaw, pitch):
        run(f"game.controls.yaw = {yaw}; game.controls.pitch = {pitch};"); wait(80)

    def hold(key, ms):
        kb.down(key); wait(ms); kb.up(key); wait(60)

    def go(x, y, z):
        run(f"game.player.teleport({x}, {y}, {z});"); wait(80)

    page.goto(URL)
    page.wait_for_selector("html[data-ready]", state="attached", timeout=8000)
    check("page loads", page.get_attribute("html", "data-ready") == "1")
    print("graphics:", g("(() => { const gl = game.renderer.gl, e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' })()"))
    wait(300); shot("1-start")
    page.click("text=Play"); wait(300)
    check("Play takes the mouse", g("game.controls.locked"))

    # walking, jumping, looking around
    z0 = g("game.player.z"); hold("w", 1000); d = z0 - g("game.player.z")
    check("walking about 4 blocks a second", 3.2 < d < 5, round(d, 2))
    kb.down("Space"); wait(170); up = g("game.player.y"); kb.up("Space"); wait(700)
    check("jumping", up > 64.5 and abs(g("game.player.y") - 64) < .01, round(up, 2))
    y0 = g("game.controls.yaw"); mouse.move(700, 300); mouse.move(760, 330); wait(60)
    check("mouse looks around", g("game.controls.yaw") != y0)

    # placing and breaking with real clicks
    go(20.5, 64, 20.5); look(0, -.7); kb.press("4"); wait(120)
    hit = g("game.hit && [game.hit.x, game.hit.y, game.hit.z]")
    mouse.click(640, 360, button="right"); wait(120)
    check("right click places", g(f"game.world.get({hit[0]}, 64, {hit[2]})") != 0, hit)
    mouse.click(640, 360); wait(120)
    check("left click breaks", g(f"game.world.get({hit[0]}, 64, {hit[2]})") == 0)
    kb.press("z"); wait(80); a = g(f"game.world.get({hit[0]}, 64, {hit[2]})") != 0
    kb.press("z"); wait(80); b = g(f"game.world.get({hit[0]}, 64, {hit[2]})") == 0
    kb.press("y"); wait(80); c = g(f"game.world.get({hit[0]}, 64, {hit[2]})") != 0
    check("undo twice, redo once", a and b and c)
    check("the picture follows at once", g("game.world.dirty.size") == 0)

    # building mode
    kb.press("f"); wait(60); hold("Space", 700); y = g("game.player.y"); wait(500)
    check("F flies and stays up", y > 67 and g("game.player.y") > 67, round(y, 1))
    hold("Shift", 2200); check("flying down lands", not g("game.player.flying") and g("game.player.onGround"))

    # block picker
    kb.press("e"); wait(300); shot("2-blocks")
    page.keyboard.type("marble"); wait(120)
    check("search finds marble", page.locator(".cell:visible").count() == 6, page.locator(".cell:visible").count())
    page.locator(".cell:visible").first.click(); wait(300)
    check("picked block is in the hand", page.inner_text("#name") == "Marble", page.inner_text("#name"))
    check("mouse is back in the game", g("game.controls.locked"))

    # load the house, turn it, place it, change it, save it under a new name
    go(.5, 64, 12.5); look(0, -.35); kb.press("b"); wait(400)
    page.click("text=placeholder-house"); wait(500)
    check("loaded design is in the hand", g("!!game.held") and g("game.controls.locked"))
    mouse.move(640, 360); wait(60); look(0, -.35)                    # the way back from the list turned the view, further with every design in it
    kb.press("r"); wait(100); kb.press("r"); wait(100); kb.press("r"); wait(100); kb.press("r"); wait(80); mouse.wheel(0, 100); wait(150); shot("3-held")
    mouse.click(640, 360); wait(400)
    check("click places the design and marks it", g("!game.held") and g("game.corners.length") == 2, g("game.corners"))
    lo, hi = g("game.corners")
    door = [lo[0] + 4, lo[1] + 1, lo[2] + 7]
    check("the design stands in front of you", hi[2] < 12, [lo, hi])
    go(door[0] + .5, 64, door[2] + 3.5); look(0, -.1); wait(150)
    mouse.click(640, 360, button="right"); wait(150)
    check("right click opens the door", g(f"(game.world.get({door[0]},{door[1]},{door[2]}) >> 13) & 1") == 1)
    shot("4-door"); hold("w", 1500)
    check("walking in through the open door", g("game.player.z") < door[2] - .5 and abs(g("game.player.y") - 64) < .01, [round(g("game.player.z"), 2), round(g("game.player.y"), 2)])
    look(2.4, -.1); wait(150); shot("5-inside")
    kb.press("b"); wait(400); page.fill("input[placeholder^=Name]", "Zoë's test house"); page.click("text=Save design"); wait(500)
    shot("6-designs")
    names = page.evaluate("fetch('/api/designs').then(r => r.json()).then(l => l.map(d => d.name))")
    check("design saved as a file", "zoes-test-house" in names, names)
    page.click("text=Save design"); wait(150)
    check("saving over a design asks first", page.locator('text=Replace "zoes-test-house"?').count() == 1)
    kind = page.locator("select").first; was = kind.input_value(); kind.select_option("other"); page.click("text=Save design"); wait(150); shot("6b-other-kind")
    check("and says so when its kind would change", page.locator('text=and change it from').count() == 1); kind.select_option(was)
    kb.press("Escape"); wait(300)
    if not g("game.controls.locked"):
        page.click("text=Play"); wait(300)

    # marking a box by hand
    kb.press("x"); go(30.5, 64, 30.5); look(0, -.8); kb.press("c"); wait(60); look(1.2, -.6); kb.press("c"); wait(120)
    check("C marks two corners", "Marked" in page.inner_text("#hint"), page.inner_text("#hint"))
    size = lambda: g("(() => { const [a, b] = game.corners; return [0, 1, 2].map(i => Math.abs(a[i] - b[i]) + 1); })()")
    # moving its sides: the top from above, then the near side until it is behind you
    run("game.corners = [[28, 64, 20], [32, 64, 24]]; game.player.flying = true;"); go(30.5, 70, 22.5); look(0, -1.5)
    for _ in range(3): kb.press("r"); wait(40)
    kb.press("t"); wait(60); check("R and T move the top of the box", size() == [5, 3, 5], size())
    go(30.5, 64, 27.5); look(0, -.1)
    for _ in range(5): kb.press("r"); wait(40)
    check("the near side comes past you and stays the one that moves", g("game.corners") == [[28, 64, 20], [32, 66, 29]], g("game.corners"))
    look(0, .1); look(0, -.1); kb.press("t"); wait(60); check("after looking away it is the side in front of you", g("game.corners[0][2]") == 21, g("game.corners"))
    go(38.5, 70, 38.5); look(-.6, -.4); wait(150); shot("12-box"); run("game.player.flying = false;"); kb.press("x")
    check("X removes the marks", g("game.corners.length") == 0)

    # every shape once, for the eye
    page.evaluate("""async () => { const { textToCell } = await import('/src/world/blocks.ts'); const w = window.game.world;
      const row = ['oak_stairs[facing=north]','oak_stairs[facing=east]','oak_stairs[facing=north,half=top]','oak_slab','oak_slab[part=top]','oak_fence','oak_fence','oak_gate','oak_gate[open=yes]','glass_pane','iron_bars','spruce_door[facing=north]','torch','oak_log','oak_log[axis=x]','oak_log[axis=z]'];
      row.forEach((t, i) => w.set(-40 + i * 2 - (i === 6 ? 1 : 0), 64, -40, textToCell(t)));
      w.set(-18, 65, -40, textToCell('spruce_door[facing=north,part=upper]'));
      const all = ['grass','dirt','path','sand','gravel','clay','snow','ice','stone','cobblestone','mossy_cobblestone','stone_bricks','cracked_stone_bricks','sandstone','sandstone_bricks','marble','obsidian','oak_planks','birch_planks','spruce_planks','oak_log','birch_log','spruce_log','oak_leaves','birch_leaves','spruce_leaves','bricks','roof_tiles','thatch','plaster','plaster_ochre','glass','bookshelf','crate','coal_ore','copper_ore','iron_ore','gold_ore','silver_ore','nickel_ore','aluminium_ore','emerald_ore','diamond_ore','gold_block','silver_block','red_cloth','blue_cloth','yellow_cloth'];
      all.forEach((t, i) => { const x = -44 + (i % 12) * 3, y = 65 + Math.floor(i / 12) * 3; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) w.set(x + a, y + b, -46, textToCell(t)); });
      for (let x = -40; x < -34; x++) for (let z = -36; z < -32; z++) w.set(x, 63, z, textToCell('water'));
      for (let y = 64; y < 69; y++) w.set(-46, y, -36, textToCell('birch_log'));
      for (let x = -48; x < -43; x++) for (let z = -38; z < -33; z++) for (let y = 67; y < 71; y++) if (Math.hypot(x + 46, z + 36, y - 68.5) < 2.7 && !w.get(x, y, z)) w.set(x, y, z, textToCell('birch_leaves')); }""")
    run("game.player.flying = true;"); go(-26.5, 69, -28.5); look(0, -.12); wait(500); shot("7-blocks")
    go(-25.5, 66, -35.5); look(0, -.25); wait(300); shot("8-shapes")
    # doors: closed and open, single and double, from both sides; the handle is always away from the hinge
    page.evaluate("""async () => { const { textToCell } = await import('/src/world/blocks.ts'); const w = window.game.world;
      const doors = [[0, 'oak', 'left', 'no'], [2, 'birch', 'left', 'no'], [4, 'spruce', 'left', 'no'], [6, 'oak', 'left', 'no'], [7, 'oak', 'right', 'no'], [9, 'spruce', 'left', 'yes'], [11, 'birch', 'left', 'yes'], [12, 'birch', 'right', 'yes']];
      for (let x = -1; x < 14; x++) for (let y = 64; y < 67; y++) w.set(20 + x, y, -40, textToCell('plaster'));
      for (const [x, m, h, o] of doors) for (const [y, q] of [[64, 'lower'], [65, 'upper']]) w.set(20 + x, y, -40, textToCell(`${m}_door[facing=north,part=${q},open=${o},hinge=${h}]`)); }""")
    for name, x, z, yaw in (("12-doors", 23.5, -35.6, 0), ("12-doors-back", 23.5, -43.4, 3.1416), ("13-doors-open", 30.6, -35.6, .1)):
        go(x, 64, z); look(yaw, -.06); wait(350); shot(name)
    # a wall of half blocks, two in each place, with a single one in the middle: no side may be missing beside it (the owner's picture, 29 December)
    page.evaluate("""async () => { const { textToCell } = await import('/src/world/blocks.ts'); const w = window.game.world;
      for (let x = 0; x < 5; x++) for (let y = 64; y < 67; y++) w.set(40 + x, y, -40, textToCell(`stone_bricks_slab[part=${x === 1 && y === 66 ? 'bottom' : x === 3 && y === 66 ? 'top' : 'double'}]`)); }""")
    go(43.2, 65.2, -37.2); look(-.45, -.05); wait(350); shot("14-half-blocks")
    # the blocks for the owner's designs (29 December): glass, panes, carpet and cloth in twelve colours, barrels, hay, chains, pots, stairs and slabs
    page.evaluate("""async () => { const { textToCell, COLOURS, POTTED } = await import('/src/world/blocks.ts'); const w = window.game.world, set = (x, y, z, t) => w.set(60 + x, y, -40 + z, textToCell(t));
      COLOURS.forEach((c, i) => { set(i, 67, -4, `${c}_glass`); set(i, 66, -4, `${c}_cloth`); set(i, 64, 2, `${c}_carpet`); set(i, 64, -1, `${c}_glass_pane`); set(i, 65, -1, `${c}_glass_pane`); });
      for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) set(14 + x, 64 + y, -2, 'red_glass_pane'); set(13, 64, -2, 'stone'); set(17, 64, -2, 'stone');
      set(14, 64, -1, 'blue_glass_pane'); set(14, 65, -1, 'blue_glass_pane');
      set(14, 64, 1, 'barrel'); set(15, 64, 1, 'barrel[axis=x]'); set(16, 64, 1, 'barrel[axis=z]'); set(18, 64, 1, 'hay_bale'); set(19, 64, 1, 'hay_bale[axis=x]'); set(18, 65, 1, 'hay_bale[axis=z]');
      ['stone', 'plaster', 'plaster_ochre'].forEach((m, i) => { set(19 + i * 2, 64, -2, `${m}_stairs[facing=north]`); set(20 + i * 2, 64, -2, `${m}_slab`); });
      for (let x = 21; x < 25; x++) set(x, 67, 1, 'oak_planks'); for (const y of [65, 66]) set(21, y, 1, 'chain'); set(21, 64, 1, 'lantern[hang=ceiling]'); set(23, 66, 1, 'chain[axis=x]'); set(24, 66, 1, 'chain[axis=z]');
      POTTED.forEach((n, i) => { set(i, 64, 4, 'oak_planks'); set(i, 65, 4, `flower_pot[holds=${n}]`); }); }""")
    go(66, 66.2, -31); look(0, -.22); wait(400); shot("15-new-blocks"); go(79, 66, -34.5); look(0, -.2); wait(400); shot("15-new-blocks-2"); go(63, 65, -33.2); look(-.1, -.35); wait(350); shot("15-pots")
    # for vaults, tombs and ruins: a small tomb, a broken corner, and every block on its own
    page.evaluate("""async () => { const { textToCell, PAINTED } = await import('/src/world/blocks.ts'); const w = window.game.world, set = (x, y, z, t) => w.set(60 + x, y, -62 + z, textToCell(t));
      for (let x = 0; x < 9; x++) for (let z = 0; z < 7; z++) set(x, 63, z, (x + z) & 1 ? 'polished_limestone' : 'polished_basalt');
      for (let x = 0; x < 9; x++) { set(x, 64, 0, 'polished_limestone'); set(x, 65, 0, `painted_wall_${PAINTED[x % 5]}`); set(x, 66, 0, 'painted_wall_border'); set(x, 67, 0, 'polished_limestone_slab'); }
      for (const x of [0, 8]) for (let y = 64; y < 68; y++) set(x, y, 3, 'limestone_pillar');
      set(4, 64, 3, 'sarcophagus[facing=north,part=foot]'); set(4, 64, 2, 'sarcophagus[facing=north,part=head]'); set(2, 64, 2, 'chest[facing=south]'); set(6, 64, 2, 'chest[facing=east]'); set(1, 66, 1, 'cobweb'); set(7, 64, 4, 'cobweb');
      ['granite', 'basalt', 'limestone'].forEach((m, i) => { set(11 + i * 3, 64, 0, `polished_${m}`); set(11 + i * 3, 65, 0, `polished_${m}`); set(12 + i * 3, 64, 0, `polished_${m}_stairs[facing=north]`); set(13 + i * 3, 64, 0, `polished_${m}_slab`); });
      ['stone', 'limestone', 'marble'].forEach((m, i) => { for (let y = 64; y < 67; y++) set(12 + i * 2, y, -3, `${m}_pillar`); set(12 + i * 2, 64, 2, `${m}_pillar[axis=x]`); });
      for (let x = 21; x < 25; x++) for (let y = 64; y < 67; y++) if (x < 24 || y < 65) set(x, y, 0, (x * 3 + y) % 4 ? 'mossy_stone_bricks' : 'cracked_stone_bricks'); set(25, 64, 0, 'mossy_stone_bricks_stairs[facing=west]'); set(26, 64, 0, 'mossy_stone_bricks_wall'); set(27, 64, 0, 'mossy_stone_bricks_wall'); set(24, 65, 0, 'cobweb'); }""")
    go(64.5, 65.6, -55.6); look(0, -.22); wait(450); shot("17-tomb"); go(62.9, 65, -57.6); look(0, -.35); wait(350); shot("17-chest"); go(67, 66.4, -58); look(-.95, -.55); wait(350); shot("17-sarcophagus"); go(79.5, 66, -53.8); look(0, -.12); wait(400); shot("17-stones")
    # marble: the veins run on from block to block, over steps and slabs too
    page.evaluate("""async () => { const { textToCell } = await import('/src/world/blocks.ts'); const w = window.game.world, set = (x, y, z, t) => w.set(60 + x, y, -84 + z, textToCell(t));
      for (let x = 0; x < 9; x++) { for (let y = 64; y < 69; y++) set(x, y, 0, 'marble'); for (let z = 1; z < 7; z++) set(x, 63, z, 'marble'); } for (let z = 1; z < 5; z++) for (let y = 64; y < 67; y++) set(9, y, z, 'marble');
      for (let x = 1; x < 4; x++) set(x, 64, 1, 'marble_stairs[facing=north]'); for (let x = 5; x < 8; x++) set(x, 64, 1, 'marble_slab'); set(4, 64, 2, 'marble_pillar'); set(4, 65, 2, 'marble_pillar'); }""")
    go(63.6, 65.4, -76.4); look(.12, -.12); wait(400); shot("18-marble")
    # polished metal, and ores in a wall
    page.evaluate("""async () => { const { textToCell } = await import('/src/world/blocks.ts'); const w = window.game.world, set = (x, y, z, t) => w.set(60 + x, y, -20 + z, textToCell(t));
      ['copper', 'iron', 'nickel', 'steel', 'nickel_steel', 'silver', 'gold', 'diamond', 'emerald', 'coal'].forEach((m, i) => { set(i, 64, 0, `${m}_block`); for (let y = 65; y < 67; y++) set(i, y, 0, m === 'steel' || m === 'nickel_steel' ? 'stone' : `${m}_ore`); }); }""")
    go(65, 64.6, -15); look(0, -.05); wait(350); shot("16-metals")
    run("game.ui.show('blocks')"); wait(200); page.locator("#blocks h3:text-is('Colours'), h3:text-is('Colours')").first.scroll_into_view_if_needed(); wait(200); shot("15-picker"); run("game.ui.show('none')"); wait(100)
    go(-41.5, 65, -42.2); look(-.35, -.1); wait(300); shot("11-close")            # square pixels must be crisp here
    go(lo[0] + 14, 72, lo[2] + 16); look(-.75, -.42); wait(500); shot("9-house")
    n = g("(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 2000) { await new Promise(requestAnimationFrame); n++; } return n / 2; })()")
    print("frames per second here:", n, " faces drawn:", g("game.renderer.faces"))

    # the ground is still there after a reload
    wait(3600)
    page.reload(); page.wait_for_selector("html[data-ready='1']", state="attached", timeout=8000); wait(300)
    check("the ground survives a reload", g(f"game.world.get({door[0]},{door[1]},{door[2]})") != 0 and g("game.player.y") > 70)
    page.set_viewport_size({"width": 390, "height": 760}); wait(300); shot("10-phone-size")


def play_world(page):
    """Milestone 2: the generated world. Pictures w-*.png."""
    g = lambda js: page.evaluate(f"() => {{ const game = window.game; return {js}; }}")
    run = lambda js: page.evaluate(f"() => {{ const game = window.game; {js} }}")
    kb, wait = page.keyboard, page.wait_for_timeout
    shot = lambda n: page.screenshot(path=SHOTS / f"w-{n}.png")
    t = time.time(); page.goto(URL + "?world=lorcraft", timeout=20000)
    page.wait_for_selector("html[data-ready]", state="attached", timeout=20000)
    check("the world loads", page.get_attribute("html", "data-ready") == "1", f"{time.time() - t:.1f} s")

    def settle(limit=15):
        """Wait until all land around is there and drawn."""
        t = time.time()
        while time.time() - t < limit and not g("game.stream.around(game.player.x, game.player.z, game.settings.far - 2) && ![...game.world.dirty.values()].some(p => Math.hypot(p[0]*16+8-game.player.x, p[2]*16+8-game.player.z) < game.settings.far * 16 - 24)"):
            wait(50)
        return time.time() - t

    print(f"everything in view after {settle():.1f} s more"); shot("1-start")
    page.click("text=Play"); wait(200); page.mouse.move(640, 360); wait(60)
    check("standing on the ground at the start", g("game.player.onGround"), g("[game.player.x, game.player.y, game.player.z]"))
    run("game.player.flying = true; game.player.teleport(game.player.x, game.player.y + 34, game.player.z + 40); game.controls.yaw = 0; game.controls.pitch = -.45"); settle(); shot("2-village")
    n = g("(async () => { let n = 0, worst = 0, last = performance.now(); const t = last; while (performance.now() - t < 1500) { await new Promise(requestAnimationFrame); const q = performance.now(); worst = Math.max(worst, q - last); last = q; n++; } return [Math.round(n / 1.5), Math.round(worst)]; })()")
    print("frames per second, slowest picture (ms):", n, " faces:", g("game.renderer.faces"))
    for i, (k, pitch) in enumerate([("mine", 0), ("crater", -.62), ("geode", -.3), ("fossil", -.35)]):
        run(f"game.visit('{k}'); game.controls.pitch = {pitch}"); wait(300); settle()
        if k == "geode":
            run("const p = game.player, w = game.world; for (const [a, b] of [[0, 2], [2, 0], [-2, 0], [0, -2]]) { const c = [Math.floor(p.x) + a, Math.floor(p.y), Math.floor(p.z) + b]; if (!w.get(...c)) { w.apply([{ x: c[0], y: c[1], z: c[2], from: 0, to: game.hotbar[8] }]); break; } }"); wait(200)
        shot(f"3-{k}")

    # a shipwreck, from beside it under water and from above, and the cairn of a treasure
    run("game.visit('ship'); const p = game.player, s = game.maker.sites.closest('ship', p.x, p.z, 300); window.wreck = s; p.teleport(s.x - 11, s.y + 7, s.z + 12); game.controls.yaw = Math.atan2(11, 12); game.controls.pitch = -.2"); wait(300); settle(); check("one can see under water", g("game.renderer.under")); shot("7-ship")
    run("const p = game.player, s = window.wreck; p.teleport(s.x + 14, 76, s.z + 18); game.controls.yaw = Math.atan2(-14, 18); game.controls.pitch = -.5"); wait(200); settle(); shot("7-ship-above")
    run("game.visit('treasure'); const p = game.player, s = game.maker.sites.closest('treasure', p.x, p.z, 300); p.teleport(s.x + 4.5, game.maker.ground(s.x, s.z) + 3, s.z + 5.5); game.controls.yaw = Math.atan2(-4, 5); game.controls.pitch = -.3"); wait(300); settle(); shot("7-treasure")

    # a valley of tombs: a door from outside, on foot through the painted corridor, the chamber with a torch, and from the air
    run("game.visit('tombs'); const p = game.player; window.valley = game.maker.sites.closest('tombs', p.x, p.z, 200); window.tomb = game.maker.tombs(window.valley)[0]; const t = window.tomb, [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][t.way]; window.at = (a, k) => [t.x + dz * (a - t.door) + dx * (t.court + k) + .5, t.z - dx * (a - t.door) + dz * (t.court + k) + .5]"); wait(300); settle(); shot("8-tomb")
    run("const p = game.player, t = window.tomb, [x, z] = window.at(t.door + 1, -1); p.flying = false; p.teleport(x, t.y + 1, z); game.controls.yaw = t.way * Math.PI / 2; game.controls.pitch = -.05"); wait(300); settle(); shot("8-tomb-door")
    for turn, k in ((0, 16), (1, None), (0, 21), (1, None)):              # turn 1: to the right, as you walk in
        run(f"game.controls.yaw = (window.tomb.way + {turn}) * Math.PI / 2"); kb.down("w"); until = time.time() + 6
        goal = f"(() => {{ const p = game.player, t = window.tomb, [x, z] = window.at(0, {k or 0}), [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][t.way]; return (p.x - x) * dx + (p.z - z) * dz > .1; }})()" if k else f"(() => {{ const p = game.player, t = window.tomb, [x, z] = window.at({'7' if turn and not g('window.half') else '3'}, 0), [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][t.way]; return (p.x - x) * dz - (p.z - z) * dx < .3; }})()"
        while time.time() < until and not g(goal):
            wait(15)
        kb.up("w"); wait(120)
        if turn:
            run("window.half = true")
    check("one can walk from the door of a tomb to its chamber", g("(() => { const p = game.player, [x, z] = window.at(3, 21); return Math.hypot(p.x - x, p.z - z) < 1.6 && Math.abs(p.y - window.tomb.y - 1) < .1; })()"), g("[game.player.x, game.player.y, game.player.z, ...window.at(3, 21)]"))
    run("const p = game.player, t = window.tomb, [x, z] = window.at(7, 19); p.teleport(x, t.y + 1, z); game.controls.yaw = (t.way + 1) * Math.PI / 2; game.controls.pitch = -.2; const [a, b] = window.at(6, 21); game.world.apply([{ x: Math.floor(a), y: t.y + 1, z: Math.floor(b), from: 0, to: game.hotbar[8] }])"); wait(400); shot("8-tomb-chamber")
    run("const p = game.player, s = window.valley, t = window.tomb, [x, z] = window.at(t.door, -46); p.flying = true; p.teleport(x, t.y + 42, z); game.controls.yaw = t.way * Math.PI / 2; game.controls.pitch = -.6"); wait(300); settle(); shot("8-tomb-valley")

    # a ghost town: from the air, and its square
    run("game.visit('ghost'); const p = game.player, s = game.maker.sites.closest('ghost', p.x, p.z, 300); window.ghost = s; p.flying = true; p.teleport(s.x + 30, s.y + 24, s.z + 30); game.controls.yaw = -.785; game.controls.pitch = -.6"); wait(300); settle(); shot("9-ghost-town")
    found = g("(() => { const s = window.ghost, w = game.world, n = {}; for (let x = -34; x <= 34; x++) for (let z = -38; z <= 34; z++) for (let y = 0; y < 14; y++) { const c = w.get(s.x + x, s.y + y, s.z + z) & 1023; n[c] = (n[c] ?? 0) + 1; } return n; })()"); from playtest_online import block_ids; ids = block_ids(); of = lambda name: found.get(str(ids[name]), 0); check("a ghost town: moss, ivy, one chest, and not a single torch", of("chest") == 1 and of("ivy") > 10 and of("mossy_cobblestone") > 10 and of("torch") == 0, [of(q) for q in ("chest", "ivy", "mossy_cobblestone", "torch")])
    run("const s = window.ghost; game.player.teleport(s.x + .5, s.y + 2, s.z + 13); game.controls.yaw = 0; game.controls.pitch = -.05"); wait(300); settle(); shot("9-ghost-square")
    # an abandoned castle, from the air and from its yard
    run("game.visit('castle'); const p = game.player, s = game.maker.sites.closest('castle', p.x, p.z, 300); window.castle = s; p.flying = true; p.teleport(s.x - 26, s.y + 22, s.z + 26); game.controls.yaw = .785; game.controls.pitch = -.5"); wait(300); settle(); shot("9-castle")
    check("a castle stands there", g("(() => { const s = window.castle, w = game.world; let n = 0; for (let x = -16; x < 16; x++) for (let z = -16; z < 16; z++) for (let y = 4; y < 9; y++) n += w.get(s.x + x, s.y + y, s.z + z) ? 1 : 0; return n > 500; })()"))

    # the lost city, from the air, from the square and from the top of the big pyramid
    run("game.visit('city')"); wait(300); settle(); shot("6-city")
    run("const m = game.maker, p = game.player, s = m.sites.closest('city', p.x, p.z, 200); window.city = s; p.teleport(s.x + 62, s.y + 34, s.z + 62); game.controls.yaw = -.785; game.controls.pitch = -.5"); wait(200); settle(); shot("6-city-corner")
    run("const s = window.city, p = game.player; p.teleport(s.x + 18.5, s.y + 1, s.z + 18.5); game.controls.yaw = -.7; game.controls.pitch = .12"); wait(200); settle(); shot("6-city-square")
    run("const s = window.city, p = game.player; p.teleport(s.x, s.y + 13, s.z); game.controls.yaw = 2.6; game.controls.pitch = -.25"); wait(200); settle(); shot("6-city-top")
    run("const s = window.city, p = game.player; p.teleport(s.x + 24, s.y + 1, s.z + 23.5); game.controls.yaw = 2.4; game.controls.pitch = 0"); wait(200); settle(); shot("6-city-ruins")
    run("const s = window.city, p = game.player; p.teleport(s.x + 3.5, s.y + 1, s.z + 21); game.controls.yaw = -.12; game.controls.pitch = -.12"); wait(200); settle(); shot("6-city-foot")
    run("const s = window.city, p = game.player; p.teleport(s.x + 2.5, s.y + 1, s.z + 19); game.controls.yaw = 3.02; game.controls.pitch = -.2"); wait(200); settle(); shot("6-city-foot-small")

    # sights: the first place of each kind of land near the start, seen from the air
    for name in ["mountains", "desert", "spruce forest", "snowfield", "birch forest", "forest", "river", "beach"]:
        at = page.evaluate("""name => { const m = window.game.maker, s = m.sites.spawn(), o = { h: 0 }; const { BIOMES } = window.lm;
          for (let r = 40; r < 4000; r += 24) for (let a = 0; a < 6.28; a += 20 / r) { const x = Math.floor(s.x + r * Math.cos(a)), z = Math.floor(s.z + r * Math.sin(a));
            if (BIOMES[m.land.biome(m.land.at(x, z, o), x, z, 0)] === name && BIOMES[m.land.biome(m.land.at(x + 30, z, o), x + 30, z, 0)] === name) return [x, m.ground(x, z), z]; } return null; }""", name)
        if not at:
            print("no", name); continue
        run(f"game.player.flying = true; game.player.teleport({at[0]}, {at[1]} + 14, {at[2]}); game.controls.yaw = .8; game.controls.pitch = -.22"); wait(200); s = settle(); shot("4-" + name.replace(" ", "-")); print(f"   {name}: drawn after {s:.1f} s")

    # change something, go far away, come back, reload: it is still there
    run("const s = game.maker.sites.spawn(); game.player.teleport(s.x + .5, game.maker.ground(s.x, s.z + 6) + 1, s.z + 6.5); game.player.flying = false; game.controls.yaw = 0; game.controls.pitch = -.7"); wait(300); settle()
    kb.press("4"); wait(80); hit = g("[game.hit.x, game.hit.y + 1, game.hit.z]")
    page.mouse.click(640, 360, button="right"); wait(150)
    here = f"game.world.get({hit[0]},{hit[1]},{hit[2]})"
    check("building in the world", g(here) != 0, hit)
    run("game.player.flying = true; game.player.teleport(game.player.x + 900, 140, game.player.z)"); wait(500); settle(); check("far columns are forgotten", not g(f"game.world.ready({hit[0]}, {hit[2]})"), g("game.world.columns.size"))
    kb.press("z"); wait(100); check("undo far away does nothing", "too far" in page.inner_text("#notes"))
    run(f"game.player.teleport({hit[0]} + .5, {hit[1]} + 6, {hit[2]} + .5)"); wait(300); settle(); check("the block is still there after coming back", g(here) != 0)
    wait(3300); page.reload(); page.wait_for_selector("html[data-ready='1']", state="attached", timeout=20000); wait(300); settle(); check("and after a reload", g(here) != 0)

    # torches: digging in the dark
    page.click("text=Play"); wait(200); page.mouse.move(640, 360); run("game.visit('mine')"); wait(300); settle()
    dark = g("game.world.light(Math.floor(game.player.x), Math.floor(game.player.y), Math.floor(game.player.z))")
    run("game.controls.yaw = 2.4; game.controls.pitch = -.5"); wait(100); kb.press("9"); wait(60); page.mouse.click(640, 360, button="right"); wait(200)
    lit = g("game.world.light(Math.floor(game.player.x), Math.floor(game.player.y), Math.floor(game.player.z)) & 15")
    check("a torch lights up the mine", (dark & 15) < lit and lit > 8, [dark, lit]); shot("5-torch")
    kb.press("z"); wait(200); check("and taking it away makes it dark again", g("game.world.light(Math.floor(game.player.x), Math.floor(game.player.y), Math.floor(game.player.z))") == dark)

    # flying fast: does the land keep up?
    run("game.player.flying = true; game.player.teleport(game.player.x, 150, game.player.z); game.controls.yaw = 1; game.controls.pitch = -.3"); wait(300); settle()
    r = page.evaluate("""async () => { const g = window.game, p = g.player, cost = {};
      const time = (o, k) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t; const c = cost[k] ??= [0, 0]; c[0] = Math.max(c[0], Math.round(d)); c[1] += d; return r; }; };
      time(g.stream, 'update'); time(g.view, 'order'); time(g.view, 'put'); time(g.view, 'drop'); time(g.world, 'addColumn'); time(g.world, 'dropColumn'); time(g.renderer, 'draw'); time(g.renderer, 'castShadows'); setTimeout(() => { for (const k in cost) cost[k][1] = Math.round(cost[k][1]); console.log('cost', JSON.stringify(cost)); }, 4900);
      let worst = 0, slow = 0, n = 0, last = performance.now(), gap = 0; const t = last;
      while (performance.now() - t < 5000) { await new Promise(requestAnimationFrame); const q = performance.now(), d = q - last; last = q; n++; worst = Math.max(worst, d); if (d > 34) slow++; p.x += 24 * d / 1000; p.px = p.x; if (!g.stream.around(p.x, p.z, 4)) gap++; }
      return { fps: Math.round(n / 5), slowest: Math.round(worst), over34ms: slow, landMissingNearby: gap, memoryMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), columns: g.world.columns.size }; }""")
    print("flying 24 blocks a second:", r); check("the land keeps up with flying", r["landMissingNearby"] == 0)


def main():
    SHOTS.mkdir(exist_ok=True)
    data = Path(tempfile.mkdtemp(prefix="lorcraft-test-"))
    shutil.copytree(ROOT / "designs", data / "designs")
    server = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "--bypass-lock"], cwd=ROOT, env={**os.environ, "PORT": str(PORT), "LORCRAFT_DATA": str(data)}, stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(URL, timeout=1); break
            except OSError:
                time.sleep(.1)
        with sync_playwright() as p:
            b = p.chromium.launch(args=SOFT if os.environ.get("SOFT") else GPU)
            page = b.new_page(viewport={"width": 1280, "height": 720})
            page.set_default_timeout(5000)
            problems = []
            page.on("console", lambda m: problems.append(m.text) if m.type in ("error", "warning") else None)
            page.on("console", lambda m: print("   [slowest ms, total ms in 5 s]", m.text) if m.text.startswith("cost") else None)
            page.on("pageerror", lambda e: problems.append(str(e)))
            page.on("dialog", lambda d: d.accept())
            try:
                (play_world if WORLD else play)(page)
            except Exception as e:
                page.screenshot(path=SHOTS / "failed.png"); check("the test ran to the end", False, str(e)[:600])
            check("no errors in the browser console", not problems, problems[:4] or "")
            b.close()
    finally:
        server.terminate(); server.wait(); shutil.rmtree(data)
    print("\nALL OK" if not fails else f"\n{len(fails)} FAILED: {fails}")
    raise SystemExit(bool(fails))


main()
