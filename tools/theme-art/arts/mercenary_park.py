"""The pictures of Mercenary Park: a clear tropical noon over the park, and a
night in which the lava lights the clouds. The tram cars, the stones, the smoke
and the gulls move on the site; the still pictures have some baked in."""

import numpy as np

import clouds
import kit
import mix
import spots
from scenes import mercenary_park as theme
from scenes.mercenary_park import CABLE, CONE, PARTS, RIM, world

SUNS = {
    "night": {"moon": ("#9cc8ea", 0.42), "sky": ("#3f7d9c", 0.2), "sun": ("#7fb0d0", 0.03)},
    "day": {"sun": ("#fff0d2", 1.45), "sky": ("#bfe4f4", 0.78), "moon": ("#c8f0f0", 0.08)},
}
LAMPS = {"night": ("#ffc27a", 0.8), "day": ("#ffd9a0", 0.008)}
# Bulbs and lit signs of the map.
GLOW = {"night": ("#ffffff", 0.9), "day": ("#ffffff", 0.3)}
LAVA = {"night": ("#ff7628", 1.35), "day": ("#ff6a26", 0.75)}
ALARM = {"night": ("#ffb02e", 0.8), "day": ("#ffb02e", 0.7)}
FOG = {"night": ("#1b4a5c", 5200, 26000), "day": ("#b4e2ea", 5200, 21000)}
SKY = {
    "night": ((0, "#2a6d7c"), (0.08, "#1b4f66"), (0.25, "#0e2f49"), (0.7, "#081a2e")),
    "day": ((0, "#d3f2f0"), (0.08, "#a5dfee"), (0.28, "#4fb0e2"), (0.7, "#1f7fcb")),
}
FAINT = 5 / 255
SOFT = ("lamp-b",)
QUALITY = {"sky": 78, "lamp-a": 66}
STILL = {"lamp-b": 0.75}
BAKED = ("cast",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 170, 70, 700),
    "plate": ("tile", 300, 90, 640),
}
CARDS = {"glow": ("lamp-b",)}
# Tram cars of the still pictures: (how far up the cable, which side: -1 goes up).
CABINS = ((0.12, -1), (0.3, 1), (0.47, -1), (0.66, 1), (0.85, -1))
CABIN = 175  # how wide a cell of the sheet is on the cable, in units


def at(view, where):
    return spots.on(theme, view, world(*where))


def heaven(view, mode):
    """Clear sky with fair-weather clouds; at night stars between them."""
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    colours = np.array([mix.rgb(colour) for _, colour in SKY[mode]])
    sky = np.stack([np.interp(up, [high for high, _ in SKY[mode]], colours[:, i]) for i in range(3)], -1)
    if mode == "night":
        sky = sky + mix.stars(view.size, 900, 0.75)
    bank = clouds.deck(way * (1, 1, 1.4), 190, 41, (420, 90), 330)
    lit = clouds.deck(way * (1, 1, 1.4) + (0.012, -0.02, 0), 190, 41, (420, 90), 330)
    cover = np.clip(bank * 0.85 - 0.4, 0, 1) * np.clip(up / 0.03, 0, 1) * np.clip(1.25 - up / 0.55, 0, 1)
    side = np.clip(0.75 + (bank - lit) * 1.6, 0.35, 1.25)[..., None]
    tone = mix.rgb("#ffffff" if mode == "day" else "#3f7488") * side
    return mix.screen(sky * (1 - cover[..., None] * 0.9) + tone * cover[..., None] * 0.9, 1.1), cover


def lava_sky(view, mode, cover):
    """The light of the crater on the clouds and in the air around it."""
    x, y, unit = at(view, (*CONE, RIM + 120))
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]]
    far = np.hypot(columns - x, (rows - y) * 1.2) / unit
    near, wide = np.exp(-((far / 620) ** 1.3)), np.exp(-far / 2300)
    warm, strong = (1.25, 1.0) if mode == "night" else (0.24, 0.26)
    power = (near * 1.1 + wide * (0.16 + warm * cover)) * strong
    return power[..., None] * mix.rgb("#ff6a26" if mode == "night" else "#ffb070")


def layers(art, view, mode):
    """Sky, the volcano, the park, its lamps, the lava with the warning
    lamps, the cast of the still pictures, and the fence in front."""
    base, fog = SUNS[mode], FOG[mode]
    sky, cover = heaven(view, mode)
    out = {"sky": sky}
    far = view.fog("far", view.light("far", base), *fog)
    out["far"] = view.shown("far", far)
    hill = view.fog("hill", view.light("hill", base), *fog)
    out["hill"] = view.shown("hill", hill)
    lamps = view.added("hill", hill, view.light("hill", {"lamps": LAMPS[mode], "glow": GLOW[mode]}))
    # The faintest light on the water is not seen, but makes a heavy file.
    lamps[..., 3] = np.maximum(lamps[..., 3] - FAINT, 0) / (1 - FAINT)
    out["lamp-a"] = lamps
    out["lamp-b"] = eruption(view, mode, far, hill, cover)
    out["cast"] = cast(art, view, mode)
    if "near" in view.names:
        front = {name: (tone, strength * 0.9) for name, (tone, strength) in base.items()}
        out["near"] = view.shown("near", view.light("near", front | {"lamps": LAMPS[mode], "glow": GLOW[mode]}))
    return out


