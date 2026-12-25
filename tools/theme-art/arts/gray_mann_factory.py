"""The pictures of Gray Mann's Factory: a cold blue hall with the melting pot
glowing in it by night, pale light from the roof on dusty brick by day."""

import math

import numpy as np

import kit
import mix
import spots
from pictures import EVERY
from scenes import gray_mann_factory as theme

BASE = {
    "night": {"sky": ("#3c6470", 0.6), "air": ("#4f8c98", 0.2), "glow": ("#ffc070", 0.9)},
    "day": {"sky": ("#dfe6ea", 1), "air": ("#e6edea", 0.75), "glow": ("#ffd9a8", 0.7)},
}
FIRE = {"night": ("#ff7f2e", 0.75), "day": ("#ff9a50", 0.22)}
LAMPS = {
    "night": {"lamps": ("#ffd9ae", 0.45), "work": ("#e4edff", 1.0)},
    "day": {"lamps": ("#ffeed8", 0.45), "work": ("#ffffff", 0.5)},
}
# The light on what the canvas draws: the lamps in front, the pot behind.
METAL = {
    "night": {"sky": ("#5f8893", 0.9), "front": ("#eef0f4", 1.6), "rim": ("#ff8a3c", 1.0), "hot": ("#ff8030", 1)},
    "day": {"sky": ("#dfe8ee", 0.95), "front": ("#fff3df", 1.4), "rim": ("#ffc79a", 0.45), "hot": ("#ff8030", 1)},
}
HAZE = {"night": ("#25211f", 700, 9000), "day": ("#cdc5b6", 700, 9000)}
OUT = {"night": [(0, "#0a1424"), (1, "#1c3350")], "day": [(0, "#a9c3d6"), (1, "#e6ebea")]}
EYES = "#62cdff"
STILL = {"lamp-a": 0.95, "glow": 0}
BAKED = ("act", "glow")
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 0, 420, 900)}
CARDS = {"glow": ("glow",)}
# Which belt a view sees, and what is done at each of the five stops in the
# still pictures. The acts on the site have the same places.
PLACES = {
    "page": ("hall", ("press", "weld", "hook", "finish", "look")),
    "banner": ("aisle", ("press", "weld", "hook", "finish", "look")),
    "phone": ("hall", ("", "weld", "hook", "look", "finish")),
    "tile": ("aisle", ("press", "weld", "hook", "look", "finish")),
}
KINDS = (0, 1, 0, 0, 0)  # the second robot is a Pyro
CELL = {"line": theme.CELL, "tools": theme.TOOL}
ACROSS = {"line": theme.STAGES, "tools": theme.TOOLS}

BLOCK, STEPS = 48, 8  # the cover of a light: its pixels and its steps
# The rail ends inside the left wall, where no light comes: its rows on the
# page, how much of it is black, and after how much its steel repeats.
RAIL_ROWS, RAIL_END, RAIL_REPEAT = slice(493, 598), 120, 179


# --- the hall -------------------------------------------------------------------


