"""Skull Island: Merasmus's skull on its rock at Ghost Fort, eyes and mouth
lit green (koth_lakeside_event). Refs #1782, #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-koth_lakeside_event", "cast-skull-island")
SKULL = (-90, 5700, 900)
FACE = {"eye": [2700, 3700, 600], "yaw": 153, "pitch": -7}

VIEWS = {
    # The skull looks in from the right edge, the crooked fort from the left.
    "page": {"eye": [3400, 5200, 700], "yaw": 212, "pitch": -4, "fov": 80},
    "banner": {**FACE, "fov": 84},
    "phone": {"eye": [1500, 2700, 420], "yaw": 116, "pitch": -9, "fov": 26},
    "tile": {**FACE, "yaw": 147, "pitch": -10, "fov": 44},
}
# What the canvas and the small pictures need, each alone.
for number, layer in enumerate(("frame", "ghost", "page-loose", "bat")):
    VIEWS[layer] = bench_view(layer, number)

BONE = Look("#d9cdb2", dark="#8d7a5c", rough=0.7, bump=1.6, grain=9)
TOOTH = Look("#e9dfc6", dark="#a8906a", rough=0.45, bump=0.5, grain=12)
CRACK = Look("#ffffff", glow=6, group="crack")
GREEN = "#7cff5a"

NIGHT = {"moon": ("#b4c2d8", 0.6), "sky": ("#566c86", 0.5), "lamps": ("#ffd9a0", 0.6), "glow": ("#ffb860", 0.8)}
DAY = {"sun": ("#ffe2a0", 1.0), "sky": ("#c9d6a4", 0.8), "lamps": ("#ffd9a0", 0.2), "glow": ("#ffc880", 0.6)}
SKIES = {
    "night": [(0, "#050a14"), (0.55, "#10223a"), (0.85, "#24504e"), (1, "#4f8a5c")],
    "day": [(0, "#79835a"), (0.55, "#a9aa6c"), (0.85, "#d6cb8a"), (1, "#efe2a8")],
}
ORDER = ("land", "skull", "rock")
LIT = {"eye-a": (GREEN, 1), "eye-b": (GREEN, 1), "mouth": (GREEN, 1)}
LOOK = {"night": (NIGHT | LIT | {"crack": (GREEN, 1)}, SKIES["night"]), "day": (DAY | LIT | {"crack": (GREEN, 1)}, SKIES["day"])}


def build(stage):
    from made import Bench

    world = stage.world("koth_lakeside_event")
    skull = world.made_of("skull_island01", "skull_island_skullhat")
    away = world.made_of("vortex_lakeside", "ammo_box", "medkit", "scary_ghost", "sign_gameplay")
    middle = world.middle
    # The map's lake and the far one lie at one height and would shade each
    # other black: one sheet stands for both.
    lake = world.made_of("water/")
    away |= lake
    island = ~world.far & (((middle[:, :2] - [0, 5000]) ** 2).sum(1) < 2300**2) & ~lake
    stage.add("land", world.pick(~skull & ~away & ~island))
    top = lake & ~world.far & (world.normal.mean(1)[:, 2] > 0.5)
    sheet = world.pick(top).wider(12000, drop=0)
    stage.add("land", sheet)
    stage.add("skull", world.pick(skull))
    # A layer does not know the water: the cliff ends at it.
    rock = world.pick(island & ~skull & ~away)
    water = sheet.place[0, 0, 2]
    rock = rock.pick(rock.place[:, :, 2].max(1) > water)
    rock.place[:, :, 2] = np.maximum(rock.place[:, :, 2], water - 2)
    stage.add("rock", rock)
    stage.sky()
    stage.sun("moon", yaw=150, pitch=38)
    stage.sun("sun", yaw=165, pitch=20, soft=2)
    stage.lamp("eye-a", (-50, 5330, 1300), 1800, 50)
    stage.lamp("eye-b", (335, 5520, 1290), 1800, 50)
    stage.lamp("mouth", (240, 5190, 760), 3500, 60)
    stage.lamp("mouth", (90, 5600, 720), 2500, 60)
    stage.map_lamps(around=(0, -600, 200), reach=6000)
    frame(Bench(stage, "frame", 0))
    cast = packs.load("cast-skull-island")
    for number, (layer, model, turn, scale) in enumerate(
        (("ghost", "ghost", (0, 205, 0), 4), ("page-loose", "page", (0, 180, 20), 12), ("bat", "bat", (50, 180, 0), 7)), 1
    ):
        mesh = cast.mesh(model)
        middle = (mesh.place.reshape(-1, 3).min(0) + mesh.place.reshape(-1, 3).max(0)) / 2
        mesh.place = mesh.place - middle
        Bench(stage, layer, number).put(mesh, scale=scale, turn=turn)


def frame(bench):
    """Cracked bone, two teeth biting in from the top, one from below."""
    bench.rough(bench.ring(114, 25, BONE, flat=0.8), 3.5, 14)
    for right, up, turn in around(9, 114, 20):
        bench.rough(bench.ball((21, 30, 23), BONE, (right, up), turn + 90), 3, 10, int(turn))
    for turn, long in ((-24, 46), (17, 40), (140, 36)):
        spin = np.radians(turn)
        far = 122 - long / 2
        at = (far * np.sin(spin), far * np.cos(spin), 12)
        bench.rod(1.2, long, TOOTH, at, turn, end=9.5, sides=40, bevel=0)
        gum = (121 * np.sin(spin), 121 * np.cos(spin), 8)
        bench.rough(bench.ball((28, 17, 24), BONE, gum, turn), 2.5, 9, 40 + turn)
    random = np.random.default_rng(4)
    for start, length in ((55, 44), (190, 52), (262, 40), (330, 14)):
        steps = np.linspace(0, 1, 9)
        turns = np.radians(start + steps * length)
        out = 114 + random.uniform(-7, 7, 9)
        near = 0.8 * np.sqrt(np.maximum(12.5**2 - (out - 114) ** 2, 0)) + 0.9
        bench.cord([(r * np.sin(t), r * np.cos(t), n) for r, t, n in zip(out, turns, near)], 1.8, CRACK)
