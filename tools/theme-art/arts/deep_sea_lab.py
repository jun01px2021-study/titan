"""The pictures of Deep Sea Lab: by day sunlit turquoise water with light from
the surface, by night the deep, with only the lamps of the lab. The megalodon,
the animals, the submarine and the plants move on the site, so only the still
pictures have them baked in."""

import numpy as np

import clouds
import kit
import mix
import spots
from scenes import deep_sea_lab as theme
from scenes.deep_sea_lab import ACROSS, CELL, GIANT, GRASS, KELP, LIFE, MIDDLE, OUTSIDE, SUB, place
from tf_places import looking

SUNS = {
    "night": {"moon": ("#7fc4e4", 0.32), "sky": ("#2f7090", 0.34), "sun": ("#3f88b0", 0.05), "glow": ("#ffffff", 0.5)},
    "day": {"sun": ("#fff4d0", 1.0), "sky": ("#a4e8ea", 0.95), "moon": ("#d8fff4", 0.2), "glow": ("#ffffff", 0.5)},
}
LAMPS = {
    "night": {"red": ("#ffc48c", 0.8), "blu": ("#a8dcff", 1.0)},
    "day": {"red": ("#ffd0a0", 0.35), "blu": ("#d0ecff", 0.35)},
}
ALARM = {"night": ("#ff3420", 0.8), "day": ("#ff5a40", 0.35)}
FOG = {"night": ("#0a3448", 3600, 7000), "day": ("#62c8cc", 3300, 8500)}
# The water from the horizon to straight up.
WATER = {
    "night": ((0, "#0a3448"), (0.1, "#0c3d55"), (0.3, "#0f4a66"), (0.7, "#1a6480")),
    "day": ((0, "#62c8cc"), (0.1, "#7dd8d8"), (0.3, "#9beae2"), (0.7, "#cdfbef")),
}
# Colour and strength of the mountains behind, the farthest first.
RIDGES = {
    "night": (("#0c3a50", 0.7), ("#072a3c", 0.75)),
    "day": (("#74cfd0", 0.75), ("#55b6bf", 0.7)),
}
# Where a mountain is round the lab, how wide and how high.
PEAKS = (
    ((-0.72, 0.2, 0.17), (-0.3, 0.16, 0.09), (0.12, 0.2, 0.12), (0.66, 0.24, 0.2)),
    ((-0.5, 0.16, 0.1), (-0.05, 0.14, 0.06), (0.42, 0.14, 0.11), (0.85, 0.2, 0.13)),
)
SHAFT = {"night": ("#58b4d8", 0.1), "day": ("#f0ffe8", 0.28)}
SOFT = ("flash-1",)
QUALITY = {"flash-1": 66, "lamp-a": 70, "lamp-b": 68, "sky": 70}
STILL = {"flash-1": 0}
BAKED = ("cast",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 70, 360, 780),
    "plate": ("tile", 300, 60, 660),
}
CARDS = {"glow": ("lamp-a", "lamp-b")}
# The megalodon in the still pictures: right, up, size.
SWIMS = {"page": (1750, 1900, 8.4), "banner": (2500, 1700, 8.4), "phone": (110, 3250, 6.4), "tile": (900, 2300, 7)}
BEHIND = -4000
# How flat a round patch of sand looks from the camera.
LOW = 0.21
# On the sheets: where the light comes from, over that of the place.
LIFT = {
    "night": {"moon": ("#8fd0ec", 0.7), "sun": ("#ffe0b8", 0.5), "sky": ("#4f90b0", 0.5)},
    "day": {"sun": ("#fff4d8", 1.0), "sky": ("#c0f0f0", 1.1), "moon": ("#e0fff8", 0.4)},
}


def at(view, where):
    return spots.on(theme, view, where)


