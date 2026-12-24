"""Hydro Thunderstorm: the dish, the dome and the dam of tc_hydro in the rain,
with lightning that lights all of it. Refs #1836."""

import numpy as np

from bench import Look, around, bench_view

PACKS = ("map-tc_hydro",)

BANK = {"eye": [3834, 4042, 1500]}
VIEWS = {
    # The dish stands in the strip that shows right of the page's text.
    "page": {"eye": [2400, 3300, 1400], "yaw": 271, "pitch": -4, "fov": 75, "layers": ["land"]},
    "banner": {**BANK, "yaw": 233, "pitch": 3, "fov": 66, "layers": ["land"]},
    # Low, so the bolt has the sky over the dish.
    "phone": {**BANK, "yaw": 228, "pitch": -5, "fov": 26, "layers": ["land"]},
    "tile": {**BANK, "yaw": 230, "pitch": -3, "fov": 43, "layers": ["land"]},
    "frame": bench_view("frame", 0),
    "lamp": bench_view("lamp", 1, 96, 128),
}

# The rod over the dish that the lightning finds, and the way down it takes.
ROD = (1405, 1690, 1555)
STRIKE = (1405, 1690, 1830)
DOWN = (STRIKE, ROD, (1395, 1680, 1330), (1400, 1690, 1160), (1370, 1660, 1010))
# The work lamp on the end of the crane, blown to both sides.
HOOK = (1418, 1915, 1488)
LAMP = (1418, 1915, 1412)
SWING = 30

STEEL = Look("#5d6468", dark="#33393d", rough=0.45, metal=0.6, bump=0.3)
CONCRETE = Look("#7d8080", dark="#4a4f51", rough=0.5, bump=1.5, grain=12)
IRON = Look("#3b4145", dark="#23282b", rough=0.4, metal=0.7, bump=0.4)
BRASS = Look("#b98a3c", dark="#7a5520", rough=0.28, metal=0.95, bump=0.15)
BROWN = Look("#6d2f1c", dark="#4a1d10", rough=0.12)
RED = Look("#8b2f22", dark="#5e1f17", rough=0.35, metal=0.2, bump=0.3)

LOOK = {
    "night": ({"sky": ("#3a4d68", 0.45), "gap": ("#7f9cc4", 0.35), "lamp-a": ("#ff9a3c", 0.5), "lamp-b": ("#ff9a3c", 0.5), "flash": ("#dfe8ff", 0)}, [(0, "#05080e"), (1, "#26364a")]),
    "day": ({"sky": ("#9fb0a4", 0.8), "gap": ("#dfe6c0", 0.6), "lamp-a": ("#ffa94d", 0.2), "lamp-b": ("#ffa94d", 0.2), "flash": ("#eef2ff", 0)}, [(0, "#4b5753"), (1, "#a9b59d")]),
}


def build(stage):
    from mathutils import Vector

    from made import Bench
    from wet import wet

    world = stage.world("tc_hydro")
    # The lid over the near roof has no top in the map: it only shades.
    x, y = world.middle[:, 0], world.middle[:, 1]
    lid = (np.abs(world.place[..., 2] - 992).max(1) < 2) & (x > 2680) & (x < 3210) & (y > 1600) & (y < 3080)
    stage.add("land", world.pick(~(lid & (world.normal.mean(1)[:, 2] < -0.9))))
    for material in stage.shaders.made.values():
        wet(material)
    here = Bench(stage, "land")
    here.middle = Vector((0, 0, 0))

    def at(place):
        return (-place[1], place[2], -place[0])

    # The rod on its insulators, and the hook of the lamp.
    long = STRIKE[2] - ROD[2]
    here.rod(5, long, STEEL, at((ROD[0], ROD[1], ROD[2] + long / 2)), end=2)
    here.ball((13, 13, 13), BRASS, at(STRIKE))
    for up in (18, 34, 50):
        here.ball((34, 10, 34), BROWN, at((ROD[0], ROD[1], ROD[2] + up)))
    here.box((12, 14, 12), IRON, at((HOOK[0], HOOK[1], HOOK[2] + 5)))

    stage.sky()
    # A gap in the clouds far behind the dam: every wet edge shines.
    stage.sun("gap", yaw=62, pitch=19, soft=14, strength=3.0)
    stage.sun("flash", yaw=318, pitch=44, soft=1.0, strength=3.0)
    for side, group in ((-1, "lamp-a"), (1, "lamp-b")):
        stage.lamp(group, (LAMP[0] + side * SWING, LAMP[1] + side * SWING, LAMP[2] + 6), 900, 5)
    stage.map_lamps(around=(1500, 1700, 900), reach=4500)
    frame(Bench(stage, "frame", 0))
    lamp(Bench(stage, "lamp", 1))


def frame(bench):
    """Wet concrete with an iron band; a brass insulator at each upper corner."""
    bench.rough(bench.ring(111, 25, CONCRETE, flat=0.8), 2.2, 14, 3)
    bench.ring(99.5, 5, IRON, flat=1.6)
    bench.ring(123, 3.5, IRON, flat=1.4)
    for right, up, turn in around(12, 111, 15):
        if abs((turn + 180) % 360 - 180) not in (45,):
            bench.disc(4.6, 5, IRON, (right, up, 10))
            bench.disc(2.4, 7, STEEL, (right, up, 10), sides=6)
    for side in (-1, 1):
        turn = side * 36
        spin = np.radians(turn)

        def out(far, near=6):
            return (far * np.sin(spin), far * np.cos(spin), near)

        bench.box((46, 22, 24), CONCRETE, out(108, 3), turn, bevel=3)
        bench.rod(5, 26, IRON, out(116, 14), turn)
        for number, far in enumerate((103, 109.5, 116)):
            bench.ball((30 - number * 4, 8, 26 - number * 3), BROWN, out(far, 14), turn)
        bench.rod(6, 7, BRASS, out(121, 14), turn)
        bench.ball((13, 13, 13), BRASS, out(125.5, 14))
    arcs(bench)


def arcs(bench):
    """The spark between the insulators, twice, each another way."""
    ends = [(125 * np.sin(np.radians(t)), 125 * np.cos(np.radians(t))) for t in (-36, 36)]
    for number, group in enumerate(("arc-a", "arc-b")):
        random = np.random.default_rng(21 + number)
        places = []
        for step in np.linspace(0, 1, 17):
            right = ends[0][0] + (ends[1][0] - ends[0][0]) * step
            turn = np.arcsin(np.clip(right / 125, -1, 1))
            loose = 5.5 * np.sin(np.pi * step) ** 0.5
            places.append((right, 122 * np.cos(turn) + random.uniform(-1, 0.75) * loose, 22))
        bench.cord(places, 1.5, Look("#cfe2ff", glow=9, group=group))


def lamp(bench):
    """The lamp alone, hanging straight; it swings on the canvas. The hook is
    at the top edge in the middle."""
    bench.rod(1.6, 74, IRON, (0, 28, 0), bevel=0)
    bench.rod(9, 14, IRON, (0, -12, 0), end=6)
    bench.rod(31, 20, RED, (0, -27, 0), end=9)
    bench.ball((65, 6, 65), IRON, (0, -37))
    bench.ball((22, 26, 22), Look("#ffb45c", glow=5, group="bulb"), (0, -40, 4))
