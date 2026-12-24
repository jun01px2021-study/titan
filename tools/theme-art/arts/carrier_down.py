"""The pictures of Carrier Down: a dark hull with fire under it and cyan robot
light in its windows; by day a wreck in a bleached desert."""

import numpy as np

import clouds
import kit
import mix
from scenes.carrier_down import CYAN, DAY, FIRE, NIGHT, SKIES

FOG = {"night": ("#3a4660", 3000, 22000), "day": ("#dcd6c4", 5000, 38000)}
SOFT = ("fire", "windows", "blast")
STILL = {"blast": 0.0}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 130, 420, 740),
    "plate": ("banner", 290, 130, 1010),
}
CARDS = {"glow": ("fire", "windows")}
# How bright the light layers are, by night and by day.
POWER = {"fire": (1.3, 0.5), "windows": (0.9, 0.4), "blast": (1.0, 0.8)}
# What the glow of the fires adds to the sand, the rocks and the town at night.
GLOW = {"land": 2.0, "rocks": 0.4, "town": 1.0}
BAKED = ("smoke",)
# From the burn mark by the ribbed band up and away with the wind, clear of
# the mast: a line in the pixels of the view, and how wide it is on its way.
SMOKE = {
    "page": ([(1880, 470), (1905, 330), (1950, 150), (2030, -60)], (70, 290)),
    "banner": ([(1101, 226), (1112, 160), (1145, 80), (1205, -20)], (30, 130)),
    "phone": ([(664, 790), (678, 670), (725, 500), (815, 270)], (44, 200)),
    "tile": ([(645, 280), (656, 200), (690, 95), (760, -30)], (36, 170)),
}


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
        if night and layer in GLOW:
            light = light * (1.4 if layer == "town" else 1) + view.light(layer, {"fire": (FIRE, GLOW[layer])})
        if layer == "ship":
            # The game paints it sky blue: burnt steel instead.
            light = (light * 0.45 + light.mean(-1, keepdims=True) * 0.55) * 0.7
        return view.fog(layer, light, *FOG[mode])

    ship = view.shown("ship", lit("ship"))
    near = mix.join([(view.shown(name, lit(name)), view.depth(name)) for name in ("rocks", "town")])
    if view.name == "banner":
        # Lower, so the sign's second line is not cut through its letters.
        near = mix.place(size, near, (0, 20))
    out["far"] = view.shown("land", lit("land"))
    if view.name == "page":
        out["smoke"] = burning(view, night)
    out["ship"] = ship

    def light(name, lights):
        power = POWER[name][0 if night else 1]
        more = view.light("ship", {lamp: (colour, power) for lamp, colour in lights})
        return view.added("ship", lit("ship"), more)

    out["fire"] = light("fire", [("fire", FIRE)])
    out["windows"] = light("windows", [("cyan", CYAN), ("glow", "#ffe08a")])
    out["blast"] = light("blast", [("blast", "#ffd9a0")])
    out.setdefault("smoke", burning(view, night))
    out["near"] = near
    return out


def burning(view, night):
    """The smoke of the still pictures, lit by the fire where it starts."""
    path, wide = SMOKE[view.name]
    colours = ("#66738c", "#151b28") if night else ("#6b6460", "#1c1613")
    foot = [path[0], tuple((a * 2 + b) / 3 for a, b in zip(*path[:2]))]
    fire = clouds.column(view.size, foot, (wide[0] * 0.7, wide[0]), "#ff8a3a", "#4a1c0c", count=7, sun=(0.1, 0.95))
    return mix.put(clouds.column(view.size, path, wide, *colours), fire, 0.9 if night else 0.6)


def art(art):
    kit.write(art)
    lamps = {"moon": ("#cfe0ff", 0.6), "sun": ("#fff0d0", 0.75), "sky": ("#c8d4e0", 0.7)}
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    art.save(kit.shine(ring, "frame", "gap", CYAN, 5), "frame-lights", 84, (264, 264))
    for mode, strength in (("night", 0.55), ("day", 1.0)):
        small = []
        for layer, more in (("plate", 3.0), ("bill", 1.0)):
            view = art.view(layer)
            shade = view.light(layer, {**lamps, "moon": ("#cfe0ff", 0.9 * strength)}) * strength * more
            small.append(kit.trim(view.shown(layer, shade)))
        art.save(kit.cells(small, (160, 120), 2), f"cast-{mode}", 82)
        smoke = clouds.puffs(4, "#5a5350" if mode == "day" else "#39414f", "#17120f" if mode == "day" else "#07080c")
        # The same smoke with the fire below it.
        lit = clouds.puffs(4, "#ff8a3a", "#2a1510", sun=(0.1, 0.95))
        art.save(kit.cells(smoke + lit, (192, 192), 4), f"smoke-{mode}", 62)
    art.save(kit.cells(clouds.puffs(4, "#e3cfa6", "#8f7a58", seed=20, wispy=0.7), (192, 192), 4), "dust", 62)
