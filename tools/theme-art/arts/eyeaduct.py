"""The pictures of Monoculus over Eyeaduct: a purple and green storm that turns
around the eye by night, a cold white mountain morning by day."""

import numpy as np
from scipy import ndimage

import clouds
import kit
import mix
import spots
from pictures import EVERY
from scenes import eyeaduct as theme

NIGHT = {"sky": ("#5148a8", 0.75), "rim": ("#6fe39a", 0.45), "lamps": ("#ffb060", 0.5), "glow": ("#ffc878", 0.6)}
DAY = {"sky": ("#b4c6d6", 0.8), "sun": ("#ffdcb0", 1.3), "lamps": ("#ffc680", 0.12), "glow": ("#ffe8c0", 0.4)}
# What the act fades in: the portal's light on the town and the rocket's flash
# by night, the sun on the town and on the hill behind it by day.
PORTAL_LIGHT, FLASH, SUN = {"portal": ("#9a78ff", 0.014)}, ("#a4ff8c", 0.018), {"sun": ("#ffe2b4", 0.75)}


def more(view, mode):
    if mode == "day":
        return {"flash-1": ("town", SUN), "flash-2": ("far", SUN)}
    flash = ("town", {"rocks": FLASH}) if view.name == "page" else ("far", {"burst": FLASH})
    return {"flash-1": ("town", PORTAL_LIGHT), "flash-2": flash}


FOG = {"night": ("#1f3a48", 2200, 15000), "day": ("#adbdc8", 1500, 6500)}
AIR = {
    "night": [(-1, "#2c5c50"), (0.0, "#2c5c50"), (0.08, "#2b3c5c"), (0.24, "#221a4a"), (1, "#0d0820")],
    "day": [(-1, "#b3bfc6"), (0.0, "#b3bfc6"), (0.12, "#93a6b5"), (0.4, "#6b7c8a"), (1, "#5d6c79")],
}
MIST = {"night": ("#6fae96", "#1c2c3c"), "day": ("#eef1f1", "#aab6be")}
SMOKE = ("#b7f29a", "#3a2466")
# The second flash is short or far away: half the pixels are enough.
SOFT = ("sky", "flash-2")
BAKED = ("act",)
STILL = {"flash-1": 0.55, "flash-2": 0.5}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 20, 20, 860),
    "plate": ("banner", 1224, 95, 504),
}

# The act's sheets: which poses, on how many across, `EYE` pixels each.
EYE, NIGHT_ACROSS, DAY_ACROSS = 360, 5, 4
LAST = theme.LOOKS + theme.FIRES
POSES = {"night": range(LAST), "day": range(LAST, LAST + theme.DOZES)}
# How the eye looks in the still pictures: wide open, and tired.
STAND = {"night": theme.LOOKS + 5, "day": LAST + 7}
# What it does on the small cards: a blink by night, a look at you by day.
BLINK = {"night": 19, "day": LAST}
# The eye that looks over the edge of a nameplate.
PEEK = 5
# How large the portal is, by the eye's cell.
PORTAL = 1.95


def hangs(view):
    """(x, y, how wide the eye's cell is) in this view's pixels."""
    at, large = theme.HANGS[view.name]
    x, y, unit = spots.on(theme, view, at)
    return x, y, theme.CELL * unit * large


def storm(view):
    """How thick the clouds are that turn around the eye, and how far each
    pixel is from it, in eyes."""
    x, y, wide = hangs(view)
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)
    right, down = (columns - x) / wide * 2, (rows - y) / wide * 2.7
    far = np.hypot(right, down)
    turn = np.arctan2(down, right) + 4.4 / (0.7 + 0.34 * far)
    reach = 150 * far**0.75
    total = 0
    for number, (bump, share) in enumerate(((300, 1.0), (120, 0.6), (50, 0.16))):
        places = [np.abs((reach * way + 512 + 5120) % 2048 - 1024) for way in (np.sin(turn), np.cos(turn))]
        total = total + share * ndimage.map_coordinates(clouds.field(bump, bump, 61 + number), places, order=1, mode="nearest")
    return total, far


