"""The pictures of Carrier Down: a dark hull with fire under it and cyan robot
light in its windows; by day a wreck in a bleached desert."""

import numpy as np

import clouds
import kit
import mix
from scenes.carrier_down import CYAN, DAY, FIRE, NIGHT, SKIES

FOG = {"night": ("#1b2942", 4500, 30000), "day": ("#dcd6c4", 5000, 38000)}
SOFT = ("fire", "windows", "blast")
STILL = {"blast": 0.0}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 130, 420, 740),
    "plate": ("tile", 140, 100, 800),
}
# How bright the light layers are, by night and by day.
POWER = {"fire": (1.0, 0.4), "windows": (1.4, 0.7), "blast": (1.0, 0.8)}


def layers(art, view, mode):
    """Sky, desert, ship, its three lights, then the rocks and the town."""
    night = mode == "night"
    size, lamps = view.size, NIGHT if night else DAY
    wide = max(size)
    horizon = {"page": 0.56, "banner": 0.86, "phone": 0.6, "tile": 0.7}[view.name]
    sky = mix.ramp(size, SKIES[mode], horizon)
    bank = np.clip(mix.noise(size, wide * 0.7, wide * 0.06, 11) * 1.2 + 0.05, 0, 1)[..., None]
    sky = sky * (1 - bank * 0.4) + mix.rgb("#2b3a55" if night else "#f4efe2") * bank * 0.4
    if night:
        sky = sky + mix.stars(size, 1100, horizon) * (1 - bank)
    out = {"sky": mix.screen(sky, 1.1)}

    def lit(layer):
        light = view.light(layer, lamps)
        if night and layer != "ship":
            # The town and the rocks keep the glow of the fires.
            light = light + view.light(layer, {"fire": (FIRE, 0.7)})
        return view.fog(layer, light, *FOG[mode])

    ship = view.shown("ship", lit("ship"))
    near = mix.join([(view.shown(name, lit(name)), view.depth(name)) for name in ("rocks", "town")])
    out["far"] = mix.spread(mix.spread(view.shown("land", lit("land")), near, 30), ship, 30)
    out["ship"] = mix.spread(ship, near, 40)

    def light(name, lights):
        power = POWER[name][0 if night else 1]
        more = view.light("ship", {lamp: (colour, power) for lamp, colour in lights})
        return view.added("ship", lit("ship"), more)

    out["fire"] = light("fire", [("fire", FIRE)])
    out["windows"] = light("windows", [("cyan", CYAN), ("glow", "#ffe08a")])
    out["blast"] = light("blast", [("blast", "#ffd9a0")])
    out["near"] = near
    return out


def art(art):
    kit.write(art)
    lamps = {"moon": ("#cfe0ff", 0.6), "sun": ("#fff0d0", 0.75), "sky": ("#c8d4e0", 0.7)}
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "gap", CYAN, 5), "frame-lights", 84, (264, 264))
    for mode, strength in (("night", 0.55), ("day", 1.0)):
        small = []
        for layer in ("plate", "bill"):
            view = art.view(layer)
            shade = view.light(layer, {**lamps, "moon": ("#cfe0ff", 0.9 * strength)}) * strength
            small.append(kit.trim(view.shown(layer, shade)))
        art.save(kit.cells(small, (160, 120), 2), f"cast-{mode}", 82)
        smoke = clouds.puffs(4, "#5a5350" if mode == "day" else "#39414f", "#17120f" if mode == "day" else "#07080c")
        # The same smoke with the fire below it.
        lit = clouds.puffs(4, "#ff8a3a", "#2a1510", sun=(0.1, 0.95))
        art.save(kit.cells(smoke + lit, (192, 192), 4), f"smoke-{mode}", 62)
    art.save(kit.cells(clouds.puffs(4, "#e3cfa6", "#8f7a58", seed=20, wispy=0.7), (192, 192), 4), "dust", 62)
