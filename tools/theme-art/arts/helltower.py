"""The pictures of Helltower at Midnight: a big moon behind the clock tower,
torches and green mist, and green light out of the ground at twelve; by day the
same hour in an orange dusk. The carts, the bell, the hands, the pendulum and
the skeletons move on the site, so only the still pictures have them baked in."""

import numpy as np
from PIL import Image, ImageDraw

import clouds
import kit
import mix
import spots
from scenes import helltower as theme
from scenes.helltower import ACROSS, BELL, BONE, CELL, CLOCK, FOOT, HOLES, MOON, PARTS, POSES, SHOWN, SLOPE, on_track, place

SUNS = {
    "night": {"moon": ("#b4d0ea", 0.8), "sky": ("#4a7480", 0.3), "sun": ("#7fa0c0", 0.1), "glow": ("#ffc870", 1.0)},
    "day": {"sun": ("#ffcf94", 1.1), "sky": ("#e6cbb0", 0.75), "glow": ("#ffe0a8", 0.7)},
}
TORCH = {"night": ("#ff9a48", 1.2), "day": ("#ffab5c", 0.3)}
DEEP = {"night": ("#6dff5c", 0.6), "day": ("#8cf07a", 0.14)}
FOG = {"night": ("#2a5c4a", 2100, 6500), "day": ("#e0a06a", 2300, 7500)}
# Where the ground meets the sky.
HAZE = {"night": "#3f8465", "day": "#f6c98c"}
# From the ground to the top of the sky.
SKY = {
    "night": ((0, "#3c7a5c"), (0.06, "#28594f"), (0.2, "#163540"), (0.6, "#0a1a2a")),
    "day": ((0, "#ffc97f"), (0.08, "#f3a765"), (0.25, "#cf8060"), (0.7, "#8a6a78")),
}
VEIL = {"night": ("#4a7468", 0.5), "day": ("#fac888", 0.45)}
SOFT = ("lamp-b",)
QUALITY = {"sky": 92}  # the edge of the moon and of the sun
STILL = {"lamp-b": 0.8}
BAKED = ("cast",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 120, 330, 660),
    "plate": ("tile", 3, 118, 640),
}
CARDS = {"glow": ("lamp-b",)}
RADIUS = 330  # of the moon
BONES = 1.75  # how large a skeleton is
CART = 1.6
UNDER_DIAL = 140  # the pendulum shows from here down
# The light on the sprites, over that of the place: they have to stand out.
LIFT = {
    "bones": {"night": {"sun": ("#d4ffc4", 1.5), "sky": ("#8fe08a", 1.2)}, "day": {"sun": ("#ffe2b0", 1.5), "sky": ("#e6d8b0", 1.1)}},
    "parts": {"night": {"sun": ("#ffdcae", 0.9), "sky": ("#8aa0b4", 0.8)}, "day": {}},
}
CARTS = {"page": (-1020, 1300), "banner": (-850, 900), "phone": (-395, 395), "tile": (-640, 640)}
# How far each skeleton is out of the ground in the still pictures.
OUT = (9, 18, 7, 15, 10, 5, 20, 11, 17)


def at(view, where):
    return spots.on(theme, view, where)


