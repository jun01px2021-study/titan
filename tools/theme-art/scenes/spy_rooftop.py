"""Spy's Rainy Rooftop: a flat roof over the old town of pl_venice in the rain.
RED's Spy leans at one of three chimneys and smokes; behind the railing are the
houses of the map with their windows lit. Refs #1836.

The roof is built here, in its own directions: x away from the viewer, y to
the left, z up from the roof. `here` brings a place of it to the map.
"""

import math

import numpy as np

import packs
from bench import Look, around, bench_view
from scenes.mann_co_warehouse import block, grounded, join, moved, on_ring
from tf_places import angles

PACKS = ("map-pl_venice", "cast-spy-rooftop")

ROOF, TURN = (7300, 7700, 2985), -40  # where on the map, and which way x goes
HIGH = 90  # of the eye


def here(x, y, z=0.0):
    return tuple(float(v) for v in angles((0, TURN, 0)) @ np.array([x, y, z], float) + ROOF)


EYE = here(0, 0, HIGH)  # of every view: so one picture of the Spy fits them all
# Where he leans: the place of his feet, and the way he looks.
SPOTS = {"left": ((262, 119), 220), "middle": ((262, -44), 184), "right": ((262, -152), 192)}
POSES = 12  # of the game's own gesture: the cigarette up to the mouth and down
CIGARETTE = slice(3072, 3084)  # its triangles in the Spy's model
LEAN = 0.09
SIZE = (400, 500)  # of the pass that shows him alone

LOOKS = {"eye": list(EYE)}
_LAYERS = {"layers": ["town", "roof", "watch-a", "watch-b"]}


def _alone(name):
    x, y = SPOTS[name][0]
    way = math.degrees(math.atan2(y, x))
    return {**LOOKS, "yaw": TURN + way, "pitch": 10.6, "fov": 15, "size": SIZE, "layers": [f"{name}-{n}" for n in range(POSES)], "behind": ["roof"]}


VIEWS = {
    "page": {**LOOKS, "yaw": TURN, "pitch": -4, "fov": 75, **_LAYERS},
    "banner": {**LOOKS, "yaw": TURN - 3, "pitch": 9.6, "fov": 77, **_LAYERS},
    "phone": {**LOOKS, "yaw": TURN - 17.5, "pitch": -4, "fov": 34, **_LAYERS},
    "tile": {**LOOKS, "yaw": TURN - 17, "pitch": 3.6, "fov": 54, **_LAYERS},
    **{f"spy-{name}": _alone(name) for name in SPOTS},
    "frame": bench_view("frame", 0),
}

SLATE = Look("#54565b", dark="#2a2b30", rough=0.3, metal=0.1, bump=0.5, grain=8)
LEAD = Look("#6d7478", dark="#3a4044", rough=0.38, metal=0.55, bump=0.4, grain=10)
SILVER = Look("#c9ccd0", dark="#7d8288", rough=0.22, metal=0.9, bump=0.1, grain=12)
SCREEN = Look("#ffffff", glow=1, group="screen")

LOOK = {
    "night": ({"sky": ("#4c6a99", 0.5), "gap": ("#7f9cc4", 0.4), "lamp": ("#ffab55", 1), "lamps": ("#ffc27a", 1), "glow": ("#ffc27a", 1), "flash": ("#dfe8ff", 0), "face": ("#ffd2a0", 0)}, [(0, "#0c1526"), (1, "#33496a")]),
    "day": ({"sky": ("#dfe0d6", 1.3), "gap": ("#ffe3ae", 0.9), "lamp": ("#ffab55", 0.3), "lamps": ("#ffc27a", 0.3), "glow": ("#ffc27a", 0.6), "flash": ("#ffffff", 0), "face": ("#ffffff", 0)}, [(0, "#a9b1b0"), (1, "#eadfc4")]),
}


def build(stage):
    town = stage.world("pl_venice")
    cast = packs.load("cast-spy-rooftop")
    seen = town.pick(~town.made_of("tools/", "sky") & ~under(town))
    stage.add("town", seen)
    stage.add("town", panes(seen))
    walls = town.pack
    placed = {"at": ROOF, "turn": (0, TURN, 0)}
    for name, at, yaw, scale in DOMES:
        stage.add("town", moved(grounded(cast.mesh(name)), at, (0, yaw, 0), scale), **placed)
    stage.add("roof", join(terrace(walls, town)), **placed)
    stage.add("roof", join(things(cast)), **placed)
    for name in SPOTS:
        for number in range(POSES):
            stage.add(f"{name}-{number}", spy(cast, name, number), **placed)
    # Two more, that only the lightning shows.
    for name, (at, yaw, scale) in WATCH.items():
        stage.add(name, moved(upright(cast.mesh("watch")), at, (0, yaw, 0), scale), **placed)

    stage.sky()
    # The light place in the clouds, over the water behind the houses.
    stage.sun("gap", yaw=TURN + 152, pitch=24, soft=16, strength=3)
    stage.sun("flash", yaw=TURN + 196, pitch=30, soft=3, strength=3)
    for x, y, z in LAMPS:
        stage.lamp("lamp", here(x, y, z), 420, 5)
    stage.lamp("face", here(40, -60, 130), 900, 60)
    stage.map_lamps(around=ROOF, reach=5200)
    dress(stage)
    from made import Bench

    frame(Bench(stage, "frame", 0), cast)