def heaven(view, mode):
    way = clouds.above(theme, view)
    up = way[..., 2]
    tones = np.array([mix.rgb(colour) for _, colour in AIR[mode]])
    sky = np.stack([np.interp(up, [at for at, _ in AIR[mode]], tones[:, i]) for i in range(3)], -1)
    if mode == "day":
        thin = clouds.deck(way, 260, 71, (140, 40), 420) + 0.7 * clouds.deck(way, 420, 72, (0, 300), 150)
        body = np.clip(thin * 0.4 + 0.42, 0, 0.92) * np.clip((up - 0.01) / 0.12, 0, 1)
        lit = np.clip(0.42 + 0.42 * clouds.deck(way, 260, 73, (160, 60), 230), 0, 1)[..., None]
        tone = mix.rgb("#b3c0c8") * lit + mix.rgb("#48607a") * (1 - lit)
        sky = sky * (1 - body[..., None]) + tone * body[..., None]
        # The low sun behind the mist, over the hill on the left.
        columns = np.linspace(0, 1, view.size[0])[None, :, None]
        warm = np.exp(-(((columns - 0.2) / 0.3) ** 2)) * np.exp(-((np.maximum(up, 0) / 0.2) ** 2))[..., None]
        return mix.screen((sky + mix.rgb("#ffc07a") * warm * 0.55).astype(np.float32), 1.0)
    thick, far = storm(view)
    x, y, wide = hangs(view)
    rows, columns = np.mgrid[0 : view.size[1], 0 : view.size[0]].astype(np.float32)
    # The clouds are lit from where the eye hangs.
    right, down = columns - x, rows - y
    slope_down, slope_right = np.gradient(ndimage.gaussian_filter(thick, wide / 55))
    facing = (slope_right * right + slope_down * down) / (np.hypot(right, down) + 1) * wide
    lit = np.clip(0.36 + 0.085 * facing, 0, 1)[..., None]
    body = np.clip(thick * 0.42 + 0.5, 0, 1)[..., None]
    near = np.exp(-np.maximum(far - 0.9, 0) / 1.9)[..., None]
    shine = mix.rgb("#6a4fb4") * (1 - near) + mix.rgb("#66d892") * near
    tone = mix.rgb("#1d1546") * (1 - lit) + shine * lit * (0.6 + 0.4 * near)
    sky = sky * (1 - body * 0.9) + tone * body * 0.9
    sky = sky + mix.rgb("#7dffa0") * near**2.4 * 0.16
    clear = np.clip((0.1 - thick) / 0.8, 0, 1)[..., None] * np.clip((up - 0.12) / 0.2, 0, 1)[..., None]
    return mix.screen((sky + mix.stars(view.size, 300, 1.0) * clear * 0.7).astype(np.float32), 0.85)


def misty(view, layer, light, tone):
    """Mist by distance. Behind thin things it takes the distance around them."""
    colour, start, thick = tone
    depth = view.depth(layer)[..., 0]
    far = ndimage.grey_closing(np.where(depth < 5e4, depth, 0), 5)
    much = 1 - np.exp(-np.maximum(far - start, 0) / thick)[..., None]
    return light * (1 - much) + mix.rgb(colour) * view.alpha(layer) * much


def layers(art, view, mode):
    base = NIGHT if mode == "night" else DAY
    out, shades = {"sky": heaven(view, mode)}, {}
    for name, layer in (("far", "far"), ("hill", "town")):
        light = misty(view, layer, view.light(layer, base), FOG[mode])
        shades[layer] = light
        out[name] = view.shown(layer, light)
    for name, (layer, lamps) in more(view, mode).items():
        seen = np.exp(-np.maximum(view.depth(layer) - FOG[mode][1], 0) / FOG[mode][2] / 1.6)
        out[name] = view.added(layer, shades[layer], view.light(layer, lamps) * seen)
        if layer == "far":
            out[name][..., 3:] *= 1 - view.alpha("town")
    out["act"] = act(art, view, mode)
    return out


def eyelight(mode):
    """The light on the eye itself."""
    if mode == "day":
        return {"sky": ("#c2d2e0", 1.9), "front": ("#fff0dc", 0.8), "back": ("#ffe6c4", 0.7), "glow": ("#ffffff", 0.12)}
    return {"sky": ("#8a7fd0", 0.9), "front": ("#ffeede", 0.95), "back": ("#7dffa6", 0.9), "glow": ("#ffffff", 0.2)}