def heaven(view, mode):
    """Sky with thin cloud, and the moon behind the tower or dust in the sun."""
    night = mode == "night"
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    colours = np.array([mix.rgb(colour) for _, colour in SKY[mode]])
    sky = np.stack([np.interp(up, [high for high, _ in SKY[mode]], colours[:, i]) for i in range(3)], -1)
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]]
    bank = clouds.deck(way * (1, 1, 1.6), 150, 37, (260, 120), 380)
    veil = np.clip(bank * 0.4 - 0.1, 0, 0.85) * np.clip(1.15 - up / 0.5, 0, 1)
    x, y, unit = at(view, MOON)
    if night:
        sky = sky + mix.stars(view.size, 700, 0.75)
        far = np.hypot(columns - x, rows - y) / unit
        disc = np.clip((RADIUS - far) * unit + 0.5, 0, 1)[..., None]
        seas = mix.noise(view.size, 340 * unit, 300 * unit, 14, 4)
        face = mix.rgb("#fff0b8") * (1.0 - 0.5 * np.clip(seas * 2.1, 0, 1) - 0.12 * (far / RADIUS) ** 3)[..., None]
        sky = sky * (1 - disc) + face * 0.95 * disc
        gone = np.maximum(far - RADIUS, 0)
        sky = sky + mix.rgb("#cdeeb0") * (0.2 * np.exp(-gone / 150) + 0.09 * np.exp(-gone / 800))[..., None]
    else:
        x, y, unit = at(view, (MOON[0], MOON[1] + 300, 330))
        far = np.hypot(columns - x, (rows - y) * 1.15) / unit
        sky = sky + mix.rgb("#ffe3ae") * (0.5 * np.exp(-far / 520) + 0.9 / (1 + np.exp((far - 130) / 9)))[..., None]
    colour, strength = VEIL[mode]
    veil = (veil * strength)[..., None]
    return mix.screen(sky * (1 - veil) + mix.rgb(colour) * veil * (0.7 + sky.mean(-1, keepdims=True)), 1.05)


def air(view, layer, group, colour, soft):
    """The light round everything that glows in a layer."""
    core = np.minimum(np.maximum(view.one(layer, group).max(-1, keepdims=True) - 0.9, 0), 2.5) * mix.rgb(colour)
    return mix.glow(kit.halo(core, soft) * 1.6 + kit.halo(core, soft * 4) * 1.5)


def low_mist(view, mode, seed, strength):
    """Mist that lies on the yard, and the shade on the ground before it."""
    size = view.size
    wide = max(size)
    y = at(view, place(0, -300))[1]
    middle, front = (at(view, place(0, near))[1] for near in (300, 900))
    rows = np.arange(size[1])
    lies = np.interp(rows, [y - 0.14 * size[1], y, middle, front], [0, 0.6, 1, 0.35])
    drift = mix.noise(size, wide * 0.45, wide * 0.05, seed)
    cover = lies[:, None] * np.clip(0.55 + drift * 0.6, 0, 1) * strength
    tone = np.broadcast_to(mix.screen(mix.rgb("#3f8a62" if mode == "night" else "#eec08c")), (*cover.shape, 3))
    mist = np.concatenate([tone, cover[..., None]], -1).astype(np.float32)
    colour, dark = ("#04100f", 0.6) if mode == "night" else ("#4a2410", 0.35)
    shade = np.zeros_like(mist)
    shade[..., :3] = mix.screen(mix.rgb(colour))
    shade[..., 3] = np.interp(rows, [middle, max(front, size[1])], [0, dark])[:, None]
    return mix.put(shade, mist)


def sunk(view, light, colour):
    """The foot of the tower goes down into the mist at the end of the yard."""
    end = at(view, place(0, -5000))[1]
    low = np.interp(np.arange(view.size[1]), [end - 0.17 * view.size[1], end], [0, 0.85])[:, None, None]
    return light * (1 - low) + mix.rgb(colour) * low * view.alpha("far")


