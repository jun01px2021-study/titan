"""The pictures of Spy's Rainy Rooftop: a blue night with warm windows, or a
soft grey and gold afternoon, both in the rain. The Spy is on small pictures of
his own, as he moves on the site; who stands on the far roofs shows only in the
lightning."""

import functools
import math

import numpy as np
from PIL import Image, ImageDraw

import clouds
import kit
import mix
import scenes
import spots
from arts.engineer_workshop import drawn
from arts.mann_co_warehouse import full
from pictures import EVERY
from scenes import spy_rooftop as theme

BASE = {
    "night": {"sky": ("#5f82ba", 0.75), "gap": ("#8fb0dc", 0.4)},
    "day": {"sky": ("#dfe2da", 1.35), "lamp": ("#ffb566", 0.12), "lamps": ("#ffc27a", 0.15), "glow": ("#ffc27a", 0.5)},
}
# The layer lamp-a: the windows and lamps by night, the low sun by day.
LAMPS = {
    "night": {"lamp": ("#ffa04c", 0.38), "lamps": ("#ffc27a", 0.8), "glow": ("#ffc06a", 1)},
    "day": {"gap": ("#ffdf9e", 1.3)},
}
FACE = {"night": ("#ffd2a0", 0.55), "day": ("#fff0d8", 0.35)}
FLASH = {"night": ("#dbe6ff", 0.5), "day": ("#f2f5ff", 0.6)}
SUIT = {"night": ("#ffe9e4", 1.05), "day": ("#ffe2dc", 0.98)}  # how light he is
# No wet place gives back more than this of a light.
MOST = {"lamp": 2, "gap": 0.6, "flash": 0.36}
FOG = {"night": ("#1a2c48", 900, 6500), "day": ("#b2ad98", 800, 6000)}
MIST = {"night": "#8ba3cc", "day": "#e4e8ea"}  # the same rain in the flash
# Of the clouds: dark, light, and the thin place low over the houses.
CLOUDS = {"night": ("#090f1a", "#212f47", "#5f7898"), "day": ("#5c6462", "#a3a69b", "#f2cb80")}
GAP = (-28, 9)  # where that place is: degrees to the left of the page's look, and up
QUALITY = {"hill": 72, "lamp-a": 64, "flash-1": 58}
SOFT = ("far",)
STILL = {"lamp-a": 0.9, "flash-1": 0}
BAKED = ("rain", "act")
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 0, 520, 560)}
CARDS = {"flash": ("flash-1", "act")}  # the lightning is behind him
# Where he stands in each still picture, and in which pose.
STANDS = {"page": "right", "banner": "middle", "phone": "middle", "tile": "middle"}
STILL_POSE = 4
# The sheets: cells side by side, how large a cell is, how far down it goes on.
ACROSS, CELL, BELOW = 6, 0.8, 130
# The burning end of the cigarette in each pose, in the pixels of the pass.
TIPS = {
    "left": ((249, 260), (201, 235), (166, 186), (158, 137), (154, 102), (155, 72), (152, 46), (155, 43), (148, 90), (150, 178), (222, 249), (251, 261)),
    "middle": ((252, 285), (198, 258), (160, 205), (152, 152), (148, 114), (151, 81), (148, 53), (151, 50), (142, 101), (143, 195), (222, 273), (253, 286)),
    "right": ((261, 241), (227, 220), (202, 176), (195, 129), (183, 96), (173, 68), (165, 43), (166, 40), (170, 85), (182, 169), (240, 233), (261, 242)),
}
HIDDEN = ((-226, -118), (-80, -18), (104, 164))  # the chimneys, from right to left
CASES = {"left": (89, 221), "middle": (80, 241), "right": (113, 215)}


def heaven(view, mode):
    """The clouds in linear light, and how high every pixel looks."""
    dark, light, thin = (mix.rgb(colour) for colour in CLOUDS[mode])
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    turn, high = math.radians(theme.TURN + GAP[0]), math.radians(GAP[1])
    to = np.array([math.cos(turn) * math.cos(high), math.sin(turn) * math.cos(high), math.sin(high)])
    far = np.degrees(np.arccos(np.clip(way @ to, -1, 1)))
    # Long flat banks, lit from the thin place.
    banks = clouds.deck(way, 210, 91, (140, 60), 260)
    folds = np.abs(clouds.deck(way, 330, 92, (20, 480), 150))
    side = banks - clouds.deck(way, 210, 91, (128, 72), 260)
    body = np.clip(0.5 - 0.15 * banks + 0.13 * (0.8 - folds) + 0.35 * side, 0, 1)[..., None]
    sky = dark * (1 - body) + light * body
    shine = np.exp(-((far / 17) ** 1.5)) + 0.45 * np.exp(-((far / 42) ** 2))
    sky = sky + thin * (shine * np.clip(0.75 - 0.22 * banks, 0.2, 1.3))[..., None] * (0.7 if mode == "night" else 0.8)
    # Rain hangs over the land, so its edge is soft.
    low = np.exp(-up / 0.09)[..., None] * 0.75
    return sky * (1 - low) + (mix.rgb(FOG[mode][0]) + thin * (shine * 0.3)[..., None]) * low, up


