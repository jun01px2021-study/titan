"""The pictures of Mannhattan Siege: a steel blue city under two hard white
beams by night, a pale dusty morning after the fight by day."""

import numpy as np
from scipy import ndimage

import clouds
import kit
import mix
import spots
from pictures import EVERY
from scenes import mannhattan_siege as theme

NIGHT = {"sky": ("#3f6488", 0.75), "moon": ("#86b2dc", 0.5), "lamps": ("#ffc080", 0.5), "glow": ("#fff0d8", 0.5)}
DAY = {"sky": ("#b4c6d2", 0.85), "sun": ("#ffe3b8", 0.95), "glow": ("#ffffff", 0.3)}
# Lit rooms: most are warm, and the few that go on and off are paler.
ROOM = {"night": ("#ffc477", 1.3), "day": ("#ffdba0", 0.12)}
BLINK = {"night": ("#ffe2b0", 1.3), "day": ("#ffe2b0", 0.25)}
BEAM = "#e6f1ff"
FOG = {"night": ("#1c3850", 2500, 16000), "day": ("#d9d3c4", 2200, 14000)}
HAZE = {"night": ("#2c5270", 6000, 60000), "day": ("#dcd8cc", 5000, 42000)}
AIR = {
    "night": [(-1, "#3d6782"), (0.0, "#3b657f"), (0.12, "#234560"), (0.35, "#11283d"), (1, "#081522")],
    "day": [(-1, "#efe3cc"), (0.0, "#ecdfc8"), (0.14, "#d8d6cb"), (0.4, "#b3c5cd"), (1, "#8dabbd")],
}
SMOKE = {"night": ("#6f8ba3", "#101a24"), "day": ("#cfc9bd", "#6a6c6d")}
SOFT = ("sky", "roof-a", "near-a")
BAKED = ("act",)
STILL = {"roof-a": 0.9, "near-a": 0.9}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 0, 420, 900),
}
CARDS = {"glow": ("lamp-b", "lamp-a")}
# On each view with its own roof: where the tank and the two searchlights
# stand, (ahead past the roof's edge, right), and how large the lamps are.
ON = {
    "banner": ("street", (140, 150), ((60, -470), (60, 620)), 0.8),
    "page": ("yard", (140, 560), ((60, -640), (60, 640)), 0.9),
    "tile": ("street", (140, 60), ((60, -270), (60, 330)), 0.8),
}
OWN = {"page": "yard"}  # which view shows its roof, when it is not itself
TANK, TANK_UNIT = theme.TANK, 1.08
FOOT = 201 / 210  # of a cell of the tank: where its tread touches the ground


def on_roof(view, spot):
    """(x, y, pixels per unit) of a place on the roof in front."""
    eye, yaw, ahead, high = theme.EDGES[ON[view.name][0]]
    return spots.on(theme, view, theme.along(eye, yaw, ahead + spot[0], spot[1], high))


def heaven(view, mode):
    """Clear cold air over a low glow, with long thin smoke in it."""
    way = clouds.above(theme, view)
    up = way[..., 2]
    tones = np.array([mix.rgb(colour) for _, colour in AIR[mode]])
    sky = np.stack([np.interp(up, [at for at, _ in AIR[mode]], tones[:, i]) for i in range(3)], -1)
    thin = clouds.deck(way, 200, 91, (260, 40), 420) + 0.5 * clouds.deck(way, 320, 92, (0, 300), 170)
    body = np.clip(thin * 0.55 + 0.12, 0, 0.7) * np.clip((up - 0.02) / 0.12, 0, 1)
    tone = mix.rgb("#35556d" if mode == "night" else "#f2ead9")
    sky = sky * (1 - body[..., None]) + tone * body[..., None]
    if mode == "night":
        clear = np.clip((up - 0.12) / 0.3, 0, 1)[..., None] * (1 - body[..., None]) ** 2
        sky = sky + mix.stars(view.size, 260, 1.0) * clear * 0.8
    return mix.screen(sky.astype(np.float32), 1.1)


def rooms(view, layer, channel, tone):
    """The lit windows of one kind, with a little of their light in the air."""
    colour, strength = tone
    light = view.one(layer, "windows")[..., channel, None] * mix.rgb(colour) * strength
    return light + kit.halo(light, max(view.size) / 700) * 0.6


