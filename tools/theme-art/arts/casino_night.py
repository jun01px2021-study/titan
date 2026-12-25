"""The pictures of the casino: warm lamps, a neon sign and rows of bulbs by
night, and the sun through the tall upper windows by day."""

import math

import numpy as np

import kit
import mix
import spots
from arts.mann_co_warehouse import full
from pictures import EVERY
from scenes import casino_night as theme
from tf_places import angles

GLOW = ("#ffffff", 1)
BASE = {
    "night": {"sky": ("#4a6da8", 0.5), "air": ("#3a5a9c", 0.06), "hall": ("#ffb870", 0.05)},
    "day": {"sky": ("#dfeaf6", 1.1), "air": ("#fff0dc", 0.2), "hall": ("#ffdcae", 0.14), "chandelier": ("#ffe2b8", 0.07), "bulbs": ("#ffe0a8", 0.06)},
}
# The layer lamp-a: the lamps by night, the sun by day.
LAMPS = {
    "night": {"hall": ("#ffbc78", 0.2), "chandelier": ("#ffcc8c", 0.17), "bulbs": ("#ffb654", 0.24), "air": ("#ffd2a0", 0.03)},
    "day": {"sun": ("#ffe2a8", 5), "air": ("#ffe6bc", 0.07)},
}
NEON = {"night": ("#ff3c34", 0.42), "day": ("#ff6a50", 0.1)}
SIGN = {"night": 1.9, "day": 1.5}  # how bright its letters are
WIN = {"night": ("#ffb040", 0.24), "day": ("#ffc24a", 0.2)}
BULBS = {"night": ("#ffc766", 1), "day": ("#ffd084", 0.75)}
OUT = {"night": [(0, "#0a1230"), (1, "#2c4a8c")], "day": [(0, "#7fbaf0"), (1, "#eef6fb")]}
CHASE = ("chase-a", "chase-b", "chase-c")
QUALITY = {"hill": 66, "lamp-a": 60, "neon": 64, **dict.fromkeys(CHASE, 60)}
SOFT = ("win",)
STILL = {"chase-b": 0.45, "chase-c": 0.2, "win": 0, "card": 0}
BAKED = ("act", "card")
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 170, 350, 560)}
CARDS = {"look": ("card",)}


