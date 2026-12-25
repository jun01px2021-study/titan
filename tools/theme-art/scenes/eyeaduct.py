"""Monoculus over Eyeaduct: the crooked towers and the viaduct of
koth_viaduct_event, with the eye over the point. Refs #1836."""

import math

import packs
from bench import Look, bench_view

PACKS = ("map-koth_viaduct_event", "cast-eyeaduct")

HILL = {"eye": [300, -1500, 900]}
LAND = ["far", "town"]
ORDER = LAND
# The eye's sheet: how many across and down, and how wide one is in units.
ACROSS, DOWN, CELL = 6, 7, 128
LOOKS, FIRES, DOZES = 22, 8, 8
ROCKET = (150, 84)
VIEWS = {
    "page": {**HILL, "yaw": 153, "pitch": -2, "fov": 62, "layers": LAND},
    "banner": {"eye": [100, -1900, 1000], "yaw": 135, "pitch": -4, "fov": 76, "layers": LAND},
    "phone": {**HILL, "yaw": 134, "pitch": -1, "fov": 32, "layers": LAND},
    "tile": {**HILL, "yaw": 142, "pitch": -5, "fov": 42, "layers": LAND},
    "eye": bench_view("eye", 0, CELL * ACROSS, CELL * DOWN, sharp=2.9),
    "rocket": bench_view("rocket", 1, *ROCKET, sharp=2.5),
    "frame": bench_view("frame", 2),
}
# Where the eye hangs in each view, and how large: its own radius is 53.
HANGS = {
    "page": ((-853, 3, 1240), 3.9),
    "banner": ((-1020, -133, 1262), 4.5),
    "phone": ((-1020, -133, 1374), 5),
    "tile": ((-1200, -200, 1230), 5),
}
# Where its rocket bursts: over the hill with the towers. The cards of a page
# hide that hill, so there it hits the rocks under the eye.
BURST = (-2900, -880, 1380)
ROCKS = (-760, -150, 730)

SKIN = Look("#6b4a2c", dark="#2c1a10", rough=0.75, bump=1.6, grain=13)
LID = Look("#f0bd97", dark="#a85f45", rough=0.5, bump=0.7, grain=6)
FLESH = Look("#c2221a", dark="#5a0d0d", rough=0.35, bump=1.2, grain=7)
CLAW = Look("#f3e6cf", dark="#c23a28", rough=0.4, bump=0.4, grain=9)

LOOK = {
    "night": ({"sky": ("#5a4a8c", 0.7), "rim": ("#7fe0a0", 0.4), "lamps": ("#ffc080", 0.6), "glow": ("#ffffff", 0.4), "portal": ("#b070ff", 0.15), "burst": ("#a0ff90", 0.0), "front": ("#dcd0ff", 0.7), "back": ("#80ffa0", 0.6)}, [(0, "#120a26"), (0.6, "#2d1f52"), (1, "#3f7a5c")]),
    "day": ({"sky": ("#c3cfdb", 0.8), "sun": ("#ffeccb", 0.7), "front": ("#fff2dc", 0.6), "back": ("#dfe8ff", 0.3)}, [(0, "#8fa4b4"), (0.6, "#c0cbd0"), (1, "#e4e2da")]),
}


def build(stage):
    from made import Bench

    world = stage.world("koth_viaduct_event")
    shown = (world.middle[:, 2] > -3000) & ~world.made_of("tools/", "tree_lighting")
    far = world.middle[:, 0] < -3450
    # It stands right in front of the camera.
    tree = world.prop("tree_big", near=(6, -956, 394))
    stage.add("far", world.pick(shown & far))
    stage.add("town", world.pick(shown & ~far & ~tree))

    stage.sky()
    # The sky behind the eye shines too: green edges on what stands before it.
    stage.sun("rim", yaw=310, pitch=24, soft=8, strength=3.0)
    stage.sun("sun", yaw=205, pitch=24, soft=2, strength=3.0)
    stage.map_lamps(around=(-1500, 0, 300), reach=4200, strength=0.5)
    stage.lamp("portal", (-1000, -420, 1300), 1500000, 160)
    stage.lamp("burst", BURST, 1500000, 90)
    stage.lamp("rocks", ROCKS, 1000000, 70)
    # Only for what stands on the benches: from the viewer's left, and from
    # behind on the right.
    stage.sun("front", yaw=325, pitch=32, soft=8, strength=3.0)
    stage.sun("back", yaw=130, pitch=20, soft=10, strength=3.0)

    cast = packs.load("cast-eyeaduct")
    bench = Bench(stage, "eye", 0)
    names = [f"{kind}-{i:02d}" for kind, count in (("look", LOOKS), ("fire", FIRES), ("doze", DOZES)) for i in range(count)]
    for number, name in enumerate(names):
        column, row = number % ACROSS, number // ACROSS
        mesh = cast.mesh(name)
        # It bobs in its own poses: each stands in the middle of its cell.
        middle = (mesh.place[..., 2].min() + mesh.place[..., 2].max()) / 2
        at = ((column - (ACROSS - 1) / 2) * CELL, ((DOWN - 1) / 2 - row) * CELL - middle)
        # A little to the viewer's left, where the page is.
        bench.put(mesh, at, turn=(5, 170, 0))
    Bench(stage, "rocket", 1).put(cast.mesh("rocket"), (-6, 0), 3.6, turn=(0, 118, 0))
    frame(Bench(stage, "frame", 2))


def on_ring(turn, radius):
    spin = math.radians(turn)
    return radius * math.sin(spin), radius * math.cos(spin)


def frame(bench):
    """The lids of the eye around the avatar, with its red roots and claws."""
    bench.rough(bench.ring(112, 20, SKIN, flat=0.9), 2.0, 22, 4)
    bench.ring(102, 7, LID, (0, 0, 5), flat=0.9)
    # Torn flesh along the lower half, longest at the bottom, and the claws.
    bench.ring(117, 9, FLESH, (0, 0, -5), flat=0.8)
    for number in range(23):
        turn = 97 + number * 7.55
        long = 8 + 6 * (1 - abs(turn - 180) / 95) + (2 if number % 2 else 0)
        bench.rod(5, long, FLESH, (*on_ring(turn, 116 + long / 2), 1), turn=turn, end=0.5, bevel=0)
    for turn, long in ((128, 17), (154, 19), (180, 20), (206, 19), (232, 17)):
        bench.ball((15, 13, 13), FLESH, (*on_ring(turn, 112), 8), turn=turn)
        bench.rod(5.4, long, CLAW, (*on_ring(turn, 112 + long / 2), 11), turn=turn, end=0.5, bevel=0)
    # Veins that climb up both sides.
    for side in (-1, 1):
        for start, end, seed in ((100, 40, 0), (82, 14, 2.1), (112, 62, 4.2)):
            steps = range(13)
            line = []
            for step in steps:
                turn = start + (end - start) * step / 12
                wave = 112 + 5 * math.sin(step * 1.3 + seed)
                line.append((*on_ring(turn * side, wave), 10.5 - abs(wave - 112) * 0.28))
            bench.cord(line, 2.1, FLESH)