def misty(view, layer, light, tone):
    """The mist of a layer. In a wire fence every other pixel is as near as the
    wire, which speckled the mist: it takes the distance behind thin things."""
    colour, start, thick = tone
    depth = view.depth(layer)[..., 0]
    far = ndimage.grey_closing(np.where(depth < 5e4, depth, 0), 5)
    much = 1 - np.exp(-np.maximum(far - start, 0) / thick)[..., None]
    return light * (1 - much) + mix.rgb(colour) * view.alpha(layer) * much


def worn(view, layer, lamps):
    """The light on our own roof. Its pale concrete would outshine the act and
    the page, so what is lighter than brick is toned down, like old gravel."""
    pale = view.one(layer, "sky").mean(-1, keepdims=True) / np.maximum(view.alpha(layer), 0.02)
    return view.light(layer, lamps) * 1.2 / (1 + pale / 0.24)


def layers(art, view, mode):
    """Sky, the far towers, the roofs with our own deck, the windows that go on
    and off, the deck in the beams, and our roof's edge, plain and in the
    beams; the act, between deck and edge, only in the stills."""
    night = mode == "night"
    base = NIGHT if night else DAY
    out = {"sky": heaven(view, mode)}
    far = view.light("far", base) + rooms(view, "far", 0, ROOM[mode])
    far = view.fog("far", far, *HAZE[mode])
    out["far"] = view.shown("far", far)
    hill = view.light("roofs", base) + rooms(view, "roofs", 0, ROOM[mode])
    hill = misty(view, "roofs", hill, FOG[mode])
    out["hill"] = view.shown("roofs", hill)
    out["lamp-a"] = view.added("roofs", hill, rooms(view, "roofs", 1, BLINK[mode]))
    blink = view.added("far", far, rooms(view, "far", 1, BLINK[mode]))
    blink[..., 3:] *= 1 - view.alpha("roofs")
    out["lamp-b"] = blink
    if view.name not in ON:
        if night:
            out["act"] = crossing(view)
        return out
    roof, where = art.view(OWN.get(view.name, view.name)), ON[view.name][0]
    # No lamps of the map: the roof is not in the map.
    base = {name: lamp for name, lamp in base.items() if name != "lamps"}
    beams = {f"hit-{i}": (BEAM, 0.9 if night else 0.0) for i in (0, 1)}
    plain, beamed = {}, {}
    for part in ("deck", "edge"):
        layer = f"{part}-{where}"
        light = worn(roof, layer, base)
        plain[part] = roof.shown(layer, light)
        beamed[part] = roof.added(layer, light, worn(roof, layer, beams))
    out["hill"] = mix.put(out["hill"], plain["deck"])
    for name in ("lamp-a", "lamp-b"):
        out[name][..., 3] *= 1 - plain["deck"][..., 3]
    out["roof-a"] = beamed["deck"]
    out["act"] = act(art, view, mode)
    out["near"], out["near-a"] = plain["edge"], beamed["edge"]
    return out


def beam(size=(1024, 224), seed=17):
    """One beam to the right from the middle of the left side: hard at the
    lamp, thinner in the air further on, with smoke in it."""
    width, height = size
    y, x = (np.mgrid[0:height, 0:width] + 0.5) / [[[height]], [[width]]]
    wide = 0.055 + 0.36 * x
    aside = np.abs(y - 0.5) / wide
    core = np.clip((1 - aside) / 0.16, 0, 1) * (0.5 + 0.5 * np.exp(-((aside / 0.5) ** 2)))
    soft = np.exp(-((aside / 0.95) ** 4)) * 0.3
    along = (0.12 + 0.88 * np.exp(-x / 0.3)) * np.clip((1 - x) / 0.5, 0, 1)
    dust = 1 + 0.35 * mix.noise(size, 300, 60, seed)
    cover = np.clip((core * 0.75 + soft) * along * dust, 0, 0.95) * np.clip(x / 0.004, 0, 1)
    edge = np.clip(np.minimum(y, 1 - y) / 0.04, 0, 1)
    tone = np.broadcast_to(mix.srgb(mix.rgb(BEAM)), (height, width, 3))
    return np.concatenate([tone, (cover * edge)[..., None]], -1).astype(np.float32)


