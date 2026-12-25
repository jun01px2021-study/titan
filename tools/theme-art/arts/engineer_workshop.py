"""The pictures of the Engineer's workshop: low sun through the barn door by
day, warm lamps over the bench by night, and the light of a sentry gun that
looks around the room."""

import functools
import math

import numpy as np

import kit
import mix
import scenes
import spots
from arts.mann_co_warehouse import edge, full, laid
from pictures import EVERY
from scenes import engineer_workshop as theme
from tf_places import looking

BASE = {
    "night": {"sky": ("#4a6da8", 0.55), "sun": ("#8fb4f0", 0.22), "air": ("#4a6da8", 0.14), "glow": ("#ffffff", 1)},
    "day": {"sky": ("#dfe9ee", 1.4), "air": ("#f2e4d0", 0.38), "bench": ("#ffdcae", 0.4), "work": ("#ffdcae", 0.2), "glow": ("#ffffff", 1)},
}
# The layer lamp-a: the lamps by night, the sun by day.
LAMPS = {
    "night": {"bench": ("#ffb35c", 1), "work": ("#ffb35c", 1), "farm": ("#ffb35c", 0.07)},
    "day": {"sun": ("#ffdca0", 1.25)},
}
SHAFT = ("#ffe2b0", 0.16)
SCAN = {"night": ("#4a9dff", 0.95), "day": ("#7fc0ff", 0.45)}
SCANS = ("scan-a", "scan-b", "scan-c")
NEAR = {"scan-a": 1, "scan-b": 0.8, "scan-c": 0.35}  # weaker on what is close
HAZE = {"night": ("#16263f", 700, 5200), "day": ("#cfd3cc", 700, 5200)}
OUT = {"night": [(0, "#0a1424"), (0.6, "#1d3557"), (1, "#3c5f86")], "day": [(0, "#86b2d4"), (0.6, "#c4d9e2"), (1, "#f0e6cc")]}
QUALITY = {"hill": 66, "lamp-a": 60}
# It is of dark metal, and has to be seen: a light on its front, and more of all.
FACE = {"night": ("#ffc48a", 1.6), "day": ("#ffe8c8", 0.8)}
GAIN = {"night": 2.4, "day": 1.7}
SOFT = SCANS
STILL = {"scan-a": 0, "scan-b": 0.8, "scan-c": 0, "card": 0}
BAKED = ("act", "card")
CROPS = {"thumb": ("tile", 0, 0, 960), "backdrop": ("phone", 300, 760, 560)}
CARDS = {"look": ("card",)}
# The sheet: its cells side by side, and how large a cell is in the pass.
ACROSS, CELL = 6, 0.9
AWAKE = 13  # the pose in the still pictures


def ways(view):
    """For each pixel the way of its look, one unit deep into the picture."""
    asked = scenes.view(theme, view.name)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])[:3, :3]
    width, height = view.size
    unit = math.tan(math.radians(asked["fov"]) / 2) * asked["over"] / (width / 2)
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    right, up = (columns + 0.5 - width / 2) * unit, (height / 2 - rows - 0.5) * unit
    return (right[..., None] * turn[:, 0] + up[..., None] * turn[:, 1] - turn[:, 2]).astype(np.float32)


