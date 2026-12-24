"""The pictures of Badwater at Sundown: coral light and long blue shadows by
day, a red line under the first stars and lit windows by night."""

import numpy as np
from PIL import Image

import kit
import mix
import spots
from pictures import EVERY
from scenes import badwater_sundown as theme

# Which sun of the scene lights a view.
SUN = {"page": "page", "phone": "page", "banner": "banner", "tile": "banner"}
# Where the sun stands in a view, as shares of its width and height, and its
# radius as a share of the width. The act sinks the layer it is on.
DISC = {
    "page": (0.0975, 0.352, 0.041),
    "banner": (0.745, 0.365, 0.04),
    "phone": (0.49, 0.475, 0.085),
    "tile": (0.8, 0.41, 0.062),
}
NIGHT = {"sky": ("#4c62b4", 0.85), "home": ("#ffa845", 1.6), "lamps": ("#ffbb6e", 0.35), "glow": ("#ffc27a", 0.5)}
DAY = {"sky": ("#7488d8", 0.62), "home": ("#ffb860", 0.5), "glow": ("#ffd9a8", 0.6)}
SUNLIGHT = ("#ff8c58", 1.6)
AFTER = ("#ff4a33", 0.42)
# What comes on in the town when the cart goes by.
BUSY = {
    "night": {"town": ("#ffa845", 1.7), "lamps": ("#ffbb6e", 1.5), "glow": ("#ffc27a", 1.2)},
    "day": {"town": ("#ffb050", 0.8), "lamps": ("#ffbb6e", 0.8), "glow": ("#ffc27a", 0.8)},
}
FOG = {"night": ("#2a1d3c", 2500, 26000), "day": ("#ea8068", 2500, 34000)}
HAZE = {"night": ("#3a2145", 3000, 26000), "day": ("#ee8c74", 3000, 34000)}
SHADE = {"night": "#0a0d22", "day": "#120d2c"}
SOFT = ("sky", "sun", "shade", "lamp-a")
STILL = {"lamp-a": 0.9}
BAKED = ("cart",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 0, 560, 900),
    "plate": ("tile", 130, 196, 830),
}
# On the nameplate the sign and the low roofs left of the mill are gone: what
# lies left of the first number and below the second, in pixels of the tile.
BARE = ((397, 330), (403, 368))
CARDS = {"glow": ("lamp-a",)}
# Where the cart stands in the still pictures: a place of the map, how much
# larger than the map it is, whether it goes left, and how its rails lean.
TRACK = {
    "page": ((2086, -2525, 899), 0.9, False, 3.7),
    "banner": ((-1063, -285, 1173), 1.7, True, 9.9),
    "tile": ((-1240, -285, 1144), 1.6, True, 10.5),
}


def disc(view):
    across, down, big = DISC[view.name]
    width, height = view.size
    y, x = np.mgrid[0:height, 0:width].astype(np.float32) + 0.5
    return (x - across * width) / width, (y - down * height) / width, big


