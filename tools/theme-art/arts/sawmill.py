"""The pictures of Sawmill in the Rain: wet wood and moss under low cloud, one
warm window, and the light the saw throws out of its shed."""

import numpy as np

import clouds
import kit
import mix
from scenes import sawmill as theme

LIGHT = {mode: lamps for mode, (lamps, _) in theme.LOOK.items()}
# What comes on with the saw: its own light and the rooms upstairs.
BUSY = {
    "night": {"saw": ("#ffa94e", 1.5), "rooms": ("#ffb050", 1.0)},
    "day": {"saw": ("#ffb566", 0.9), "rooms": ("#ffc27a", 0.6)},
}
FOG = {"night": ("#182421", 1500, 6500), "day": ("#c3ccc5", 2000, 9500)}
HAZE = {"night": ("#1b2926", 2500, 5200), "day": ("#ccd4cd", 2500, 5200)}
# (dark, light) of the clouds.
CLOUDS = {"night": ("#0a100f", "#2b3a36"), "day": ("#a3aea8", "#eef1eb")}
SOFT = ("sky", "far", "lamp-a", "near")
STILL = {"lamp-a": 0.8}
BAKED = ("blade",)
CROPS = {
    "thumb": ("tile", 0, 0, 960),
    "backdrop": ("phone", 0, 520, 900),
    "plate": ("tile", 130, 150, 830),
}
CARDS = {"glow": ("lamp-a",)}


def cover(view, mode):
    """Low cloud without a storm in it: wide soft folds, pale at the horizon."""
    dark, light = (mix.rgb(colour) for colour in CLOUDS[mode])
    way = clouds.above(theme, view)
    up = np.clip(way[..., 2], 0, 1)
    large = clouds.deck(way, 210, 21, (120, 40), 420)
    small = clouds.deck(way, 380, 22, (700, 300), 190)
    body = np.clip(0.42 + 0.17 * large + 0.08 * small, 0, 1)
    low = np.exp(-up / 0.16)
    body = np.clip(body * (1 - 0.45 * low) + 0.62 * low, 0, 1)[..., None]
    return dark * (1 - body) + light * body


def layers(art, view, mode):
    """Cloud, hills in the mist, the mill, its blade (only in the stills), the
    light of the saw, mist over the wet ground."""
    night, size = mode == "night", view.size
    sky = cover(view, mode)
    out = {"sky": mix.screen(sky, 1.05)}

    hills = view.fog("far", view.light("far", LIGHT[mode]), *HAZE[mode])
    far = view.shown("far", hills)
    # Mist climbs out of the trees.
    drift = mix.noise(size, size[0] * 0.3, size[1] * 0.16, 41)
    drift = np.clip(0.3 + drift * 0.75, 0, 0.8) * far[..., 3]
    tone = np.broadcast_to(mix.screen(mix.rgb(HAZE[mode][0]) * 1.25), (*drift.shape, 3))
    out["far"] = mix.put(far, np.concatenate([tone, drift[..., None]], -1)).astype(np.float32)

    plain = view.fog("land", view.light("land", LIGHT[mode]), *FOG[mode])
    out["hill"] = view.shown("land", plain)
    if "blade" in view.names:
        blade = view.shown("blade", view.light("blade", LIGHT[mode]))
        blade[..., 3:] *= view.depth("blade") < view.depth("land")
        out["blade"] = blade
    out["lamp-a"] = view.added("land", plain, view.light("land", BUSY[mode]))

    down = (np.arange(size[1]) + 0.5) / size[1]
    drift = mix.noise(size, max(size) * 0.4, max(size) * 0.05, 83)
    mist = np.clip((down[:, None] - 0.78) / 0.22, 0, 1) ** 1.3 * np.clip(0.5 + drift * 0.55, 0, 1)
    tone = np.broadcast_to(mix.screen(mix.rgb("#33443e" if night else "#d3dad3")), (*mist.shape, 3))
    out["near"] = np.concatenate([tone, (mist * 0.38)[..., None]], -1).astype(np.float32)
    return out


def art(art):
    kit.write(art)
    ring = art.view("frame")
    lamps = {"sky": ("#c3cfc8", 0.85), "gap": ("#f3f4e8", 0.6)}
    art.save(ring.shown("frame", ring.light("frame", lamps)), "frame", 90, (264, 264))
    # What the act moves: the crow in the light of the yard, the saw and its log
    # in the warm light of the shed.
    for mode in kit.MODES:
        yard = {name: LIGHT[mode][name] for name in ("sky", "gap")}
        shed = {"sky": ("#ffbe78", 1.7), "gap": ("#ffe2b8", 0.6)}
        for name, wide, lamps in (("saw", (200, 200), shed), ("log", (400, 60), shed), ("crows", (640, 320), yard)):
            view = art.view(name)
            art.save(view.shown(name, view.light(name, lamps)), f"{name}-{mode}", 84, wide)
    for number, (count, long, wide) in enumerate(((170, 46, 1.0), (52, 92, 1.5))):
        art.save(clouds.rain(512, count, long, wide, 70 + number), f"snow-{number}", 60)
