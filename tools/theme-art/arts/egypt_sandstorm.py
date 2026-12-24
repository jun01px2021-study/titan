"""The pictures of Egypt Sandstorm: ochre dust under a white sun by day, a
turquoise dusk with torches by night, and the wall of sand that comes and goes."""

import numpy as np
from scipy import ndimage

import clouds
import kit
import mix
import scenes
from scenes import egypt_sandstorm as theme
from tf_places import looking

LIGHT = {mode: {name: lamp for name, lamp in lamps.items() if name != "torch"} for mode, (lamps, _) in theme.LOOK.items()}
TORCH = {"night": ("#ffa04c", 0.145), "day": ("#ffa04a", 0.006)}
LOW = {"night": TORCH["night"], "day": ("#ffa04a", 0)}
# The jackals stand against the disc: dark stone with a bright edge. By day a
# light of their own from the front left shows how long their noses are.
STONE = {"night": {"rim": ("#8fe0dc", 0.9)}, "day": {"sky": ("#c98f5c", 0.48), "sun": ("#ffc880", 0.16), "rim": ("#fff0cc", 1.5), "face": ("#ffdba2", 0.9)}}
# How large the flames are.
FLAME = {"night": 1, "day": 0.72}
FLICKER = {"night": ("#ff8a30", 0.2), "day": ("#ffa04a", 0.03)}
FOG = {"night": ("#17505a", 1300, 9000), "day": ("#dcab66", 1500, 14000)}
HAZE = {"night": ("#1d626b", 3500, 15000), "day": ("#dba75c", 4000, 17000)}
# From the horizon up to the top.
AIR = {
    "night": [(0, "#2f7f82"), (0.08, "#1b5f68"), (0.22, "#124450"), (0.6, "#08232d")],
    "day": [(0, "#e6c88e"), (0.08, "#dcb06a"), (0.22, "#c98f48"), (0.6, "#a96c30")],
}
# The disc in the sky behind a jackal's head: (yaw, pitch, radius) in degrees.
DISC = {"page": (117.5, 12.5, 6.6), "banner": (150.2, 7.0, 4.6), "phone": (148.6, 11, 5.4), "tile": (150.4, 8.4, 5)}
SAND = {"night": ("#84c4b8", "#0a2c35"), "day": ("#ffe6b0", "#8a5420")}
# Where the wall of sand stands in the still pictures, and where the act has it.
WALL = {"page": 0.44, "banner": 0.35, "phone": 0.2, "tile": 0.3}
LONG = 1.8
SOFT = ("storm", "lamp-a")
STILL = {"lamp-a": 0.7}
PALMS = {"page": ("palm-2", "palm-1"), "banner": ("palm-4", "palm-5", "palm-6")}
BAKED = ("storm", "flames", "sand", *theme.PALMS)
# The brightest stone on the name plate at night.
DIM = 0.47
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("tile", 330, 60, 420),
    "plate": ("slab", 0, 0, 960),
}
CARDS = {"glow": ("lamp-a",)}
MADE = {}


