"""Deep Sea Lab: the glass domes of pl_aquarius, RED's on the left and BLU's
on the right, seen from outside on a sea floor of its own. Coral reefs round
them, seaweed in front, and behind them the open water in which the megalodon
of the same map swims. Refs #1836."""

import math

import numpy as np

import packs
from bench import Look, bench_view
from tf_places import angles

PACKS = ("map-pl_aquarius", "cast-deep-sea-lab")

MIDDLE = -560  # the lab's own middle, along the picture
FLOOR = -470  # the sand at the lab
RISE = -205  # the sand under RED's dome
SEA = 5200  # how far the sand goes on behind the lab


def place(right, near, up=0.0):
    """Right of the lab's middle, towards the camera, height."""
    return MIDDLE + right, -near, up


STANDS = ["hill", "near"]
ORDER = (*STANDS, "giant", "life", "sub", "grass", "kelp", "frame", "rider")
GIANT = (1060, 480)  # the megalodon on its sheet
CELL = (176, 110)  # a small animal on the sheet of life
ACROSS = 6
LIFE = (
    *(f"fish-{number}" for number in range(4)),
    *(f"ray-{number}" for number in range(2)),
    *(f"dolphin-{number}" for number in range(6)),
)
SUB = (720, 330)
GRASS = (460, 300)  # two clumps beside each other
KELP = (170, 460)  # three plants beside each other
VIEWS = {
    "page": {"eye": place(60, 6100, 230), "yaw": 90, "pitch": -4.2, "fov": 60, "layers": STANDS},
    "banner": {"eye": place(-260, 6100, 420), "yaw": 90, "pitch": -2.6, "fov": 77, "layers": STANDS},
    "phone": {"eye": place(160, 6100, 260), "yaw": 90, "pitch": -5, "fov": 37, "layers": STANDS},
    "tile": {"eye": place(40, 6100, 300), "yaw": 90, "pitch": -3, "fov": 47, "layers": STANDS},
    "giant": bench_view("giant", 1, *GIANT, sharp=1.5),
    "life": bench_view("life", 2, CELL[0] * ACROSS, CELL[1] * len(LIFE) // ACROSS, sharp=1.5),
    "sub": bench_view("sub", 3, *SUB, sharp=1),
    "grass": bench_view("grass", 4, GRASS[0] * 2, GRASS[1], sharp=1),
    "kelp": bench_view("kelp", 6, KELP[0] * 3, KELP[1], sharp=1),
    "frame": bench_view("frame", 0),
    "rider": bench_view("rider", 5),
}

# The reefs: layer, right, near, up, turn, size. A reef is a rock and what
# grows on it.
REEFS = (
    ("hill", -2150, 2700, -210, 25, 0.8),
    ("hill", -1150, 3000, -400, 200, 0.7),
    ("hill", -3250, 1500, -110, 75, 1.35),
    ("hill", -4150, 700, -60, 160, 1.7),
    ("hill", -40, 2200, -330, 340, 0.62),
    ("hill", 1150, 2100, -400, 190, 0.6),
    ("hill", 3250, 900, -170, 10, 1.45),
    ("hill", 4350, 300, -20, 120, 1.9),
    ("hill", 2850, 2200, -400, 250, 0.75),
    ("near", 1370, 4350, -150, 40, 0.95),
    ("near", -1300, 4350, -130, 210, 0.95),
    ("near", 2700, 3900, 160, 70, 1.3),
    ("near", -2700, 3900, 140, 250, 1.3),
)
# Single corals on the sand: model, right, near, turn, size.
CORALS = (
    ("brain-2", -620, 3300, 20, 1.6),
    ("pink-2", -480, 3420, 70, 2.0),
    ("tube", -760, 3380, 0, 2.0),
    ("brain-1", 330, 3550, 130, 1.5),
    ("tube", 440, 3480, 60, 2.2),
    ("pink-1", 240, 3640, 10, 2.4),
    ("orange", 1180, 3080, 90, 2.4),
    ("flat", 1300, 3180, 200, 2.6),
    ("pink-2", 1420, 3080, 300, 2.2),
    ("red", -1500, 3700, 80, 2.2),
    ("brain-2", -1380, 3820, 200, 1.4),
    ("red", 1900, 3500, 95, 2.0),
    ("pink-2", -2300, 3500, 120, 2.2),
    ("tube", 2250, 3300, 20, 2.4),
)
# Plants that sway, drawn on the site: sheet, number, how many are on it,
# right, near, width.
PLANTS = (
    ("kelp", 0, 3, -3350, 1700, 420),
    ("kelp", 1, 3, -2900, 2300, 330),
    ("kelp", 2, 3, 3050, 1500, 440),
    ("kelp", 0, 3, 2700, 2300, 340),
    ("kelp", 1, 3, 1650, 2500, 260),
    ("grass", 0, 2, -1750, 3150, 620),
    ("grass", 1, 2, 760, 2900, 560),
    ("grass", 0, 2, 2050, 3000, 640),
    ("grass", 1, 2, -640, 2700, 460),
)
# Lamps on the lab that shine out over the sand: group, right, near, up.
OUTSIDE = (
    ("red", -2060, 2060, 0),
    ("red", -1000, 2060, 0),
    ("blu", 560, 1150, -40),
    ("blu", 1500, 1000, -40),
)
ALARMS = ((-1780, 2750, 330), (-2900, 1100, 330), (-250, 1300, 380), (900, 620, 380), (2300, 500, 380))
SPLIT = -650  # right of here a lamp of the map is BLU's
WIDE = 1e6  # a ball this wide is half of the map

LOOK = {
    "night": (
        {
            "moon": ("#7fc4e4", 0.4),
            "sky": ("#2f6f94", 0.3),
            "red": ("#ffc890", 1.0),
            "blu": ("#b4e4ff", 1.0),
            "glow": ("#ffffff", 1.0),
        },
        [(0, "#0b3a55"), (1, "#04141f")],
    ),
    "day": (
        {"sun": ("#fff2cc", 1.0), "sky": ("#8fdce0", 0.8), "red": ("#ffc890", 0.3), "blu": ("#b4e4ff", 0.3)},
        [(0, "#c8f6ee"), (1, "#4fb9c6")],
    ),
}

BRASS = Look("#c99a52", dark="#9a6c34", rough=0.32, metal=0.9, bump=0.12, grain=5)
STEEL = Look("#6f8790", dark="#26343a", rough=0.4, metal=0.8, bump=0.4, grain=8)
RUBBER = Look("#22343c", dark="#101a1e", rough=0.7, bump=0.3, grain=6)
LIGHT = Look("#8ff0ff", glow=4.5, group="seal")


def height(right, near):
    """The sand: soft dunes, and a rise on which RED's dome stands."""
    wave = 46 * np.sin(right / 610 + near / 1300) + 30 * np.sin(near / 420 - right / 900) + 12 * np.sin(right / 170 + near / 210)
    out = np.clip((near - 2700) / 2200, 0, 1) * 60 + np.clip((np.abs(right) - 2300) / 2600, 0, 1) * 190
    rise = np.clip(1.75 - np.hypot((right + 1500) / 1250, (near - 1000) / 1150), 0, 0.75) / 0.75
    rise = rise * rise * (3 - 2 * rise)
    return (FLOOR + wave + out) * (1 - rise) + (RISE + wave * 0.3) * rise


def sand(world):
    """The map's sand on a wide floor of dunes, rippled in some places."""
    one = world.pick(world.made_of("blendseafloor") & ~world.made_of("cliff")).pick([0])
    across, along = np.linspace(-9500, 9500, 191), np.linspace(-SEA, 5900, 112)
    right, near = np.meshgrid(across, along, indexing="ij")
    points = np.stack([MIDDLE + right, -near, height(right, near)], -1)
    slope = np.stack(np.gradient(points[..., 2], across, -along), -1)
    normal = np.concatenate([-slope, np.ones((*slope.shape[:2], 1))], -1)
    uv = np.stack([points[..., 1] + points[..., 0] * 0.3, points[..., 0]], -1) / 760
    smooth = 0.5 + 0.5 * np.sin(right / 730 + 1.3 * np.sin(near / 540)) * np.sin(near / 610 + 0.8)
    out = one.pick(np.zeros(2 * 190 * 111, int))
    for key, grid in (("place", points), ("normal", normal), ("uv", uv), ("blend", smooth[..., None])):
        a, b, c, d = grid[:-1, :-1], grid[1:, :-1], grid[1:, 1:], grid[:-1, 1:]
        both = np.concatenate([np.stack([a, b, c], 2), np.stack([a, c, d], 2)])
        both = both.reshape(-1, 3, grid.shape[-1]).astype(np.float32)
        setattr(out, key, both[..., 0] if key == "blend" else both)
    return out


def lab(world):
    """The lab without its water, its terrain and the rocks round it. What
    hangs under it and what lies in its deepest hall stays out too."""
    middle = world.middle
    keep = ~world.made_of("tools/", "sky", "water/", "blendrockgroundwallisland", "karst_rock", "coral_asset", "blade/", "cobweb")
    keep &= ~world.prop("coral", "kelp", "sea_life", "megalodon", "gurney", "bonesaw", "anatomy", "rock", "cliff")
    # Its own sea floor, and the lids of the halls under it.
    keep &= ~world.made_of("blendseafloor") & ~(world.made_of("moonly/metal007c") & (middle[:, 2] < -140))
    keep &= middle[:, 2] > -420
    return world.pick(keep)


def props():
    """What stands on the sand: layer, model, place, angles, size."""
    out = []
    for layer, right, near, up, turn, size in REEFS:
        at = place(right, near, up)
        out.append((layer, "rock", at, (0, turn, 0), size))
        out.append((layer, "reef", at, (0, turn, 0), size))
    for name, right, near, turn, size in CORALS:
        out.append(("hill", f"coral-{name}", place(right, near, height(right, near) + 4), (0, turn, 0), size))
    return out


def lamps(stage):
    """The map's own lamps, RED's and BLU's apart, as they are dimmed one
    after the other."""
    for side, away in (("red", -WIDE), ("blu", WIDE)):
        stage.map_lamps((MIDDLE + SPLIT + away, 0, 0), WIDE, 0.5, side)
    for group, right, near, up in OUTSIDE:
        stage.spot(group, place(right, near, up), -90, 38, 120, 2600, 20, 0.8)
    for at in ALARMS:
        stage.lamp("alarm", place(*at), 1500, 14)
        stage.lamp("alarm", place(at[0], at[1] - 700, at[2]), 1100, 14)


def build(stage):
    from made import Bench

    whole = stage.world("pl_aquarius")
    world = whole.pick(~whole.far)
    stage.add("hill", lab(world))
    stage.add("hill", sand(world))
    cast = packs.load("cast-deep-sea-lab")
    made = {}
    for layer, name, at, turn, size in props():
        if name not in made:
            made[name] = cast.mesh(name)
        stage.add(layer, made[name], at=at, turn=turn, scale=size)

    stage.sky(below=0.3)
    stage.sun("sun", yaw=60, pitch=62, soft=6, strength=3.0)
    # From behind, so everything has a bright edge by night.
    stage.sun("moon", yaw=235, pitch=55, soft=12, strength=3.0)
    lamps(stage)
    animals(stage, Bench, cast)
    frame(Bench(stage, "frame", 0), cast)


def middled(bench, mesh, at, scale, turn):
    """A model with the middle of its picture at a place of the bench."""
    seen = mesh.place.reshape(-1, 3) @ angles(turn).T * scale
    low, high = seen.min(0), seen.max(0)
    _, side, up = (low + high) / 2
    bench.put(mesh, (at[0] + side, at[1] - up), scale, turn)


# How each animal is turned to the viewer, and its size on the sheet. All of
# them swim to the right.
SIDE = (0, -90, 0)
SHOWN = {
    "giant": (1.0, (0, -112, 0)),
    "fish": (2.35, (0, 180, 0)),
    "ray": (1.0, (-10, -100, -48)),
    "dolphin": (1.0, SIDE),
    "submarine": (1.0, (0, 74, 0)),
}
# The strands of the three kelp plants: right on the sheet, size, turn. Kelp
# has a face on one side only, so it looks at the viewer.
STRANDS = (
    (-190, 4.6, 260),
    (-160, 3.5, 290),
    (-138, 2.6, 240),
    (-20, 4.2, 280),
    (12, 4.7, 250),
    (34, 3.1, 295),
    (140, 3.8, 275),
    (172, 4.6, 255),
    (200, 2.9, 290),
)


def animals(stage, bench, cast):
    """The sheets of what moves."""
    shelf = bench(stage, "giant", 1)
    middled(shelf, cast.mesh("giant"), (0, 0), *SHOWN["giant"])
    shelf, rows = bench(stage, "life", 2), len(LIFE) // ACROSS
    for number, name in enumerate(LIFE):
        at = ((number % ACROSS - (ACROSS - 1) / 2) * CELL[0], ((rows - 1) / 2 - number // ACROSS) * CELL[1])
        middled(shelf, cast.mesh(name), at, *SHOWN[name.split("-")[0]])
    middled(bench(stage, "sub", 3), cast.mesh("submarine"), (0, 0), *SHOWN["submarine"])
    shelf = bench(stage, "grass", 4)
    for number, turn in enumerate((0, 90)):
        middled(shelf, cast.mesh("grass"), ((number - 0.5) * GRASS[0], 0), 1.0, (0, turn, 0))
    shelf = bench(stage, "kelp", 6)
    for right, tall, turn in STRANDS:
        middled(shelf, cast.mesh("kelp"), (right, (96 * tall - KELP[1]) / 2 + 4), tall, (0, turn, 0))
    middled(bench(stage, "rider", 5), cast.mesh("giant"), (4, 92), 0.17, SHOWN["giant"][1])


def frame(bench, cast):
    """A porthole: a brass ring with bolts, a lit seal, and coral that grows
    on its lower edge."""
    bench.ring(108, 13, BRASS, flat=0.8)
    bench.ring(97, 3.4, STEEL, (0, 0, 6), flat=0.9)
    bench.ring(116.5, 3.8, STEEL, (0, 0, 2), flat=1.0)
    bench.ring(101.5, 1.9, LIGHT, (0, 0, 8), flat=0.7)
    for number in range(12):
        spin = math.radians(number * 30 + 15)
        bench.ball((5.2, 5.2, 4.5), STEEL, (110 * math.sin(spin), 110 * math.cos(spin), 10))
    for name, right, up, size, turn in (
        ("coral-pink-2", 98, -98, 0.62, 20),
        ("coral-brain-1", 42, -118, 0.4, 0),
        ("coral-pink-1", -86, -96, 0.85, 200),
        ("coral-brain-2", -62, -110, 0.34, 40),
    ):
        bench.put(cast.mesh(name), (right, up, 16), size, (0, turn, 0))
    bench.put(cast.mesh("helmet"), (72, -126, 22), 1.9, (0, 200, 0))