def cast_beam(size, start, angle, long, strength=1.0):
    """The beam on an empty picture: `angle` in radians, down is more."""
    one = beam()
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]].astype(np.float32)
    x, y = columns - start[0], rows - start[1]
    ahead = (x * np.cos(angle) + y * np.sin(angle)) / long
    aside = (y * np.cos(angle) - x * np.sin(angle)) / (long * BEAM_WIDE) + 0.5
    inside = (ahead > 0) & (ahead < 1) & (aside > 0) & (aside < 1)
    height, width = one.shape[:2]
    taken = one[np.clip((aside * height).astype(int), 0, height - 1), np.clip((ahead * width).astype(int), 0, width - 1)]
    out = np.where(inside[..., None], taken, 0).astype(np.float32)
    out[..., 3] *= strength
    return out


BEAM_WIDE = 224 / 1024  # of its length, as living-siege.ts draws it


def crossing(view):
    """Two beams from below the picture that cross over the city."""
    width, height = view.size
    left = cast_beam(view.size, (width * 0.02, height * 0.97), -1.02, height * 1.05, 0.8)
    right = cast_beam(view.size, (width * 1.02, height * 0.9), -2.2, height * 1.0, 0.7)
    return mix.put(left, right)


def sheet_cell(art, name, cell, lamps):
    """One cell (column, row) of a bench with many things on it."""
    view = art.view(name)
    page = view.shown(name, view.light(name, lamps))
    (column, row), (wide, tall) = cell, {"tank": TANK, "lamp": (120, 120), "robot": (theme.BOT, theme.BOT)}[name]
    share = view.width / {"tank": TANK[0] * theme.TANKS, "lamp": 360, "robot": theme.BOT * theme.POSES}[name]
    wide, tall = round(wide * share), round(tall * share)
    return page[row * tall : (row + 1) * tall, column * wide : (column + 1) * wide]


def metal(mode, lit=False):
    """The light on the things of the act: dim, or in the beams."""
    if mode == "day":
        return {"sky": ("#c3d0d8", 1.0), "front": ("#ffe6bf", 0.9), "glass": ("#5d6a73", 0.6), "glow": ("#ffffff", 0.3)}
    if lit:
        return {"sky": ("#6d93b8", 0.8), "front": (BEAM, 1.5), "glass": ("#ffffff", 3), "glow": ("#ffffff", 0.8)}
    return {"sky": ("#6b8294", 0.85), "moon": ("#a0b8c8", 0.7), "front": ("#a0b8c8", 0.12), "glass": ("#ffffff", 3), "glow": ("#ffffff", 0.8)}


def turned(picture, degrees):
    """A picture turned clockwise on its middle."""
    from PIL import Image

    flat = picture.copy()
    flat[..., :3] *= flat[..., 3:]
    parts = [Image.fromarray(flat[..., i]).rotate(-degrees, Image.Resampling.BICUBIC) for i in range(4)]
    flat = np.stack([np.asarray(part) for part in parts], -1)
    flat[..., :3] /= np.maximum(flat[..., 3:], 1e-3)
    return np.clip(flat, 0, 1)


def shade(size, at, wide):
    """The soft dark patch under something that stands on the roof."""
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]].astype(np.float32)
    far = np.hypot((columns - at[0]) / (wide / 2), (rows - at[1]) / (wide / 2 * SHADE_FLAT))
    out = np.zeros((size[1], size[0], 4), np.float32)
    out[..., 3] = 0.6 * np.clip(1 - far, 0, 1)
    return out


SHADE_FLAT = 0.16  # how tall it is, as living-siege-cast.ts draws it


def act(art, view, mode):
    """The moment of the still pictures: both beams on the tank. By day it
    rolls by, and the lamps are parked."""
    night = mode == "night"
    _, stop, lamps, large = ON[view.name]
    x, y, unit = on_roof(view, stop)
    out = np.zeros((view.size[1], view.size[0], 4), np.float32)
    scale = unit / TANK_UNIT
    body = sheet_cell(art, "tank", (1, 0), metal(mode, True))
    wide, tall = round(TANK[0] * scale), round(TANK[1] * scale)
    out = mix.put(out, shade(view.size, (x, y), wide * 1.1))
    out = mix.put(out, mix.place(view.size, mix.fit(body, (wide, tall)), (x - wide / 2, y - tall * FOOT)))
    goal = (x, y - tall * 0.45)
    yoke, drum = (sheet_cell(art, "lamp", (i, 0), metal(mode)) for i in (1, 0))
    for number, spot in enumerate(lamps):
        px, py, unit = on_roof(view, spot)
        big = round(120 * unit * large)
        middle = (px, py - big * 0.5)
        angle = np.arctan2(goal[1] - middle[1], goal[0] - middle[0]) if night else -1.9 + 0.7 * number
        if night:
            far = np.hypot(goal[0] - middle[0], goal[1] - middle[1])
            out = mix.put(out, cast_beam(view.size, middle, angle, far * 1.9, 0.85))
        for part in (turned(drum, np.degrees(angle) + 90), yoke):
            out = mix.put(out, mix.place(view.size, mix.fit(part, (big, big)), (middle[0] - big / 2, middle[1] - big / 2)))
    return out