def dress(stage):
    """Everything on the map is wet."""
    from wet import wet

    for (pack, _), material in stage.shaders.made.items():
        if pack.startswith("map"):
            wet(material)


# --- the town ----------------------------------------------------------------------

def under(town):
    """The house of the map this roof stands on: its own roof would show."""
    inside = (town.place - np.float32(ROOF)) @ angles((0, TURN, 0)).astype(np.float32)
    low, high = inside.min(1), inside.max(1)
    return (high[:, 2] > -40) & (high[:, 0] > -500) & (low[:, 0] < EDGE + 20) & (high[:, 1] > -650) & (low[:, 1] < 650)


# Domes over the houses behind: model, place, turn, size.
DOMES = (
    ("dome", (2350, -1290, -330), 200, 2.5),
    ("copper", (1750, 250, -230), 0, 1.9),
    ("dome", (3300, 1560, -330), 170, 2.4),
)


# The glass in the pictures of the windows: left, top, right, bottom.
GLASS = {
    "window_01": ((0.026, 0.29, 0.178, 0.97), (0.208, 0.29, 0.36, 0.97)),
    "window_02": ((0.026, 0.29, 0.178, 0.97), (0.208, 0.29, 0.36, 0.97)),
    "window_04": ((0.026, 0.29, 0.178, 0.97), (0.208, 0.29, 0.36, 0.97)),
    "window_03": ((0.04, 0.53, 0.205, 0.955), (0.248, 0.53, 0.42, 0.955)),
}
LIT = 0.46  # so many of the windows


def panes(town):
    """Light behind the windows of the houses, on the glass of the models."""
    warm = next(i for i, m in enumerate(town.pack.materials) if m["path"].endswith("gradient_window_warm001"))
    random = np.random.default_rng(12)
    place, normal, uv = [], [], []
    for name, sheets in GLASS.items():
        all_ = np.flatnonzero(town.made_of(f"venice/{name}"))
        left, top, right, foot = sheets[0][0], sheets[0][1], sheets[1][2], sheets[0][3]
        spots = town.uv[all_]
        inside = (spots[..., 0] > left - 0.03) & (spots[..., 0] < right + 0.03) & (spots[..., 1] > top - 0.04) & (spots[..., 1] < foot + 0.05)
        wide = np.ptp(spots[..., 0], 1) * np.ptp(spots[..., 1], 1) > 0.05
        found = all_[inside.all(1) & wide]
        for part in np.unique(town.part[found]):
            if random.random() > LIT:
                continue
            for number in found[town.part[found] == part][::2]:
                flat = np.column_stack([town.uv[number], np.ones(3)])
                if abs(np.linalg.det(flat)) < 1e-4:
                    continue
                spread = np.linalg.solve(flat, town.place[number])
                out = town.normal[number].mean(0)
                for a, b, c, d in sheets:
                    corners = np.array([(a, b, 1), (c, b, 1), (c, d, 1), (a, d, 1)]) @ spread + out * 0.5
                    ends = np.array([(0.1, 0.05), (0.9, 0.05), (0.9, 0.9), (0.1, 0.9)])
                    for o in ((0, 1, 2), (0, 2, 3)):
                        place.append(corners[list(o)])
                        normal.append(np.tile(out, (3, 1)))
                        uv.append(ends[list(o)])
    count = len(place)
    arrays = {key: np.array(value, np.float32) for key, value in (("place", place), ("normal", normal), ("uv", uv))}
    arrays |= {"blend": np.zeros((count, 3), np.float32), "material": np.full(count, warm, np.int32), "part": np.zeros(count, np.int32)}
    return packs.Mesh(town.pack, arrays)


# --- the roof ----------------------------------------------------------------------

FLOOR, STONE, CREAM = "concrete/concretefloor_island001", "medieval/stonetrim001a", "brick/brickwall002d"
TILES, PLASTER = "venice/roof_01", "brick/brickwall002c"
EDGE = 452  # where the roof stops
LAMPS = ((268, -100, 92), (330, 196, 104))
# On the ridges of two houses of the map: place, turn, size.
WATCH = {"watch-a": ((2280, 1342, 288), 214, 2.0), "watch-b": ((1590, -1047, 385), 160, 1.5)}