def torn(view, mode):
    """Low cloud that hangs before the others and moves."""
    way = clouds.above(theme, view)
    rag = clouds.deck(way, 260, 95, (700, 120), 230)
    cover = 0.5 * (1 - np.exp(-np.maximum(rag * 0.7 - 0.1, 0))) * np.clip(way[..., 2] / 0.12, 0, 1)
    tone = mix.rgb("#0d1729" if mode == "night" else "#5d6462") * (1 + 0.35 * np.clip(-rag, -0.6, 0.6))[..., None]
    return np.concatenate([mix.screen(tone, 1.1), cover[..., None]], -1).astype(np.float32)


def shone(view, layer, lamps):
    """The lamps on a layer, each with its colour where the wet mirrors it."""
    out = 0
    for name, lamp in lamps.items():
        light, most = view.light(layer, {name: lamp}), MOST.get(name, 1.5) * lamp[1]
        peak = np.maximum(light.max(-1, keepdims=True), 1e-5)
        out = out + light * (most * np.tanh(peak / most) / peak)
    return out


def land(view, lamps, mist, base=None):
    """The town and the roof before it in this light; with `base` only what
    the lamps add to that light."""
    out = None
    for layer in ("town", "roof"):
        if base is None:
            one = view.shown(layer, view.fog(layer, shone(view, layer, lamps), *mist))
        else:
            one = view.added(layer, view.fog(layer, shone(view, layer, base), *mist), thinned(view, layer, lamps, mist))
        if out is not None and base is not None:
            out = out * np.concatenate([np.ones_like(one[..., :3]), 1 - view.alpha(layer)], -1)
        out = one if out is None else mix.put(out, one)
    return out


def thinned(view, layer, lamps, mist):
    """Light that comes through the rain."""
    _, start, thick = mist
    return shone(view, layer, lamps) * np.exp(-np.maximum(view.depth(layer) - start, 0) / thick)


def watchers(view, mode):
    """The two on the far roofs, where nothing stands before them."""
    out = np.zeros((view.size[1], view.size[0], 4), np.float32)
    for layer in theme.WATCH:
        if layer not in view.names:
            continue
        light = {"flash": FLASH[mode], "sky": BASE[mode]["sky"]}
        one = view.shown(layer, view.light(layer, light) + mix.rgb(MIST[mode]) * 0.02 * view.alpha(layer))
        free = (view.depth(layer) < view.depth("town") + 30) * (1 - view.alpha("roof"))
        one[..., 3:] *= mix.blur(free.astype(np.float32)[..., 0], 0.5)[..., None]
        out = mix.put(out, one)
    return out


def layers(art, view, mode):
    """The clouds, the town and the roof, its lamps, the same as the lightning
    sees it; the rain and the Spy only for the still pictures."""
    sky, up = heaven(view, mode)
    out = {"sky": mix.screen(sky, 1.1), "far": torn(view, mode)}
    out["hill"] = land(view, BASE[mode], FOG[mode])
    out["lamp-a"] = land(view, LAMPS[mode], FOG[mode], BASE[mode])

    calm = kit.whole(out, {"lamp-a": 0.9})
    strike = mix.rgb("#cfdcff") * ((0.5 if mode == "night" else 1.1) * np.exp(-up / 0.3))[..., None]
    lit = mix.screen(sky * 1.3 + strike, 1.1)
    struck = BASE[mode] | LAMPS[mode] | {"flash": FLASH[mode]}
    lit = mix.put(lit, land(view, struck, (MIST[mode], FOG[mode][1], FOG[mode][2] * 1.6)))
    out["flash-1"] = mix.put(full(calm, np.concatenate([np.maximum(lit, calm), np.ones((*up.shape, 1))], -1)), watchers(view, mode)).astype(np.float32)
    out["rain"] = falling(view, mode)
    name = STANDS[view.name]
    out["act"] = stood(art, view, name, STILL_POSE, mode)
    return out


