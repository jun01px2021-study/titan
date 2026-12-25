"""The pictures of Pyroland: a clear candy morning, and a teal dusk in which
the sweets, the horns of the organ and the sugar rope glow. The snail, the
bubbles and the ribbon move on the site, so only the still pictures have them
baked in."""

import numpy as np

import clouds
import kit
import mix
import spots
from scenes import pyroland as theme
from scenes.pyroland import ACROSS, BANDS, FOOT, ORGAN, TURNS, organ, place

SUNS = {
    "day": {"sun": ("#ffedcb", 0.74), "sky": ("#cbe9f7", 0.42)},
    "night": {"moon": ("#a9d8ea", 0.42), "sky": ("#4c8fa6", 0.34)},
}
CANDY = {"day": ("#fff4e0", 0.05), "night": ("#ffe9cc", 0.72)}
HORN = {"day": ("#fff0c0", 0.12), "night": ("#ffdc98", 0.8)}
BOWS = {"day": 0.06, "night": 0.34}
FOG = {"day": ("#bfeaf0", 3000, 12000), "night": ("#4f9c9c", 1900, 5200)}
# From the horizon to the top of the sky.
SKY = {
    "day": ((0, "#ffe9a6"), (0.09, "#c9efdc"), (0.24, "#74cdf2"), (0.65, "#2f9fe4")),
    "night": ((0, "#ffc58f"), (0.07, "#e9c79c"), (0.16, "#6fb0a4"), (0.3, "#226678"), (0.62, "#0c2c4a")),
}
CLOUD = {"day": {"sun": ("#fff3dc", 1.5), "sky": ("#e4f3fa", 1.7)}, "night": {"moon": ("#cfe3c4", 0.3), "sky": ("#2f93a8", 0.9)}}
SOFT = ("lamp-b",)
QUALITY = {"sky": 84, "near": 76}
STILL = {"lamp-b": 0.75}
BAKED = ("cast",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 200, 330, 660),
    "plate": ("tile", 90, 285, 640),
}
CARDS = {"glow": ("lamp-b",)}
MOON = {"page": (0.33, 0.12), "banner": (0.36, 0.2), "phone": (0.56, 0.07), "tile": (0.93, 0.13)}
# Clouds: which one, how far right and down in the picture, how wide.
CLOUDS = {
    "page": ((0, 0.17, 0.13, 0.2), (1, 0.62, 0.1, 0.16), (1, 0.9, 0.2, 0.15), (0, 0.42, 0.42, 0.09)),
    "banner": ((0, 0.13, 0.17, 0.1), (1, 0.48, 0.13, 0.1), (1, 0.78, 0.2, 0.08)),
    "phone": ((0, 0.2, 0.09, 0.42), (1, 0.8, 0.17, 0.32)),
    "tile": ((0, 0.1, 0.13, 0.19), (1, 0.79, 0.08, 0.13)),
}
SNAIL = {  # right, deep, up, how wide its cell is
    "page": (-110, 1300, 520, 300),
    "banner": (-420, 1300, 400, 230),
    "phone": (70, 1300, 700, 270),
    "tile": (-190, 1300, 480, 260),
}
FLOAT = ((-150, 40, 34), (-90, 150, 52), (-10, 90, 26), (40, 210, 60), (110, 130, 36), (170, 250, 46), (230, 90, 28), (-210, 190, 30), (300, 200, 38))

# The banner has little sky over the horns: there they float beside them.
FLOAT_BANNER = ((-250, -20, 34), (-330, -70, 48), (-215, -62, 22), (-120, -6, 26), (118, -8, 30), (222, -30, 52), (300, -88, 34), (262, -128, 24), (372, -24, 28))


def at(view, where):
    return spots.on(theme, view, where)


def moon(view):
    """How far every pixel is from the moon, across and down, and its size."""
    width, height = view.size
    rows, columns = np.mgrid[0:height, 0:width]
    x, y = MOON[view.name][0] * width, MOON[view.name][1] * height
    return columns - x, rows - y, 0.05 * (width * height) ** 0.5