def heaven(view, mode):
    """The air: from ink or dusty blue above to the burning edge of the land,
    warmest round the sun, with long thin clouds lit from below."""
    night, (width, height) = mode == "night", view.size
    x, y, big = disc(view)
    # 0 at the sun's height, 1 one picture's height above it.
    up = np.clip(-y * width / height / DISC[view.name][1], -1, 1)
    stops = (
        [(-1, "#8a2630"), (-0.28, "#cc4032"), (-0.12, "#a83440"), (0.04, "#6b2b4e"), (0.22, "#36265a"), (0.5, "#1a1d48"), (1, "#0b1029")]
        if night
        else [(-1, "#ffb070"), (-0.2, "#ffa868"), (0.02, "#fb8a63"), (0.25, "#f27e6c"), (0.55, "#cf8294"), (1, "#8488ba")]
    )
    tones = np.array([mix.rgb(colour) for _, colour in stops])
    sky = np.stack([np.interp(up, [at for at, _ in stops], tones[:, i]) for i in range(3)], -1)
    far = np.hypot(x, y * 1.5)
    warm = np.exp(-far / (big * (5.5 if night else 4.2)))[..., None]
    sky = sky * (1 + warm * (0.15 if night else 0.35)) + mix.rgb("#ff5a30" if night else "#ff9a4c") * warm * (0.07 if night else 0.42)
    # Streaks: wide, flat, finer near the horizon.
    size = (width, height)
    streaks = mix.noise(size, width * 0.55, width * 0.035, 61) + 0.5 * mix.noise(size, width * 0.2, width * 0.012, 62)
    body = np.clip((streaks - 0.12) * 1.9, 0, 1) * np.clip(1.15 - np.abs(up - 0.42) / 0.55, 0, 1)
    under = np.clip((mix.blur(body, (width * 0.006, 0)) - np.roll(body, -int(width * 0.005), 0)) * 1.6 + 0.55, 0, 1)[..., None]
    lit = mix.rgb("#b83a40" if night else "#ffc88c") * (0.35 + 0.9 * np.exp(-far / 0.42)[..., None])
    dark = mix.rgb("#1c1a3c" if night else "#b9778e")
    cloud = (body * (0.5 if night else 0.62))[..., None]
    sky = sky * (1 - cloud) + (lit * under + dark * (1 - under)) * cloud
    if night:
        clear = np.clip((up - 0.25) / 0.5, 0, 1)[..., None] * (1 - cloud)
        sky = sky + mix.stars(size, 420, 1.0) * clear
    return mix.screen(sky.astype(np.float32), 1.0)


def sunset(view, mode):
    """The sun with the light round it, low and large, thin haze across its
    foot; by night only the last glow where it went down."""
    x, y, big = disc(view)
    far = np.hypot(x, y)
    if mode == "night":
        glow = np.exp(-np.hypot(x * 0.42, (y + big * 0.2) * 1.5) / (big * 0.8))[..., None]
        return mix.glow(mix.rgb("#ff5b2e") * glow * 0.8)
    width = view.size[0]
    body = np.clip((big - far) * width / 2.2 + 0.5, 0, 1)
    down = np.clip(y / big * 0.5 + 0.5, 0, 1)[..., None]
    core = mix.srgb(mix.rgb("#fff3c4") * (1 - down) + mix.rgb("#ffa24a") * down)
    halo = np.exp(-np.maximum(far - big, 0) / (big * 0.75))[..., None]
    ring = mix.glow(mix.rgb("#ffb45a") * halo * 0.75)
    return mix.put(ring, np.concatenate([core, body[..., None]], -1).astype(np.float32))


def cover(bright, dark, tone):
    """How much of `tone` over the bright picture makes the dark one."""
    way = tone - bright
    much = ((dark - bright) * way).sum(-1) / np.maximum((way * way).sum(-1), 0.02)
    return np.clip(much, 0, 0.86)


def riders(art, mode):
    """The cart and the one who pushes it, black against the sun."""
    cart, push = art.view("cart"), art.view("push")
    edge = {"sky": ("#ff9a6a" if mode == "day" else "#c8503c", 0.16)}
    one = cart.shown("cart", cart.light("cart", edge))
    wide = theme.CELL
    who = push.shown("push", push.light("push", edge))[:, wide * 2 : wide * 3]
    return one, who


