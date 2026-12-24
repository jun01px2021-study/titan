"""The pictures of Space Base: chalk ground in the blue light of a planet, or
in a hard white sun under a black sky."""

import numpy as np

import clouds
import kit
import mix
from scenes.space_base import DAY, DISH, LIGHTS, NIGHT, ROCK

SOFT = ("hill-a", "hill-b")
STILL = {}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 80, 330, 760),
    "plate": ("tile", 20, 130, 900),
}
CARDS = {"glow": ("hill-b",)}
# What lights up together, and how strong by day.
SETS = {"a": ("lamps", "flood", "glow"), "b": ("ring",)}
POWER = {"night": 1.0, "day": 0.35}
# The planet in each view: its middle and how wide it is, in parts of the
# width, and the point of its edge the sun catches (degrees, 0 is right).
PLANET = {"page": (0.075, 0.075, 0.115), "banner": (0.425, 0.115, 0.092), "phone": (0.24, 0.36, 0.3), "tile": (0.47, 0.17, 0.125)}
# The meteors of the still pictures: where the head is, how long, how bright.
FALLS = {
    "page": ((0.31, 0.022, 0.07, 1), (0.62, 0.035, 0.05, 0.6), (0.925, 0.05, 0.06, 0.9), (0.45, 0.09, 0.09, 0.9), (0.72, 0.14, 0.07, 0.7)),
    "banner": ((0.335, 0.075, 0.06, 0.9), (0.545, 0.05, 0.045, 0.7), (0.78, 0.045, 0.05, 0.9), (0.27, 0.03, 0.03, 0.5)),
    "phone": ((0.52, 0.2, 0.2, 1), (0.82, 0.3, 0.14, 0.7), (0.3, 0.12, 0.1, 0.5)),
    "tile": ((0.36, 0.1, 0.1, 1), (0.66, 0.06, 0.07, 0.8), (0.17, 0.05, 0.06, 0.6)),
}
SLOPE = (-0.86, 0.5)  # the way they fall


def layers(art, view, mode):
    """Sky with the planet, far hills, the base, its two sets of lamps."""
    night = mode == "night"
    lamps = NIGHT if night else DAY
    out = {"sky": sky(view, night)}

    def lit(layer, sets=()):
        light = view.light(layer, lamps)
        for one in sets:
            light = light + view.light(layer, {n: (LIGHTS[n][0], LIGHTS[n][1] * POWER[mode]) for n in SETS[one]})
        return light

    small = view.name in ("phone", "tile")
    hill = view.shown("hill", lit("hill"))
    if small:
        # Without a canvas over it: the dish stands still, meteors fall behind.
        out["falls"] = falls(view, mode)
    out["far"] = mix.spread(view.shown("far", lit("far")), hill, 40)
    if small and "dish" in view.names:
        out["dish"] = view.shown("dish", lit("dish"))
    out["hill"] = hill
    for one in SETS:
        more = lit("hill", (one,)) - lit("hill")
        glow = view.added("hill", lit("hill"), more)
        out[f"hill-{one}"] = mix.put(air(view, one, POWER[mode]), glow)
    return out


def air(view, one, power):
    """A little glow around what shines itself; there is no air for more."""
    wide = max(view.size)
    light = view.light("hill", {n: (LIGHTS[n][0], 1) for n in SETS[one] if n in ("glow", "ring")})
    source = np.minimum(light, 1.5) * (light.max(-1, keepdims=True) > 0.5)
    return mix.glow((kit.halo(source, wide * 0.0016) * 0.7 + kit.halo(source, wide * 0.006) * 0.5) * power)


def sky(view, night):
    width, height = view.size
    page = mix.ramp(view.size, [(0, "#010205"), (1, "#050a16")] if night else [(0, "#030509"), (1, "#0b1222")])
    # Stars, more of them in one wide band.
    y, x = np.mgrid[0:height, 0:width] / width
    band = np.exp(-(((y - 0.05 - 0.42 * (1 - x)) / 0.13) ** 2))[..., None]
    dust = np.clip(mix.noise(view.size, width * 0.3, width * 0.08, 12) + 0.35, 0, 1)[..., None]
    page = page + mix.rgb("#22345c") * band * dust * (0.5 if night else 0.35)
    flat = 1200 * 1920 * 0.75
    few = mix.stars(view.size, 1500 * flat / (1920 * 1200), 1.4) + mix.stars(view.size, 2600, 1.4, 9) * band
    page = page + few * (1.0 if night else 0.6)
    left, top, radius = PLANET[view.name]
    return planet(mix.screen(page, 1.1), left * width, top * width, radius * width, night)