def heaven(art, view, mode):
    """The sky with its clouds, and by night a slice of butter moon."""
    night = mode == "night"
    up = np.clip(clouds.above(theme, view)[..., 2], 0, 1)
    colours = np.array([mix.rgb(colour) for _, colour in SKY[mode]])
    steps = np.linspace(-0.1, 1.1, 601)
    soft = np.hanning(49) / np.hanning(49).sum()
    # Smoothed, so no line shows where one colour meets the next.
    ramp = [np.convolve(np.interp(steps, [high for high, _ in SKY[mode]], colours[:, i]), soft, "same") for i in range(3)]
    sky = np.stack([np.interp(up, steps, one) for one in ramp], -1)
    width, height = view.size
    if night:
        sky = sky + mix.stars(view.size, 900, 0.8) * 1.3
        across, down, big = moon(view)
        far = np.hypot(across, down)
        bite = np.hypot(across - big * 0.42, down + big * 0.26)
        disc = np.clip(big - far + 0.5, 0, 1) * np.clip(bite - big * 0.82 + 0.5, 0, 1)
        sky = sky * (1 - disc[..., None]) + mix.rgb("#ffe9a6") * 1.5 * disc[..., None]
        sky = sky + mix.rgb("#ffe2a0") * (0.16 * np.exp(-far / big / 1.5))[..., None]
    page = mix.screen(sky, 1.15)
    drawn = art.view("puffs")
    cream = drawn.shown("puffs", drawn.light("puffs", CLOUD[mode]), 1.1)
    for which, right, down, wide in CLOUDS[view.name]:
        half = cream.shape[1] // 2
        one = cream[:, which * half : (which + 1) * half]
        size = (round(wide * width), round(wide * width * one.shape[0] / half))
        spot = (round(right * width - size[0] / 2), round(down * height - size[1] / 2))
        page = mix.put(page, mix.place(view.size, mix.fit(one, size), spot, 0.92 if mode == "day" else 0.85))
    return page


def rope(view, mode):
    """The sugar rope in the sky."""
    name = next(name for name in view.names if name.startswith("bow"))
    colour, start, thick = FOG[mode]
    light = view.light(name, SUNS[mode] | {"bow": ("#ffffff", BOWS[mode])})
    return name, view.shown(name, view.fog(name, light, colour, start + 600, thick * 2))


def layers(art, view, mode):
    """Sky, the rope with the far hills, the meadow, the light of the sweets,
    the light of the organ and the rope, the cast of the still pictures, and
    the sweets in front."""
    base, (colour, start, thick) = SUNS[mode], FOG[mode]
    out = {"sky": heaven(art, view, mode)}
    name, band = rope(view, mode)
    behind = view.shown("far", view.fog("far", view.light("far", base), colour, start, thick))
    out["far"] = mix.put(band, behind)
    plain = view.fog("hill", view.light("hill", base), colour, start, thick)
    out["hill"] = view.shown("hill", plain)
    unit = at(view, place(0, 1300, 100))[2]
    out["lamp-a"] = mix.put(halo(view, "hill", "candy", CANDY[mode], 14 * unit), view.added("hill", plain, view.light("hill", {"candy": CANDY[mode]})))
    free = (1 - view.alpha("hill")) * (1 - view.alpha("far"))
    air = kit.halo(np.minimum(view.one(name, "bow"), 1.5), 24 * unit) * free * (0.4 if mode == "night" else 0.12)
    if mode == "night":  # The rope's light stays off the moon.
        across, down, big = moon(view)
        air = air * (1 - np.exp(-((np.hypot(across, down) / big / 1.45) ** 6)))[..., None]
    out["lamp-b"] = mix.put(mix.glow(air), mix.put(halo(view, "hill", "horn", HORN[mode], 22 * unit), view.added("hill", plain, view.light("hill", {"horn": HORN[mode]}))))
    out["cast"] = cast(art, view, mode)
    if view.name == "tile":  # Its light fades over the still picture, so not over the snail.
        out["lamp-b"][..., 3:] *= 1 - out["cast"][..., 3:]
    out["near"] = np.zeros_like(out["hill"])
    warm = {"moon": ("#ffdcb4", 0.5), "sky": ("#8cc0c6", 0.5)} if mode == "night" else base
    if "near" in view.names:
        if view.name != "banner":  # It has no dark ground, only real shadows.
            out["hill"] = ground(view, out["hill"])
        out["near"] = view.shown("near", view.light("near", warm | {"candy": (CANDY[mode][0], CANDY[mode][1] * 0.7)}))
    return out