def pose(art, number, mode):
    """One pose of the eye, cut out of its bench."""
    view = art.view("eye")
    light = view.light("eye", eyelight(mode))
    if mode == "day":
        # The cold air between.
        light = light * 0.88 + mix.rgb(FOG[mode][0]) * view.alpha("eye") * 0.12
    page = view.shown("eye", light)
    size = view.size[0] / theme.ACROSS
    column, row = number % theme.ACROSS, number // theme.ACROSS
    left, top = round(column * size), round(row * size)
    return page[top : top + round(size), left : left + round(size)]


def portal(size=640):
    """The hole it came through: arms of violet and green that wind into a
    dark middle, seen from the front."""
    rows, columns = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    far, turn = np.hypot(columns, rows), np.arctan2(rows, columns)
    wound = turn + 2.6 * np.log(far + 0.06)
    arms = 0.5 + 0.5 * np.cos(3 * wound)
    places = [np.abs((np.sqrt(far) * 330 * way + 5120) % 2048 - 1024) for way in (np.sin(wound), np.cos(wound))]
    rough = ndimage.map_coordinates(clouds.field(120, 120, 77), places, order=1, mode="nearest")
    ragged = 0.86 + 0.07 * rough + 0.05 * np.cos(3 * turn + 1)
    inside = np.clip((ragged - far) / 0.2, 0, 1)
    body = np.clip(arms * 0.62 + rough * 0.24 + 0.08, 0, 1.1) * inside
    rim = np.exp(-(((far - ragged + 0.17) / 0.07) ** 2)) * (0.45 + 0.4 * arms)
    violet, green, white = (mix.rgb(tone) for tone in ("#6a3fd0", "#6dff9a", "#e4ffe6"))
    light = violet * body[..., None] * 0.9 + green * (body**4 * 0.5 + rim * 0.7)[..., None] + white * (body**10 * 0.3)[..., None]
    light = light * np.clip(far / 0.4, 0.12, 1)[..., None]
    cover = np.clip(inside * (0.55 + 0.45 * np.clip(body, 0, 1)) + rim * 0.6, 0, 1)
    edge = np.clip((1 - far) / 0.06, 0, 1)
    return np.concatenate([mix.screen(light.astype(np.float32), 0.8), (cover * edge)[..., None]], -1).astype(np.float32)


def rocket(art):
    view = art.view("rocket")
    lamps = {"sky": ("#b09cff", 0.8), "front": ("#fff2e0", 1.0), "back": ("#7dffa6", 1.0)}
    return view.shown("rocket", view.light("rocket", lamps))


def shine(size, at, wide, colour, strength):
    """Round soft light in the air."""
    rows, columns = np.mgrid[0 : size[1], 0 : size[0]].astype(np.float32)
    far = np.hypot(columns - at[0], rows - at[1]) / wide
    return mix.glow(np.exp(-((far * 2.2) ** 2))[..., None] * mix.rgb(colour) * strength)


def set_down(out, picture, at, wide, strength=1.0):
    """A picture around its middle, `wide` pixels across."""
    tall = round(wide * picture.shape[0] / picture.shape[1])
    wide = round(wide)
    return mix.put(out, mix.place((out.shape[1], out.shape[0]), mix.fit(picture, (wide, tall)), (at[0] - wide / 2, at[1] - tall / 2)), strength)


def way_of(view):
    """Where the rocket flies: from the eye to where it bursts, bowed towards
    a third place. The act on the site has the same places."""
    x, y, wide = hangs(view)
    page = view.name == "page"
    ends = spots.on(theme, view, theme.ROCKS if page else theme.BURST)[:2]
    bow = (x + wide * 0.42, y + wide * 0.35) if page else ((x + ends[0]) / 2, y - wide * 0.45)
    if view.name == "phone":
        ends, bow = (x - wide * 0.68, y - wide * 0.3), (x - wide * 0.4, y - wide * 0.8)
    if view.name == "tile":
        ends, bow = (x - wide * 1.05, y + wide * 0.05), (x - wide * 0.6, y - wide * 0.4)
    return lambda gone: tuple(
        (1 - gone) ** 2 * start + 2 * gone * (1 - gone) * by + gone**2 * end
        for start, by, end in zip((x, y), bow, ends)
    )