def falling(view, mode):
    """Rain in the still pictures, with its rings on the wet floor."""
    width, height = view.size
    page = np.zeros((height, width, 4), np.float32)
    for number, strong in ((0, 0.3), (1, 0.34)):
        tile = drops(number)
        times = (-(-height // tile.shape[0]), -(-width // tile.shape[1]), 1)
        page = mix.put(page, np.tile(tile, times)[:height, :width], strong)
    sheet = Image.new("L", (width * 2, height * 2))
    pen, random = ImageDraw.Draw(sheet), np.random.default_rng(8)
    for x, y, wide in random.random((90, 3)):
        x, y = 205 + 235 * x, (y - 0.5) * 400
        if x > 276 and any(low < y * 276 / x < high for low, high in HIDDEN):
            continue
        left, top, unit = (value * 2 for value in spots.on(theme, view, theme.here(x, y)))
        for reach in (1.2 + 4.5 * wide, 0.6 + 2.2 * wide):
            wide_, tall = reach * unit, reach * unit * theme.HIGH / math.hypot(x, theme.HIGH)
            pen.ellipse((left - wide_, top - tall, left + wide_, top + tall), outline=int(200 - 130 * wide), width=max(2, round(width / 900)))
    rings = mix.resize(np.asarray(sheet, np.float32) / 255, (width, height))[..., None]
    white = np.broadcast_to(mix.srgb(mix.rgb("#c4d6f2" if mode == "night" else "#ffffff")), (height, width, 3))
    return mix.put(page, np.concatenate([white, np.clip(rings, 0, 1) * 0.55], -1).astype(np.float32))


def drops(number):
    count, long, wide = ((150, 58, 1.0), (46, 120, 1.5))[number]
    return clouds.rain(512, count, long, wide, 170 + number)


# --- the Spy ---------------------------------------------------------------------


def foot(view, name):
    return spots.on(theme, view, theme.here(*theme.SPOTS[name][0]))


@functools.cache
def pose(view, name, number, mode):
    """One pose with his shadow on the floor and what the wet floor shows of
    him; as wide as the pass, but longer."""
    layer = f"{name}-{number}"
    lamps = BASE[mode] | LAMPS[mode] | {"face": FACE[mode]}
    lamps = {key: value for key, value in lamps.items() if key != "glow"}
    suit, bright = SUIT[mode]
    him = np.pad(view.shown(layer, view.light(layer, lamps) * mix.rgb(suit), bright), ((0, BELOW), (0, 0), (0, 0)))
    x, _, unit = foot(view, name)
    rows, columns = np.mgrid[0 : him.shape[0], 0 : him.shape[1]].astype(np.float32)
    # Where his shoes stand, from left to right.
    low = (rows * (him[..., 3] > 0.5)).max(0)
    shoes = np.flatnonzero(low > low.max() - 5 * unit)
    y = np.interp(np.arange(len(low)), shoes, low[shoes])
    y = mix.blur(np.tile(y.astype(np.float32), (3, 1)), 0.8 * unit)[1]
    # The mirrored picture, soft and gone after a little.
    back = np.clip(np.round(2 * y - rows), 0, him.shape[0] - 1).astype(int)
    mirror = np.take_along_axis(him, back[..., None], 0) * (rows > y - 1.5 * unit)[..., None]
    flat = mirror.copy()
    flat[..., :3] *= flat[..., 3:]
    flat = np.stack([mix.blur(flat[..., i], (3.5, 1.8)) for i in range(4)], -1)
    cover = flat[..., 3:]
    fade = np.clip(1 - (rows - y) / (26 * unit), 0, 1)[..., None] ** 1.3
    mirror = np.concatenate([flat[..., :3] / np.maximum(cover, 1e-3) * 0.8, cover * fade * 0.42], -1)
    under = np.exp(-(((columns - x) / (10 * unit)) ** 2) - ((rows - y + 0.6 * unit) / (2.2 * unit)) ** 2)
    shade = np.broadcast_to(mix.srgb(mix.rgb("#060a12" if mode == "night" else "#2b2a27")), him[..., :3].shape)
    page = np.concatenate([shade, under[..., None] * 0.62], -1)
    return mix.put(mix.put(page, mirror), him).astype(np.float32)


@functools.cache
def box(view, name):
    """What any pose reaches: left, top, width, height."""
    cover = np.max([pose(view, name, number, "night")[..., 3] for number in range(theme.POSES)], 0)
    rows, columns = np.where(cover > 0.02)
    left, top = max(0, columns.min() - 3), max(0, rows.min() - 3)
    return left, top, min(cover.shape[1], columns.max() + 4) - left, min(cover.shape[0], rows.max() + 4) - top


def cell(art, name, number, mode):
    view = art.view(f"spy-{name}")
    left, top, wide, tall = box(view, name)
    return pose(view, name, number, mode)[top : top + tall, left : left + wide]


def carried(art, view, name):
    """From the pixels of the box to those of a view: two rows of a matrix.
    All views have one eye, and he is small, so it is as good as exact."""
    alone = art.view(f"spy-{name}")
    x, y = theme.SPOTS[name][0]
    way = math.atan2(y, x)
    places = [theme.here(x - a * math.sin(way), y + a * math.cos(way), z) for a in (-16, 0, 16) for z in (0, 40, 80)]
    left, top, *_ = box(alone, name)
    source = np.array([(*np.subtract(spots.on(theme, alone, at)[:2], (left, top)), 1) for at in places])
    target = np.array([spots.on(theme, view, at)[:2] for at in places])
    return np.linalg.lstsq(source, target, rcond=None)[0].T


def stood(art, view, name, number, mode):
    """He himself on a still picture, with his cigarette and his case lit."""
    page, matrix = np.zeros((view.size[1], view.size[0], 4), np.float32), carried(art, view, name)
    page = drawn(page, cell(art, name, number, mode), matrix)
    left, top, *_ = box(art.view(f"spy-{name}"), name)
    grow = math.sqrt(abs(np.linalg.det(matrix[:, :2])))
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]]
    strong = 1 if mode == "night" else 0.7
    for spot, colour, near, wide, power in (
        (TIPS[name][number], "#ff7a2a", 2.0, 13, 1.0),
        (CASES[name], "#7fe6dc", 4, 26, 0.45),
    ):
        x, y = matrix @ (spot[0] - left, spot[1] - top, 1)
        far = np.hypot(columns - x, rows - y) / grow
        light = (np.exp(-((far / near) ** 2)) * 1.6 + np.exp(-far / wide * 2) * 0.3) * power * strong
        page = mix.put(page, mix.glow(light[..., None] * mix.rgb(colour)))
    return page


