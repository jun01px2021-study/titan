"""The pictures of the dodgeball court: a low sun on it in the evening,
floodlights in the dusty air by night, the Pyros who blow the rocket back, and
the light of its end."""

import functools
import math

import numpy as np

import kit
import mix
import scenes
import spots
from arts.mann_co_warehouse import edge, full, laid
from pictures import EVERY
from scenes import dodgeball_court as theme
from tf_places import looking

BASE = {
    "night": {"sky": ("#4a6db0", 0.3), "walk": ("#ffb35c", 0.55), "red": ("#ff4a30", 0.2), "blu": ("#3a8cff", 0.2), "glow": ("#ffffff", 0.6)},
    "day": {"sky": ("#a9bce0", 1.25), "walk": ("#ffcf90", 0.3), "glow": ("#ffffff", 0.35)},
}
# The layer lamp-a: the floodlights by night, the sun by day.
LAMPS = {"night": {"flood": ("#e2ecff", 0.3), "glow": ("#ffffff", 1)}, "day": {"sun": ("#ffbf7a", 1.15)}}
BOOM = {"night": ("#ff8a30", 1.1), "day": ("#ff9a40", 0.9)}
HAZE = {"night": ("#0e1c36", 1000, 7000), "day": ("#e6a878", 1000, 6500)}
OUT = {
    "night": [(0, "#081120"), (0.6, "#14284a"), (1, "#3a5683")],
    "day": [(0, "#5f86bb"), (0.45, "#a9b4c8"), (0.75, "#f0bd8c"), (1, "#ffcf8e")],
}
CLOUD = {"night": ("#4a6694", 0.35), "day": ("#ffb692", 0.75)}
BEAM = ("#cfe0ff", 0.12)
QUALITY = {"hill": 66, "lamp-a": 60}
STILL = {"boom": 0, "clash": 0, "card": 0}
# `layers` saves the light of the blasts itself: a third of the size is enough.
BAKED = ("act", "card", *theme.BOOM)
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 250, 260, 400)}
CARDS = {"end": ("card",)}
# The sheets: cells side by side, and how large a cell is in the pass.
ACROSS, CELL = 5, 0.6
GAIN = {"night": 1.15, "day": 1.1}


# --- the air -----------------------------------------------------------------------


def ways(view):
    """For each pixel the way of its look, one unit deep into the picture."""
    asked = scenes.view(theme, view.name)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])[:3, :3]
    width, height = view.size
    unit = math.tan(math.radians(asked["fov"]) / 2) * asked["over"] / (width / 2)
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    right, up = (columns + 0.5 - width / 2) * unit, (height / 2 - rows - 0.5) * unit
    return (right[..., None] * turn[:, 0] + up[..., None] * turn[:, 1] - turn[:, 2]).astype(np.float32)