def eruption(view, mode, far, hill, cover):
    """All the light of a rumble in one picture over the land."""
    park = view.alpha("hill")
    air = lava_sky(view, mode, cover) * (1 - 0.92 * view.alpha("far"))
    glow = mix.glow(air)
    slope = view.added("far", far, view.light("far", {"lava": LAVA[mode]}))
    core = np.minimum(view.one("far", "lava").max(-1, keepdims=True), 2.5) * mix.rgb(LAVA[mode][0])
    core = np.where(core > 0.35, core, 0)
    unit = at(view, (*CONE, RIM))[2]
    halo = mix.glow((kit.halo(core, 40 * unit) + kit.halo(core, 170 * unit) * 0.9) * (0.9 if mode == "night" else 0.5))
    back = mix.put(mix.put(glow, slope), halo)
    back[..., 3:] *= 1 - park
    lamps = view.light("hill", {"lava": LAVA[mode], "alarm": ALARM[mode]})
    return mix.put(back, view.added("hill", hill, lamps))


# --- what moves -----------------------------------------------------------------


def lit(art, mode):
    """The sheet of sprites in the light of the place."""
    view = art.view("parts")
    if mode == "night":
        lamps = {"sun": ("#9cc4e0", 0.55), "sky": ("#6fa0bc", 0.5), "lamps": ("#ffc880", 0.5), "glow": ("#ffffff", 0.9), "lava": ("#ff6a22", 1.0)}
    else:
        lamps = {"sun": ("#fff0d2", 1.15), "sky": ("#cfe8f2", 0.75), "glow": ("#ffffff", 0.4), "lava": ("#ff6a22", 0.9)}
    return view.shown("parts", view.light("parts", lamps))


def cell(sheet, name):
    wide = sheet.shape[1] // len(PARTS)
    number = PARTS.index(name)
    return sheet[:, number * wide : (number + 1) * wide]


def stamp(view, page, picture, where, wide, turn=1):
    """A sprite with its middle at (x, y), `wide` pixels across."""
    size = max(4, round(wide))
    small = mix.fit(picture[:, ::turn], (size, round(size * picture.shape[0] / picture.shape[1])))
    return mix.put(page, mix.place(view.size, small, (where[0] - size / 2, where[1] - small.shape[0] / 2)))


def on_cable(share, side):
    """A place on one of the two cables, `share` of the way up."""
    lengths = [np.linalg.norm(np.subtract(b, a)) for a, b in zip(CABLE, CABLE[1:])]
    gone = share * sum(lengths)
    for (start, end), long in zip(zip(CABLE, CABLE[1:]), lengths):
        if gone <= long:
            break
        gone -= long
    t = min(1.0, gone / long)
    right, far, up = (a + (b - a) * t for a, b in zip(start, end))
    return right + side * 62, far, up - 4 * t * (1 - t) * 46


def cast(art, view, mode):
    """The tram cars on their way, gulls, and a thin line of smoke."""
    page = np.zeros((view.size[1], view.size[0], 4), np.float32)
    parts = lit(art, mode)
    x, y, unit = at(view, (*CONE, RIM + 60))
    light, dark = ("#d06a4a", "#2b2230") if mode == "night" else ("#ffffff", "#8fa6b4")
    path = [(x + bend * unit, y - high * unit) for bend, high in ((0, 90), (60, 440), (240, 900), (560, 1450), (1050, 2000))]
    page = mix.put(page, clouds.column(view.size, path, (230 * unit, 1150 * unit), light, dark, 8, 40, power=0.6), 0.9)
    for share, side in sorted(CABINS, reverse=True):
        a, b, size = at(view, on_cable(share, side))
        # The hanger of a cabin is 69 of the 150 units of its cell up.
        page = stamp(view, page, cell(parts, PARTS[int(side > 0)]), (a, b + CABIN * 0.45 * size), CABIN * size)
    for number, (right, up, wide) in enumerate(((-150, 700, 44), (-20, 790, 38), (420, 640, 40), (80, 610, 34))):
        a, b, size = at(view, (right, 1700, up))
        page = stamp(view, page, cell(parts, f"gull-{number}"), (a, b), wide * 1.6 * size, -1 if number % 2 else 1)
    return page


def art(art):
    kit.write(art)
    for mode in kit.MODES:
        art.save(lit(art, mode), f"parts-{mode}", 84, (1350, 150))
    for mode, light, dark in (("day", "#ffffff", "#7f8f9c"), ("night", "#c9684a", "#2b2230")):
        art.save(kit.cells(clouds.puffs(4, light, dark, 160, 17, 0.6), (160, 160), 4), f"smoke-{mode}", 66)
    lamps = {"sun": ("#fff0d8", 0.95), "sky": ("#d8ecf0", 0.7), "glow": ("#ffffff", 0.5), "lava": ("#ff6a22", 0.7)}
    view = art.view("frame")
    art.save(view.shown("frame", view.light("frame", lamps)), "frame", 88, (264, 264))
    art.save(kit.shine(view, "frame", "lava", "#ff6a22", 4, 0.24), "frame-glow", 80, (264, 264))
