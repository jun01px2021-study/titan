"""Helltower at Midnight: the clock tower of plr_hightower_event on its rock,
the RED and the BLU cart on a track at each side, and the yard the skeletons
climb out of. The map's own parts, moved closer together so a wide strip shows
them all. Refs #1836."""

import math

import numpy as np

import packs
from bench import Look, bench_view
from tf_places import angles

PACKS = ("map-plr_hightower_event", "cast-helltower")

MIDDLE = 7592  # the tower's own line through the yard
GROUND = -252
SUNK = 420  # how much lower the tower and the rocks behind it stand
DEPTH = 8110  # how far away both tracks are
SMALL = 0.62  # the station, against the one on the map
# The rails from the station outwards: how far from its middle, how high.
TRACK = ((0, -236), (470, -236), (1560, 176), (3000, 176))
SLOPE = math.degrees(math.atan2(TRACK[2][1] - TRACK[1][1], TRACK[2][0] - TRACK[1][0]))
CLOCK = (9964, 7582, 1124 - SUNK)
FACE = 130
BELL = (9964, 7204, 1052 - SUNK)  # where it hangs, on the arm of the tower
MOON = (9900, MIDDLE + 640, 640)
# The gallows ropes of the tower stay out: a box round each, from noose to beam.
ROPES = (
    ((9839, 7186, 863), (9869, 7230, 1050)),
    ((9946, 7980, 639), (9986, 8009, 942)),
)
# Where the skeletons come out: right of the tower, before the tracks.
HOLES = ((-1130, 330), (-900, 480), (-610, 390), (-420, 560), (-110, 420), (150, 540), (400, 380), (640, 500), (930, 400))


def place(right, near, up=GROUND):
    """A place in the yard: right of the tower, before the tracks, height."""
    return DEPTH - near, MIDDLE - right, up


def rail(right):
    """How high the rails are there."""
    return float(np.interp(abs(right), *zip(*TRACK)))


def on_track(right, up=0.0):
    return place(right, 0, rail(right) + up)