def cracks(view, mode):
    """The ground breaks open: bright cracks round every hole, light in the
    air over them."""
    sharp, (width, height) = 2, view.size
    page = Image.new("L", (width * sharp, height * sharp))
    ink, random = ImageDraw.Draw(page), np.random.default_rng(12)
    rows, columns = np.mgrid[0:height, 0:width]
    beams = np.zeros((height, width), np.float32)
    for right, near in HOLES:
        for number in range(9):
            spin = (number + random.uniform(-0.3, 0.3)) / 9 * 2 * np.pi
            line, out = [(right, near, 12.0)], random.uniform(62, 118)
            for step in (0.3, 0.55, 0.8, 1):
                spin += random.uniform(-0.4, 0.4)
                line.append((right + np.cos(spin) * out * step, near + np.sin(spin) * out * step, 12.0 * (1 - step)))
            sides = [(a, n - w) for a, n, w in line] + [(a, n + w) for a, n, w in reversed(line)]
            ink.polygon([tuple(v * sharp for v in at(view, place(a, n))[:2]) for a, n in sides], fill=255)
        x, y, unit = at(view, place(right, near))
        ring = [at(view, place(right + 32 * np.cos(a), near + 26 * np.sin(a)))[:2] for a in np.linspace(0, 6.28, 24)]
        ink.polygon([(a * sharp, b * sharp) for a, b in ring], fill=255)
        high = np.clip((y - rows) / unit, 0, None)
        side = np.abs(columns - x) / unit / (34 + high * 0.16)
        beams += np.exp(-(side**2)) * np.exp(-high / 75) * (rows <= y + 3 * unit) * 0.3
    core = np.asarray(page.resize(view.size, Image.Resampling.BOX), np.float32)[..., None] / 255
    unit, light = at(view, place(0, 300))[2], mix.rgb(DEEP["night"][0])
    hot = core * (light * 2.4 + 0.08) + kit.halo(core * light, 9 * unit) * 1.6 + kit.halo(core * light, 40 * unit) * 1.0
    shine = mix.glow(hot + beams[..., None] * light)
    if mode == "day":
        shine[..., 3] *= 0.55
    return shine


def layers(art, view, mode):
    """Sky, the tower and the rocks, the yard with the station and the tracks,
    its torches, the light from below, the cast of the still pictures, and the
    fence in front."""
    base, unit = SUNS[mode], at(view, place(0, 0))[2]
    out = {"sky": heaven(view, mode)}
    colour, start, thick = FOG[mode]
    out["far"] = view.shown("far", sunk(view, view.fog("far", view.light("far", base), colour, start, thick), HAZE[mode]))
    plain = view.fog("hill", view.light("hill", base), colour, start - 300, thick)
    plain = view.fog("hill", plain, HAZE[mode], 2900, 1500)
    out["hill"] = view.shown("hill", plain)
    out["lamp-a"] = mix.put(
        air(view, "hill", "torch", TORCH[mode][0], 11 * unit),
        view.added("hill", plain, view.light("hill", {"torch": TORCH[mode]})),
    )
    out["lamp-b"] = mix.put(view.added("hill", plain, view.light("hill", {"deep": DEEP[mode]})), cracks(view, mode))
    # The torches stay orange over it.
    flames = np.clip(view.one("hill", "torch").max(-1) - 0.9, 0, 1)
    out["lamp-b"][..., 3] *= 1 - np.clip(mix.blur(flames, 2 * unit) * 1.6, 0, 1)
    if mode == "day":
        out["lamp-a"][..., 3] *= 0.75
    out["cast"] = cast(art, view, mode)
    dim = {name: (tone, strength * 0.75) for name, (tone, strength) in base.items()}
    if mode == "night":
        dim["torch"] = TORCH[mode]
    out["near"] = low_mist(view, mode, 91, 0.42)
    # No part of the fence is in the picture of a phone.
    if "near" in view.names:
        front = view.fog("near", view.light("near", dim), colour, 1500, thick * 2)
        out["near"] = mix.put(out["near"], view.shown("near", front))
    return out


# --- what moves -----------------------------------------------------------------