# --- the small pictures -------------------------------------------------------------


def plate(size, mode):
    """The nameplate: wet slate with the stripe of a suit; rings of rain on its
    right end, faint, as a long name reaches them."""
    width, height = size
    night = mode == "night"
    slate, rim, line = (mix.rgb(tone) for tone in (("#1b2433", "#8fa3c4", "#c8d4ea") if night else ("#c6c1b0", "#ffffff", "#8a7f66")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    grain = mix.noise(size, width * 0.3, height * 0.5, 5) * 0.2 + mix.noise(size, 30, 14, 6) * 0.08
    page = slate * (1.04 + grain + 0.12 * np.cos(rows / height * 3.1))[..., None]
    stripe = np.exp(-((((columns + rows * 0.22) % (width / 26) - width / 52) / 1.7) ** 2))
    page = page + (line - page) * (stripe * (0.022 if night else 0.3))[..., None]
    rings = np.zeros_like(rows)
    for x, y, reach in ((0.93, 0.62, 0.62), (0.83, 0.3, 0.34), (0.985, 0.18, 0.3)):
        far = np.hypot(columns - x * width, (rows - y * height) * 2.1) / (reach * height)
        for at, strong in ((1, 0.5), (0.68, 0.75), (0.36, 1)):
            edge = (far - at) * reach * height / 5
            rings += strong * (np.exp(-(edge**2)) - 0.55 * np.exp(-((edge - 1.6) ** 2)))
    page = page + (np.clip(rings, -1, 1) * (0.045 if night else 0.16))[..., None] * (rim if night else line * 1.6)
    side = np.minimum(np.minimum(rows, height - 1 - rows), np.minimum(columns, width - 1 - columns))
    page = page + (np.exp(-(((side - height * 0.035) / 2.5) ** 2)) * (0.2 if night else 0.4))[..., None] * (rim - page)
    return mix.screen(np.maximum(page, 0).astype(np.float32), 1.1)


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#d8e2f2", 3.4), "gap": ("#ffe2b0", 0.8), "flash": ("#e6ecff", 0.5), "screen": ("#8ff0e4", 1)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "screen", "#6fe0d4", 5, 0.8), "frame-light", 80, (264, 264))
    for number in (0, 1):
        art.save(drops(number), f"snow-{number}", 60)
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(plate((960, 240), mode), name, 86, EVERY[name])
        lit = layers(art, art.view("banner"), mode)
        art.save(art.middle(mix.put(lit["flash-1"], lit["act"]), "banner"), f"card-banner-{mode}", 60, (960, 240))
    for name in theme.SPOTS:
        left, top, wide, tall = box(art.view(f"spy-{name}"), name)
        size = (round(wide * CELL), round(tall * CELL))
        small = np.diag([1 / CELL, 1 / CELL, 1])
        ends = [[round((x - left) * CELL), round((y - top) * CELL)] for x, y in (*TIPS[name], CASES[name])]
        print(f"{name}: cell {size}, tips {ends[:-1]}, case {ends[-1]}")
        for view in ("page", "banner"):
            print(name, view, (carried(art, art.view(view), name) @ small).round(4).tolist())
        for mode in kit.MODES:
            cells = [mix.fit(cell(art, name, number, mode), size) for number in range(theme.POSES)]
            art.save(kit.cells(cells, size, ACROSS), f"spy-{name}-{mode}", 74)