def cover(view, mode):
    """Dusty air: colour from the horizon up, streaks in the wind, a disc."""
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    stops = AIR[mode]
    colours = np.array([mix.rgb(colour) for _, colour in stops])
    sky = np.stack([np.interp(up, [at for at, _ in stops], colours[:, i]) for i in range(3)], -1)
    wide, tall = view.size
    dust = mix.noise(view.size, wide * 0.42, tall * 0.09, 31) + 0.6 * mix.noise(view.size, wide * 0.2, tall * 0.035, 32)
    sky *= (1 + 0.22 * dust)[..., None]
    yaw, pitch, radius = DISC[view.name]
    yaw, pitch = np.radians(yaw), np.radians(pitch)
    aim = np.array([np.cos(yaw) * np.cos(pitch), np.sin(yaw) * np.cos(pitch), np.sin(pitch)])
    # A true circle on the picture: the camera would draw it out near the edge.
    asked = scenes.view(theme, view.name)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])[:3, :3]
    ahead = -aim @ turn[:, 2]
    long = wide / 2 / np.tan(np.radians(asked["fov"]) / 2) / asked["over"]
    middle = wide / 2 + aim @ turn[:, 0] / ahead * long, tall / 2 - aim @ turn[:, 1] / ahead * long
    big = long * np.tan(np.radians(radius)) / ahead**1.5
    rows, columns = np.mgrid[0:tall, 0:wide] + 0.5
    off = np.hypot(columns - middle[0], rows - middle[1]) / big
    print(f"{view.name} disc: {middle[0]:.0f}, {middle[1]:.0f}, radius {big:.0f}")
    disc = np.clip((1 - off) * big / 3.5, 0, 1) * (1 - 0.1 * np.clip(dust, -1, 1))
    worn = 1 + 0.2 * mix.noise(view.size, tall * 0.12, tall * 0.1, 35)
    ring = np.exp(-np.maximum(off - 1, 0) * 1.5) + 0.5 * np.exp(-np.maximum(off - 1, 0) * 0.5)
    if mode == "night":
        sky += mix.rgb("#3f9c9a") * (0.2 * ring)[..., None]
        sky = sky * (1 - 0.8 * disc[..., None]) + mix.rgb("#8fd6cb") * (0.66 * disc * worn)[..., None]
        sky += mix.stars(view.size, 900, 0.7) * 0.5
    else:
        sky += mix.rgb("#ffdf9e") * (0.24 * ring)[..., None]
        sky = sky * (1 - disc[..., None]) + mix.rgb("#ffffff") * 3.2 * disc[..., None]
    return sky