STANDS = ["far", "hill", "near"]
ORDER = (*STANDS, "parts", "bones", "frame", "rider")
CELL = 150  # a thing on the sheet of parts
PARTS = ("bell", "hand", "pendulum", "cart-red", "cart-blu")
BONE = (88, 84)  # a skeleton on its sheet
FOOT = 3  # the ground in its cell
ACROSS, POSES = 6, 12
VIEWS = {
    "page": {"eye": [6350, MIDDLE + 720, -30], "yaw": 16.5, "pitch": -8, "fov": 68, "layers": STANDS},
    "banner": {"eye": [6350, MIDDLE, -60], "yaw": 0, "pitch": -3.5, "fov": 84, "layers": STANDS},
    "phone": {"eye": [6350, MIDDLE, 40], "yaw": 0, "pitch": -1.5, "fov": 36, "layers": STANDS},
    "tile": {"eye": [6350, MIDDLE, -20], "yaw": 0, "pitch": -5, "fov": 54, "layers": STANDS},
    "parts": bench_view("parts", 1, CELL * len(PARTS), CELL, sharp=1.5),
    "bones": bench_view("bones", 2, BONE[0] * ACROSS, BONE[1] * POSES * 2 // ACROSS, sharp=2.25),
    "frame": bench_view("frame", 0),
    "rider": bench_view("rider", 3),
}


def props():
    """What stands in the yard besides the map's own: layer, model, place,
    angles, size."""
    out = []
    for side in (-1, 1):
        flat = [(342, 0)]
        run = math.hypot(TRACK[2][0] - TRACK[1][0], TRACK[2][1] - TRACK[1][1])
        steps = math.ceil(run / 240)
        climb = [(TRACK[1][0] + (n + 0.5) / steps * (TRACK[2][0] - TRACK[1][0]), SLOPE) for n in range(steps)]
        top = [(right, 0) for right in range(1680, 3000, 250)]
        for right, lean in flat + climb + top:
            turn = (0, 0, -side * lean)
            out.append(("hill", "track", on_track(side * right), turn, 1.0))
            if right > 470:
                out.append(("hill", "deck", _behind(side * right, -9, turn), turn, 0.53))
        for right in range(640, 2900, 190):
            high = rail(right) - 14 - GROUND
            layers = max(1, round(high / 128))
            for level in range(layers):
                up = GROUND + (level + 0.52) * high / layers
                out.append(("hill", "legs", place(side * right, 0, up), (0, 90 * (level % 2), 0), high / layers / 128))
        for right, near, name, turn, size in ROCKS:
            out.append(("hill", name, place(side * right, near, GROUND - 40), (0, turn * side, 0), size))
    for right, near in TORCHES:
        out.append(("hill", "torch", place(right, near), (0, 90, 0), 1.0))
    for name, right, near, up, turn, size in YARD:
        out.append(("hill", name, place(right, near, GROUND + up), turn, size))
    for name, right, near, up, turn, size in FRONT:
        out.append(("near", name, place(right, near, GROUND + up), turn, size))
    return out


def _behind(right, up, turn):
    """The deck's model starts at one end: its middle goes under the rails."""
    middle = angles(turn) @ np.array([0, 235, 0]) * 0.53
    return tuple(np.subtract(on_track(right, up), middle))


ROCKS = (
    (820, -520, "peak-a", 40, 0.62),
    (1210, -430, "peak-b", 160, 0.85),
    (1620, -560, "peak-c", 75, 0.95),
    (2150, -420, "peak-a", 200, 0.9),
    (2700, -600, "peak-c", 20, 1.0),
    (1080, -150, "cliff-a", 30, 1.3),
    (1420, -170, "cliff-b", 200, 1.7),
    (1850, -160, "cliff-a", 120, 1.9),
)
TORCHES = ((-285, 190), (285, 190), (-690, 260), (690, 260), (-1180, 300), (1180, 300), (-1800, 300))
YARD = (
    ("pumpkin-lit", -215, 230, 0, (0, 200, 0), 1.0),
    ("pumpkin", -262, 260, 0, (0, 30, 0), 0.9),
    ("pumpkin-lit", 225, 235, 0, (0, 160, 0), 1.0),
    ("candles", 268, 262, 0, (0, 180, 0), 1.0),
    ("coffin", 470, 205, 0, (-12, 0, 0), 1.0),
    ("coffin", -520, 205, 0, (-9, 20, 0), 1.0),
    ("plant", 880, 230, 0, (0, 0, 0), 1.0),
)
FRONT = (
    ("pumpkin-lit", -545, 700, 0, (0, 170, 0), 1.0),
    ("pumpkin", -600, 690, 0, (0, 30, 0), 1.1),
    ("pumpkin-lit", 520, 690, 0, (0, 195, 0), 1.1),
    ("candles", 470, 700, 0, (0, 180, 0), 1.2),
    *(("fence", side * right, 770 + right % 7, -12, (0, 4 * side, right % 5 - 2), 0.55) for side, end in ((-1, 2700), (1, 2000)) for right in range(1250, end, 56)),
)

MOONLIGHT = {"moon": ("#a9c4e6", 0.7), "sky": ("#4d7484", 0.3), "sun": ("#7fa0c0", 0.12)}
DAYLIGHT = {"sun": ("#ffd9a8", 1.0), "sky": ("#e9d0b8", 0.65)}
LAMPS = {"torch": ("#ff9a48", 1.0), "deep": ("#6dff6a", 1.0), "glow": ("#ffd9a0", 1.0)}
SKIES = {"night": [(0, "#0a1420"), (1, "#2c5a50")], "day": [(0, "#c9a07c"), (1, "#f3cf9a")]}
LOOK = {"night": (MOONLIGHT | LAMPS, SKIES["night"]), "day": (DAYLIGHT | {"torch": ("#ffb469", 0.3)}, SKIES["day"])}

WOOD = Look("#6a4a30", dark="#2a1a10", rough=0.8, bump=1.2, grain=9)
PLANK = Look("#96683c", dark="#4a2e18", rough=0.8, bump=1.0, grain=9)
IRON = Look("#4a4a50", dark="#1b1a1e", rough=0.45, metal=0.8, bump=0.5, grain=7)
GOLD = Look("#e0a93c", dark="#7c4a12", rough=0.3, metal=0.9, bump=0.2, grain=6)
STEEL = Look("#a7a29a", dark="#5a4a3e", rough=0.35, metal=0.9)
GREEN = Look("#7dff6a", glow=5.0, group="deep")


def ground(world):
    """The yard's gravel as one large square."""
    mask = world.made_of("blendgroundtogravel004") & world.box((6900, 7000, -262), (7300, 7500, -240))
    flat = world.pick(mask)
    level = flat.pick(np.argsort(-np.abs(np.cross(flat.place[:, 1] - flat.place[:, 0], flat.place[:, 2] - flat.place[:, 0])[:, 2]))[:1])
    out = level.wider(5200, 0)
    out.place[..., 2] = GROUND
    return out


def ropes(world):
    """True for the triangles that lie in a box of ROPES with all corners."""
    corners = world.place
    return np.any([np.all((corners >= low) & (corners <= high), (1, 2)) for low, high in ROPES], 0)


def parts(world):
    """The tower with the rocks behind it, and the station."""
    middle = world.middle
    solid = ~world.made_of("tools/", "sky") & (middle[:, 2] > -1300)
    moves = world.prop("clock_hand", "clock_pendulum") | (world.prop("halloween_clock_tower") & ropes(world))
    back = solid & (middle[:, 0] > 9300) & ~moves
    station = solid & world.box((8090, MIDDLE - 420, GROUND - 4), (8760, MIDDLE + 420, 300))
    return world.pick(back), world.pick(station)


def station_at():
    x, y, z = place(0, 200)
    return x - 8096 * SMALL, y - MIDDLE * SMALL, z - GROUND * SMALL


def build(stage):
    from made import Bench

    whole = stage.world("plr_hightower_event")
    world = whole.pick(~whole.far)
    back, station = parts(world)
    stage.add("far", back, at=(0, 0, -SUNK))
    stage.add("hill", ground(world))
    stage.add("hill", station, at=station_at(), scale=SMALL)
    cast = packs.load("cast-helltower")
    made = {}
    for layer, name, at, turn, size in props():
        if name not in made:
            made[name] = cast.mesh(name)
        stage.add(layer, made[name], at=at, turn=turn, scale=size)

    stage.sky()
    # The moon stands behind the tower: bright edges towards the viewer.
    stage.sun("moon", yaw=205, pitch=33, soft=3, strength=3.0)
    stage.sun("sun", yaw=322, pitch=24, soft=2, strength=3.0)
    for right, near in TORCHES:
        stage.lamp("torch", place(right, near + 14, GROUND + 182), 420, 9)
    stage.lamp("torch", place(0, 330, GROUND + 80), 160, 14)
    for name, right, near, *_ in (*YARD, *FRONT):
        if name == "pumpkin-lit":
            stage.lamp("torch", place(right, near + 34, GROUND + 26), 40, 8)
    for right, near in HOLES:
        stage.lamp("deep", place(right, near, GROUND + 16), 260, 10)

    sheets(stage, Bench, cast)
    frame(Bench(stage, "frame", 0))


def middled(bench, mesh, at, scale, turn):
    """A model with the middle of its picture at a place of the bench."""
    seen = mesh.place.reshape(-1, 3) @ angles(turn).T * scale
    low, high = seen.min(0), seen.max(0)
    _, side, up = (low + high) / 2
    bench.put(mesh, (at[0] + side, at[1] - up), scale, turn)


# How large each part is on its sheet, and how it is turned to the viewer.
SHOWN = {
    "bell": (1.15, (0, 0, 0)),
    "hand": (0.95, (0, 0, 0)),
    "pendulum": (0.4, (0, 0, 14.9)),
    "cart-red": (1.2, (0, -90, 0)),
    "cart-blu": (1.2, (0, 90, 0)),
}


def upright(mesh):
    """The skeletons lie on their back in the file; what is still in the
    ground is left out."""
    out = mesh.pick(mesh.middle[:, 1] > -1)
    out.place, out.normal = out.place[..., [2, 0, 1]], out.normal[..., [2, 0, 1]]
    return out


def sheets(stage, bench, cast):
    shelf = bench(stage, "parts", 1)
    for number, name in enumerate(PARTS):
        size, turn = SHOWN[name]
        middled(shelf, cast.mesh(name), ((number - (len(PARTS) - 1) / 2) * CELL, 0), size, turn)
    shelf, rows = bench(stage, "bones", 2), POSES * 2 // ACROSS
    for number in range(POSES * 2):
        name = f"{('climb', 'crawl')[number // POSES]}-{number % POSES:02d}"
        mesh = upright(cast.mesh(name))
        if len(mesh):
            right = (number % ACROSS - (ACROSS - 1) / 2) * BONE[0]
            foot = (rows / 2 - 1 - number // ACROSS) * BONE[1] + FOOT
            shelf.put(mesh, (right, foot), 1.0, (0, 180, 0))
    middled(bench(stage, "rider", 3), cast.mesh("cart-red"), (0, 115), 0.23, (0, 90, 0))
    shelf = bench(stage, "frame", 0)
    shelf.put(cast.mesh("pumpkin-lit"), (62, -116, 14), 0.62, (0, 172, 0))
    shelf.put(cast.mesh("pumpkin"), (88, -98, 12), 0.6, (0, 40, 0))


def frame(bench):
    """The clock's own ring round the avatar, with the track on its edge and
    green light in the gap."""
    bench.rough(bench.ring(102, 12, WOOD, flat=0.8), 0.8, 18, 4)
    bench.ring(95.5, 3, GOLD, (0, 0, 5), flat=0.9)
    bench.ring(109, 2, GREEN, (0, 0, -3), flat=0.6)
    for number in range(30):
        turn = number * 12 + 6
        spin = math.radians(turn)
        bench.box((7, 18, 4), PLANK, (118.5 * math.sin(spin), 118.5 * math.cos(spin), -2), turn=turn, bevel=0.8)
    for radius in (114, 123):
        bench.ring(radius, 2.6, STEEL, (0, 0, 2), flat=1.2)
    for hour in range(12):
        spin = math.radians(hour * 30)
        long = 9.5 if hour % 3 == 0 else 6
        bench.box((3.4 if hour % 3 == 0 else 2.4, long, 4), GOLD, (102 * math.sin(spin), 102 * math.cos(spin), 6), turn=hour * 30, bevel=0.6)
        if hour % 3 == 0:
            bench.ball((5.5, 5.5, 4), IRON, (95.5 * math.sin(spin), 95.5 * math.cos(spin), 8))