def layers(art, view, mode):
    """The hall; its lamps or the sun; the neon sign; three rows of bulbs that
    shine in turn; the light of a win; what the canvas draws for the stills."""
    ones = np.ones((view.size[1], view.size[0], 1), np.float32)
    behind = mix.screen(mix.ramp(view.size, OUT[mode], 0.5))
    sign = sign_part(view)
    own = view.one("hall", "glow")

    def page(light):
        return np.concatenate([mix.put(behind, view.shown("hall", light)), ones], -1)

    dim = view.light("hall", BASE[mode]) + own * (1 - sign)
    lit = view.light("hall", together(mode)) + own * (1 - sign)
    out = {"hill": page(dim)}
    out["lamp-a"] = page(lit) if mode == "night" else full(out["hill"][..., :3], page(lit))
    letters = own * sign * SIGN[mode]
    air = kit.halo(letters, view.width / 260) * 0.5 + kit.halo(letters, view.width / 70) * 0.7
    out["neon"] = clear(view.added("hall", lit, view.light("hall", {"neon": NEON[mode]}) + letters + air * (1 if mode == "night" else 0.4)))
    for name, light in zip(CHASE, chase(view)):
        colour, strength = BULBS[mode]
        out[name] = mix.glow(light * mix.rgb(colour) * strength + np.maximum(light - 0.6, 0))
    out["win"] = clear(view.added("hall", lit, view.light("hall", {"win": WIN[mode], "bulbs": (WIN[mode][0], 0.4)}) + beacon(view)))
    out["act"] = view.shown("levers", view.light("levers", together(mode)))
    # The same with other bulbs and the light of a win, for the cards.
    other = mix.put(out["hill"][..., :3], out["lamp-a"])
    for name, strength in (("neon", 1), ("win", 0.6), ("chase-a", 0.2), ("chase-b", 0.6), ("chase-c", 1), ("act", 1)):
        other = mix.put(other, out[name], strength)
    out["card"] = np.concatenate([other, ones], -1)
    if view.name == "banner":
        art.save(out["card"], f"banner-look-{mode}", 66, (view.width // 2, view.height // 2))
    return out


def lighter(art, name):
    """A layer of light again with fewer steps of clearness, which weigh the most."""
    if name in art.saved:
        picture = np.asarray(art.saved[name], np.float32) / 255
        picture[..., 3] = np.round(picture[..., 3] * 51) / 51
        art.save(picture, name, 60)


def together(mode):
    """The lamps of the hall and those of lamp-a at once."""
    out = dict(BASE[mode])
    for name, (colour, strength) in LAMPS[mode].items():
        out[name] = (colour, strength + out.get(name, (0, 0))[1])
    return out


def clear(picture):
    """No light so faint that it only adds weight."""
    picture[..., 3] = np.clip((picture[..., 3] - 0.03) / 0.97, 0, 1)
    return picture


def sign_part(view):
    """1 where the neon sign is."""
    x, y, unit = spots.on(theme, view, theme.SIGN)
    rows, columns = np.mgrid[0 : view.height, 0 : view.width].astype(np.float32)
    inside = (np.abs(columns - x) < 162 * unit) & (np.abs(rows - y) < 42 * unit)
    return inside[..., None].astype(np.float32)


def dot(page, x, y, reach, strength):
    """A round soft light, only where it falls."""
    wide = math.ceil(reach * 5)
    left, top = max(0, int(x) - wide), max(0, int(y) - wide)
    part = page[top : max(0, int(y) + wide + 1), left : max(0, int(x) + wide + 1)]
    if part.size:
        rows, columns = np.mgrid[top : top + part.shape[0], left : left + part.shape[1]].astype(np.float32)
        far = ((columns - x) ** 2 + (rows - y) ** 2) / reach**2
        part += ((np.exp(-(far**1.5) * 0.8) * 1.6 + np.exp(-far / 5) * 0.28) * strength)[..., None]


def chase(view):
    """The light of every third bulb, three times: what stands before a bulb
    hides it."""
    pages = [np.zeros((view.height, view.width, 1), np.float32) for _ in CHASE]
    depth = view.depth("hall")[..., 0]
    lens = spots.on(theme, view, theme.SIGN)
    lens = lens[2] * away(view, theme.SIGN)
    for number, (at, size) in enumerate(theme.bulbs()):
        x, y, unit = spots.on(theme, view, at)
        if not (0 < unit and 2 < x < view.width - 3 and 2 < y < view.height - 3):
            continue
        near = depth[int(y) - 1 : int(y) + 2, int(x) - 1 : int(x) + 2].min()
        if near > lens / unit - 14:
            dot(pages[number % 3], x, y, size * unit * 1.15, 1)
    return pages


def away(view, place):
    """How far a place is along the look of a view."""
    asked = theme.VIEWS[view.name]
    way = angles((asked["pitch"], asked["yaw"], 0))[:, 0]
    return float((np.array(place) - asked["eye"]) @ way)


def beacon(view):
    """The light on top of the tall machine, lit."""
    page = np.zeros((view.height, view.width, 1), np.float32)
    (x, y, z), _, scale = theme.BIG
    left, top, unit = spots.on(theme, view, (x, y - 6 * scale, z + 72.6 * scale))
    dot(page, left, top, 5.6 * scale * unit, 0.8)
    return page * mix.rgb("#ff5a30") * 2


# --- what the canvas draws ----------------------------------------------------------


def places(name):
    """(hub, ball) of a machine's lever and the corners of its reels."""
    at, turn, scale = {"big": theme.BIG, **theme.SMALL}[name]
    spin = angles((0, turn, 0))
    return lambda x, y, z: spin @ (np.array((x, y, z)) * scale) + at


def lever(view, name, mode):
    """The lever of one machine, cut out, and where it is in the layer."""
    where = places(name)
    dots = [spots.on(theme, view, where(x, y, z)) for x in (-25.8, -16.8) for y in (4.6, 12.6) for z in (35.5, 64)]
    left, right = min(d[0] for d in dots) - 3, max(d[0] for d in dots) + 3
    top, bottom = min(d[1] for d in dots) - 3, max(d[1] for d in dots) + 3
    if right < 0 or left > view.width or bottom < 0 or top > view.height:
        return None
    left, top, right, bottom = max(0, int(left)), max(0, int(top)), min(view.width, int(right)), min(view.height, int(bottom))
    page = view.shown("levers", view.light("levers", together(mode)))
    return page[top:bottom, left:right], (left, top, right - left, bottom - top)


def levers(view, mode):
    """The levers of a view side by side, and where each one is."""
    found = {name: lever(view, name, mode) for name in ("big", *theme.SMALL)}
    found = {name: one for name, one in found.items() if one}
    sheet = np.zeros((max(p.shape[0] for p, _ in found.values()), sum(p.shape[1] + 2 for p, _ in found.values()), 4), np.float32)
    x = 0
    for name, (picture, at) in found.items():
        sheet[: picture.shape[0], x : x + picture.shape[1]] = picture
        if mode == "night":
            print(f"{view.name} {name}: lever at {at}, on the sheet at {x}; window {window(view, name)}")
        x += picture.shape[1] + 2
    return sheet


def window(view, name):
    """The corners of the part of its reels that shows."""
    where = places(name)
    dots = [spots.on(theme, view, where(x, y, z)) for x in (-12, 12) for y in (20, 28) for z in (25, 41.5)]
    x0, x1 = (int(f(d[0] for d in dots)) for f in (min, max))
    y0, y1 = (int(f(d[1] for d in dots)) for f in (min, max))
    x0, y0 = max(0, x0), max(0, y0)
    shines = view.one("hall", "glow")[y0:y1, x0:x1].sum(-1) > 0.25
    rows, columns = np.where(shines)
    if not len(rows):
        return []
    out = []
    for number in range(16):
        turn = 2 * math.pi * (number + 0.5) / 16
        best = np.argmax(columns * math.cos(turn) + rows * math.sin(turn))
        corner = (int(columns[best]) + x0, int(rows[best]) + y0)
        if corner not in out:
            out.append(corner)
    return out


def reels(view):
    """The unrolled reels of a red and a blue machine, sharp and in a blur."""
    page = mix.screen(view.one("reels", "glow"))
    across = page.shape[1] // 2
    out = []
    for skin in (page[:, :across], page[:, across:]):
        turned = skin[:512]
        blur = np.mean([np.roll(turned, by, 0) for by in range(-44, 45, 4)], 0)
        out += [skin, np.concatenate([blur, blur[: skin.shape[0] - 512]])]
    return np.concatenate(out, 1)


def plate(size, mode):
    """The nameplate: dark lacquer (cream by day) with brass hems and a row
    of bulbs that fades towards the name."""
    width, height = size
    night = mode == "night"
    paper, hem, gold = (mix.rgb(tone) for tone in (("#1a2238", "#b98a3e", "#ffc766") if night else ("#efe6d4", "#b98a3e", "#d59a35")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    cloth = mix.noise(size, 60, 60, 5) * 0.1 + mix.noise(size, 5, 5, 8) * 0.08
    page = paper * (1 + cloth)[..., None]
    # Card suits pressed into the right end, faint, as a long name reaches them.
    strong = 0.045 if night else 0.16
    for number, x in enumerate((0.73, 0.82, 0.91)):
        size = height * (0.2 if number == 1 else 0.17)
        cover = suit(number, (columns - x * width) / size, (rows - height * (0.47 if number == 2 else 0.5)) / size, size)
        page = page + (gold - page) * (cover * strong)[..., None]
    edge = np.minimum(np.minimum(rows, height - 1 - rows), np.minimum(columns, width - 1 - columns))
    page = page + (np.exp(-(((edge - height * 0.045) / 3.2) ** 2)) * 0.9)[..., None] * (hem - page)
    return mix.screen(np.maximum(page, 0).astype(np.float32), 1.1)


def suit(number, x, y, size):
    """How much a point is in a heart, a diamond or a spade, 0 to 1."""
    if number == 1:
        inside = 1 - (np.abs(x) / 0.72 + np.abs(y))
    else:
        up = y if number == 0 else -y
        shape = (x * 1.15) ** 2 + (-(up + 0.05) * 1.1 - np.abs(x * 1.15) ** 0.66 * 0.75) ** 2
        inside = 1 - np.sqrt(shape)
        if number == 2:
            foot = np.minimum(0.05 + np.maximum(y - 0.85, 0) * 0.42 - np.abs(x), np.minimum(y - 0.3, 1.4 - y))
            inside = np.maximum(inside, foot)
    return np.clip(inside * size * 0.8 + 0.5, 0, 1)


def ring(view, art):
    """The frame round the picture of a player, and the light of its bulbs."""
    lamps = {"sky": ("#e6e3e0", 0.9), "front": ("#fff4e4", 1.5), "bulb": ("#ffcf7e", 0.7), "glow": GLOW}
    art.save(view.shown("frame", view.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(view, "frame", "bulb", "#ffb84a", 6, 0.9), "frame-light", 80, (264, 264))


def turns(view):
    """The turns of a coin, next to each other."""
    shown = view.shown("coins", view.light("coins", {"sky": ("#ffd890", 0.7), "front": ("#ffe0a0", 1.15)}))
    cell = shown.shape[1] // theme.COINS
    top = (shown.shape[0] - cell) // 2
    return kit.cells([shown[top : top + cell, n * cell : (n + 1) * cell] for n in range(theme.COINS)], (80, 80), theme.COINS)


def art(art):
    """Every picture whose render is there, so one view can be drawn again alone."""
    kit.write(art)
    if art.has("frame"):
        ring(art.view("frame"), art)
    if art.has("coins"):
        art.save(turns(art.view("coins")), "coins", 84)
    if art.has("reels"):
        art.save(reels(art.view("reels")), "reels", 80)
    for name in ("neon", "win", "banner-neon", "banner-win"):
        for mode in kit.MODES:
            lighter(art, f"{name}-{mode}")
    for mode in kit.MODES:
        art.save(plate((960, 240), mode), f"plate-{mode}", 86, EVERY[f"plate-{mode}"])
        for view, name in (("page", "levers"), ("banner", "banner-levers")):
            if art.has(view):
                art.save(levers(art.view(view), mode), f"{name}-{mode}", 80)
