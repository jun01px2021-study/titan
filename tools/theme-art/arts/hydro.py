"""The pictures of Hydro Thunderstorm: slate night or a bruised green
afternoon, one warm lamp, and the same land again as the lightning sees it."""

import numpy as np

import clouds
import kit
import mix
import spots
from scenes import hydro as theme
from scenes.hydro import DOWN, LAMP, STRIKE

NIGHT = {"sky": ("#6d82a6", 2.6), "gap": ("#9db4d2", 0.4), "glow": ("#ffb861", 0.5)}
DAY = {"sky": ("#a3b3a6", 1.7), "gap": ("#ecedc4", 0.5), "glow": ("#ffd9a0", 0.35)}
FLASH = {"night": ("#e2ebff", 1.15), "day": ("#f0f3ff", 1.1)}
LAMPS = {"night": ("#ff9a3c", 1.3), "day": ("#ffa64a", 0.7)}
FOG = {"night": ("#26344a", 3000, 15000), "day": ("#7f8f83", 2800, 15000)}
MIST = {"night": "#8493b0", "day": "#a3aeae"}  # the same rain in the flash
SOFT = ("sky", "far", "lamp-a", "lamp-b", "flash-2", "near")
STILL = {"lamp-a": 0.5, "lamp-b": 0.5, "flash-1": 0.55, "flash-2": 0.5}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 0, 520, 900),
    "plate": ("tile", 130, 150, 830),
}
CARDS = {"glow": ("flash-2", "flash-1")}
# (dark, light) of the clouds, and the gap at the horizon.
CLOUDS = {
    "night": ("#090d15", "#35445a", "#8fa3bd"),
    "day": ("#36423f", "#8b998e", "#ecebc6"),
}
TALL = {"page": 0.2, "banner": 0.16, "phone": 0.42, "tile": 0.3}


def heaps(way, drift=(0, 0)):
    """How deep the storm hangs: round bellies with sharp folds between."""
    x, y = drift
    large = clouds.deck(way, 170, 51, (x, y), 330)
    folds = np.abs(clouds.deck(way, 260, 52, (x * 1.5 + 300, y * 1.5 + 90), 190))
    small = np.abs(clouds.deck(way, 420, 53, (x * 2.4, y * 2.4 + 400), 120))
    return large + (0.8 - folds) * 0.5 + (0.8 - small) * 0.16


def storm(view, mode):
    """(the clouds in linear light, how thick they are, height over the land)."""
    dark, light, gap = (mix.rgb(colour) for colour in CLOUDS[mode])
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    low = np.exp(-up / 0.07)[..., None]
    thick = heaps(way)
    # Light comes from the gap: a belly's side towards it shines.
    side = thick - heaps(way, (-9, -16))
    body = np.clip(0.36 - 0.17 * thick + 0.5 * side, 0, 1)[..., None]
    sky = dark * (1 - body) + light * body
    sky = sky * (1 + 0.5 * low) + gap * low * np.clip(0.5 - 0.2 * thick, 0.06, 1)[..., None]
    # Curtains of rain hang from it far away.
    size = view.size
    shafts = mix.noise((size[0] * 2, size[1]), size[0] * 0.3, size[1] * 4, 61, 6)
    lean = (np.arange(size[0])[None] + np.arange(size[1])[:, None] * 0.22 + 4).astype(int)
    shafts = np.take_along_axis(shafts, lean % (size[0] * 2), 1)
    wet = (0.3 + 0.3 * np.tanh(shafts * 2.2)) * np.clip(1.2 - up / 0.24, 0, 1)
    sky = sky * (1 - wet[..., None]) + (dark * 0.6 + light * 0.3) * wet[..., None]
    # Under the horizon there is only mist.
    under = np.clip((0.012 - way[..., 2]) / 0.02, 0, 1)[..., None]
    return sky * (1 - under) + mix.rgb(FOG[mode][0]) * under, thick + under[..., 0] * 1.2, up


