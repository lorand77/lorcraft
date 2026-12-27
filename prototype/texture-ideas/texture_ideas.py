"""Texture style ideas for LorCraft's most-seen blocks (grass, dirt, stone).

Writes texture-ideas.png next to this file: each style as tiled patches (3x3 copies, so repeats show)
and as a small block scene.
  A. Now: the viewer's home-made 16x16 textures (noise + blotches).
  C. Shaded pixel art 32x32: clumps, pebbles, cracks and grass blades lit from the top-left (style_b).
  E. Classic 16x16: flat speckles in one colour family per block (no grey in dirt), closer to the usual
     block-game feel but our own colours and patterns.
  F. The classic style at 32x32.
style_b(16) and style_photo() (the Realistic photo set) were shown in an earlier version and are kept for reference.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
MC = HERE.parents[2] / "PROJECTS" / "minecraft"
sys.path.insert(0, str(MC / "scripts"))
import procedural_textures as pt  # noqa: E402


# ---------------------------------------------------------------- helpers
def vnoise(S, cells, rng):
    """Tileable value noise, S x S, with `cells` random values per side (smooth interpolation)."""
    g = rng.random((cells, cells))
    t = (np.arange(S) + .5) * cells / S
    i0 = np.floor(t).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = t - np.floor(t)
    f = f * f * (3 - 2 * f)
    a = g[i0][:, i0] * (1 - f)[None, :] + g[i0][:, i1] * f[None, :]
    b = g[i1][:, i0] * (1 - f)[None, :] + g[i1][:, i1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]


def fbm(S, rng, octaves=((2, .5), (4, .3), (8, .2))):
    return sum(w * vnoise(S, c, rng) for c, w in octaves if c <= S)


def norm(h):
    return (h - h.min()) / (h.max() - h.min() + 1e-9)


def blob(h, S, rng, n, rmin, rmax, amount):
    """Raise round blobs (wrapping) in height field h."""
    yy, xx = np.mgrid[0:S, 0:S] + .5
    for _ in range(n):
        cx, cy, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(rmin, rmax)
        dx = (xx - cx + S / 2) % S - S / 2
        dy = (yy - cy + S / 2) % S - S / 2
        d = np.hypot(dx, dy)
        h += amount * np.clip(1 - d / r, 0, 1) ** .6
    return h


def crack(h, S, rng, n, length, depth):
    """Carve random-walk cracks into h."""
    for _ in range(n):
        x, y = rng.uniform(0, S), rng.uniform(0, S)
        ang = rng.uniform(0, 2 * np.pi)
        for _ in range(length):
            h[int(y) % S, int(x) % S] -= depth
            ang += rng.uniform(-.6, .6)
            x, y = x + np.cos(ang), y + np.sin(ang)
    return h


def pixel_art(h, palette, S, rng, relief=.06, jitter=.04, colour_field=None):
    """Height field -> palette image: base shade from height, one step lighter on top-left slopes, darker on
    bottom-right slopes (light from the top-left)."""
    pal = np.array(palette, float)
    n = len(pal)
    v = norm(h) * .7 + .15 + rng.uniform(-jitter, jitter, (S, S))
    if colour_field is not None:
        v = v + colour_field
    idx = np.clip((v * n).astype(int), 0, n - 1)
    slope = h - np.roll(np.roll(h, 1, 0), 1, 1)        # this pixel minus its top-left neighbour
    idx = np.where(slope > relief, idx + 1, idx)
    idx = np.where(slope < -relief, idx - 1, idx)
    idx = np.clip(idx, 0, n - 1)
    img = pal[idx]
    return Image.fromarray(np.dstack([img, np.full((S, S), 255)]).astype(np.uint8), "RGBA")


DIRT = [(72, 48, 32), (96, 66, 44), (118, 83, 56), (138, 99, 68), (158, 117, 82), (176, 136, 98)]
GRASS = [(52, 92, 36), (68, 115, 44), (86, 138, 54), (104, 158, 62), (126, 178, 74), (150, 196, 92)]
STONE = [(84, 84, 86), (102, 102, 104), (118, 118, 120), (132, 132, 134), (148, 148, 150), (166, 166, 168)]


def style_b(S):
    rng = np.random.default_rng(7)
    k = S / 16
    T = {}
    # dirt: soft lumps, a few small stones and dark root/hole specks
    h = fbm(S, rng, ((4, .5), (8, .3), (16, .2))) * .5
    h = blob(h, S, rng, int(22 * k * k), .8 * k, 1.6 * k, .18)
    dirt = pixel_art(h, DIRT[:5], S, rng, relief=.07, jitter=.06)
    a = np.asarray(dirt).copy()
    for _ in range(int(2 * k * k)):                   # pebbles: grey with a light top-left pixel
        x, y = rng.integers(S), rng.integers(S)
        r = max(1, int(k))
        for dy in range(r + 1):
            for dx in range(r + 1):
                c = (150, 140, 128) if dx + dy < r else (98, 90, 82)
                a[(y + dy) % S, (x + dx) % S, :3] = c
    for _ in range(int(4 * k * k)):                   # dark specks
        a[rng.integers(S), rng.integers(S), :3] = DIRT[0]
    T["dirt"] = Image.fromarray(a, "RGBA")

    # grass top: many short raised blades (light tip, dark base) over a patchy colour field
    h = fbm(S, rng) * .5
    for _ in range(int(40 * k * k)):
        x, y = rng.uniform(0, S), rng.uniform(0, S)
        ln = rng.integers(2, 4) * k
        dx = rng.uniform(-.5, .5)
        for i in range(int(ln)):
            h[int(y - i) % S, int(x + dx * i) % S] += .12 + .06 * i / ln
    T["grass_top"] = pixel_art(h, GRASS[1:], S, rng, relief=.08,
                               colour_field=(vnoise(S, 2, rng) - .5) * .15)

    # grass side: dirt with an uneven grass fringe and a few strands hanging lower
    side = np.asarray(T["dirt"]).copy()
    top = np.asarray(T["grass_top"])
    depth = 2.5 * k + vnoise(S, 4, rng)[0] * 2.5 * k
    for x in range(S):
        d = int(depth[x]) + (int(1.5 * k) if rng.random() < .15 else 0)
        side[:d, x] = top[:d, x]
        side[d, x, :3] = GRASS[0]                     # dark edge under the grass
        if d + 1 < S:
            side[d + 1, x, :3] = DIRT[1]              # shadow on the dirt
    T["grass_side"] = Image.fromarray(side, "RGBA")

    # stone: broad slabs with cracks and a few lighter mineral flecks
    h = fbm(S, rng, ((2, .4), (4, .35), (8, .25))) * .8
    h = crack(h, S, rng, max(1, int(1.5 * k)), int(5 * k), .12)
    st = np.asarray(pixel_art(h, STONE[1:], S, rng, relief=.06, jitter=.07)).copy()
    for _ in range(int(3 * k * k)):
        st[rng.integers(S), rng.integers(S), :3] = STONE[-1]
    T["stone"] = Image.fromarray(st, "RGBA")
    return T


# classic: closer to the usual block-game feel (flat, speckled, one hue per block), but our own colours and patterns
DIRT_C = [(84, 57, 38), (106, 73, 49), (128, 90, 62), (146, 105, 73), (166, 121, 85), (186, 138, 98)]
GRASS_C = [(64, 112, 40), (82, 134, 50), (98, 152, 58), (114, 168, 66), (132, 184, 78), (152, 200, 94)]
STONE_C = [(96, 96, 98), (110, 110, 112), (122, 122, 124), (134, 134, 136), (146, 146, 148), (160, 160, 162)]


def speckle(S, palette, rng, base_idx, spread, clusters, seed_scale=4):
    """Mostly the middle shades with soft patches, plus small 1-3 px clusters of darker and lighter shades."""
    pal = np.array(palette, float)
    n = len(pal)
    v = base_idx + (vnoise(S, seed_scale, rng) - .5) * spread + rng.normal(0, .55, (S, S))
    idx = np.clip(np.rint(v), 1, n - 2).astype(int)
    for _ in range(clusters):
        x, y = rng.integers(S), rng.integers(S)
        dark = rng.random() < .55
        c = 0 if dark else n - 1
        for _ in range(rng.integers(1, 4)):
            idx[y % S, x % S] = c
            x, y = x + rng.integers(-1, 2), y + rng.integers(0, 2)
    img = pal[idx]
    return Image.fromarray(np.dstack([img, np.full((S, S), 255)]).astype(np.uint8), "RGBA")


def style_classic(S):
    rng = np.random.default_rng(11)
    k = (S / 16) ** 2
    T = {"dirt": speckle(S, DIRT_C, rng, 2.4, 1.2, int(22 * k)),
         "grass_top": speckle(S, GRASS_C, rng, 2.6, 1.4, int(26 * k)),
         "stone": speckle(S, STONE_C, rng, 2.5, 2.0, int(14 * k), seed_scale=max(2, S // 8))}
    side = np.asarray(T["dirt"]).copy()
    top = np.asarray(T["grass_top"])
    u = S / 16
    for x in range(S):
        d = int(round((3 + rng.integers(0, 2)) * u))
        if rng.random() < .2:
            d += int(round(rng.integers(1, 3) * u))      # a strand hanging lower
        side[:d, x] = top[:d, x]
        side[d - 1, x, :3] = GRASS_C[0]                    # darker green tip
    T["grass_side"] = Image.fromarray(side, "RGBA")
    return T


def style_photo(size=64):
    def load(name, crop=1.0):
        im = Image.open(MC / "assets" / "ambientcg" / f"{name}_Color.jpg").convert("RGB")
        w = int(im.width * crop)
        return im.crop((0, 0, w, w)).resize((size, size), Image.LANCZOS).convert("RGBA")
    T = {"dirt": load("Ground048", .5), "stone": load("Rock022", .5)}
    g = np.asarray(load("Grass004", .5)).astype(float)
    g[..., :3] *= np.array([96, 138, 58]) / g[..., :3].reshape(-1, 3).mean(0)
    T["grass_top"] = Image.fromarray(np.clip(g, 0, 255).astype(np.uint8), "RGBA")
    side = np.asarray(T["dirt"]).copy()
    top = np.asarray(T["grass_top"])
    rng = np.random.default_rng(3)
    for x in range(size):
        d = int(size * .22 + rng.uniform(0, size * .08))
        side[:d, x] = top[:d, x]
    T["grass_side"] = Image.fromarray(side, "RGBA")
    return T


# ---------------------------------------------------------------- drawing
def face(tex, A, B, size, origin, f):
    S = tex.width
    t = Image.eval(tex.convert("RGB"), lambda v: int(min(255, v * f))).convert("RGBA")
    det = A[0] * B[1] - A[1] * B[0]
    ia, ib = B[1] / det * S, -B[0] / det * S
    ic, id_ = -A[1] / det * S, A[0] / det * S
    ox, oy = origin
    data = (ia, ib, -(ia * ox + ib * oy), ic, id_, -(ic * ox + id_ * oy))
    out = t.transform(size, Image.AFFINE, data, resample=Image.NEAREST, fillcolor=(0, 0, 0, 0))
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon([origin, (ox + A[0], oy + A[1]), (ox + A[0] + B[0], oy + A[1] + B[1]),
                               (ox + B[0], oy + B[1])], fill=255)
    out.putalpha(Image.composite(out.getchannel("A"), Image.new("L", size, 0), m))
    return out


def scene(T, W=56, rotate=False):
    """A small hillside: stone at the bottom, dirt, grass on top, one step up."""
    blocks = []
    for x in range(5):
        for z in range(5):
            top = 3 if x + z < 4 else 2
            for y in range(top):
                kind = "stone" if y == 0 else "dirt"
                blocks.append((x, y, z, kind, kind))
            blocks.append((x, top, z, "grass_top", "grass_side"))
    blocks = [b for b in blocks if not (b[0] >= 3 and b[2] >= 3 and b[1] >= 1)]   # a dug-out corner
    H = int(W * .6)
    size = (W * 6, W * 6)
    ox, oy = size[0] // 2, H * 5
    proj = lambda x, y, z: (ox + (x - z) * W / 2, oy + (x + z) * W / 4 - y * H)  # noqa: E731
    occ = {b[:3] for b in blocks}
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    for x, y, z, top, side in sorted(blocks, key=lambda b: (b[0] + b[2], b[1])):
        side_tex = T["dirt"] if side == "grass_side" and (x, y + 1, z) in occ else T[side]
        top_tex = T[top]
        if rotate:                                   # random 90-degree turn / mirror per block
            rr = np.random.default_rng(x * 73 + y * 19 + z * 7)
            top_tex = top_tex.rotate(90 * int(rr.integers(4)))
            if side != "grass_side":
                side_tex = side_tex.transpose(Image.FLIP_LEFT_RIGHT) if rr.random() < .5 else side_tex
        for tex, A, B, org, f, hidden in [
                (top_tex, (W / 2, W / 4), (-W / 2, W / 4), proj(x, y + 1, z), 1.0, (x, y + 1, z) in occ),
                (side_tex, (W / 2, W / 4), (0, H), proj(x, y + 1, z + 1), .8, (x, y, z + 1) in occ),
                (side_tex, (W / 2, -W / 4), (0, H), proj(x + 1, y + 1, z + 1), .62, (x + 1, y, z) in occ)]:
            if not hidden:
                img.alpha_composite(face(tex, A, B, size, org, f))
    return img.crop(img.getbbox())


def tiled(tex, n=3, px=210):
    S = tex.width
    big = Image.new("RGBA", (S * n, S * n))
    for i in range(n):
        for j in range(n):
            big.paste(tex, (i * S, j * S))
    return big.resize((px, px), Image.NEAREST)


def main():
    home = pt.make_textures()
    styles = [("A. Now (home-made 16x16)", {k: home[k] for k in ("grass_top", "grass_side", "dirt", "stone")}, False),
              ("C. Shaded pixel art 32x32 (last proposal)", style_b(32), False),
              ("E. Classic 16x16: speckled, one colour family per block (hillside: random rotation)",
               style_classic(16), True),
              ("F. Classic 32x32: the same with finer speckles (hillside: random rotation)",
               style_classic(32), True)]
    names = ["grass_top", "grass_side", "dirt", "stone"]
    font = ImageFont.load_default(size=18)
    big = ImageFont.load_default(size=26)
    px, gap, sc_w = 210, 16, 380
    row_h = px + 70
    W = 30 + len(names) * (px + gap) + sc_w
    out = Image.new("RGB", (W, 70 + len(styles) * row_h), (236, 240, 244))
    d = ImageDraw.Draw(out)
    d.text((30, 18), "LorCraft texture styles: grass top, grass side, dirt, stone (3x3 tiles) and a hillside",
           fill=(25, 25, 25), font=big)
    for r, (title, T, rot) in enumerate(styles):
        y = 70 + r * row_h
        d.text((30, y), title, fill=(25, 25, 25), font=font)
        for i, n in enumerate(names):
            out.paste(tiled(T[n], 3, px), (30 + i * (px + gap), y + 28))
        sc = scene(T, rotate=rot)
        sc.thumbnail((sc_w - 20, px + 30), Image.LANCZOS)
        out.paste(sc, (30 + len(names) * (px + gap) + 10, y + 22), sc)
    dst = HERE / "texture-ideas.png"
    out.save(dst)
    print("wrote", dst, out.size)


if __name__ == "__main__":
    main()
