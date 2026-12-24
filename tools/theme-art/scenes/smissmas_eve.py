"""Smissmas Eve: the present train on the high trestle through tower 12, in the
snow (pl_barnblitz). Refs #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-pl_barnblitz", "cast-smissmas-eve")
# The cars parked on the trestle, engine first: they move on the canvas.
TRAIN = (1174, 1175, 1150, 1137, 1135, 1136)
MIDDLE = (3630, -681.5, 440)  # of the whole train
CARS = {"ore": (-332, -918), "flat": (256, -1503)}

VALLEY = {"eye": [1762, -3538, 800]}
VIEWS = {
    "page": {"eye": [6200, -1700, 1000], "yaw": 180, "pitch": 19, "fov": 65, "layers": ["land", "west", "east"]},
    "banner": {**VALLEY, "yaw": 45, "pitch": 3, "fov": 70, "layers": ["land", "west", "east"]},
    "phone": {**VALLEY, "yaw": 48, "pitch": 2, "fov": 28, "layers": ["land", "west", "east", "parked"]},
    "tile": {**VALLEY, "yaw": 46, "pitch": 3, "fov": 44, "layers": ["land", "west", "east", "parked"]},
    "frame": bench_view("frame", 0),
    # The train from both sides, seen a little from above.
    "train-west": bench_view("train-west", 1, 1000, 100),
    "train-east": bench_view("train-east", 2, 1000, 100),
    "gift": bench_view("gift", 3),
    "present": bench_view("present", 4),
}
TRAIN_SCALE = 0.3

WOOD = Look("#8f2a1f", dark="#5a1712", rough=0.75, bump=0.7, grain=7)
SNOW = Look("#eef4ff", dark="#cfdcf2", rough=0.6, bump=0.6, grain=5)
RIBBON = Look("#d8a531", dark="#a87616", rough=0.3, metal=0.5)
SATIN = Look("#c81f27", dark="#94141c", rough=0.35, bump=0.2)
BULBS = ("#ff3b2f", "#ffc13d", "#3dff6e", "#ffc13d")

WARM = "#ffb861"
NIGHT = {"moon": ("#8fb2f0", 0.7), "sky": ("#5a78b8", 0.65)}
DAY = {"sun": ("#ffbf94", 1.0), "sky": ("#b3b4e6", 0.8)}
# The page looks another way than the views of the valley: a sun of its own.
TOWN = {
    "night": {"moon-town": NIGHT["moon"], "sky": NIGHT["sky"]},
    "day": {"sun-town": DAY["sun"], "sky": DAY["sky"]},
}
LIGHTS = {"lamps": ("#ffc27a", 1.0), "glow": (WARM, 1.6), "star": ("#ffffff", 1), "bulbs-a": ("#ffffff", 1), "bulbs-b": ("#ffffff", 1)}
SKIES = {
    "night": [(0, "#060b1c"), (0.6, "#13244a"), (1, "#3a5486")],
    "day": [(0, "#7f95cc"), (0.6, "#d9b3bd"), (1, "#ffd9a6")],
}
ORDER = ("land", "west", "east", "parked")
LOOK = {"night": (NIGHT | LIGHTS, SKIES["night"]), "day": (DAY | LIGHTS, SKIES["day"])}

# Where the strings of lights hang: (layer, from, to).
STRINGS = (
    ("west", (3365, -1500, 586), (3829, -1500, 581)),
    ("west", (3365, -1500, 586), (3365, -1283, 588)),
    ("east", (3837, -1489, 585), (3837, -1285, 587)),
    ("west", (3368, -1420, 860), (3600, -1420, 860)),
    ("east", (3600, -1420, 860), (3836, -1420, 860)),
    ("east", (3839, -1417, 853), (3839, -1330, 930)),
    ("east", (3839, -1330, 930), (3839, -1243, 853)),
    ("east", (3814, -1950, 670), (3814, -2400, 670)),
    ("east", (4380, -2400, 668), (4380, -1960, 668)),
    ("east", (4008, -1960, 974), (4008, -2540, 974)),
    ("east", (4196, -2562, 966), (4196, -1953, 966)),
    ("east", (3797, -1135, 224), (3797, -631, 224)),
    ("east", (4260, -2880, 420), (4160, -2592, 382)),
    ("east", (4610, -628, 128), (4722, -755, 90)),
    # Across the yard, from the tower to the mill.
    ("east", (3839, -1489, 583), (4168, -1970, 636)),
    ("east", (3829, -1500, 581), (3816, -1950, 672)),
)


def build(stage):
    from made import Bench
    from trims import Trims

    world = stage.world("pl_barnblitz")
    for material in world.pack.materials:
        if "window" in material["path"]:
            # Somebody is home in every house.
            material.update(glow=True, shader="unlitgeneric")
        if "snowpine" in material["path"]:
            # Painted lit in the game: here they stand in the moonlight.
            material["glow"] = False
    train = np.isin(world.part, TRAIN) & ~world.far
    middle = world.middle
    west = ~world.far & ~train & (middle[:, 0] < 3560) & (middle[:, 1] < 1000)
    east = ~world.far & ~train & (middle[:, 0] > 3720)
    stage.add("land", world.pick(~train & ~west & ~east))
    stage.add("west", world.pick(west))
    stage.add("east", world.pick(east))
    cars = world.pick(train)
    stage.add("parked", cars)
    trims = Trims(stage)
    for layer, start, end in STRINGS:
        long = np.linalg.norm(np.subtract(end, start))
        trims.string(layer, start, end, sag=min(long * 0.05, 40) if start[2] != end[2] else 6)
    for start in range(-2900, -1500, 200):
        for layer, side in (("west", 3548), ("east", 3712)):
            trims.string(layer, (side, start, 322), (side, start + 200, 322), sag=16)
    trims.star("west", (3601, -1331, 992), 96)
    trims.wreath("west", (3364, -1390, 690), 90, 180)
    trims.wreath("east", (3842, -1330, 700), 90, 0)
    trims.wreath("east", (3808, -2180, 560), 80, 180)
    stage.sky()
    stage.sun("moon", yaw=75, pitch=38)
    stage.sun("sun", yaw=95, pitch=16, soft=1.5)
    stage.sun("moon-town", yaw=150, pitch=42)
    stage.sun("sun-town", yaw=160, pitch=14, soft=1.5)
    stage.map_lamps(around=(3400, -1800, 200), reach=4500)
    cast = packs.load("cast-smissmas-eve")
    gifts = [centred(cast.mesh(name)) for name in ("gift", "present")]
    frame(Bench(stage, "frame", 0))
    for spot, (layer, tip, yaw) in enumerate((("train-west", -12, 0), ("train-east", 12, 180)), 1):
        side_view(Bench(stage, layer, spot), cars, gifts, tip, yaw)
    for spot, (layer, mesh) in enumerate(zip(("gift", "present"), gifts), 3):
        Bench(stage, layer, spot).put(mesh, scale=170 / size_of(mesh), turn=(-14, 200, 0))


def size_of(mesh):
    return float(np.ptp(mesh.place.reshape(-1, 3), axis=0).max())


def centred(mesh):
    corners = mesh.place.reshape(-1, 3)
    mesh.place = mesh.place - ((corners.min(0) + corners.max(0)) / 2).astype(np.float32)
    return mesh


def side_view(bench, cars, gifts, tip, yaw):
    """The whole train as one long picture, presents heaped in its cars."""
    away = packs.Mesh(cars.pack, {key: getattr(cars, key) for key in packs.KEYS})
    away.place = cars.place - np.array(MIDDLE, np.float32)
    bench.put(away, scale=TRAIN_SCALE, turn=(tip, yaw, 0))
    random = np.random.default_rng(12)
    ahead = -1 if yaw == 0 else 1  # which way the engine points
    for kind, floor, wide in (("ore", 455, 190), ("flat", 372, 230)):
        for car in CARS[kind]:
            for _ in range(15 if kind == "ore" else 11):
                gift = gifts[int(random.integers(2))]
                big = random.uniform(55, 95)
                along, lift = random.uniform(-wide, wide), random.uniform(0, 26 if kind == "ore" else 10)
                right = ahead * (car + along - MIDDLE[1]) * TRAIN_SCALE
                up = (floor + big / 2 + lift - MIDDLE[2]) * TRAIN_SCALE
                turn = (random.uniform(-14, 14), random.uniform(0, 360), random.uniform(-14, 14))
                bench.put(gift, (right, up, random.uniform(-9, 9)), big / size_of(gift) * TRAIN_SCALE, turn)


def frame(bench):
    """Red timber with snow on it, lights along the top, a bow at the lower right."""
    for number, (right, up, turn) in enumerate(around(12, 113, 15)):
        plank = bench.box((63, 21, 15), WOOD, (right, up, number % 2 * 3), turn, bevel=2.5)
        bench.rough(plank, 0.8, 16, number)
        spin = np.radians(turn + 15)
        bench.ball((6, 6, 4), Look("#8a8f96", metal=0.8, rough=0.4), (113 * np.sin(spin), 113 * np.cos(spin), 11))
    random = np.random.default_rng(8)
    for turn in np.arange(-78, 79, 9):
        spin, lean = np.radians(turn), np.cos(np.radians(turn))
        out = 122 + random.uniform(-1, 2)
        size = (27, (9 + 9 * lean) * random.uniform(0.85, 1.15), 25)
        bench.rough(bench.ball(size, SNOW, (out * np.sin(spin), out * np.cos(spin), 2), turn), 3, 12, int(turn) + 90)
    for number, turn in enumerate(np.linspace(-66, 66, 13)):
        spin = np.radians(turn)
        low = 103 + 3 * (number % 2)
        at = (low * np.sin(spin), low * np.cos(spin), 15)
        bench.rod(2.4, 5, Look("#2a2f2a", rough=0.6), (at[0] * 1.04, at[1] * 1.04, 15), turn, bevel=0)
        glow = Look(BULBS[number % 4], glow=7, group="bulbs-a" if number % 2 else "bulbs-b")
        bench.ball((7.5, 11, 7.5), glow, at, turn)
    right, up = 113 * np.sin(np.radians(138)), 113 * np.cos(np.radians(138))
    for side in (-1, 1):
        bench.rod(5, 30, SATIN, (right + side * 9, up - 17, 15), side * -24, end=8, bevel=0)
        bench.ball((31, 20, 13), SATIN, (right + side * 17, up + 5, 18), side * -22)
        bench.ball((15, 8, 9), Look("#7c1016", rough=0.6), (right + side * 20, up + 5, 22), side * -22)
    bench.ball((12, 13, 13), RIBBON, (right, up + 2, 24))
