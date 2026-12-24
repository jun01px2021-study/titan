"""The pictures of Skull Island: green light in a cold night, or deep in the
mouth on a sick yellow evening."""

import numpy as np

import kit
import mix
from scenes.skull_island import DAY, GREEN, NIGHT, SKIES

FOG = {"night": ("#1d3b3c", 3500, 16000), "day": ("#cfc88f", 3500, 20000)}
SOFT = ("eye-a", "eye-b", "mouth", "near")
STILL = {}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 100, 500, 700),
    "plate": ("page", 900, 500, 1170),
}


def layers(art, view, mode):
    """From back to front: sky, land, skull on its rock, its three lights, fog."""
    night = mode == "night"
    size, lamps, fog = view.size, NIGHT if night else DAY, FOG[mode]
    wide = size[0] if size[0] > size[1] else size[1]
    horizon = {"page": 0.55, "banner": 0.95, "phone": 0.62, "tile": 0.8}[view.name]
    sky = mix.ramp(size, SKIES[mode], horizon)
    bank = np.clip(mix.noise(size, wide * 0.55, wide * 0.09, 7) * 1.3 + 0.15, 0, 1)[..., None]
    sky = sky * (1 - bank * 0.6) + mix.rgb("#2c5a4c" if night else "#f3e9b4") * bank * (0.35 if night else 0.6)
    if night:
        sky = sky + mix.stars(size, 900, horizon) * (1 - bank)
    out = {"sky": mix.screen(sky, 1.1)}

    def lit(layer):
        return view.fog(layer, view.light(layer, lamps), *fog)

    out["far"] = view.shown("land", lit("land"))
    out["hill"] = mix.put(view.shown("skull", lit("skull")), view.shown("rock", lit("rock")))
    power = 2.2 if night else 1.1
    for light in ("eye-a", "eye-b", "mouth"):
        parts = [view.added(name, lit(name), view.light(name, {light: (GREEN, power)})) for name in ("skull", "rock")]
        # The rock stands in front of the skull's light.
        parts[0][..., 3:] *= 1 - view.alpha("rock")
        glow = mix.put(parts[0], parts[1])
        out[light] = mix.put(halo(view, light, night), glow)
    mist = np.clip(mix.noise(size, wide * 0.4, wide * 0.05, 21) * 0.9 + 0.35, 0, 1)
    down = np.arange(size[1])[:, None] / size[1]
    low = np.clip((down - 0.72) / 0.28, 0, 1) ** 1.3
    colour = np.broadcast_to(mix.screen(mix.rgb("#2f5f55" if night else "#e9dfae")), (*mist.shape, 3))
    out["near"] = np.concatenate([colour, (mist * low * (0.75 if night else 0.6))[..., None]], -1)
    return out


def halo(view, light, night):
    """The light in the air around an opening of the skull."""
    source = view.one("skull", light).max(-1)
    source = np.minimum(source, 1.0)
    wide = max(view.size)
    air = sum(mix.blur(source, wide * share) * part for share, part in ((0.008, 0.25), (0.03, 0.5)))
    return mix.glow(air[..., None] * mix.rgb(GREEN) * (0.9 if night else 0.25))


def art(art):
    kit.write(art)
    lamps = {"moon": ("#cfe0ff", 0.55), "sun": ("#fff0d0", 0.7), "sky": ("#c8d4e0", 0.7), "glow": ("#ffffff", 1)}
    ring = art.view("frame")
    light = ring.light("frame", lamps)
    art.save(ring.shown("frame", light), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "crack", GREEN, 5), "frame-lights", 84, (264, 264))
    for mode, tone in (("night", "#a8ffb0"), ("day", "#f4ffd8")):
        small = []
        for layer in ("ghost", "page-loose", "bat"):
            view = art.view(layer)
            strength = 1.4 if layer == "ghost" else 1.0
            shade = view.light(layer, {name: (tone if layer != "bat" else "#8fa0b8", s) for name, (_, s) in lamps.items()})
            small.append(kit.trim(view.shown(layer, shade * strength)))
        art.save(kit.cells(small, (160, 160), 3), f"cast-{mode}", 82)
    art.save(portal(320), "portal", 78)


def portal(size):
    """A ring of green fire that turns in on itself."""
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    far, turn = np.hypot(x, y), np.arctan2(y, x)
    # Noise wound up into arms: the same all around, so it can spin.
    arms = sum(np.sin(turn * n + far * w + p) / n**0.5 for n, w, p in ((3, 9, 0), (5, -14, 2), (8, 21, 4), (13, 30, 1)))
    rim = np.exp(-(((far - 0.72) / (0.09 + 0.02 * arms)) ** 2)) * (1 + 0.25 * arms)
    inside = np.clip(1 - far / 0.78, 0, 1) ** 0.6 * (0.35 + 0.16 * arms)
    edge = np.clip((1 - far) * 6, 0, 1)
    light = (np.maximum(rim, 0) * 2.2 + np.maximum(inside, 0)) * edge
    white = np.clip(rim - 0.7, 0, 1) * edge
    return mix.glow(light[..., None] * mix.rgb(GREEN) + white[..., None] * 1.5)