def ways(view):
    """For every pixel the way it looks, one unit deep."""
    asked = theme.VIEWS[view.name]
    turn, (width, height) = looking((0, 0, 0), asked["yaw"], asked["pitch"]), view.size
    # Right of the middle by 1, one deep: how many pixels.
    x, _, unit = at(view, np.array(asked["eye"]) - turn[:3, 2] * 1000)
    across = (np.arange(width) - x) / (unit * 1000)
    down = (np.arange(height) - height / 2) / (unit * 1000)
    return across[None, :, None] * turn[:3, 0] - down[:, None, None] * turn[:3, 1] - turn[:3, 2]


def ripples(x, y, wide, seed):
    """The net of light that waves throw, at places of the ground."""
    out = 0
    for number, size in enumerate((wide, wide * 0.55)):
        read = clouds.deck(np.stack([x / size * 300 + 8704, y / size * 300 + 8704, np.full(x.shape, 0.87)], -1), 1.0, seed + number)
        out = out + np.exp(-np.abs(read) * 3.2)
    return out / 2


def water(view, mode):
    """The open water: bright towards the surface, with the waves of the
    surface on it, and shafts of light that fall into it."""
    way = ways(view)
    way = way / np.linalg.norm(way, axis=-1, keepdims=True)
    up = np.clip(way[..., 2], 0, 1)
    colours = np.array([mix.rgb(colour) for _, colour in WATER[mode]])
    sea = np.stack([np.interp(up, [high for high, _ in WATER[mode]], colours[:, i]) for i in range(3)], -1)
    rise = np.maximum(up, 0.02)
    waves = ripples(way[..., 0] / rise * 1500, way[..., 1] / rise * 1500, 700, 21) - 0.25
    sea *= 1 + (waves * np.clip((up - 0.13) / 0.25, 0, 1) * (0.55 if mode == "day" else 0.4))[..., None]
    return mix.screen(sea + shafts(view, mode))


def shafts(view, mode):
    """Beams from one bright spot of the surface, linear light."""
    width, height = view.size
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    turn = np.arctan2(columns - width * 0.62, rows + height * 0.55)
    line = np.interp(turn, np.linspace(-1.6, 1.6, 1024), clouds.field(300, 300, 8)[37])
    fine = np.interp(turn, np.linspace(-1.6, 1.6, 1024), clouds.field(60, 60, 9)[37])
    beams = np.clip(line * 0.55 + fine * 0.3 - 0.1, 0, 1.4)
    colour, strength = SHAFT[mode]
    fade = np.interp(rows / height, [0, 0.45, 0.85], [1, 0.5, 0])
    return (beams * fade * strength)[..., None] * mix.rgb(colour)


def ridges(view, mode):
    """Mountains under the sea, only shapes in the blue, the far ones paler."""
    way = ways(view)
    flat = np.hypot(way[..., 0], way[..., 1])
    round_, up = np.arctan2(way[..., 0], way[..., 1]), way[..., 2] / flat
    out = np.zeros((*up.shape, 4), np.float32)
    rough = np.interp(round_, np.linspace(-1.6, 1.6, 1024), clouds.field(60, 60, 41)[37])
    for (colour, cover), peaks in zip(RIDGES[mode], PEAKS, strict=True):
        top = np.max([high * np.exp(-(np.abs((round_ - spin) / wide) ** 1.3)) for spin, wide, high in peaks], 0)
        top = top * (1 + rough * 0.12) + rough * 0.004 - 0.015
        edge = np.clip((top - up) / 0.012 + 0.5, 0, 1)
        fade = np.interp(up, [-0.05, 0.05], [0, 1])
        one = np.concatenate([np.broadcast_to(mix.screen(mix.rgb(colour)), (*up.shape, 3)), (edge * fade * cover)[..., None]], -1)
        out = mix.put(out, one)
    return out


def reached(view, layer):
    """Where in the world every pixel of a layer is."""
    return np.array(theme.VIEWS[view.name]["eye"]) + ways(view) * np.minimum(view.depth(layer), 3e4)


def caustics(view, layer, mode):
    """How much the waves brighten what the sun reaches."""
    spot = reached(view, layer)
    net = ripples(spot[..., 0] + spot[..., 2] * 0.4, spot[..., 1] + spot[..., 2] * 0.5, 620, 33)
    return 0.72 + net[..., None] * (1.5 if mode == "day" else 1.0)