def lit(art, sheet, mode):
    """The sheets of sprites in the light of the place."""
    view = art.view(sheet)
    lamps = {name: (colour, strength * 1.2) for name, (colour, strength) in SUNS[mode].items()} | LIFT[sheet][mode]
    light = view.light(sheet, lamps)
    if sheet == "bones":
        # The ground shines on their legs.
        rows = POSES * 2 // ACROSS
        light *= np.tile(np.linspace(0.9, 3.4, len(light) // rows), rows)[:, None, None]
    return view.shown(sheet, light)


def cell(sheet, number, across, down=1):
    high, wide = sheet.shape[0] // down, sheet.shape[1] // across
    row, column = divmod(number, across)
    return sheet[row * high : (row + 1) * high, column * wide : (column + 1) * wide]


def set_down(page, picture, where, unit, across, turn=0.0, foot=0.0):
    """A sprite with its middle, or `foot` units under it, at a place."""
    size = (max(2, round(across * unit)), max(2, round(across * unit * picture.shape[0] / picture.shape[1])))
    small = mix.fit(picture, size)
    # Room to turn round a point outside of the picture.
    room = round(abs(foot) * unit) + max(size)
    flat = np.pad(small, ((room, room), (room, room), (0, 0)))
    middle = (room + size[0] / 2, room + size[1] / 2 + foot * unit)
    if turn:
        flat[..., :3] *= flat[..., 3:]
        pages = [Image.fromarray(flat[..., i]).rotate(turn, Image.Resampling.BICUBIC, center=middle) for i in range(4)]
        flat = np.stack([np.asarray(one) for one in pages], -1)
        flat = np.concatenate([np.clip(flat[..., :3] / np.maximum(flat[..., 3:], 1e-3), 0, 1), np.clip(flat[..., 3:], 0, 1)], -1)
    height, width = page.shape[:2]
    return mix.place((width, height), flat, (round(where[0] - middle[0]), round(where[1] - middle[1])))


def cast(art, view, mode):
    """Where everybody is in the still pictures, as living-helltower.ts has it."""
    parts, page = lit(art, "parts", mode), np.zeros((view.size[1], view.size[0], 4), np.float32)

    def show(name, where, size, turn=0.0, foot=0.0):
        nonlocal page
        x, y, unit = where
        picture = cell(parts, PARTS.index(name), len(PARTS))
        page = mix.put(page, set_down(page, picture, (x, y), unit, CELL * size / SHOWN[name][0], turn, foot))

    night, clock = mode == "night", at(view, CLOCK)
    show("pendulum", clock, 1, 5, -172)
    page[: round(clock[1] + UNDER_DIAL * clock[2])] = 0
    show("hand", clock, 0.62, 0 if night else 62, 36)
    show("hand", clock, 0.92, 0 if night else -160, 54)
    show("bell", at(view, BELL), 1.7, 13 if night else 0, -95)
    for side, right in zip((-1, 1), CARTS[view.name]):
        climbs = 470 < abs(right) < 1560
        turn = side * SLOPE if climbs else 0
        show("cart-red" if side < 0 else "cart-blu", at(view, on_track(right, 6)), 1.2 * CART, turn, 58 * CART)
    bones = lit(art, "bones", mode)
    for (right, near), pose in sorted(zip(HOLES, OUT), key=lambda one: one[0][1]):
        x, y, unit = at(view, place(right, near))
        one = cell(bones, pose, ACROSS, POSES * 2 // ACROSS)
        page = mix.put(page, set_down(page, one, (x, y), unit, BONE[0] * BONES, 0, (BONE[1] / 2 - FOOT) * BONES))
    return page


def art(art):
    kit.write(art)
    for mode in kit.MODES:
        art.save(lit(art, "parts", mode), f"parts-{mode}", 84, (1125, 225))
        art.save(lit(art, "bones", mode), f"bones-{mode}", 80, (1188, 756))
    fog = clouds.puffs(4, "#ffffff", "#c4dccb", 128, 17, 0.7)
    art.save(kit.cells(fog, (128, 128), 4), "mist", 60)
    lamps = {"sun": ("#ffe6c0", 0.95), "sky": ("#dfe6e2", 0.7), "deep": ("#6dff5c", 1.0), "glow": ("#ffd070", 1.0)}
    for name in ("frame", "rider"):
        view = art.view(name)
        art.save(view.shown(name, view.light(name, lamps)), name, 88, (264, 264))
    art.save(kit.shine(art.view("frame"), "frame", "deep", "#6dff5c", 4, 0.22), "frame-glow", 80, (264, 264))