def layers(art, view, mode):
    """Sky, sun, far mesas, land and town in full light, the shadows over them,
    the lamps that come on; the cart only in the stills."""
    night, name = mode == "night", SUN[view.name]
    out = {"sky": heaven(view, mode), "sun": sunset(view, mode)}
    base = NIGHT if night else DAY
    after = {f"after-{name}": AFTER} if night else {}
    lamps = {**base, **after}

    def shine(layer, sun, fog):
        light = view.light(layer, lamps | ({} if night else {sun: SUNLIGHT}))
        return view.fog(layer, light, *fog[mode])

    out["mesa"] = view.shown("mesa", shine("mesa", f"sun-{name}", HAZE))
    plain = shine("land", f"flat-{name}", FOG)
    out["hill"] = view.shown("land", plain)
    if night:
        # No sun, no shadows to stretch: the dark that creeps in from the edge.
        width, height = view.size
        down = (np.arange(height) + 0.5)[:, None] / height
        much = np.clip((down - 0.55) / 0.45, 0, 1) ** 1.4 * 0.55 * view.alpha("land")[..., 0]
        deep = plain
    else:
        deep = shine("land", f"sun-{name}", FOG)
        bright, dark = out["hill"], view.shown("land", deep)
        much = cover(bright[..., :3], dark[..., :3], mix.srgb(mix.rgb(SHADE[mode]))) * view.alpha("land")[..., 0]
    tone = np.broadcast_to(mix.srgb(mix.rgb(SHADE[mode])), (*much.shape, 3))
    out["shade"] = np.concatenate([tone, much[..., None]], -1).astype(np.float32)
    out["lamp-a"] = view.added("land", deep, view.light("land", BUSY[mode]))
    if view.name in TRACK and art.has("cart"):
        out["cart"] = ride(art, view, mode)
    return out


def ride(art, view, mode):
    """The cart and its pusher on one picture, 3 pixels a unit, put on the
    rails the way living-badwater.ts draws them."""
    place, large, left, lean = TRACK[view.name]
    x, y, unit = spots.on(theme, view, place)
    cart, who = riders(art, mode)
    both = np.zeros((420, 780, 4), np.float32)  # the wheels stand at 480, 360
    for piece, wide, right, up in ((cart, 150, 0, 48), (who, 86, -86, 42)):
        small = mix.fit(piece, (wide * 3, round(wide * 3 * piece.shape[0] / piece.shape[1])))
        at = (480 + right * 3 - small.shape[1] / 2, 360 - up * 3 - small.shape[0] / 2)
        both = mix.put(both, mix.place((780, 420), small, at))
    if left:
        both = both[:, ::-1]
    scale = unit * large / 3
    small = mix.fit(both, (round(780 * scale), round(420 * scale)))
    small[..., :3] *= small[..., 3:]
    turned = [Image.fromarray(small[..., i]).rotate(-lean, Image.Resampling.BILINEAR) for i in range(4)]
    small = np.stack([np.asarray(one) for one in turned], -1)
    small[..., :3] /= np.maximum(small[..., 3:], 1e-3)
    foot = (300 if left else 480) * scale
    return mix.place(view.size, np.clip(small, 0, 1), (x - foot, y - 360 * scale))


def bare(layers):
    """The tile without the RED sign and the roofs under it: the far rock goes
    on up to the wall of the mill, plain behind a name."""
    out = {**layers}
    for name in ("hill", "shade", "lamp-a"):
        out[name] = layers[name].copy()
        for right, top in BARE:
            out[name][top:, :right, 3] = 0
    return out


def art(art):
    kit.write(art)
    ring = art.view("frame")
    wood = ring.light("frame", {"sky": ("#cfc6d8", 1.2), "flat-page": ("#ffbe8c", 0.9)})
    # Bleached: the paint has lost some of its red.
    wood = wood * 0.75 + wood.mean(-1, keepdims=True) * 0.25
    art.save(ring.shown("frame", wood), "frame", 90, (264, 264))
    for mode in kit.MODES:
        night = mode == "night"
        # On the nameplate the cart rolls by itself (themes/badwater-sundown.css).
        empty = kit.whole(bare(layers(art, art.view("tile"), mode)), STILL, BAKED)
        name = f"plate-{mode}"
        art.save(kit.crop(empty, *CROPS["plate"][1:], EVERY[name]), name, 84)
        rim = {"sky": ("#c8503c" if night else "#ff9a6a", 0.16)}
        for name, wide in (("cart", (360, 300)), ("push", (900, 170))):
            view = art.view(name)
            art.save(view.shown(name, view.light(name, rim)), f"{name}-{mode}", 82, wide)
        view = art.view("weed")
        dry = {"sky": ("#7a6c9a" if night else "#ffd2a0", 0.6 if night else 1.1)}
        art.save(view.shown("weed", view.light("weed", dry)), f"weed-{mode}", 82, (200, 200))