def plain(view, layer, mode):
    """A layer without its lamps, in the water."""
    base = SUNS[mode]
    sunny = view.light(layer, {name: base[name] for name in ("sun", "moon")}) * caustics(view, layer, mode)
    return sunny + view.light(layer, {name: base[name] for name in ("sky", "glow")})


def murky(view, layer, light, mode):
    return view.fog(layer, light, *FOG[mode])


def rooted(art, view):
    """How much light the sand keeps round the plants: dark between their
    feet, a soft shadow beside them, and a low rim of sand in front."""
    spot = reached(view, "hill")
    high = theme.height(spot[..., 0] - MIDDLE, -spot[..., 1])
    sandy = np.clip(1.6 - np.abs(spot[..., 2] - high) / 40, 0, 1)
    # The edge of what stands on the sand has some of the sand in it.
    sandy = mix.blur(sandy, 1.1)
    rough = clouds.field(26, 18, 52)
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)
    keeps = np.ones(rows.shape, np.float32)
    for sheet, number, count, right, near, wide in theme.PLANTS:
        x, y, unit = at(view, place(right, near, theme.height(right, near) - 20))
        _, half = stand(art, sheet, number, count)
        half = half * wide * unit
        deep = max(half * LOW, 1)
        grain = rough[(rows / unit / 2.2).astype(int) % 1024, (columns / unit / 2.2).astype(int) % 1024] * 0.07
        off = np.hypot((columns - x) / half / 1.1, (rows - y + deep * 0.6) / deep / 1.12) + grain
        feet = 1 / (1 + np.exp(np.minimum((off - 0.95) / 0.17, 50)))
        side = np.exp(-(np.hypot((columns - x - half * 0.16) / half / 1.2, (rows - y) / deep / 2.1) ** 2) * 1.3)
        rim = np.exp(-(((off - 1.75) / 0.24) ** 2)) * np.clip((rows - y + deep) / deep, 0, 1)
        keeps *= (1 - 0.78 * feet) * (1 - 0.4 * side) * (1 + 0.12 * rim)
    return (1 + (keeps - 1) * sandy)[..., None]


def lamp(view, name, mode, fogged, keeps):
    """One side's lamps, with the light they give the water round them."""
    colour, strength = LAMPS[mode][name]
    light = view.light("hill", {name: (colour, strength)}) * keeps
    unit = at(view, place(0, 1000))[2]
    core = np.minimum(light, 2.5)
    air = kit.halo(core, 60 * unit) * 0.22 + kit.halo(core, 260 * unit) * 0.3
    if mode == "day":
        air = air * 0.3
    glow = mix.glow(air + cones(view, name, mode))
    return mix.put(glow, view.added("hill", fogged, light * 0.9 + air * 0.4 * view.alpha("hill")))


def cones(view, name, mode):
    """What the lamps outside of the lab light in the water."""
    width, height = view.size
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    out = np.zeros((height, width), np.float32)
    for side, right, near, up in OUTSIDE:
        if side != name:
            continue
        x, y, unit = at(view, place(right, near, up))
        far = np.hypot(columns - x, rows - y) / unit
        turn = np.arctan2(columns - x, rows - y)
        out += np.exp(-((turn / 0.5) ** 2)) * np.exp(-far / 260) * 0.3 + np.exp(-((far / 20) ** 2)) * 1.4
        out += np.exp(-far / 60) * 0.3
    return out[..., None] * mix.rgb(LAMPS[mode][name][0]) * (1 if mode == "night" else 0.4)