def layers(art, view, mode):
    """Storm, low cloud, land, the lamp blown to both sides, the land and the
    clouds in the lightning, mist before it all."""
    night = mode == "night"
    size, base = view.size, NIGHT if night else DAY
    wide = max(size)
    sky, thick, up = storm(view, mode)
    way = clouds.above(theme, view)
    out = {"sky": mix.screen(sky, 1.1)}

    # Torn cloud that hangs low before the storm, and moves.
    torn = clouds.deck(way, 230, 71, (500, 0), 210)
    cover = np.clip(torn * 0.55 - 0.15, 0, 0.85) * np.clip(1.15 - up / TALL[view.name] / 1.6, 0, 1)
    colour = mix.rgb("#0b111c" if night else "#4c5a56") * (1 + 0.5 * np.clip(-torn, -0.6, 0.6))[..., None]
    out["far"] = np.concatenate([mix.screen(colour, 1.1), cover[..., None]], -1).astype(np.float32)

    alpha, fog = view.alpha("land"), FOG[mode]
    plain = view.fog("land", view.light("land", base), *fog)
    out["hill"] = view.shown("land", plain)
    hill = out["hill"]
    for one in ("lamp-a", "lamp-b"):
        warm = view.light("land", {one: LAMPS[mode]})
        out[one] = mix.put(near_lamp(view, one, night), view.added("land", plain, warm))

    # The land as the lightning sees it: covers the dim land and its sky.
    hit = view.light("land", {"flash": FLASH[mode]})
    mist = view.fog("land", hit, MIST[mode], fog[1], fog[2] * 1.5)
    out["flash-1"] = view.shown("land", mist)
    x, y, _ = spots.on(theme, view, STRIKE)
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]]
    near = np.exp(-np.hypot(columns - x, rows - y) / (0.3 * wide))
    inside = np.clip(0.5 - 0.34 * thick, 0.012, 1.4)[..., None] ** 1.5 * mix.rgb("#d3e0ff")
    inside = inside * (0.35 + 1.5 * near)[..., None]
    free = np.ones_like(alpha)
    burning = mix.lit(sky * 1.1, free, inside * (0.8 if night else 0.75))
    burning[..., 3:] *= 1 - alpha
    out["flash-2"] = burning

    # Spray over the wet edge at the bottom.
    down = (np.arange(size[1]) + 0.5) / size[1]
    drift = mix.noise(size, wide * 0.4, wide * 0.05, 83)
    mist = np.clip((down[:, None] - 0.8) / 0.2, 0, 1) ** 1.3 * np.clip(0.5 + drift * 0.55, 0, 1)
    tone = np.broadcast_to(mix.screen(mix.rgb("#3b4f6d" if night else "#b9c4bd")), (*mist.shape, 3))
    out["near"] = np.concatenate([tone, (mist * 0.4)[..., None]], -1).astype(np.float32)
    if view.name in ("phone", "tile"):
        # No canvas on these: the bolt and the lamp are in the picture.
        out["flash-1"] = mix.put(out["flash-1"], bolt(view))
        out["hill"] = mix.put(hill, hung(art, view, mode))
    return out


def near_lamp(view, one, night):
    """The rain around the lamp shines."""
    side = -1 if one == "lamp-a" else 1
    x, y, unit = spots.on(theme, view, (LAMP[0] + side * 24, LAMP[1] + side * 24, LAMP[2]))
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]]
    far = np.hypot(columns - x, rows - y) / unit
    light = 0.4 * np.exp(-far / 45) + 0.1 * np.exp(-far / 190)
    return mix.glow(light[..., None] * mix.rgb(LAMPS["night"][0]) * (1 if night else 0.6))


def hung(art, view, mode):
    """The lamp itself, small, on its hook."""
    x, y, unit = spots.on(theme, view, LAMP)
    picture = lamp(art, mode)
    tall = max(8, round(150 * unit))
    small = mix.fit(picture, (round(tall * 0.75), tall))
    return mix.place(view.size, small, (x - small.shape[1] / 2, y - tall / 2))