def act(art, view, mode, stand=None):
    """The moment of the still pictures. By night the portal is open and a
    rocket is on its way; by day the eye nods off in the mist."""
    x, y, wide = hangs(view)
    out = np.zeros((view.size[1], view.size[0], 4), np.float32)
    if mode == "night":
        out = mix.put(out, shine(view.size, (x, y), wide * 1.6, "#6a4cff", 0.35))
        out = set_down(out, portal(), (x, y), wide * PORTAL, 0.9)
        out = mix.put(out, shine(view.size, (x, y), wide * 0.95, "#8effa8", 0.55))
    out = set_down(out, pose(art, STAND[mode] if stand is None else stand, mode), (x, y), wide)
    puffs = clouds.puffs(4, *MIST[mode], 160, 23)
    if mode == "night":
        way, gone = way_of(view), 0.86
        for share in np.linspace(0, 1, 44):
            tone = "#cbbcff" if share < 0.5 else "#c8ffd4"
            at = way(0.22 + share * (gone - 0.26))
            out = mix.put(out, shine(view.size, at, wide * (0.05 + 0.13 * share), tone, 0.004 + 0.024 * share))
        (x1, y1), (x2, y2) = way(gone - 0.02), way(gone + 0.02)
        # Its picture flies to the left.
        turn = np.degrees(np.arctan2(y1 - y2, x1 - x2))
        small = mix.fit(rocket(art), (round(wide * 0.42), round(wide * 0.42 * theme.ROCKET[1] / theme.ROCKET[0])))
        small = np.pad(small, ((small.shape[1] // 3,) * 2, (small.shape[1] // 8,) * 2, (0, 0)))
        small = np.clip(ndimage.rotate(small, -turn, order=1), 0, 1)
        left, top = (round(middle - side / 2) for middle, side in zip(way(gone), small.shape[1::-1]))
        out = mix.put(out, mix.place(view.size, small, (left, top)))
    for number, (right, down, big) in enumerate(((-1.9, 1.0, 1.9), (0.4, 1.05, 2.2), (2.2, 0.95, 1.8))):
        out = set_down(out, puffs[number], (x + right * wide, y + down * wide), big * wide, 0.5 if mode == "day" else 0.16)
    return out


def blink(art, view, mode):
    """Only what changes in a still picture when the eye takes its other pose."""
    before, after = act(art, view, mode), act(art, view, mode, BLINK[mode])
    changed = ndimage.gaussian_filter(np.abs(after - before).max(-1), 2)
    mask = np.clip(changed * 14 - 0.2, 0, 1)[..., None]
    return np.concatenate([after[..., :3], after[..., 3:] * mask], -1).astype(np.float32)


def art(art):
    kit.write(art)
    for mode in ("night", "day"):
        art.save(blink(art, art.view("tile"), mode), f"card-eye-{mode}", 78, (480, 300))
        wide = blink(art, art.view("banner"), mode)
        art.save(art.middle(wide, "banner"), f"banner-eye-{mode}", 78, (800, 200))
    art.save(pose(art, PEEK, "night"), "peek", 80, (140, 140))
    ring = art.view("frame")
    lamps = {"sky": ("#c8bfff", 0.75), "front": ("#fff1e2", 1.0), "back": ("#7dffa6", 0.6)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    for mode, across in (("night", NIGHT_ACROSS), ("day", DAY_ACROSS)):
        poses = [pose(art, number, mode) for number in POSES[mode]]
        art.save(kit.cells(poses, (EYE, EYE), across), f"eye-{mode}", 80)
        art.save(kit.cells(clouds.puffs(4, *MIST[mode], 160, 23), (160, 160), 4), f"mist-{mode}", 66)
    art.save(portal(), "portal", 74, (512, 512))
    art.save(rocket(art), "rocket", 82, (240, 134))
    art.save(kit.cells(clouds.puffs(4, *SMOKE, 160, 31), (160, 160), 4), "smoke", 70)
    assert set(EVERY) <= set(art.saved), "a picture is missing"