def planet(page, left, top, radius, night):
    """A blue world with clouds, half in the sun, thin air around its edge."""
    height, width = page.shape[:2]
    y, x = np.mgrid[0:height, 0:width] + 0.5
    x, y = (x - left) / radius, (y - top) / radius
    far = np.hypot(x, y)
    near = np.sqrt(np.clip(1 - far**2, 0, 1))
    normal = np.stack([x, y, near], -1)
    sun = np.array([0.74, 0.46, 0.1] if night else [0.66, 0.42, 0.52])
    sun = sun / np.linalg.norm(sun)
    # Lands and clouds on the ball: noise, tighter towards the edge.
    size = 700
    turn = 0.55
    u = np.arctan2(x, near + 1e-6) / np.pi + 0.5
    v = np.arcsin(np.clip(y * np.cos(turn) - x * np.sin(turn) * 0.4, -1, 1)) / np.pi + 0.5

    def on(seed, across, down, octaves=7):
        flat = mix.noise((size, size), size * across, size * down, seed, octaves)
        flat = (flat - flat.mean()) / flat.std()
        warp = 0.05 * np.sin(v * 21 + u * 6)
        row = np.clip((v + warp * 0.35) * (size - 1), 0, size - 1).astype(int)
        column = np.clip((u + warp) * (size - 1), 0, size - 1).astype(int)
        return flat[row, column]

    ground = np.clip(on(5, 0.35, 0.3) * 1.6 - 0.5, 0, 1)[..., None]
    white = np.clip(on(23, 0.5, 0.1) * 0.75 + on(31, 0.12, 0.05) * 0.4 - 0.15, 0, 1)[..., None] ** 1.2
    colour = mix.rgb("#0f4c96") * (1 - ground) + mix.rgb("#5d7a4c") * ground
    colour = colour * (1 - white) + mix.rgb("#f4f8ff") * white
    day = (normal * sun).sum(-1)
    light = np.clip(day * 1.25 + 0.06, 0, 1)[..., None] ** 0.9
    rim = np.clip(1 - near, 0, 1)[..., None] ** 2.6
    facing = np.clip(day * 1.4 + 0.3, 0, 1)[..., None]
    ball = colour * (light * 1.15 + 0.006) + mix.rgb("#63b4ff") * rim * facing * 0.9
    cover = np.clip((1 - far) * radius + 0.5, 0, 1)[..., None]
    out = page * (1 - cover) + mix.screen(ball, 1.25) * cover
    # Its air, and the light it throws around itself.
    side = np.clip((x * sun[0] + y * sun[1]) / np.maximum(far, 1e-3) * 0.75 + 0.3, 0, 1)
    thin = np.exp(-np.clip(far - 1, 0, 9) / 0.018) * 0.75 + np.exp(-np.clip(far - 1, 0, 9) / 0.12) * 0.16
    halo = (thin * side)[..., None] * mix.rgb("#5aa9ff")
    return mix.put(out, mix.glow(halo * (1 - cover)))


def falls(view, mode):
    """The shower as it stands in a still picture."""
    width, height = view.size
    y, x = (np.mgrid[0:height, 0:width] + 0.5) / width
    total = np.zeros((height, width, 3), np.float32)
    for left, top, long, power in FALLS[view.name]:
        way = np.array(SLOPE) / np.hypot(*SLOPE)
        along = -((x - left) * way[0] + (y - top) * way[1])
        off = np.abs((x - left) * way[1] - (y - top) * way[0])
        gone = np.clip(along / long, 0, 1)
        tail = np.where(along >= 0, (1 - gone) ** 1.8, 0) * np.exp(-((off / (0.0011 * (1 - 0.6 * gone))) ** 2))
        far = np.hypot(x - left, y - top)
        total += tail[..., None] * mix.rgb("#cfe4ff") * 1.6 * power
        total += (np.exp(-((far / 0.0022) ** 2)) * 3 + np.exp(-far / 0.006) * 0.5)[..., None] * mix.rgb("#fff1dc") * power
    return mix.glow(total)