def wall(size, seed, mode, edge=0.8):
    """A wall of sand `LONG` pictures wide: thick on its left, and billows on
    its right side, which goes first."""
    if (size, seed, mode) in MADE:
        return MADE[size, seed, mode]
    wide, tall = size
    light, dark = SAND[mode]
    down, across = (np.mgrid[0:tall, 0:wide].astype(np.float32) + 0.5) / tall
    front = wide / tall * edge
    random = np.random.default_rng(seed)
    # Balls on balls on balls, seen from the front: how near each pixel is.
    near = np.full((tall, wide), -1.0, np.float32)

    def ball(x, y, z, big):
        x0, x1 = (int(np.clip((x + s * big) * tall, 0, wide)) for s in (-1, 1))
        y0, y1 = (int(np.clip((y + s * big) * tall, 0, tall)) for s in (-1, 1))
        if x1 > x0 and y1 > y0:
            off = (across[y0:y1, x0:x1] - x) ** 2 + (down[y0:y1, x0:x1] - y) ** 2
            rise = np.where(off < big**2, z + np.sqrt(np.maximum(big**2 - off, 0)), -1)
            near[y0:y1, x0:x1] = np.maximum(near[y0:y1, x0:x1], rise)

    heaps = []
    for _ in range(80):
        y, big, back = random.uniform(-0.1, 1.1), random.uniform(0.13, 0.27), random.random() ** 1.3 * 1.5
        # Its foot runs ahead, its top leans back into the sky.
        heaps.append((front - 0.62 + 0.3 * max(y, 0) ** 1.5 + 0.09 * np.sin(y * 7 + seed) - back, y, 0.16 * min(back, 1.0), big))
    for count, small in ((9, 0.42), (5, 0.42), (4, 0.45)):
        grown = []
        for x, y, z, big in heaps:
            for _ in range(count):
                way = random.normal(size=3)
                way[2] = abs(way[2])
                way *= big * 0.86 / np.linalg.norm(way)
                grown.append((x + way[0], y + way[1], z + way[2], big * small * random.uniform(0.6, 1.25)))
        for one in heaps:
            ball(*one)
        heaps = grown
    for one in heaps:
        ball(*one)
    # The wind pulls the balls out of shape.
    push = [mix.noise(size, tall * s, tall * s, seed + n) * tall * much for n, s, much in ((21, 0.3, 0.05), (22, 0.3, 0.05), (23, 0.07, 0.016), (24, 0.07, 0.016))]
    rows, columns = np.mgrid[0:tall, 0:wide].astype(np.float32)
    near = ndimage.map_coordinates(near, (rows + push[0] + push[2], columns + push[1] + push[3]), order=1, mode="nearest")
    solid = mix.blur((near > -0.5).astype(np.float32), tall / 110)
    near = np.where(near > -0.5, near, 0)
    shade = np.zeros_like(near)
    for soft, much in ((tall / 170, 0.35), (tall / 60, 0.4), (tall / 22, 0.45)):
        form = mix.blur(near, soft)
        # The light comes from the right and above, as the disc does.
        slope = (np.gradient(form, axis=1) * -0.75 + np.gradient(form, axis=0) * 0.8) * tall
        shade += much * np.tanh(slope * 0.9)
    deep = np.clip((near - mix.blur(near, tall / 14)) * 5, -1, 0.6)
    # Behind the front it is only dust.
    behind = np.clip((front - 0.75 - across) / 1.1, 0, 1)
    body = 0.4 + (0.46 * shade + 0.24 * deep) * (1 - 0.7 * behind) - 0.2 * (down - 0.5)
    body += 0.13 * mix.noise(size, tall * 1.1, tall * 0.2, seed + 11) + 0.05 * mix.noise(size, tall * 0.2, tall * 0.06, seed + 12)
    body = np.clip(mix.blur(body, tall / 300), 0, 1)[..., None]
    colour = mix.srgb(mix.rgb(dark)) * (1 - body) + mix.srgb(mix.rgb(light)) * body
    # Its rim frays into the wind.
    fray = 0.5 + 0.5 * mix.noise(size, tall * 0.3, tall * 0.1, seed + 13)
    rim = np.clip(mix.blur(solid, tall / 50) * 2 - 0.75 + 0.35 * fray, 0, 1)
    cover = np.maximum(np.clip(solid * 1.3 - 0.2, 0, 1) * rim, behind**0.5)
    cover *= np.clip(across / (0.08 * front), 0, 1) ** 0.8
    MADE[size, seed, mode] = np.concatenate([colour, cover[..., None]], -1).astype(np.float32)
    return MADE[size, seed, mode]


def free(size):
    """How much of the storm may show on the banner: an eighth over the
    name; the act has as much of it before the columns."""
    wide, tall = size
    right = np.clip(((np.arange(wide) + 0.5) / wide - 0.46) / 0.14, 0, 1)[None]
    low = np.clip(((np.arange(tall) + 0.5) / tall - 0.22) / 0.36, 0, 1)[:, None]
    return (1 - (1 - right) * (0.87 * low)).astype(np.float32)[..., None]