def lamp(art, mode):
    view = art.view("lamp")
    light = {name: (colour, strength * 1.4) for name, (colour, strength) in (NIGHT if mode == "night" else DAY).items()}
    return view.shown("lamp", view.light("lamp", light | {"bulb": ("#ffffff", 1)}))


def jagged(start, end, loose, random, steps=7):
    """A line of lightning: every half goes aside a little."""
    line = np.array([start, end], float)
    for _ in range(steps):
        middle = (line[1:] + line[:-1]) / 2
        way = line[1:] - line[:-1]
        middle += np.stack([-way[:, 1], way[:, 0]], -1) * random.normal(0, loose, len(way))[:, None]
        line = np.insert(line, range(1, len(line)), middle, 0)
    return line


def bolt(view):
    """The bolt that finds the rod, with its branches, over everything."""
    from PIL import Image, ImageDraw

    width, height = view.size
    x, y, unit = spots.on(theme, view, STRIKE)
    random = np.random.default_rng(BOLT[view.name])
    start = (x + width * (0.16 if view.name == "phone" else -0.13), -20)
    trunk = jagged(start, (x, y), 0.16, random)
    lines = [(trunk, 1.0)]
    for share in (0.16, 0.3, 0.42, 0.55, 0.7):
        root = trunk[int(share * len(trunk))]
        side = 1 if random.random() < 0.5 else -1
        long = y * random.uniform(0.2, 0.42) * (1.2 - share)
        end = root + (side * long * random.uniform(0.6, 1.1), long)
        lines.append((jagged(root, end, 0.16, random, 6), 0.5))
    path = [spots.on(theme, view, place)[:2] for place in DOWN]
    for one, two in zip(path[:-1], path[1:]):
        lines.append((jagged(one, two, 0.09, random, 5), 0.45))
    sharp = 2
    light = 0
    thick = max(width, height) / 420
    for line, power in lines:
        page = Image.new("L", (width * sharp, height * sharp))
        ink = ImageDraw.Draw(page)
        ink.line([(px * sharp, py * sharp) for px, py in line], fill=255, width=max(2, round(thick * sharp * power)), joint="curve")
        drawn = np.asarray(page.resize((width, height), Image.Resampling.BOX), np.float32) / 255
        light = light + drawn * (0.5 + power)
    soft = light + mix.blur(light, thick * 2.2) * 1.5 + mix.blur(light, thick * 11) * 3.2
    return mix.glow(soft[..., None] * mix.rgb("#c4d6ff") * 1.3)


BOLT = {"phone": 4, "tile": 9, "page": 5, "banner": 12}


def art(art):
    kit.write(art)
    # The still pictures are the moment of the strike.
    for name in ("page", "banner"):
        view = art.view(name)
        for mode in kit.MODES:
            drawn = layers(art, view, mode)
            drawn["hill"] = mix.put(drawn["hill"], hung(art, view, mode))
            page = mix.put(kit.whole(drawn, STILL), bolt(view), 0.95)
            art.save(art.middle(page, name), mode if name == "page" else f"banner-{mode}", 78)
    lamps = {"sky": ("#aebccb", 0.8), "gap": ("#dfe8f5", 0.5), "flash": ("#ffffff", 0.55)}
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    for one in ("a", "b"):
        art.save(kit.shine(ring, "frame", f"arc-{one}", "#a9c6ff", 4), f"frame-arc-{one}", 84, (264, 264))
    for mode in kit.MODES:
        art.save(lamp(art, mode), f"lamp-{mode}", 84, (96, 128))
    for number, (count, long, wide) in enumerate(((150, 70, 1.0), (42, 150, 1.6))):
        art.save(clouds.rain(512, count, long, wide, 30 + number), f"snow-{number}", 60)
