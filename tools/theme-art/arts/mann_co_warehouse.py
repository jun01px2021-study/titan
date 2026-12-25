"""The pictures of the Mann Co. warehouse: sun through high windows into dusty
air by day, swinging lamps over a dark aisle by night, and golden light out
of every crate that opens."""

import functools
import math

import numpy as np

import kit
import mix
import scenes
import spots
from pictures import EVERY
from scenes import mann_co_warehouse as theme
from tf_places import looking

BASE = {
    "night": {"sky": ("#4a6da8", 0.9), "air": ("#4a6da8", 0.16), "glow": ("#ff6a4a", 0.9)},
    "day": {"sky": ("#dfe9ee", 1.5), "air": ("#efeae0", 0.6), "glow": ("#ff5a3c", 1.3)},
}
# By night all lamps are at the one end of their swing, or at the other.
LAMPS = {"lamp-a": {"swing-l": ("#ffb768", 1.0)}, "lamp-b": {"swing-r": ("#ffb768", 1.0)}}
SUN = ("#ffdfa8", 1.0)
SHAFT = ("#ffe6bd", 0.13)
GOLD = {"night": ("#ffbd55", 0.7), "day": ("#ffbd55", 0.75)}
HAZE = {"night": ("#101a2a", 500, 6000), "day": ("#b9b3a4", 500, 6000)}
OUT = {"night": [(0, "#16294a"), (1, "#33527c")], "day": [(0, "#dbe8f0"), (1, "#f6f6ef")]}
# The light on what the canvas draws.
METAL = {
    "night": {"sky": ("#5f7fb0", 0.5), "front": ("#ffd9a8", 1.3)},
    "day": {"sky": ("#dfe8ee", 1.0), "front": ("#fff1da", 1.3)},
}
HATS = {"night": {"sky": ("#7f97c0", 0.9), "front": ("#ffd9a8", 2.0)}, "day": {"sky": ("#dfe8ee", 1.6), "front": ("#fff1da", 1.9)}}
BULB = {"night": ("#ffe2b0", 2), "day": ("#dfe6e4", 0.55)}
# These are pictures of the whole hall: at more than this only their weight grows.
QUALITY = {"hill": 66, "lamp-a": 60, "lamp-b": 60}
SOFT = ("gold-a", "gold-b", "gold-c")
STILL = {"gold-b": 0, "gold-c": 0, "card": 0}
BAKED = ("act", "card")
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 0, 420, 900)}
CARDS = {"swing": ("card",)}
# Which crate is open in a still picture, and which hat is over it.
SHOWN = {"page": ("a", "sombrero"), "banner": ("a", "beanie"), "phone": ("c", "beanie"), "tile": ("a", "viking")}
# The crates whose light is a layer: the middle one is behind a page's cards.
LIT = {"page": ("a", "b"), "banner": ("a", "b", "c")}
# In units of the hall: how wide the cell of a hat is, how high its middle is
# over the rim, and how much larger than the model a lamp is.
HAT_WIDE, RISE, LAMP_SIZE = 96, 50, 1.7
BEAM = (240, 240)

BLOCK, STEPS = 48, 8  # the cover of a light: its pixels and its steps


def full(under, light):
    """The light as a picture of the lit hall itself, with a cover of few
    steps: the same on the page, but a WebP of a third of the weight, as no
    plank is left in its cover."""
    height, width = under.shape[:2]
    lit = mix.put(under, light)
    need = ((lit - under) / np.maximum(1 - under, 0.02)).max(-1)
    rows, columns = -(-height // BLOCK), -(-width // BLOCK)
    big = np.pad(need, ((0, rows * BLOCK - height), (0, columns * BLOCK - width)), "edge")
    big = np.pad(big.reshape(rows, BLOCK, columns, BLOCK).max((1, 3)), 1, "edge")
    big = np.max([big[y : y + rows, x : x + columns] for y in range(3) for x in range(3)], 0)
    big = np.where(big < 0.03, 0, big * 1.05 + 0.02)
    cover = mix.resize(big, (columns * BLOCK, rows * BLOCK))[:height, :width, None]
    cover = np.clip(np.ceil(np.round(cover * STEPS, 2)) / STEPS, 0, 1)
    colour = np.where(cover > 0, np.clip(under + (lit - under) / np.maximum(cover, 0.1), 0, 1), 0)
    return np.concatenate([colour, cover], -1).astype(np.float32)


# --- the hall -------------------------------------------------------------------


def rays(view):
    """For each pixel the way of its look, one unit deep into the picture."""
    asked = scenes.view(theme, view.name)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])[:3, :3]
    width, height = view.size
    unit = math.tan(math.radians(asked["fov"]) / 2) * asked["over"] / (width / 2)
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    right, up = (columns + 0.5 - width / 2) * unit, (height / 2 - rows - 0.5) * unit
    way = right[..., None] * turn[:, 0] + up[..., None] * turn[:, 1] - turn[:, 2]
    return np.array(asked["eye"], np.float32), way.astype(np.float32)