def layers(art, view, mode):
    """The water, rocks far away, the lab on its reef, RED's lamps, BLU's
    lamps, the red light of the alarm, what swims in the still pictures, and
    the reefs in front."""
    out = {"sky": water(view, mode)}
    colour, _, _ = FOG[mode]
    out["far"] = ridges(view, mode)
    keeps = rooted(art, view)
    fogged = murky(view, "hill", plain(view, "hill", mode) * keeps, mode)
    out["hill"] = view.shown("hill", fogged)
    out["lamp-a"], out["lamp-b"] = (lamp(view, name, mode, fogged, keeps) for name in ("red", "blu"))
    alarm = view.light("hill", {"alarm": ALARM[mode]}) * keeps
    unit = at(view, place(0, 1000))[2]
    air = kit.halo(np.minimum(alarm, 2), 200 * unit) * 0.5
    out["flash-1"] = mix.put(mix.glow(air), view.added("hill", fogged, alarm))
    out["cast"] = cast(art, view, mode)
    if "near" in view.names:
        front = plain(view, "near", mode) * (0.55 if mode == "night" else 0.75)
        out["near"] = view.shown("near", view.fog("near", front, colour, 1200, 12000))
    return out


# --- what moves -----------------------------------------------------------------


def lit(art, sheet, mode):
    """The sheets of sprites in the light of the place."""
    view, lamps = art.view(sheet), dict(LIFT[mode])
    if sheet == "giant" and mode == "night":
        lamps = {"moon": ("#8fd4f0", 0.8), "sun": ("#ffdcb0", 0.85), "sky": ("#4f90b0", 0.4)}
    light = view.light(sheet, lamps)
    if sheet not in ("grass", "kelp"):
        return view.shown(sheet, light)
    out = tinted(view.shown(sheet, light * (2.2 if mode == "day" else 2.4)), mode, 0.18)
    count = next(plant[2] for plant in theme.PLANTS if plant[0] == sheet)
    return np.concatenate([planted(art, out, sheet, number, count) for number in range(count)], 1)


