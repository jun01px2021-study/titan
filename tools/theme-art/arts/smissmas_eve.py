"""The pictures of Smissmas Eve: deep blue snow with every window lit, or a
late pink afternoon with long blue shadows."""

import numpy as np

import clouds
import kit
import mix
from scenes.smissmas_eve import DAY, LIGHTS, NIGHT, SKIES, TOWN

FOG = {"night": ("#26406f", 3500, 22000), "day": ("#efc4b4", 4000, 26000)}
SOFT = ("hill-a", "hill-b", "near-a", "near-b")
STILL = {}
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 60, 500, 780),
    "plate": ("tile", 160, 130, 800),
}
CARDS = {"glow": ("hill-b", "near-b")}
# Which of the two halves stands before the rails, from each side.
BEFORE = {"page": "east"}
# What lights up together; the windows stay on, the second string fades.
SETS = {"a": ("lamps", "glow", "star", "bulbs-a"), "b": ("bulbs-b",)}
POWER = {"night": 1.0, "day": 0.55}


def layers(art, view, mode):
    """Sky, all behind the rails, its lights, all before the rails, its lights."""
    night = mode == "night"
    size, lamps, fog = view.size, NIGHT if night else DAY, FOG[mode]
    if view.name == "page":
        lamps = TOWN[mode]
    wide = max(size)
    horizon = {"page": 0.14, "banner": 0.62, "phone": 0.46, "tile": 0.6}[view.name]
    sky = mix.ramp(size, SKIES[mode], horizon)
    bank = np.clip(mix.noise(size, wide * 0.6, wide * 0.05, 31) * 1.3 + 0.1, 0, 1)[..., None]
    sky = sky * (1 - bank * 0.5) + mix.rgb("#31466f" if night else "#ffe3cf") * bank * 0.5
    if night:
        sky = sky + mix.stars(size, 700, horizon) * (1 - bank)
    before = BEFORE.get(view.name, "west")
    behind = "west" if before == "east" else "east"
    groups = {"hill": ["land", behind], "near": [before]}
    if "parked" in view.names:
        groups["hill"].append("parked")

    def lit(layer, sets=()):
        light = view.light(layer, lamps)
        for one in sets:
            light = light + view.light(layer, {n: (LIGHTS[n][0], LIGHTS[n][1] * POWER[mode]) for n in SETS[one]})
        return view.fog(layer, light, *fog)

    out = {"sky": mix.screen(sky, 1.1)}
    solid = {name: mix.join([(view.shown(n, lit(n)), view.depth(n)) for n in names]) for name, names in groups.items()}
    solid["hill"] = mix.spread(solid["hill"], solid["near"], 40)
    for name, names in groups.items():
        out[name] = solid[name]
        nearest = np.min([np.where(view.alpha(n) > 0.02, view.depth(n), 6e4) for n in names], 0)
        for one in SETS:
            total = np.zeros((*nearest.shape[:2], 4), np.float32)
            for n in names:
                more = lit(n, (one,)) - lit(n)
                glow = view.added(n, lit(n), more)
                glow[..., 3:] *= view.depth(n) <= nearest + 8
                total = mix.put(total, glow)
            out[f"{name}-{one}"] = mix.put(air(view, names, one, nearest, POWER[mode]), total)
    return out


def air(view, names, one, nearest, power):
    """The glow in the snowy air around lamps, windows and bulbs."""
    wide = max(view.size)
    source = 0
    for name in names:
        light = view.light(name, {n: (LIGHTS[n][0], 1) for n in SETS[one] if n != "lamps"})
        source = source + np.minimum(light, 1.5) * (light.max(-1, keepdims=True) > 0.5) * (view.depth(name) <= nearest + 8)
    soft = sum(kit.halo(source, wide * share) * part for share, part in ((0.0025, 0.5), (0.01, 0.6)))
    return mix.glow(soft * 0.8 * power)


def art(art):
    kit.write(art)
    lamps = {"moon": ("#cfe0ff", 0.5), "sun": ("#fff0d0", 0.7), "sky": ("#c8d4e8", 0.75)}
    ring = art.view("frame")
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    for one in SETS:
        art.save(kit.shine(ring, "frame", f"bulbs-{one}", None, 4), f"frame-lights-{one}", 84, (264, 264))
    for mode, light in (("night", NIGHT), ("day", DAY)):
        power = {name: (colour, strength * (1.5 if mode == "night" else 1)) for name, (colour, strength) in light.items()}
        inside = {n: LIGHTS[n] for n in ("lamps", "glow")}
        for side in ("west", "east"):
            view = art.view(f"train-{side}")
            layer = f"train-{side}"
            art.save(view.shown(layer, view.light(layer, power | inside)), f"train-{side}-{mode}", 80)
        small = [kit.trim(art.view(n).shown(n, art.view(n).light(n, power) * 1.3)) for n in ("gift", "present")]
        art.save(kit.cells(small, (120, 120), 2), f"cast-{mode}", 82)
        steam = clouds.puffs(4, *(("#8fa3cc", "#33466f") if mode == "night" else ("#fff1e6", "#b9a9c4")), seed=40)
        art.save(kit.cells(steam, (192, 192), 4), f"steam-{mode}", 60)
    for number, (count, wide) in enumerate(((46, 1.7), (15, 3.4))):
        art.save(clouds.snow(512, count, wide), f"snow-{number}", 60)