def storm(view, mode):
    """The wall where the still picture has it, behind the columns."""
    wide, tall = view.size
    half = (round(wide * LONG / 2), tall // 2)
    made = wall(half, 51, mode)
    made = mix.fit(made, (half[0] * 2, half[1] * 2))
    left = round((WALL[view.name] - LONG * 0.8) * wide)
    out = mix.place(view.size, made, (left, 0))
    if view.name == "banner":
        out[..., 3:] *= free(view.size)
    return out


def spot_of(view, place):
    """Where a place of the map is in a view, and how many pixels a unit is."""
    asked = theme.VIEWS[view.name]
    over = {"page": 1.08, "banner": 1.08}.get(view.name, 1)
    turn = looking((0, 0, 0), asked["yaw"], asked["pitch"])
    off = np.array(place, float) - asked["eye"]
    x, y, far = off @ turn[:3, 0], off @ turn[:3, 1], -off @ turn[:3, 2]
    scale = view.width / 2 / np.tan(np.radians(asked["fov"]) / 2) / over / far
    return view.width / 2 + x * scale, view.height / 2 - y * scale, scale


def flames(count=8, size=(64, 112)):
    """One torch's fire, as pictures of a loop."""
    wide, tall = size
    y, x = np.mgrid[0:tall, 0:wide]
    x, up = (x + 0.5) / wide * 2 - 1, 1 - (y + 0.5) / tall
    out = []
    for number in range(count):
        turn = 2 * np.pi * number / count
        sway = 0.26 * up**1.4 * np.sin(up * 5 - turn) + 0.1 * up * np.sin(up * 11 - 2 * turn + 1)
        body = 0.44 * np.clip(up / 0.16, 0.25, 1) ** 0.6 * np.clip(1 - up / (0.84 + 0.1 * np.sin(turn + 1)), 0.02, 1) ** 0.8
        body *= 1 + 0.25 * np.sin(up * 15 - 3 * turn + x * 3)
        heat = np.exp(-(((x - sway) / body) ** 2) * 1.5) * np.clip(up / 0.1, 0, 1) * np.clip((0.95 - up) / 0.3, 0, 1)
        core = np.clip(heat * 1.25 - 0.25 - 0.45 * up, 0, 1)[..., None]
        colour = mix.rgb("#ff6a14") * (heat**1.6)[..., None] * 1.1 + mix.rgb("#ffb03a") * core * 1.7 + mix.rgb("#ffe9a8") * core**3 * 1.4
        out.append(mix.glow(kit.halo(colour, 0.8)))
    return out


def leaf(size=(112, 56)):
    """A piece of a palm leaf, dry at its ends."""
    from PIL import Image, ImageDraw

    wide, tall = (side * 4 for side in size)
    made = Image.new("RGBA", (wide, tall), (96, 92, 34, 0))
    pen, random = ImageDraw.Draw(made), np.random.default_rng(3)
    rib = [(wide * (0.04 + 0.92 * t), tall * (0.62 - 0.42 * np.sin(t * 2.2) * 0.6)) for t in np.linspace(0, 1, 30)]
    for number, (x, y) in enumerate(rib[4:]):
        t = number / 26
        for side in (-1, 1):
            long = tall * 0.5 * np.sin(np.pi * (0.16 + 0.8 * t)) * random.uniform(0.75, 1.1)
            tip = (x + long * 1.15, y + side * long * 0.62)
            shade = random.uniform(0.7, 1.15) * (1.12 if side < 0 else 0.78)
            colour = tuple(int(min(255, c * shade)) for c in ((142, 134, 52) if t < 0.75 else (176, 140, 66)))
            pen.polygon([(x - 7, y), (x + 9, y), tip], fill=(*colour, 255))
    pen.line(rib, fill=(168, 138, 72, 255), width=9)
    return mix.fit(np.asarray(made, np.float32) / 255, size)


def wisp(size, seed):
    """Sand that snakes over the ground: thin threads, thick in the middle."""
    wide, tall = size
    x, y = (np.arange(wide) + 0.5) / wide, (np.arange(tall)[:, None] + 0.5) / tall
    cover, random = np.zeros((tall, wide), np.float32), np.random.default_rng(seed)
    for _ in range(14):
        at, high, turn = random.uniform(0.25, 0.8), random.uniform(0.02, 0.12), random.uniform(0, 6.3)
        line = at + high * np.sin(x * random.uniform(5, 10) + turn) + 0.03 * np.sin(x * 23 + turn * 2)
        first, last = random.uniform(0, 0.35), random.uniform(0.6, 1)
        fade = np.clip((x - first) / 0.25, 0, 1) * np.clip((last - x) / 0.2, 0, 1)
        cover += np.exp(-(((y - line) / random.uniform(0.025, 0.07)) ** 2)) * fade * random.uniform(0.25, 0.7)
    cover = np.clip(cover * (0.75 + 0.5 * mix.noise(size, 26, 9, seed)), 0, 0.9)
    flat = np.broadcast_to(np.array(mix.srgb(mix.rgb("#f7dfae")), np.float32), (tall, wide, 3))
    return np.concatenate([flat, cover[..., None]], -1).astype(np.float32)


def standing(view, mode):
    """What stands before the storm, near and far things among each other."""
    parts, plain = [], {}
    for name in ("land", "hero", "guard"):
        if name in view.names:
            plain[name] = view.fog(name, view.light(name, {**LIGHT[mode], **(STONE[mode] if name != "land" else {}), "torch": TORCH[mode], "low": LOW[mode]}), *FOG[mode])
            parts.append((view.shown(name, plain[name]), view.depth(name)))
    return parts, plain


def leaves(mode):
    """The light on the palms: more from all sides, their leaves are dark."""
    colour, strength = LIGHT[mode]["sky"]
    return {**LIGHT[mode], "sky": (colour, strength * (1.9 if mode == "day" else 1.4)), "torch": TORCH[mode]}


def plate(view, mode):
    """The slab. At night the site puts a veil of 70% over it, so the signs
    burn and the torch past its right end is stronger than it looks here."""
    across = ((np.arange(view.width) + 0.5) / view.width)[None, :, None]
    if mode == "day":
        stone = view.light("slab", {"sky": ("#f6e3c0", 1.1), "sun": ("#fff0d0", 1.2), "signs": ("#4f2f14", 0.5), "gem": ("#1fa39c", 0.6)})
        # Sand fills the lines behind the name: it has to read on them.
        filled = np.clip((0.622 - across) / 0.015, 0, 1)
        return view.shown("slab", np.maximum(stone, 0.62 * kit.halo(stone, view.height / 8) * filled))[..., :3]
    stone = view.light("slab", {"sky": ("#6a93d6", 0.6), "sun": ("#a6c4f2", 0.62)})
    # Its light ends where the name begins.
    near = np.clip((across - 0.5) / 0.4, 0, 1) ** 1.5
    stone = stone * (1 - 0.8 * near) + view.light("slab", {"torch": ("#ff6416", 0.13)}) * near
    signs, gem = (view.light("slab", {name: ("#ffffff", 1)}).max(-1, keepdims=True) for name in ("signs", "gem"))
    fire = signs * mix.rgb("#ff4e06") + gem * mix.rgb("#00d8bc") * 0.75
    air = kit.halo(fire, 5) * 0.4 + kit.halo(fire, 16) * 0.3
    out = view.shown("slab", stone + fire + air)[..., :3]
    # A long name reaches over the lit sand and the signs: never too bright, and
    # flat embers with no yellow core.
    bright = out @ np.array([0.3, 0.59, 0.11])[:, None] / DIM
    out = out / np.where(gem > 0.05, 1, np.maximum(bright, 1))
    burn = np.clip(signs * 1.6, 0, 1)
    return out * (1 - burn) + mix.srgb(mix.rgb("#ff4c04")) * burn


def layers(art, view, mode):
    if view.name == "slab":
        return {"sky": plate(view, mode)}
    out = {"sky": mix.screen(cover(view, mode), 1.05)}
    far = view.shown("far", view.fog("far", view.light("far", LIGHT[mode]), *HAZE[mode]))
    # Dust lies over the dunes and hides the feet of the pyramids.
    drift = np.clip(0.12 + 0.6 * mix.noise(view.size, view.width * 0.35, view.height * 0.07, 41), 0, 0.5) * far[..., 3]
    tone = np.broadcast_to(mix.screen(mix.rgb(HAZE[mode][0]) * 1.15), (*drift.shape, 3))
    out["far"] = mix.put(far, np.concatenate([tone, drift[..., None]], -1)).astype(np.float32)
    out["storm"] = storm(view, mode)

    parts, plain = standing(view, mode)
    out["hill"] = mix.join(parts).astype(np.float32)
    nearest = np.minimum.reduce([depth for _, depth in parts])
    lamps = [(view.added(name, light, view.light(name, {"torch": FLICKER[mode], "low": FLICKER[mode] if mode == "night" else LOW[mode]})) * (view.depth(name) <= nearest + 1), view.depth(name)) for name, light in plain.items()]
    out["lamp-a"] = mix.join(lamps).astype(np.float32)
    for name in theme.PALMS:
        if name in view.names:
            palm = view.shown(name, view.fog(name, view.light(name, leaves(mode)), *FOG[mode]))
            palm[..., 3:] *= view.depth(name) < nearest
            out[name] = palm
    fire, burning = flames()[1], np.zeros((view.height, view.width, 4), np.float32)
    for x, y, size, z in theme.FIRES:
        across, down, scale = spot_of(view, (x, y, z))
        if scale > 0 and 0 < across < view.width:
            wide = max(6, round(26 * size * scale * FLAME[mode]))
            one = mix.fit(fire, (wide, round(wide * 112 / 64)))
            burning = mix.put(burning, mix.place(view.size, one, (across - wide / 2, down - one.shape[0] * 0.9)))
    out["flames"] = burning.astype(np.float32)
    out["sand"] = blown(view, mode)
    return out


def blown(view, mode):
    """Streaks near the camera, for the still pictures only."""
    wide, tall = view.size
    tile = streaks(0)
    page = np.tile(tile, (tall // 512 + 1, wide // 512 + 1, 1))[:tall, :wide].copy()
    page[..., 3] *= 0.5 if mode == "day" else 0.26
    return page


def streaks(number):
    count, long, thick = ((120, 90, 1.1), (34, 190, 1.7))[number]
    tile = clouds.rain(512, count, long, thick, 90 + number).transpose(1, 0, 2).copy()
    tile[..., :3] = mix.srgb(mix.rgb("#ffedc6"))
    return tile


def art(art):
    kit.write(art)
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", {"sky": ("#f2e2c4", 0.95), "sun": ("#fff0d2", 1.15)})), "frame", 90, (264, 264))
    for mode in kit.MODES:
        for name, prefix in kit.PREFIX.items():
            view, sheet = art.view(name), []
            pictures = layers(art, view, mode)
            half = (round(view.width * LONG / 2), view.height // 2)
            back = wall(half, 51, mode)
            art.save(back, f"{prefix}storm-{mode}", 52)
            front = wall(half, 77, mode)
            art.save(front, f"{prefix}front-{mode}", 46, (half[0] * 2 // 3, half[1] * 2 // 3) if name == "page" else (half[0] * 3 // 4, half[1] * 3 // 4))
            for palm in PALMS[name]:
                shown = pictures[palm]
                rows, columns = np.where(shown[..., 3] > 0.02)
                box = (columns.min(), rows.min(), columns.max() + 1, rows.max() + 1)
                print(f"{name} {palm}: {[int(v) for v in box]}")
                sheet.append(shown[box[1] : box[3], box[0] : box[2]])
            # Side by side on one sheet, at the size they have on the picture.
            tall = max(one.shape[0] for one in sheet)
            sheet = [np.pad(one, ((0, tall - one.shape[0]), (0, 4), (0, 0))) for one in sheet]
            made = np.concatenate(sheet, 1)
            scale = 0.85
            print(f"{name} palms: {made.shape[1]}x{made.shape[0]}")
            art.save(made, f"{prefix}palms-{mode}", 66, (round(made.shape[1] * scale), round(tall * scale)))
    bits = np.zeros((168, 512, 4), np.float32)
    bits[:112] = np.concatenate(flames(), 1)
    bits[112:168, :112] = leaf()
    for number in range(2):
        bits[116:164, 116 + number * 198 : 308 + number * 198] = wisp((192, 48), 60 + number)
    art.save(bits, "bits", 70)
    for number in range(2):
        art.save(streaks(number), f"snow-{number}", 55)