def stand(art, sheet, number, count):
    """The middle of a plant in its cell and half of its width, in cells."""
    cover = cell(art.view(sheet).alpha(sheet), number, count)[..., 0]
    found = np.flatnonzero(cover[cover.shape[0] * 5 // 6 :].max(0) > 0.3)
    return (found[0] + found[-1]) / 2 / cover.shape[1], (found[-1] - found[0]) / 2 / cover.shape[1]


def planted(art, sheet_picture, sheet, number, count):
    """One plant that grows out of the sand: its feet stand in a round patch,
    each blade ends at its own place, dark and thin."""
    out = cell(sheet_picture, number, count).copy()
    height, width = out.shape[:2]
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    middle, half = (part * width for part in stand(art, sheet, number, count))
    deep = half * LOW
    # A blade that is cut off from the others would float.
    empty = np.flatnonzero(out[:, int(middle) :, 3].max(0) < 0.05)
    if empty.size:
        out[:, int(middle) + empty[0] :] = 0
    arc = np.sqrt(np.clip(1 - ((columns - middle) / half) ** 2, 0, 1))
    own = np.random.default_rng(number + 7).random(width // 4 + 2)
    own = np.interp(np.arange(width) / 4, np.arange(own.size), own)
    foot = height * 0.99 - deep * (1 - arc) - deep * 0.4 * own
    thin = height * 0.1 if sheet == "grass" else height * 0.05
    show = np.clip((foot - rows) / thin, 0, 1)
    out[..., 3] *= show * show * (3 - 2 * show)
    out[..., :3] *= (0.35 + 0.65 * np.clip((foot - rows) / thin / 3, 0, 1))[..., None]
    return out


def tinted(picture, mode, much):
    """A sprite with water between it and the viewer."""
    out = picture.copy()
    out[..., :3] = out[..., :3] * (1 - much) + mix.screen(mix.rgb(FOG[mode][0])) * much
    return out


def cell(sheet, number, across, down=1):
    high, wide = sheet.shape[0] // down, sheet.shape[1] // across
    row, column = divmod(number, across)
    return sheet[row * high : (row + 1) * high, column * wide : (column + 1) * wide]


def set_down(view, picture, where, across, foot=False):
    """A sprite, `across` units wide, with its middle or its foot at a place."""
    x, y, unit = at(view, where)
    size = (max(2, round(across * unit)), max(2, round(across * unit * picture.shape[0] / picture.shape[1])))
    top = y - size[1] if foot else y - size[1] / 2
    return mix.place(view.size, mix.fit(picture, size), (round(x - size[0] / 2), round(top)))


def cast(art, view, mode):
    """Who is where in the still pictures; the numbers of living-deepsea.ts."""
    right, up, size = SWIMS[view.name]
    giant = tinted(lit(art, "giant", mode), mode, 0.3 if mode == "night" else 0.55)
    page = set_down(view, giant, place(right, BEHIND, up), GIANT[0] * size)
    page[..., 3:] *= 1 - view.alpha("hill")
    life, rows = lit(art, "life", mode), len(LIFE) // ACROSS
    for number, right, near, up, size in ((0, -2900, 800, 500, 4), (1, -800, 1200, 2200, 3), (2, 2750, 900, 150, 3)):
        one = tinted(cell(life, number, ACROSS, rows), mode, 0.25)
        page = mix.put(page, set_down(view, one, place(right, near, up), CELL[0] * size))
    page = mix.put(page, set_down(view, tinted(lit(art, "sub", mode), mode, 0.2), place(-1350 if view.name == "tile" else -1900, 1500, 1330), SUB[0] * 0.95))
    kelp, grass = lit(art, "kelp", mode), lit(art, "grass", mode)
    for sheet, number, count, right, near, wide in theme.PLANTS:
        one = cell(kelp if sheet == "kelp" else grass, number, count)
        foot = theme.height(right, near) - 20
        page = mix.put(page, set_down(view, one, place(right, near, foot), wide, True))
    return page


def bubble(size=64):
    """A bubble: a thin bright ring, and two points where light is on it."""
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    far = np.hypot(x, y)
    ring = np.exp(-(((far - 0.8) / 0.075) ** 2)) * (0.62 - 0.38 * (x + y) / 1.4)
    spark = np.exp(-(((x + 0.36) ** 2 + (y + 0.4) ** 2) / 0.02)) + np.exp(-(((x - 0.4) ** 2 + (y - 0.42) ** 2) / 0.05)) * 0.35
    cover = np.clip(ring + spark + np.where(far < 0.8, 0.1, 0), 0, 1)
    return np.concatenate([np.ones((size, size, 3)), cover[..., None]], -1).astype(np.float32)


def smaller(art):
    """The lamps again with fewer pixels: soft light, and large files. By day
    they show the least."""
    for mode, part in (("day", 0.55), ("night", 0.78)):
        for name in ("lamp-a", "lamp-b", "banner-lamp-a", "banner-lamp-b"):
            made = art.saved[f"{name}-{mode}"]
            size = (round(made.width * part), round(made.height * part))
            art.save(np.asarray(made).astype(np.float32) / 255, f"{name}-{mode}", 72, size)


def art(art):
    kit.write(art)
    smaller(art)
    for mode in kit.MODES:
        art.save(lit(art, "giant", mode), f"giant-{mode}", 80)
        art.save(lit(art, "life", mode), f"life-{mode}", 82)
        art.save(lit(art, "sub", mode), f"sub-{mode}", 82, (480, 220))
        art.save(lit(art, "grass", mode), f"grass-{mode}", 76, (690, 225))
        art.save(lit(art, "kelp", mode), f"kelp-{mode}", 76)
    art.save(bubble(), "bubble", 80)
    lamps = {"sun": ("#fff0d8", 1.0), "sky": ("#cfeef2", 0.8), "moon": ("#bfeaff", 0.4), "seal": ("#7fe8ff", 1.0)}
    for name in ("frame", "rider"):
        view = art.view(name)
        art.save(view.shown(name, view.light(name, lamps)), name, 88, (264, 264))
    art.save(kit.shine(art.view("frame"), "frame", "seal", "#7fe8ff", 4, 0.22), "frame-glow", 80, (264, 264))