def still(art, name, mode):
    """The page or the banner with all the canvas draws, as it stands still."""
    view = art.view(name)
    stood = layers(art, view, mode)
    page = mix.put(stood["sky"], falls(view, mode))
    page = mix.put(mix.put(page, rocks(art, name, mode)), stood["far"])
    lamps = NIGHT if mode == "night" else DAY
    page = mix.put(page, view.shown("dish", view.light("dish", lamps)))
    for layer in ("hill", "hill-a", "hill-b"):
        page = mix.put(page, stood[layer])
    return page


def rocks(art, name, mode):
    """Some rocks that drift between the stars."""
    view = art.view(name)
    whole = turning(art, "rocks", mode)
    cell = ROCK["cell"] * 2 if whole.shape[1] > ROCK["across"] * ROCK["cell"] else ROCK["cell"]
    page = np.zeros((view.height, view.width, 4), np.float32)
    spots = {
        "page": ((0.2, 0.045, 0.03, 2), (0.56, 0.045, 0.03, 15), (0.83, 0.052, 0.022, 9), (0.96, 0.085, 0.016, 5)),
        "banner": ((0.62, 0.045, 0.016, 3), (0.9, 0.06, 0.026, 11), (0.31, 0.05, 0.012, 17)),
    }[name]
    for left, top, wide, number in spots:
        across, down = number % ROCK["across"] * cell, number // ROCK["across"] * cell
        size = round(wide * view.width)
        one = mix.fit(whole[down : down + cell, across : across + cell], (size, size))
        page = mix.put(page, mix.place(view.size, one, (left * view.width, top * view.width)))
    return page


def turning(art, name, mode):
    """A sheet of a thing in all its turns."""
    view = art.view(name)
    lamps = {n: (c, s * (1.5 if mode == "night" else 1)) for n, (c, s) in (NIGHT if mode == "night" else DAY).items()}
    return view.shown(name, view.light(name, lamps))


def art(art):
    kit.write(art)
    for name, saved in (("page", "{}"), ("banner", "banner-{}")):
        for mode in kit.MODES:
            art.save(art.middle(still(art, name, mode), name), saved.format(mode), 78)
        # Where the land hides the sky, for what flies behind it.
        view = art.view(name)
        half = (view.width // 2, view.height // 2)
        for layer in ("far", "hill"):
            cover = view.alpha(layer)
            shape = np.concatenate([np.zeros((*cover.shape[:2], 3), np.float32), cover], -1)
            art.save(shape, f"{'' if name == 'page' else 'banner-'}{layer}-mask", 40, half)
    lamps = {"sun": ("#fff4e2", 0.95), "planet": ("#a9c9ff", 0.5), "sky": ("#cfdcf0", 0.5), "ring": ("#8fd0ff", 1)}
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "beacon", "#ff4a3a", 4), "frame-lights", 84, (264, 264))
    for mode in kit.MODES:
        art.save(turning(art, "dishes", mode), f"dish-{mode}", 80)
        art.save(turning(art, "rocks", mode), f"rocks-{mode}", 78)
        dust = clouds.puffs(4, *(("#8fa6cc", "#2a3550") if mode == "night" else ("#f4f1ea", "#77736d")), size=160, seed=61, wispy=0.7)
        art.save(kit.cells(dust, (160, 160), 4), f"dust-{mode}", 58)
    # The radar of the frame: all its turns in one row.
    view = art.view("dishes")
    whole = view.shown("dishes", view.light("dishes", {**lamps, "sky": ("#cfdcf0", 0.8)}))
    side = DISH["cell"]
    every = [
        whole[row * side : (row + 1) * side, column * side : (column + 1) * side]
        for row in range(DISH["down"])
        for column in range(DISH["across"])
    ]
    art.save(kit.cells(every, (72, 72), len(every)), "frame-radar", 82)