def shafts(view, steps=64):
    """How much sunny air each look goes through: the sun comes in by the
    door and by the gaps in the roof."""
    small = (view.size[0] // 3, view.size[1] // 3)
    way, deep = mix.resize(ways(view), small), mix.resize(view.depth("hall")[..., 0], small, sharp=True)
    yaw, pitch = math.radians(theme.SUN[0]), math.radians(theme.SUN[1])
    sun = (math.cos(pitch) * math.cos(yaw), math.cos(pitch) * math.sin(yaw), -math.sin(pitch))
    left, right, top = theme.DOOR
    total = np.zeros(deep.shape, np.float32)
    stops = np.geomspace(40, 760, steps + 1)
    jitter = np.random.default_rng(3).random(deep.shape).astype(np.float32)
    for start, end in zip(stops[:-1], stops[1:]):
        t = start + (end - start) * jitter
        x, y, z = (theme.EYE[i] + way[..., i] * t for i in range(3))
        back = (theme.WIDE - y) / -sun[1]
        at, high = x - sun[0] * back, z - sun[2] * back
        soft = 5 + np.maximum(back, 0) * 0.03
        # Thin and thick streaks, as of leaves and boards before the door.
        streak = 0.72 + 0.28 * np.sin(at * 0.19) * np.sin(at * 0.071 + high * 0.03 + 1)
        lit = edge(at - left, soft) * edge(right - at, soft) * edge(top - high, soft) * streak
        total += lit * (t < deep) * (back > 0) * (end - start) / 500
    return mix.resize(mix.blur(total, 1.6), view.size)[..., None]


def layers(art, view, mode):
    """The barn and the farm; the lamps or the sun; the sentry's light on the
    left, before it and on the right; what the canvas draws for the stills."""
    ones = np.ones((view.size[1], view.size[0], 1), np.float32)

    def page(lamps, air=None):
        """The whole picture in this light."""
        behind = mix.screen(mix.ramp(view.size, OUT[mode], 0.62))
        for layer in ("far", "hall"):
            light = view.fog(layer, view.light(layer, lamps), *HAZE[mode])
            if air is not None and layer == "hall":
                light = light + air * mix.rgb(SHAFT[0]) * SHAFT[1] * view.alpha(layer)
                behind = 1 - (1 - behind) * (1 - mix.screen(air * mix.rgb(SHAFT[0]) * SHAFT[1] * 0.5))
            behind = mix.put(behind, view.shown(layer, light))
        return behind

    lamps = BASE[mode] | LAMPS[mode]
    hill = page(BASE[mode])
    bright = page(lamps, shafts(view) if mode == "day" else None)
    opaque = np.concatenate([bright, ones], -1)
    out = {"hill": np.concatenate([hill, ones], -1), "lamp-a": full(hill, opaque) if mode == "day" else opaque}
    light = view.fog("hall", view.light("hall", lamps), *HAZE[mode])
    for name in SCANS:
        more = view.added("hall", light, view.light("hall", {name: (SCAN[mode][0], SCAN[mode][1] * NEAR[name])}))
        more[..., 3] = np.clip((more[..., 3] - 0.03) / 0.97, 0, 1)
        out[name] = more
    out["act"] = act(art, view, mode)
    # The same with other light, for the cards to fade to and back: a cloud
    # before the sun or dimmer lamps, and the sentry's light elsewhere.
    other = mix.put(mix.put(hill, out["lamp-a"], 0.45), out["scan-c"], 1)
    out["card"] = np.concatenate([mix.put(other, out["act"])[..., :3], ones], -1)
    if view.name == "banner":
        art.save(out["card"], f"banner-look-{mode}", 66, (view.width // 2, view.height // 2))
    return out


# --- the sentry ------------------------------------------------------------------


@functools.cache
def box(gun):
    """The part of the pass that any pose reaches: left, top, width, height."""
    cover = np.max([gun.alpha(f"pose-{number}")[..., 0] for number in range(len(theme.POSES))], 0)
    rows, columns = np.where(cover > 0.02)
    left, top = columns.min() - 3, rows.min() - 3
    return left, top, columns.max() + 4 - left, rows.max() + 4 - top


@functools.cache
def pose(gun, number, mode):
    """One pose in the light of the barn, cut to the box."""
    layer = f"pose-{number}"
    lamps = {**BASE[mode], **LAMPS[mode]}
    lamps["sky"] = (lamps["sky"][0], lamps["sky"][1] * 1.8)
    lamps["front"] = FACE[mode]
    left, top, wide, tall = box(gun)
    return gun.shown(layer, gun.light(layer, lamps) * GAIN[mode])[top : top + tall, left : left + wide]


def carried(view, gun, small):
    """From the pixels of the box to those of a view: the two rows of a
    matrix. Nearly right for a sentry off the middle, as it is small."""
    place, size = (theme.SMALL, theme.LESS) if small else ((*theme.GUN, theme.TALL), 1.0)
    sides = []
    for asked, (x, y, z), unit in ((gun, (*theme.GUN, theme.TALL), 1.0), (view, place, size)):
        turn = math.atan2(y, x)
        middle = (x, y, z + 40 * unit)
        right = (x + 30 * unit * math.sin(turn), y - 30 * unit * math.cos(turn), middle[2])
        spots_ = [spots.on(theme, asked, at)[:2] for at in (middle, right, (x, y, z + 80 * unit))]
        sides.append(np.array(spots_))
    left, top, *_ = box(gun)
    source = np.column_stack([sides[0] - (left, top), np.ones(3)])
    return np.linalg.solve(source, sides[1]).T


def drawn(page, picture, matrix):
    """The picture laid on the page with that matrix."""
    from PIL import Image

    tall, wide = picture.shape[:2]
    corners = np.array([(x, y, 1) for x in (0, wide) for y in (0, tall)]) @ matrix.T
    left, top = np.floor(corners.min(0)).astype(int) - 1
    right, foot = np.ceil(corners.max(0)).astype(int) + 1
    back = np.linalg.inv(np.vstack([matrix, (0, 0, 1)]) + np.array([[0, 0, -left], [0, 0, -top], [0, 0, 0]]))
    # Made larger in one step only when it is less than twice as small.
    flat = picture.copy()
    flat[..., :3] *= flat[..., 3:]
    fine = 2
    back = back @ np.diag([1 / fine, 1 / fine, 1])
    size = ((right - left) * fine, (foot - top) * fine)
    parts = [Image.fromarray(flat[..., i]).transform(size, Image.Transform.AFFINE, back[:2].ravel(), Image.Resampling.BICUBIC) for i in range(4)]
    flat = np.stack([np.asarray(part) for part in parts], -1)
    flat = flat.reshape(foot - top, fine, right - left, fine, 4).mean((1, 3))
    flat[..., :3] /= np.maximum(flat[..., 3:], 1e-3)
    return laid(page, np.clip(flat, 0, 1).astype(np.float32), (left, top))


def act(art, view, mode):
    """The small sentry asleep, the large one awake."""
    page, gun = np.zeros((view.size[1], view.size[0], 4), np.float32), art.view("gun")
    page = drawn(page, pose(gun, 0, mode), carried(view, gun, True))
    return drawn(page, pose(gun, AWAKE, mode), carried(view, gun, False))


# --- the small pictures -------------------------------------------------------------


def plate(size, mode):
    """The nameplate: brushed steel with rivets, and gear wheels pressed into
    its right end, faint, as a long name reaches them."""
    width, height = size
    night = mode == "night"
    steel, rim, blue = (mix.rgb(tone) for tone in (("#26323f", "#7f97ac", "#2f6ea6") if night else ("#d0d7dc", "#ffffff", "#5b93c4")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    brushed = mix.noise(size, width * 0.8, 1.2, 5) * 0.16 + mix.noise(size, width * 0.5, 40, 6) * 0.2
    page = steel * (1.05 + brushed + 0.12 * np.cos(rows / height * 3.1))[..., None]
    strong = 0.13 if night else 0.2
    for x, y, reach, teeth, turn in ((0.93, 0.72, 0.5, 16, 0), (0.835, 0.2, 0.3, 10, 0.2)):
        across, down = columns - x * width, rows - y * height
        far, way = np.hypot(across, down) / (reach * height), np.arctan2(down, across) + turn
        tooth = 0.88 + 0.12 * np.clip(np.sin(way * teeth) * 3 + 0.5, 0, 1)
        inside = np.clip((tooth - far) * reach * height / 2, 0, 1) * np.clip((far - 0.3) * reach * height / 2, 0, 1)
        lit = np.clip((inside - np.roll(inside, (3, 3), (0, 1))), -1, 1)
        page = page + ((blue - page) * (inside * strong)[..., None]) + (lit * 0.12)[..., None] * rim
    edge_ = np.minimum(np.minimum(rows, height - 1 - rows), np.minimum(columns, width - 1 - columns))
    page = page + (np.exp(-(((edge_ - height * 0.03) / 2.5) ** 2)) * 0.35)[..., None] * (rim - page)
    for x in (0.018, 0.982):
        for y in (0.13, 0.87):
            far = np.hypot(columns - x * width, rows - y * height) / (height * 0.045)
            cover = np.clip((1 - far) * 5, 0, 1)[..., None]
            round_ = 0.75 + 0.4 * np.clip((x * width - columns + y * height - rows) / (height * 0.05), -1, 1)
            page = page * (1 - 0.4 * np.exp(-((far / 1.5) ** 4)))[..., None] * (1 - cover) + rim * 0.6 * round_[..., None] * cover
    return mix.screen(np.maximum(page, 0).astype(np.float32), 1.1)


def art(art):
    kit.write(art)
    ring, gun = art.view("frame"), art.view("gun")
    lamps = {"sky": ("#dfe3ea", 0.9), "front": ("#fff4e4", 1.5), "bulb": ("#a8d8ff", 0.45), "glow": ("#ffffff", 1)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "bulb", "#58b4ff", 6, 0.9), "frame-light", 80, (264, 264))
    *_, wide, tall = box(gun)
    size = (round(wide * CELL), round(tall * CELL))
    print(f"cell {size}, across {ACROSS}")
    for view in ("page", "banner"):
        for small in (False, True):
            print(view, "small" if small else "large", (carried(art.view(view), gun, small) @ np.diag([1 / CELL, 1 / CELL, 1])).round(4).tolist())
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(plate((960, 240), mode), name, 86, EVERY[name])
        art.save(kit.cells([mix.fit(pose(gun, n, mode), size) for n in range(len(theme.POSES))], size, ACROSS), f"sentry-{mode}", 72)