def full(under, light):
    """The light as a picture of the lit hall itself, with a cover of few
    steps: the same on the page, but a WebP of a third of the weight, as no
    stone or plank is left in its cover."""
    height, width = under.shape[:2]
    lit = mix.put(under, light)
    need = ((lit - under) / np.maximum(1 - under, 0.02)).max(-1)
    rows, columns = -(-height // BLOCK), -(-width // BLOCK)
    big = np.pad(need, ((0, rows * BLOCK - height), (0, columns * BLOCK - width)), "edge")
    big = np.pad(big.reshape(rows, BLOCK, columns, BLOCK).max((1, 3)), 1, "edge")
    big = np.max([big[y : y + rows, x : x + columns] for y in range(3) for x in range(3)], 0)
    cover = mix.resize(big, (columns * BLOCK, rows * BLOCK))[:height, :width, None]
    cover = np.clip(np.ceil((cover * 1.05 + 0.02) * STEPS) / STEPS, 0, 1)
    return np.concatenate([np.clip(under + (lit - under) / cover, 0, 1), cover], -1).astype(np.float32)


def mend(layer):
    """The black end of the page's rail gets the steel from further right."""
    layer[RAIL_ROWS, :RAIL_END] = layer[RAIL_ROWS, RAIL_REPEAT : RAIL_REPEAT + RAIL_END]


def layers(art, view, mode):
    """The hall with its belt and rail, the light of the pot, the lamps; the
    act only in the stills."""
    belt = f"belt-{PLACES[view.name][0]}"
    out = {"hill": mix.screen(mix.ramp(view.size, OUT[mode], 0.7))}
    fires, lamps = [], []
    for part in ("hall", belt):
        # The rail and its posts stand right under the light from the roof.
        base = dict(BASE[mode])
        if part == belt:
            base["air"] = (base["air"][0], base["air"][1] * 0.55)
        plain = view.fog(part, view.light(part, base), *HAZE[mode])
        fire = view.light(part, {"fire": FIRE[mode]})
        out["hill"] = mix.put(out["hill"], view.shown(part, plain))
        fires.append(view.added(part, plain, fire))
        lamps.append(view.added(part, plain + fire, view.light(part, LAMPS[mode])))
    for name, both in (("lamp-a", fires), ("lamp-b", lamps)):
        hall, near = both
        hall[..., 3:] *= 1 - view.alpha(belt)
        out[name] = mix.put(hall, near)
    for layer in out.values() if view.name == "page" else ():
        mend(layer)
    # Alone, for the cards: there the light goes over a picture with robots.
    out["glow"] = out["lamp-a"]
    if view.name == "banner":
        art.save(out["glow"], f"banner-glow-{mode}", 60, (view.width // 2, view.height // 2))
    # The fire is the whole hall lit by it, so the lamps are laid over that.
    ones = np.ones((*out["hill"].shape[:2], 1), np.float32)
    out["lamp-a"] = np.concatenate([mix.put(out["hill"], out["glow"]), ones], -1)
    out["lamp-b"] = full(mix.put(out["hill"], out["lamp-a"], STILL["lamp-a"]), out["lamp-b"])
    out["hill"] = np.concatenate([out["hill"], ones], -1)
    out["act"] = act(art, view, mode)
    return out


# --- the line, as living-factory-cast.ts draws it --------------------------------


RAIL, SHOULDER, UPPER, LOWER = 154, 129, 48.4, 51.6
TOOLS = ("press", "cylinder", "upper", "lower", "shoe", "chain")


def cell(art, name, column, row=0, lamps=None, one=None):
    """One cell of a sheet, lit; with `one` only that light, as a glow."""
    view = art.view(name)
    if one:
        page = kit.shine(view, name, one, EYES, 3, 0.9)
    else:
        page = view.shown(name, view.light(name, lamps))
    wide, tall = CELL[name]
    share = view.width / (wide * ACROSS[name])
    left, top = round(column * wide * share), round(row * tall * share)
    return page[top : top + round(tall * share), left : left + round(wide * share)]


def spun(picture, turn):
    """Turned clockwise on its middle, in radians."""
    from PIL import Image

    flat = picture.copy()
    flat[..., :3] *= flat[..., 3:]
    parts = [Image.fromarray(flat[..., i]).rotate(-math.degrees(turn), Image.Resampling.BICUBIC, expand=True) for i in range(4)]
    flat = np.stack([np.asarray(part) for part in parts], -1)
    flat[..., :3] /= np.maximum(flat[..., 3:], 1e-3)
    return np.clip(flat, 0, 1)


def dot(size, at, wide, colour, strength, flat=1.0):
    """A soft point of light, or of shade."""
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]].astype(np.float32)
    far = np.hypot((columns - at[0]) / (wide / 2), (rows - at[1]) / (wide / 2 * flat))
    out = np.zeros((size[1], size[0], 4), np.float32)
    out[..., :3] = mix.srgb(mix.rgb(colour))
    out[..., 3] = strength * np.clip(1 - far, 0, 1) ** 1.6
    return out


class Line:
    """Draws the line on one still picture."""

    def __init__(self, art, view, mode):
        self.art, self.view, self.mode = art, view, mode
        self.page = np.zeros((view.size[1], view.size[0], 4), np.float32)

    def at(self, stop):
        eye, ahead, below = theme.BELTS[PLACES[self.view.name][0]]
        place = theme.along(eye, ahead, theme.STOPS[stop], eye["eye"][2] - below)
        self.x, self.y, self.unit = spots.on(theme, self.view, place)
        self.scale = self.unit / theme.UNIT

    def add(self, picture, strength=1.0):
        self.page = mix.put(self.page, picture, strength)

    def stamp(self, picture, wide, x, y, turn=0.0, below=None):
        """A picture on its middle; `below`: only what is lower than that."""
        size = (max(1, round(wide)), max(1, round(wide * picture.shape[0] / picture.shape[1])))
        made = mix.fit(picture, size)
        made = spun(made, turn) if turn else made
        made = mix.place(self.view.size, made, (x - made.shape[1] / 2, y - made.shape[0] / 2))
        if below is not None:
            made[: max(0, round(below)), :, 3] = 0
        self.add(made)

    def high(self, up):
        return self.y - up * self.unit

    def tool(self, name, x, y, turn=0.0, hung=False):
        picture = cell(self.art, "tools", TOOLS.index(name), 0, METAL[self.mode])
        self.stamp(picture, theme.TOOL[0] * self.scale, x, y, turn, self.high(RAIL) if hung else None)

    def bot(self, column, kind, up=0.0, one=None):
        picture = cell(self.art, "line", column, kind, METAL[self.mode], one)
        self.stamp(picture, theme.CELL[0] * self.scale, self.x, self.high(up) - 136 * self.scale)

    def slats(self):
        view = self.art.view("slats")
        sheet = view.shown("slats", view.light("slats", METAL[self.mode]))
        long = theme.SLAT * theme.SLATS * self.scale
        for number in range(-9, 10):
            self.stamp(sheet, long + 1, self.x + number * long, self.y)

    def arm(self, x, to, up):
        across, down = (to - x) / self.unit, SHOULDER - up
        far, way = min(math.hypot(across, down), UPPER + LOWER - 0.5), math.atan2(across, down)
        one = way - math.copysign(math.acos((UPPER**2 + far**2 - LOWER**2) / (2 * UPPER * far)), across)
        top = self.high(SHOULDER)
        elbow = (x + math.sin(one) * UPPER * self.unit, top + math.cos(one) * UPPER * self.unit)
        tip = (x + math.sin(way) * far * self.unit, top + math.cos(way) * far * self.unit)
        two = math.atan2(tip[0] - elbow[0], tip[1] - elbow[1])
        self.tool("lower", (elbow[0] + tip[0]) / 2, (elbow[1] + tip[1]) / 2, -two)
        self.tool("upper", (x + elbow[0]) / 2, (top + elbow[1]) / 2, -one)
        self.tool("shoe", x, self.high(RAIL - 23))

    def weld(self, side):
        """An arm at its robot, with sparks."""
        to, up = self.x + side * 14 * self.unit, 62
        self.arm(self.x + side * 36 * self.unit, to, up)
        size, at = self.view.size, (to, self.high(up))
        self.add(dot(size, at, 74 * self.unit, "#a9dcff", 0.45))
        self.add(dot(size, at, 15 * self.unit, "#ffffff", 1))
        random = np.random.default_rng(round(abs(self.x)))
        for _ in range(26):
            gone, way = random.random(), random.normal(0, 24)
            place = (at[0] + way * gone * self.unit, at[1] + (gone**1.6 * 50 + 2) * self.unit)
            self.add(dot(size, place, (3.4 - 2 * gone) * self.unit, "#ffc46b", 1 - 0.6 * gone))

    def work(self, what, kind):
        self.add(dot(self.view.size, (self.x, self.y + self.unit), 78 * self.unit, "#000000", 0.7, 0.16))
        if what == "press":
            self.bot(0, kind)
            self.bot(6, kind, 21)
            self.tool("press", self.x, self.high(94 + 46), hung=True)
            self.tool("cylinder", self.x, self.high(RAIL - 10), hung=True)
        elif what == "weld":
            self.bot(1, kind)
            self.bot(2, kind)
            self.weld(1)
        elif what == "hook":
            self.bot(2, kind)
            self.bot(7, kind, 13)
            self.tool("chain", self.x, self.high(103 + 52), hung=True)
            self.tool("shoe", self.x, self.high(RAIL - 23))
        elif what == "finish":
            self.bot(3, kind)
            self.weld(-1)
        elif what == "look":
            self.bot(5, kind)
            self.bot(5, kind, one="eyes")
            self.add(dot(self.view.size, (self.x, self.high(80)), 40 * self.unit, EYES, 0.1))


def act(art, view, mode):
    line = Line(art, view, mode)
    line.at(2)
    line.slats()
    for stop, what in enumerate(PLACES[view.name][1]):
        line.at(stop)
        if what:
            line.work(what, KINDS[stop])
    return line.page


# --- the small pictures ------------------------------------------------------------


def plate(size, mode):
    """The nameplate: brushed dark steel, the heat of the pot from its right
    end, and a warning stripe along the lower edge there."""
    width, height = size
    night = mode == "night"
    dark, light = (mix.rgb(tone) for tone in (("#191512", "#3d342d") if night else ("#a79e92", "#d9d2c6")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    brushed = mix.noise(size, width * 1.5, 4, 5) * 0.35 + mix.noise(size, width * 0.4, height * 0.6, 6) * 0.5
    much = np.clip(0.55 - rows / height * 0.4 + brushed * 0.4, 0, 1)[..., None]
    page = dark * (1 - much) + light * much
    heat = np.exp(-((np.hypot((columns / width - 1.0) * 1.9, (rows / height - 0.9) * 0.55) / 0.5) ** 2))[..., None]
    page = page + heat * mix.rgb("#ff7a26") * (0.75 if night else 0.5)
    for seam in (0.33, 0.62):
        far = columns - width * seam
        page = page * (1 - 0.6 * np.exp(-((far / 2.2) ** 2)))[..., None]
        page = page + (0.3 * np.exp(-(((far - 4) / 1.6) ** 2)))[..., None] * light
    # The stripe starts where a name of usual length has ended.
    across = columns + rows
    paint = (across % (height * 0.34) < height * 0.17)[..., None]
    stripe = np.where(paint, mix.rgb("#d59a1c"), mix.rgb("#1c1815")) * (0.75 + 0.35 * much)
    inside = np.clip((rows - height * 0.86) / 2, 0, 1) * np.clip((columns - width * 0.62) / 2, 0, 1)
    page = page * (1 - inside[..., None]) + stripe * inside[..., None]
    for x in np.arange(0.03, 0.62, 0.0983):
        for y in (0.13, 0.87):
            right, down = columns - x * width, rows - y * height
            far = np.hypot(right, down) / (height * 0.042)
            shade = np.clip(0.55 - (right + down) / (height * 0.12), 0, 1.3)
            cover = np.clip((1 - far) * 5, 0, 1)[..., None]
            page = page * (1 - 0.5 * np.exp(-((far / 1.5) ** 4)))[..., None]
            page = page * (1 - cover) + (light * shade[..., None] * 1.2 + dark * 0.5) * cover
    return mix.screen(page.astype(np.float32), 1.2)


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#e3dfd8", 0.8), "front": ("#fff4e4", 1.0), "rim": ("#ff9a50", 0.4)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "hot", "#ff7a26", 5, 1.0), "frame-hot", 80, (264, 264))
    art.save(kit.shine(ring, "frame", "eyes", EYES, 4, 1.0), "frame-eyes", 80, (264, 264))
    face = art.view("face")
    art.save(face.shown("face", face.light("face", METAL["night"])), "face", 84, (176, 176))
    art.save(kit.shine(face, "face", "eyes", EYES, 5, 1.0), "face-eyes", 80, (176, 176))
    size = (theme.CELL[0] * theme.STAGES, theme.CELL[1] * len(theme.KINDS))
    view = art.view("line")
    eyes = mix.fit(kit.shine(view, "line", "eyes", EYES, 3, 0.9), size)
    art.save(eyes[:, theme.CELL[0] * 3 : theme.CELL[0] * 6], "eyes", 80)
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(plate((960, 240), mode), name, 86, EVERY[name])
        art.save(view.shown("line", view.light("line", METAL[mode])), f"line-{mode}", 82, size)
        for name, wide in (("tools", theme.TOOL[0] * theme.TOOLS), ("slats", theme.SLAT * theme.SLATS)):
            one = art.view(name)
            tall = theme.TOOL[1] if name == "tools" else 72
            art.save(one.shown(name, one.light(name, METAL[mode])), f"{name}-{mode}", 82, (wide, tall))