def edge(value, soft):
    return np.clip(value / soft + 0.5, 0, 1)


def shafts(view, steps=72):
    """How much sunny air each look goes through, near and far in the hall."""
    small = (view.size[0] // 3, view.size[1] // 3)
    eye, way = rays(view)
    way, deep = mix.resize(way, small), mix.resize(view.depth("hall")[..., 0], small, sharp=True)
    yaw, pitch = math.radians(theme.SUN[0]), math.radians(theme.SUN[1])
    sun = (math.cos(pitch) * math.cos(yaw), math.cos(pitch) * math.sin(yaw), -math.sin(pitch))
    near, far = np.zeros(deep.shape, np.float32), np.zeros(deep.shape, np.float32)
    stops = np.geomspace(60, theme.LONG + 200, steps + 1)
    jitter = np.random.default_rng(3).random(deep.shape).astype(np.float32)
    for start, end in zip(stops[:-1], stops[1:]):
        t = start + (end - start) * jitter
        x, y, z = (eye[i] + way[..., i] * t for i in range(3))
        back = (theme.WALL - y) / -sun[1]
        at, high = x - sun[0] * back, z - sun[2] * back
        from_pillar = np.abs((at + theme.BAY / 2) % theme.BAY - theme.BAY / 2) - 22
        soft = 6 + back * 0.03
        lit = edge(from_pillar, soft) * edge(high - theme.SILL, soft) * edge(theme.HEAD - high, soft)
        lit = lit * (t < deep) * (np.abs(y) < theme.WALL) * (end - start) / 1000
        behind = np.clip((x - 650) / 500, 0, 1)
        near, far = near + lit * (1 - behind), far + lit * behind
    return [mix.resize(mix.blur(part, 1.6), view.size)[..., None] for part in (near, far)]


def layers(art, view, mode):
    """The hall; the lamps or the sun; the light of each open crate; what the
    canvas draws only in the stills."""
    plain = view.fog("hall", view.light("hall", BASE[mode]), *HAZE[mode])
    ones = np.ones((view.size[1], view.size[0], 1), np.float32)
    hill = mix.put(mix.screen(mix.ramp(view.size, OUT[mode], 0.7)), view.shown("hall", plain))
    out, lit = {"hill": np.concatenate([hill, ones], -1)}, plain
    if mode == "night":
        for name, lamps in LAMPS.items():
            more = view.light("hall", lamps)
            shown = mix.put(hill, view.shown("hall", plain + more))
            out[name], lit = np.concatenate([shown, ones], -1), plain + more
    else:
        eye, way = rays(view)
        behind = np.clip((eye[0] + way[..., :1] * view.depth("hall") - 650) / 500, 0, 1)
        sun, under = view.light("hall", {"sun": SUN}), hill
        for name, share, air in zip(LAMPS, (1 - behind, behind), shafts(view)):
            more = sun * share + air * mix.rgb(SHAFT[0]) * SHAFT[1]
            # The air shines before the windows too, where the hall ends.
            light = mix.put(under, view.added("hall", lit, more))
            out[name], lit = full(under, np.concatenate([light, ones], -1)), lit + more
            under = light
    under = mix.put(hill, out["lamp-a"])
    under = mix.put(under, out["lamp-b"])
    gold = {f"gold-{SHOWN[view.name][0]}": GOLD[mode]}
    # Only the light itself: it lies over the hall wherever the lamps are, so
    # it is measured with them half way.
    between = plain + sum(view.light("hall", lamps) for lamps in LAMPS.values()) / 2 if mode == "night" else lit
    for name in LIT.get(view.name, ()):
        light = view.added("hall", between, view.light("hall", {f"gold-{name}": GOLD[mode]}))
        # What nobody sees of it, far down the hall, is only weight.
        light[..., 3] = np.clip((light[..., 3] - 0.05) / 0.95, 0, 1)
        out[f"gold-{name}"] = light
    if view.name not in LIT:
        out["open"] = full(under, view.added("hall", lit, view.light("hall", gold)))
    out["act"] = act(art, view, mode)
    # The same with other light, for the cards to fade to and back: by night
    # the lamps at the other end, by day a cloud before the sun.
    other = plain + view.light("hall", LAMPS["lamp-a"]) if mode == "night" else plain
    other = view.shown("hall", other + view.light("hall", gold))
    out["card"] = mix.put(mix.put(hill, other), out["act"])
    if out["card"].shape[-1] == 3:
        out["card"] = np.concatenate([out["card"], ones], -1)
    if view.name == "banner":
        art.save(out["card"], f"banner-swing-{mode}", 66, (view.width // 2, view.height // 2))
    return out


# --- what the canvas draws, as living-warehouse-cast.ts does ------------------------


def lid_lights(number, mode):
    """The light on a lid: golden from below as soon as it is open."""
    lamps = dict(BASE[mode])
    if mode == "night":
        lamps |= {"swing-l": ("#ffb768", 0.5), "swing-r": ("#ffb768", 0.5)}
    else:
        lamps["sun"] = SUN
    if number:
        lamps |= {f"gold-{name}": GOLD[mode] for name in theme.OPEN}
    return lamps


def lid_box(name, view):
    """The part of a view that the lid of a crate moves in: (left, top,
    width, height)."""
    places = np.array([spots.on(theme, view, place)[:2] for place in theme.lid_box(name)])
    left, top = np.floor(places.min(0)).astype(int) - 2
    right, foot = np.ceil(places.max(0)).astype(int) + 2
    return left, top, right - left, foot - top


@functools.cache
def lid_page(lids, number, mode):
    """The three lids at one step, with room around them for a box that
    leaves the picture."""
    layer = f"lid-{number}"
    page = lids.shown(layer, lids.fog(layer, lids.light(layer, lid_lights(number, mode)), *HAZE[mode]))
    return np.pad(page, ((400, 400), (400, 400), (0, 0)))


def lid(view, name, number, mode, lids=None):
    """One lid as a picture of its box."""
    page = lid_page(lids or view, number, mode)
    left, top, wide, tall = lid_box(name, view)
    return page[top + 400 : top + 400 + tall, left + 400 : left + 400 + wide]


@functools.cache
def hats(art, mode):
    """All hats on one sheet, golden from below."""
    view = art.view("hats")
    page = view.shown("hats", view.light("hats", HATS[mode]))
    low = np.linspace(-0.1, 1, view.height)[:, None, None].clip(0, 1) ** 1.5
    page[..., :3] = np.clip(page[..., :3] * (1 + low * (0.5, 0.25, -0.35)) + low * (0.16, 0.09, 0), 0, 1)
    return page


def hat(art, name, mode):
    sheet = hats(art, mode)
    wide = sheet.shape[1] // len(theme.HATS)
    number = theme.HATS.index(name)
    return sheet[:, number * wide : (number + 1) * wide]


def beam():
    """Light that fans up out of a crate, its foot at the bottom."""
    width, height = BEAM
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    up, aside = 1 - rows / height, np.abs(columns + 0.5 - width / 2) / (width / 2)
    wide = 0.42 + 0.5 * up
    streak = 0.78 + 0.22 * np.cos(np.arctan2(columns - width / 2, (up + 0.75) * height) * 34)
    power = np.clip(1 - aside / wide, 0, 1) ** 0.8 * (1 - up) ** 1.4 * np.clip(up * 14, 0, 1) * streak
    out = np.ones((height, width, 4), np.float32) * (*mix.srgb(mix.rgb("#ffcf6a")), 1)
    out[..., 3] = power * 0.8
    return out


def cone():
    """The light of a lamp in the air under it, the lamp at the top."""
    width, height = 300, 300
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    down, aside = (rows + 1) / height, np.abs(columns + 0.5 - width / 2) / (width / 2)
    inside = np.clip((1 - aside / (0.06 + 0.86 * down)) * 2.2, 0, 1)
    out = np.ones((height, width, 4), np.float32) * (*mix.srgb(mix.rgb("#ffcd8c")), 1)
    out[..., 3] = mix.blur(inside * (1 - down) ** 1.6 * 0.55, 2)
    out[..., 3] *= np.clip((1 - down) * 8, 0, 1)
    return out


def cables(view, mode):
    """Thin and dark, from the roof to every lamp."""
    from PIL import Image, ImageDraw

    page = Image.new("L", view.size)
    for along in theme.LAMPS:
        x, y, unit = spots.on(theme, view, (along, swung(mode), theme.HUNG - theme.CABLE))
        if y > -view.size[1]:
            top = spots.on(theme, view, (along, 0, theme.HUNG))[:2]
            ImageDraw.Draw(page).line([*top, x, y], 255, max(1, round(unit * 2.2)))
    out = np.zeros((view.size[1], view.size[0], 4), np.float32)
    out[..., :3], out[..., 3] = 0.07, np.asarray(page) / 255
    return out


def swung(mode):
    """How far the lamps are to the left: by night as in the layer lamp-b."""
    return -theme.SWING if mode == "night" else 0


def lamps(art, view, mode):
    """The lamps at the end of their swing, as in the layer lamp-b."""
    sheet = art.view("lamp")
    lamp = sheet.shown("lamp", sheet.light("lamp", {**METAL[mode], "bulb": BULB[mode]}))
    page = cables(view, mode)
    side = swung(mode)
    for along in reversed(theme.LAMPS):
        x, y, unit = spots.on(theme, view, (along, side, theme.HUNG - theme.CABLE))
        if y < -view.size[1]:
            continue
        turn = math.asin(side / theme.CABLE) * -1
        scale = unit * LAMP_SIZE / 3.6
        if mode == "night":
            page = stamp(page, cone(), 520 * unit, x, y, turn, up=0.5)
        page = stamp(page, lamp, theme.LAMP[0] * scale, x, y, turn, up=0.2)
    return page


def stamp(page, picture, wide, x, y, turn=0.0, up=0.0):
    """A picture turned (radians, to the right) around the place that is `up`
    of its height over its middle."""
    from PIL import Image

    size = (max(2, round(wide)), max(2, round(wide * picture.shape[0] / picture.shape[1])))
    flat = mix.fit(picture, size)
    flat[..., :3] *= flat[..., 3:]
    parts = [Image.fromarray(flat[..., i]).rotate(math.degrees(turn), Image.Resampling.BICUBIC, expand=True) for i in range(4)]
    flat = np.stack([np.asarray(part) for part in parts], -1)
    flat[..., :3] /= np.maximum(flat[..., 3:], 1e-3)
    arm = up * size[1]
    x, y = x + math.sin(turn) * arm, y + math.cos(turn) * arm
    return laid(page, np.clip(flat, 0, 1), (x - flat.shape[1] / 2, y - flat.shape[0] / 2))


def laid(page, picture, at):
    """`mix.put` of a small picture, only where it lies."""
    left, top = int(at[0]), int(at[1])
    rows, columns = page.shape[:2]
    y0, y1 = max(top, 0), min(top + picture.shape[0], rows)
    x0, x1 = max(left, 0), min(left + picture.shape[1], columns)
    if y1 > y0 and x1 > x0:
        page = page.copy()
        page[y0:y1, x0:x1] = mix.put(page[y0:y1, x0:x1], picture[y0 - top : y1 - top, x0 - left : x1 - left])
    return page


def act(art, view, mode):
    """The lamps, all lids, and one crate open with a hat over it."""
    page = lamps(art, view, mode)
    lids = art.view(f"{view.name}-lids") if f"{view.name}-lids" in theme.VIEWS else view
    shown, wears = SHOWN[view.name]
    for name in sorted(theme.OPEN, reverse=True):
        number = len(theme.LIDS) - 1 if name == shown else 0
        left, top, *_ = lid_box(name, view)
        picture = lid(view, name, number, mode, lids)
        page = laid(page, picture, (left, top))
        if name != shown:
            continue
        x, y, unit = spots.on(theme, view, theme.on_crate(name, (0, 0, theme.TOP)))
        (x0, y0, _), (x1, y1, _) = (spots.on(theme, view, theme.on_crate(name, (16.6, side, 26))) for side in (22, -22))
        more = stamp(np.zeros_like(page), beam(), 170 * unit, x, y - 85 * unit)
        more = stamp(more, hat(art, wears, mode), HAT_WIDE * unit, x, y - RISE * unit)
        rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)
        rim = y0 + (columns - x0) * (y1 - y0) / (x1 - x0)
        more[..., 3] *= np.clip(rim - rows, 0, 1)
        page = mix.put(page, more)
    return page


# --- the small pictures ----------------------------------------------------------------


def plate(size, mode):
    """The nameplate: planks of a crate under an iron edge, with golden light
    from the right."""
    width, height = size
    night = mode == "night"
    dark, light = (mix.rgb(tone) for tone in (("#1d130c", "#4a3422") if night else ("#a8855c", "#dcc29a")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    grain = mix.noise(size, width * 0.9, 7, 5) * 0.4 + mix.noise(size, width * 0.25, 3, 6) * 0.25
    plank = np.floor(rows / height * 3)
    much = np.clip(0.55 + grain * 0.6 + (plank % 2) * 0.12 - 0.06, 0, 1)[..., None]
    page = dark * (1 - much) + light * much
    for seam in (1 / 3, 2 / 3):
        far = rows - height * seam
        page = page * (1 - 0.65 * np.exp(-((far / 2.4) ** 2)))[..., None]
        page = page + (0.12 * np.exp(-(((far - 4) / 2) ** 2)))[..., None] * light
    gold = np.exp(-((np.hypot((columns / width - 1.0) * 1.7, (rows / height - 1.0) * 0.6) / 0.5) ** 2))[..., None]
    page = page + gold * mix.rgb("#ffab45") * (0.5 if night else 0.4)
    for x in (0.02, 0.98):
        for y in (1 / 6, 1 / 2, 5 / 6):
            far = np.hypot(columns - x * width, rows - y * height) / (height * 0.03)
            cover = np.clip((1 - far) * 4, 0, 1)[..., None]
            page = page * (1 - 0.6 * np.exp(-((far / 1.6) ** 4)))[..., None] * (1 - cover) + dark * 1.6 * cover
    return mix.screen(page.astype(np.float32), 1.2)


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#e3dfd8", 0.8), "front": ("#fff4e4", 1.0)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    save_glow(art)
    art.save(beam(), "beam", 70)
    art.save(cone(), "cone", 60)
    lamp = art.view("lamp")
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(plate((960, 240), mode), name, 86, EVERY[name])
        art.save(hats(art, mode), f"hats-{mode}", 82, (theme.HAT[0] * len(theme.HATS), theme.HAT[1]))
        art.save(lamp.shown("lamp", lamp.light("lamp", {**METAL[mode], "bulb": BULB[mode]})), f"lamp-{mode}", 80, (75, 150))
        for view, scale in (("page", 0.78), ("banner", 0.92)):
            sheet = lid_sheet(art, view, mode, scale)
            art.save(sheet, f"{kit.PREFIX[view]}lids-{mode}", 70)


def lid_sheet(art, name, mode, scale):
    """Every lid at every step: a row a crate, all cells of a row alike."""
    view, lids, rows = art.view(name), art.view(f"{name}-lids"), []
    for crate in theme.OPEN:
        _, _, wide, tall = lid_box(crate, view)
        size = (round(wide * scale), round(tall * scale))
        rows.append(np.concatenate([mix.fit(lid(view, crate, i, mode, lids), size) for i in range(len(theme.LIDS))], 1))
        print(f"{name} lid {crate}: box {lid_box(crate, view)}, cell {size}")
    across = max(row.shape[1] for row in rows)
    return np.concatenate([np.pad(row, ((0, 0), (0, across - row.shape[1]), (0, 0))) for row in rows], 0)


def save_glow(art):
    """The light out of the crate at the frame's foot, over the frame."""
    ring = art.view("frame")
    art.save(kit.shine(ring, "frame", "bulb", "#ffb648", 6, 0.8), "frame-gold", 80, (264, 264))