def ground(view, meadow):
    """The meadow carried on under the sweets in front, where no light comes,
    so nothing black shows when the nearer layer shifts."""
    dark = (view.one("hill", "sun") + view.one("hill", "sky")).max(-1) < 0.03
    dark[: round(0.8 * dark.shape[0])] = False
    # Without lone specks, and a little wider than it is.
    dark = (mix.blur((mix.blur(dark.astype(np.float32), 1.5) > 0.6).astype(np.float32), 9) > 0.05).astype(np.float32)
    free, page = 1 - dark, meadow
    for soft in (150, 50, 16):  # From far to near, what is next to it.
        found = mix.blur(free, soft)
        near = np.stack([mix.blur(meadow[..., i] * free, soft) / np.maximum(found, 1e-3) for i in range(4)], -1)
        page = near if page is meadow else page + (near - page) * np.clip(found * 4, 0, 1)[..., None]
    return (meadow + (page - meadow) * mix.blur(dark, 2)[..., None]).astype(np.float32)


def halo(view, layer, group, lamp, soft):
    """The light in the air round what glows."""
    core = np.minimum(view.one(layer, group), 1.2) * mix.rgb(lamp[0]) * lamp[1]
    return mix.glow(kit.halo(core, soft) * 0.22 + kit.halo(core, soft * 3) * 0.2)


# --- what moves -----------------------------------------------------------------


def bubble(size=192):
    """Thin soap: clear in the middle, five colours at its rim, two lights."""
    rows, columns = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    far, spin = np.hypot(columns, rows) / 0.94, np.arctan2(rows, columns) / (2 * np.pi)
    wave = (spin * 5 + far * 1.2) % 5
    colours = np.array([mix.srgb(mix.rgb(one)) for one in (*BANDS, BANDS[0])])
    tone = np.stack([np.interp(wave, range(6), colours[:, i]) for i in range(3)], -1)
    inside = np.clip((1 - far) * size / 2, 0, 1)
    cover = (0.07 + 0.75 * np.clip(far, 0, 1) ** 7) * inside
    lights = np.exp(-(((columns + 0.42) / 0.2) ** 2 + ((rows + 0.46) / 0.13) ** 2) ** 1.5)
    lights = lights + 0.5 * np.exp(-(((columns - 0.46) / 0.1) ** 2 + ((rows - 0.5) / 0.08) ** 2))
    lights = np.clip(lights, 0, 1)[..., None] * inside[..., None]
    tone = tone * 0.65 + 0.35
    return mix.put(np.concatenate([tone, cover[..., None]], -1), np.concatenate([np.ones_like(tone), lights * 0.9], -1)).astype(np.float32)


def snails(art, mode):
    view = art.view("snail")
    lamps = {"day": {"sun": ("#fff1d6", 0.95), "sky": ("#d8eef6", 0.8)}, "night": {"moon": ("#ffe8c8", 1.0), "sky": ("#8fcbd0", 0.8)}}
    return view.shown("snail", view.light("snail", lamps[mode]))


def cast(art, view, mode):
    """The snail and the bubbles where living-pyroland.ts has them at rest."""
    page = np.zeros((view.size[1], view.size[0], 4), np.float32)

    def show(page, picture, x, y, wide):
        size = (max(2, round(wide)), max(2, round(wide * picture.shape[0] / picture.shape[1])))
        return mix.put(page, mix.place(view.size, mix.fit(picture, size), (round(x - size[0] / 2), round(y - size[1] / 2))))

    soap = bubble()
    _, ends = organ()
    right, up, near = ends[3]
    for side, high, wide in FLOAT_BANNER if view.name == "banner" else FLOAT:
        x, y, unit = at(view, place(ORGAN[0] + right + side, ORGAN[1] - near, FOOT + up + high * (0.72 if view.name == "tile" else 1)))
        page = show(page, soap, x, y, wide * unit)
    sheet = snails(art, mode)
    cell = sheet[: sheet.shape[0] // (TURNS // ACROSS), : sheet.shape[1] // ACROSS]
    right, deep, up, wide = SNAIL[view.name]
    x, y, unit = at(view, place(right, deep, up))
    return show(page, cell, x, y, wide * unit)


def art(art):
    kit.write(art)
    for mode in kit.MODES:
        art.save(snails(art, mode), f"snail-{mode}", 86, (800, 800))
    art.save(bubble(), "bubble", 88)
    lamps = {"sun": ("#fff1d6", 0.95), "sky": ("#d8eef6", 0.8), "candy": ("#ffffff", 0.12)}
    for name in ("frame", "rider"):
        view = art.view(name)
        art.save(view.shown(name, view.light(name, lamps)), name, 88, (264, 264))
    art.save(kit.shine(art.view("frame"), "frame", "candy", None, 4, 0.3), "frame-glow", 80, (264, 264))