def terrace(walls, town):
    """The wet floor, the edge with its railing, and tiled roofs beside it."""
    out = []

    def add(what, size, at, repeat=160, along=False):
        out.append(block(walls, what, size, repeat, at, along))

    add(FLOOR, (EDGE + 340, 1300, 20), (EDGE / 2 - 170, 0, -20), 300)
    add(STONE, (22, 1300, 13), (EDGE, 0, 0), 128)
    add(STONE, (30, 1300, 5), (EDGE, 0, 13), 128)
    rail = grounded(moved(town.pick(town.prop("railing_01_256", near=(7592, 2992, 2112), reach=5))))
    for number in range(-3, 3):
        out.append(moved(rail, (EDGE, number * 256 + 110, 18), (0, 90, 0), (1, 1, 0.86)))
    # Tiled roofs that rise to both sides.
    for side, start, lean in ((1, 214, 31), (-1, 226, 31)):
        rise = math.radians(lean)
        half = 260
        at = (120, side * (start + half * math.cos(rise)), half * math.sin(rise) - 9)
        tiles = block(walls, TILES, (760, half * 2, 9), 150, along=True)
        out.append(moved(tiles, at, (0, 0, side * lean)))
        add(STONE, (760, 9, 11), (120, side * (start - 2), 0), 128, True)
    # The chimneys in the middle and on the left.
    for what, y, wide, tall in ((CREAM, -48, 54, 112), (PLASTER, 134, 50, 100)):
        add(what, (40, wide, tall), (300, y, 0), 128)
        add(STONE, (48, wide + 8, 7), (300, y, tall), 128)
        add(STONE, (46, wide + 6, 5), (300, y, 0), 128)
    return out


def things(cast):
    out = []

    def put(name, at, yaw=0, scale=1.0, turn=(0, 0)):
        out.append(moved(grounded(cast.mesh(name)), at, (turn[0], yaw, turn[1]), scale))

    # The plastered chimney with its pots, of the game's own roofs.
    stacks = cast.mesh("stacks")
    wide = stacks.pick(stacks.box((-240, -286, -103), (-200, -182, 62)))
    out.append(moved(grounded(wide), (304, -174, -26), (0, 0, 0)))
    put("cowl", (300, -36, 118), 40, 0.34)
    put("cowl", (300, -62, 118), 200, 0.28)
    put("pots", (300, 134, 106), 0, 0.5)
    put("attic", (400, 300, 30), 200, 1.0)
    put("aerial", (330, -20, 0), 20, 1.05)
    put("aerial-2", (336, 96, 0), 100, 0.9)
    put("vent", (372, 58, 0), 0, 0.95)
    put("pipes", (380, -300, 60), 120, 0.9)
    put("vane", (420, 430, 200), 60, 0.9)
    return out


# --- the Spy --------------------------------------------------------------------------


def upright(mesh):
    """A model in a pose of its own comes with its height along y."""
    out = moved(mesh)
    out.place, out.normal = out.place[..., [2, 0, 1]], out.normal[..., [2, 0, 1]]
    return out


def spy(cast, name, number):
    """He leans back a little, with his feet flat on the roof; the open case
    of his disguises is in his other hand."""
    mesh = upright(cast.mesh(f"smoke-{number}"))
    (x, y), yaw = SPOTS[name]
    # Half turned to the viewer, so that its light can be seen.
    way = math.degrees(math.atan2(-y, -x)) % 360 - yaw
    case = moved(cast.mesh("case"), (3.5, -18.5, 47), (-14, way * 0.7, 10), 1.15)
    mesh = join([mesh, case])
    mesh.place[..., 0] -= mesh.place[..., 2] * LEAN
    return moved(mesh, (x, y, 0), (0, yaw, 0))


# --- the frame ----------------------------------------------------------------------------


def frame(bench, cast):
    """A ring of slates between two bands of lead; at its foot the open case."""
    bench.ring(113, 15, LEAD, flat=0.5)
    for number in range(36):
        turn = number * 10
        if 165 < turn < 195:
            continue
        bench.box((21, 27, 5), SLATE, (*on_ring(turn, 113), 5 + number % 2 * 2), turn, bevel=1.2)
    bench.ring(100.5, 4.5, SILVER)
    bench.ring(125, 4, LEAD)
    for right, up, turn in around(8, 113, 22.5):
        if 160 < turn < 200:
            continue
        bench.disc(4, 4, SILVER, (right, up, 10), bevel=0.8)
    bench.put(moved(cast.mesh("case")), (0, -107, 30), 6, (0, 180, 0))
    bench.box((12, 3, 1), SCREEN, (17, -93, 38), bevel=0.3)