@functools.cache
def beams(view, steps=48):
    """The dust in the light of the floodlights over the court."""
    small = (view.size[0] // 3, view.size[1] // 3)
    way, deep = mix.resize(ways(view), small), mix.resize(view.depth("hall")[..., 0], small, sharp=True)
    stops = np.linspace(260, 1120, steps + 1)
    jitter = np.random.default_rng(3).random(deep.shape).astype(np.float32)
    total = np.zeros(deep.shape, np.float32)
    for start, end in zip(stops[:-1], stops[1:]):
        t = start + (end - start) * jitter
        at = np.array(theme.EYE, np.float32) + way * t[..., None]
        for x, y in theme.POLES:
            for aside, turned in ((-40, 13), (0, 0), (40, -13)):
                yaw, down = math.atan2(240 - y, -x * 0.45) + math.radians(turned), math.radians(27)
                aim = np.float32((math.cos(down) * math.cos(yaw), math.cos(down) * math.sin(yaw), -math.sin(down)))
                off = at - np.float32((x + aside, y - 26, theme.LAMP - 8))
                far = np.linalg.norm(off, axis=-1)
                turn = np.degrees(np.arccos(np.clip((off @ aim) / np.maximum(far, 1), -1, 1)))
                total += np.exp(-((turn / 9) ** 2)) * np.exp(-far / 300) * (t < deep) * (end - start) / 260
    return mix.resize(mix.blur(total, 2.2), view.size)[..., None]


def heavens(view, mode):
    """The evening sky with long thin clouds, or the night over the town."""
    asked = scenes.view(theme, view.name)
    level = 0.5 - math.tan(math.radians(asked["pitch"])) / math.tan(math.radians(asked["fov"]) / 2) / asked["over"] / 2 * view.size[0] / view.size[1]
    page = mix.ramp(view.size, OUT[mode], max(0.12, level))
    width = view.size[0]
    streaks = mix.noise(view.size, width * 0.5, width * 0.045, 11)
    tone, strong = CLOUD[mode]
    cover = np.clip((streaks - 0.1) * 1.6, 0, 1)[..., None] * strong
    return page * (1 - cover) + mix.rgb(tone) * cover


# --- the layers --------------------------------------------------------------------


def layers(art, view, mode):
    """The court; the sun or the floodlights on it; the light of a rocket that
    ends; what the canvas draws, for the stills."""
    ones = np.ones((view.size[1], view.size[0], 1), np.float32)
    sky = heavens(view, mode)

    def page(lamps, air=None):
        behind = mix.screen(sky)
        for layer in ("far", "hall"):
            light = view.fog(layer, view.light(layer, lamps), *HAZE[mode])
            behind = mix.put(behind, view.shown(layer, light))
        if air is not None:
            behind = 1 - (1 - behind) * (1 - mix.screen(air * mix.rgb(BEAM[0]) * BEAM[1]))
        return behind

    lamps = BASE[mode] | LAMPS[mode]
    hill = page(BASE[mode])
    bright = page(lamps, beams(view) + flares(view) if mode == "night" else None)
    opaque = np.concatenate([bright, ones], -1)
    out = {"hill": np.concatenate([hill, ones], -1), "lamp-a": full(hill, opaque) if mode == "day" else opaque}
    light = view.fog("hall", view.light("hall", lamps), *HAZE[mode])
    for name in theme.BOOM:
        more = view.added("hall", light, view.light("hall", {name: BOOM[mode]}))
        more[..., 3] = np.clip((more[..., 3] - 0.03) / 0.97, 0, 1)
        out[name] = more
        if view.name in kit.PREFIX:
            art.save(more, f"{kit.PREFIX[view.name]}{name}-{mode}", 60, (view.size[0] // 3, view.size[1] // 3))
    out["act"] = act(art, view, mode, FLYING)
    # The same a moment later, for the cards to fade to and back.
    other = mix.put(mix.put(mix.put(hill, out["lamp-a"]), out["boom"]), act(art, view, mode, ENDED))
    out["card"] = np.concatenate([other[..., :3], ones], -1)
    if view.name == "banner":
        art.save(out["card"], f"banner-end-{mode}", 66, (view.size[0] // 2, view.size[1] // 2))
    return out


def flares(view):
    """The glare around the lamps themselves."""
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)
    total = np.zeros(rows.shape, np.float32)
    for x, y in theme.POLES:
        for aside in (-40, 0, 40):
            left, top, unit = spots.on(theme, view, (x + aside, y - 34, theme.LAMP - 10))
            far = np.hypot(columns - left, rows - top) / unit
            total += np.exp(-((far / 12) ** 2)) * 1.3 + 0.35 / (1 + (far / 14) ** 2)
    return total[..., None]


# --- the two Pyros and the rocket --------------------------------------------------------

# Which poses and where the rocket is, how far on (0 to 1), and to which side.
FLYING = {"red": 3, "blu": 3, "from": "red", "gone": 0.42}
ENDED = {"red": 0, "blu": 8, "from": "red", "gone": 1}
SPOT = {"red": theme.RED, "blu": theme.BLU}


@functools.cache
def box(seen, side):
    """The part of the pass that any pose reaches: left, top, width, height."""
    cover = np.max([seen.alpha(f"{side}-{number}")[..., 0] for number in range(len(theme.POSES))], 0)
    rows, columns = np.where(cover > 0.02)
    left, top = columns.min() - 3, rows.min() - 3
    return left, top, columns.max() + 4 - left, rows.max() + 4 - top


@functools.cache
def pose(seen, side, number, mode):
    """One pose in the light of the court, cut to the box."""
    layer, lamps = f"{side}-{number}", {**BASE[mode], **LAMPS[mode]}
    lamps["sky"] = (lamps["sky"][0], lamps["sky"][1] * 1.3)
    left, top, wide, tall = box(seen, side)
    return seen.shown(layer, seen.light(layer, lamps) * GAIN[mode])[top : top + tall, left : left + wide]


def carried(view, side):
    """From the pixels of the box to those of a view: the two rows of a
    matrix. Both are seen from the same place, so it is nearly right."""
    x, y = SPOT[side]
    places = [(x + aside, y, high) for aside in (-30, 0, 30) for high in (0, 38, 76)]
    one, two = (np.array([spots.spot(scenes.view(theme, name), at)[:2] for at in places]) for name in (side, view))
    return one, two


def matrix(art, view, side):
    one, two = carried(view, side)
    left, top, *_ = box(art.view(side), side)
    source = np.column_stack([one - (left, top), np.ones(len(one))])
    return np.linalg.lstsq(source, two, rcond=None)[0].T


def drawn(page, picture, by):
    """The picture laid on the page with that matrix."""
    from PIL import Image

    tall, wide = picture.shape[:2]
    corners = np.array([(x, y, 1) for x in (0, wide) for y in (0, tall)]) @ by.T
    left, top = np.floor(corners.min(0)).astype(int) - 1
    right, foot = np.ceil(corners.max(0)).astype(int) + 1
    back = np.linalg.inv(np.vstack([by, (0, 0, 1)]) + np.array([[0, 0, -left], [0, 0, -top], [0, 0, 0]]))
    fine = 2 if np.linalg.norm(by[:, 0]) > 0.5 else 4
    back = back @ np.diag([1 / fine, 1 / fine, 1])
    flat = picture.copy()
    flat[..., :3] *= flat[..., 3:]
    size = ((right - left) * fine, (foot - top) * fine)
    parts = [Image.fromarray(flat[..., i]).transform(size, Image.Transform.AFFINE, back[:2].ravel(), Image.Resampling.BICUBIC) for i in range(4)]
    flat = np.stack([np.asarray(part) for part in parts], -1)
    flat = flat.reshape(foot - top, fine, right - left, fine, 4).mean((1, 3))
    flat[..., :3] /= np.maximum(flat[..., 3:], 1e-3)
    return laid(page, np.clip(flat, 0, 1).astype(np.float32), (left, top))


def flight(gone, start="red"):
    """Where the rocket is between the two: it comes from one, rises and
    curves over the middle. The same as in living-dodgeball.ts."""
    ends = [np.array((-132.0, 108, 50)), np.array((136.0, 120, 50))]
    one, two = ends if start == "red" else ends[::-1]
    return one + (two - one) * gone + np.array((0, 46, 62)) * math.sin(math.pi * gone)


def act(art, view, mode, now):
    page = np.zeros((view.size[1], view.size[0], 4), np.float32)
    for side in ("red", "blu"):
        page = drawn(page, pose(art.view(side), side, now[side], mode), matrix(art, view.name, side))
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)

    def dab(place, wide, tone, strong, inside=2.0):
        """A soft round light at a place of the court."""
        left, top, unit = spots.on(theme, view, place)
        far = np.hypot(columns - left, rows - top) / (unit * wide)
        return (np.exp(-(far**inside)) * strong)[..., None] * mix.rgb(tone)

    if now["gone"] >= 1:
        end = theme.BOOM["boom"]
        rng, light = np.random.default_rng(5), 0
        smoke = np.zeros(rows.shape, np.float32)
        for number in range(16):
            off = rng.normal(size=3) * (17, 6, 15) + (0, 0, 8)
            left, top, unit = spots.on(theme, view, end + off)
            smoke = np.maximum(smoke, np.exp(-((np.hypot(columns - left, rows - top) / unit / rng.uniform(9, 17)) ** 4)))
            light = light + dab(end + off * 0.75, rng.uniform(6, 13), "#ff6a1c", 0.42, 3)
        puffs = mix.noise(view.size, 60, 60, 4) * 0.35 + 0.5
        dark = mix.rgb("#4b3c36") * puffs[..., None]
        page = mix.put(page, np.concatenate([mix.screen(dark), (smoke * 0.85)[..., None]], -1).astype(np.float32))
        light = light + dab(end, 11, "#ffd48a", 1.3) + dab(end, 52, "#ff8a30", 0.35)
        return mix.put(page, mix.glow(light))
    light = 0
    for step in range(26):
        gone = now["gone"] - 0.013 * step
        if gone > 0:
            fades = (1 - step / 26) ** 1.5
            light = light + dab(flight(gone), 4.2 + step * 0.16, "#ff5a30", 0.75 * fades)
    at, after = flight(now["gone"]), flight(now["gone"] + 0.02)
    light = light + dab(flight(now["gone"] - 0.035), 6, "#ffd9a0", 2.2) + dab(at, 24, "#ff5230", 0.2)
    # The blow of air before the one who sent it.
    x, y = SPOT["red"]
    for ring, strong in ((8, 0.22), (15, 0.16), (23, 0.1)):
        left, top, unit = spots.on(theme, view, (x + 56 + ring, y - 6, 54))
        far = np.hypot((columns - left) / 0.45, rows - top) / unit
        light = light + (np.exp(-(((far - ring) / 3.2) ** 2)) * strong + np.exp(-((far / ring) ** 2)) * strong * 0.5)[..., None] * mix.rgb("#eaf4ff")
    page = mix.put(page, mix.glow(light))
    (left, top, unit), (ahead, higher, _) = (spots.on(theme, view, place) for place in (at, after))
    return rocket(art, page, mode, (left, top), 40 * unit, math.atan2(higher - top, ahead - left))


def shell(art, mode):
    """The rocket by itself, its nose to the right."""
    seen = art.view("rocket")
    lamps = {"night": {"sky": ("#7f9ccc", 1.2), "front": ("#dce9ff", 1.1)}, "day": {"sky": ("#c2cde6", 1.3), "front": ("#ffd2a0", 1.2)}}[mode]
    return kit.trim(seen.shown("rocket", seen.light("rocket", lamps)))


def rocket(art, page, mode, at, long, turn):
    picture = shell(art, mode)
    scale, (tall, wide) = long / picture.shape[1], picture.shape[:2]
    spin = np.array([[math.cos(turn), -math.sin(turn)], [math.sin(turn), math.cos(turn)]]) * scale
    return drawn(page, picture, np.column_stack([spin, np.array(at) - spin @ (wide / 2, tall / 2)]))


# --- the small pictures -------------------------------------------------------------


def plate(size, mode):
    """The nameplate: the floor of the court, RED's paint going over into
    BLU's, its white lines, and a rocket's trail to the right end."""
    width, height = size
    night = mode == "night"
    red, blue, line = (mix.rgb(tone) for tone in (("#4a2420", "#1d3a56", "#8fa3b8") if night else ("#edcabf", "#c6d9ea", "#ffffff")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    worn = mix.noise(size, 90, 60, 5) * 0.12 + mix.noise(size, 9, 9, 6) * 0.05
    half = edge(columns - width * 0.62 - (rows - height / 2) * 0.35, 3)[..., None]
    page = (red * (1 - half) + blue * half) * (1.05 + worn)[..., None]
    strong = 0.26 if night else 0.75
    middle = np.exp(-(((columns - width * 0.62 - (rows - height / 2) * 0.35) / 4.5) ** 4))
    far = np.hypot(columns - width * 0.62, (rows - height / 2) * 1.05)
    round_ = np.exp(-(((far - height * 0.62) / 3.6) ** 4))
    mark = np.maximum(middle, round_) * np.clip(0.9 + worn * 3, 0, 1) * strong
    page = page + mark[..., None] * (line - page)
    rim = np.minimum(np.minimum(rows, height - 1 - rows), np.minimum(columns, width - 1 - columns))
    page = page + (np.exp(-(((rim - height * 0.035) / 2.6) ** 2)) * (0.4 if night else 0.8))[..., None] * (line - page)
    return mix.screen(np.maximum(page, 0).astype(np.float32), 1.1)


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#dfe3ea", 0.9), "front": ("#fff4e4", 1.5), "bulb": ("#fff0cf", 0.45), "glow": ("#ffffff", 1)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "bulb", "#ffe2a8", 6, 0.9), "frame-light", 80, (264, 264))
    for side in ("red", "blu"):
        seen = art.view(side)
        *_, wide, tall = box(seen, side)
        size = (round(wide * CELL), round(tall * CELL))
        print(f"{side}: cell {size}, across {ACROSS}")
        for view in ("page", "banner"):
            print(view, side, (matrix(art, view, side) @ np.diag([1 / CELL, 1 / CELL, 1])).round(4).tolist())
        for mode in kit.MODES:
            poses = [mix.fit(pose(seen, side, n, mode), size) for n in range(len(theme.POSES))]
            art.save(kit.cells(poses, size, ACROSS), f"{side}-{mode}", 72)
    for mode in kit.MODES:
        art.save(plate((960, 240), mode), f"plate-{mode}", 86, EVERY[f"plate-{mode}"])
        flying = shell(art, mode)
        art.save(flying, f"rocket-{mode}", 84, (192, round(192 * flying.shape[0] / flying.shape[1])))