def steel(size, mode):
    """The nameplate: plates of the tank's hull with rivets and scratches."""
    width, height = size
    night = mode == "night"
    dark, light = (mix.rgb(tone) for tone in (("#16232f", "#2c4356") if night else ("#8fa3b0", "#c9d3d8")))
    rows, columns = np.mgrid[0:height, 0:width].astype(np.float32)
    brushed = mix.noise(size, width * 1.5, 4, 5) * 0.35 + mix.noise(size, width * 0.4, height * 0.6, 6) * 0.5
    much = np.clip(0.55 - rows / height * 0.4 + brushed * 0.45, 0, 1)[..., None]
    page = dark * (1 - much) + light * much
    for seam in (0.36, 0.7):
        far = columns - width * seam
        page = page * (1 - 0.6 * np.exp(-((far / 2.2) ** 2)))[..., None]
        page = page + (0.35 * np.exp(-(((far - 4) / 1.6) ** 2)))[..., None] * light
    for x in np.arange(0.03, 1, 0.0667):
        for y in (0.12, 0.88):
            right, down = columns - x * width, rows - y * height
            far = np.hypot(right, down) / (height * 0.042)
            inside = np.clip((1 - far) * 5, 0, 1)
            shade = np.clip(0.55 - (right + down) / (height * 0.12), 0, 1.3)
            page = page * (1 - 0.5 * np.exp(-((far / 1.5) ** 4)))[..., None]
            page = page * (1 - inside[..., None]) + (light * shade[..., None] * 1.2 + dark * 0.5) * inside[..., None]
    return mix.screen(page.astype(np.float32), 1.3)


def art(art):
    kit.write(art)
    ring, track = art.view("frame"), art.view("tread")
    lamps = {"sky": ("#c9dbe8", 0.9), "front": ("#f3f8ff", 1.0), "glass": ("#ffffff", 3)}
    plates = ring.shown("frame", ring.light("frame", lamps))
    lamp = kit.shine(ring, "frame", "glass", "#dcebff", 5, 0.5)
    plates = mix.put(plates, lamp)
    chain = track.shown("tread", track.light("tread", lamps))
    art.save(mix.put(chain, plates), "frame", 90, (264, 264))
    art.save(plates, "frame-plates", 90, (264, 264))
    art.save(chain, "frame-tread", 88, (264, 264))
    art.save(beam(), "beam", 80, (768, 168))
    face = art.view("face")
    art.save(face.shown("face", face.light("face", metal("night", True))), "face", 84, (176, 176))
    for mode in kit.MODES:
        name = f"plate-{mode}"
        art.save(steel((960, 240), mode), name, 86, EVERY[name])
        view = art.view("tank")
        size = (TANK[0] * theme.TANKS, TANK[1] * theme.TREADS)
        for kind in ("dim", "lit") if mode == "night" else ("day",):
            art.save(view.shown("tank", view.light("tank", metal(mode, kind == "lit"))), f"tank-{kind}", 82, size)
        view = art.view("robot")
        both = [view.shown("robot", view.light("robot", metal(mode, lit))) for lit in (False, True)]
        art.save(np.concatenate(both, 0), f"robot-{mode}", 84, (theme.BOT * theme.POSES, theme.BOT * 2))
        view = art.view("lamp")
        art.save(view.shown("lamp", view.light("lamp", metal(mode))), f"lamp-{mode}", 84, (480, 160))
        light, dark = SMOKE[mode]
        art.save(kit.cells(clouds.puffs(4, light, dark, 160, 23), (160, 160), 4), f"smoke-{mode}", 70)
