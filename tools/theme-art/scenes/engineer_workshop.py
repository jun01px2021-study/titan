"""An Engineer's workshop in a barn on koth_harvest: seen into its corner,
with the big door open to the farm on the left, a bench with tools under the
hayloft on the right, and two sentry guns that sleep. Refs #1836.

The barn is built here, of the boards of koth_harvest_final. x goes along the
wall with the door, y towards that wall, z up; the viewer looks between them.
"""

import math

import numpy as np

import packs
from bench import Look, around, bench_view
from scenes.mann_co_warehouse import block, grounded, join, moved, on_ring
from tf_places import angles

PACKS = ("map-koth_harvest_final", "cast-engineer-workshop")

EYE = (0, 0, 118)  # of every view: so one picture of the sentry fits them all
WIDE, DEEP, HIGH = 480, 520, 300  # the wall with the door, the one with the bench
DOOR = (36, 296, 236)  # from, to, and how high
LOFT = (392, 238)  # where it starts, how high
GUN, TALL = (318, 78), 26  # the sentry's place and what it stands on
FACES = 150  # where it looks while it sleeps
SMALL, LESS = (404, 352, 49), 0.72  # the other one, on a cable drum
TURNS = (8, 16, 24, 32, 40, 48)

# How the sentry wakes: (frame of the game's own upgrade, head down by).
WAKES = ((0, 27), (0, 15), (0, 4), (10, 0), (20, 0), (30, 0), (40, 0), (55, 0), (70, 0), (85, 0), (100, 0), (120, 0))
POSES = [*((frame, down, 0) for frame, down in WAKES), *((120, 0, side) for side in TURNS), *((120, 0, -side) for side in TURNS)]
SUN = (-62, 19)  # which way it shines and how steep
FARM = {"eye": (-2500, 300), "yaw": 20, "floor": 112}  # the spot of the map outside

LOOKS = {"eye": list(EYE), "yaw": 42, "pitch": 1.5}
_GUN = math.degrees(math.atan2(GUN[1], GUN[0]))
_LAYERS = {"layers": ["far", "hall", "pose-0", "small"]}
VIEWS = {
    "page": {**LOOKS, "fov": 70, **_LAYERS},
    "banner": {**LOOKS, "yaw": 34, "pitch": 3.5, "fov": 72, **_LAYERS},
    "phone": {**LOOKS, "yaw": 21, "pitch": 0, "fov": 34, **_LAYERS},
    "tile": {**LOOKS, "yaw": 28, "pitch": 6, "fov": 50, **_LAYERS},
    "gun": {**LOOKS, "yaw": _GUN, "pitch": 7.5, "fov": 25, "size": (640, 560), "layers": [f"pose-{i}" for i in range(len(POSES))], "behind": ["hall"]},
    "frame": bench_view("frame", 0),
}

STEEL = Look("#8e8f90", dark="#55504c", rough=0.4, metal=0.8, bump=0.3, grain=10)
IRON = Look("#4a4642", dark="#201d1b", rough=0.5, metal=0.7, bump=0.6, grain=6)
BLUE = Look("#3f6d96", dark="#2a4b69", rough=0.5, metal=0.2, bump=0.4, grain=9)
BRASS = Look("#c9954a", dark="#8a5a26", rough=0.35, metal=0.8, bump=0.2, grain=8)
BULB = Look("#ffffff", glow=1, group="bulb")

LOOK = {
    "night": ({"sky": ("#4a6da8", 0.5), "sun": ("#8fb4f0", 0.12), "air": ("#4a6da8", 0.12), "bench": ("#ffb35c", 1), "work": ("#ffb35c", 1), "farm": ("#ffb35c", 0.6), "scan-a": ("#6db7ff", 0), "scan-b": ("#6db7ff", 0.8), "scan-c": ("#6db7ff", 0), "glow": ("#ffffff", 1), "front": ("#b8cbe8", 0), "bulb": ("#ffd9a0", 1)}, [(0, "#0a1424"), (1, "#2b4a72")]),
    "day": ({"sky": ("#dfe9ee", 1.3), "sun": ("#ffe2b0", 1), "air": ("#f2e4d0", 0.5), "bench": ("#ffe8cc", 0.4), "work": ("#ffe8cc", 0.2), "farm": ("#ffffff", 0), "scan-a": ("#6db7ff", 0), "scan-b": ("#6db7ff", 0.3), "scan-c": ("#6db7ff", 0), "glow": ("#ffffff", 1), "front": ("#ffffff", 0), "bulb": ("#ffffff", 1)}, [(0, "#8fb6d2"), (1, "#e6e6da")]),
}


def build(stage):
    walls = packs.load("map-koth_harvest_final")
    cast = packs.load("cast-engineer-workshop")
    stage.add("hall", join(shell(walls)))
    for board, at, turn in roof(walls):
        stage.add("hall", board, at, turn)
    stage.add("hall", join(things(cast) + sheets(cast)))
    farm(stage)
    for number, pose in enumerate(POSES):
        stage.add(f"pose-{number}", gun(cast, *pose), (*GUN, TALL), (0, FACES, 0))

    # It turns as the large one does to the viewer: one picture shows both.
    turn = FACES + math.degrees(math.atan2(SMALL[1], SMALL[0])) - _GUN
    stage.add("small", gun(cast, *POSES[0]), SMALL, (0, turn, 0), LESS)

    stage.sky()
    stage.sun("sun", yaw=SUN[0], pitch=SUN[1], soft=0.5, strength=9)
    # What the light on the floor gives back to the room.
    stage.lamp("air", (150, 200, 200), 1500, 130)
    for group, (x, y, z), watts in LAMPS:
        stage.spot(group, (x, y, z), 90, 90, 150, watts, 7, 0.6)
    stage.lamp("work", LANTERN, 60, 4)
    stage.lamp("farm", porch(), 2600, 14)
    for group, side in (("scan-a", -44), ("scan-b", 0), ("scan-c", 44)):
        way = math.radians(FACES + side)
        at = (GUN[0] + 30 * math.cos(way), GUN[1] + 30 * math.sin(way), TALL + 50)
        stage.spot(group, at, FACES + side, 7, 46, 2600, 3, 0.35)
    # Only for the bench: from the viewer's left.
    stage.sun("front", yaw=330, pitch=34, soft=8, strength=3.0)
    from made import Bench

    frame(Bench(stage, "frame", 0), cast)


# --- the barn ----------------------------------------------------------------------

BOARDS, BEAM, FLOOR = "wood/wood_wall003", "wood/wood_beam03", "wood/wood_floor001"
LAMPS = (("bench", (452, 300, 196), 1500), ("work", (322, 92, 212), 1700), ("bench", (300, 392, 214), 900))
LANTERN = (204, 78, 62)
CLIMB = 34  # how steep the roof is


def shell(walls):
    """Floor, walls, the door slid to the side, the loft and its posts."""
    out = []

    def add(what, size, at, repeat=160, along=False):
        out.append(block(walls, what, size, repeat, at, along))

    left, right, top = DOOR
    back, near, side = -240, -260, 14
    add(FLOOR, (DEEP - back, WIDE - near, 10), ((DEEP + back) / 2, (WIDE + near) / 2, -10), 200)
    # The wall with the door, and the one with the bench up to the roof.
    y = WIDE + side / 2
    add(BOARDS, (left - back, side, HIGH), ((left + back) / 2, y, 0))
    add(BOARDS, (DEEP - right, side, HIGH), ((right + DEEP) / 2, y, 0))
    add(BOARDS, (right - left, side, HIGH - top), ((right + left) / 2, y, top))
    add(BOARDS, (side, WIDE - near, 830), (DEEP + side / 2, (WIDE + near) / 2, 0))
    # Behind the viewer, only for the light.
    add(BOARDS, (side, WIDE - near, 830), (back, (WIDE + near) / 2, 0))
    add(BOARDS, (DEEP - back, side, 830), ((DEEP + back) / 2, near, 0))
    add(FLOOR, (right - left + 40, 26, 140), ((left + right) / 2, WIDE + 10, -140), 200, True)
    # The frame of the door, its rail, and its leaf before the wall.
    for x in (left - 6, right + 6):
        add(BEAM, (13, 28, top + 16), (x, WIDE - 2, 0), 128)
    add(BEAM, (right - left + 4, 23, 14), ((left + right) / 2, WIDE - 2, top), 128, True)
    add("metal/ibeam001b", (right - left + 180, 5, 6), (right - 40, WIDE - 17, top + 18), 128, True)
    # Posts, the beams on them, and the braces along the walls.
    for x, y in ((LOFT[0], WIDE - 8), (LOFT[0], 188), (LOFT[0], -40), (DEEP - 8, WIDE - 8), (DEEP - 8, 176)):
        add(BEAM, (14, 14, HIGH + 40 if y == WIDE - 8 else LOFT[1]), (x, y, 0), 128)
    add(BEAM, (16, WIDE - near, 18), (LOFT[0], (WIDE + near) / 2, LOFT[1] - 18), 128)
    add(BEAM, (DEEP - back, 11, 16), ((DEEP + back) / 2, WIDE - 6, HIGH - 8), 128, True)
    add(FLOOR, (DEEP - LOFT[0] + 12, WIDE - near, 7), ((DEEP + LOFT[0]) / 2 - 6, (WIDE + near) / 2, LOFT[1]), 200)
    for y in np.arange(-40, WIDE, 74):
        add(BEAM, (DEEP - LOFT[0], 7, 12), ((DEEP + LOFT[0]) / 2, y, LOFT[1] - 12), 128, True)
    for z in (LOFT[1] + 36, LOFT[1] + 66):
        add(BEAM, (5, 190, 7), (LOFT[0] + 2, 345, z), 128)
    for y in (252, 345, 438):
        add(BEAM, (8, 8, 76), (LOFT[0] + 6, y, LOFT[1]), 128)
    # Beams over the room, one behind the other.
    for x in (150, 318):
        add(BEAM, (13, WIDE - near, 15), (x, (WIDE + near) / 2, HIGH), 128)
        for y in (330, 180):
            add(BEAM, (10, 10, (WIDE - y) * math.tan(math.radians(CLIMB))), (x, y, HIGH + 10), 128)
    # Shelves for the small tools over the bench.
    for z in SHELVES:
        add(FLOOR, (34, 186, 4), (DEEP - 18, SHELF, z - 4), 128)
    for y in (SHELF - 92, SHELF, SHELF + 92):
        add(BEAM, (30, 5, 104), (DEEP - 16, y, SHELVES[0] - 8), 128)
    return out


SHELVES, SHELF = (92, 136, 172), 300  # how high, and their middle


def roof(walls):
    """Boards with thin gaps between them: the sun comes through."""
    long, wide, gap = 800, 116, 4
    rise = math.radians(CLIMB)
    for number in range(7):
        along = (number + 0.5) * (wide + gap)
        at = (150, WIDE + 34 - along * math.cos(rise), HIGH - 18 + along * math.sin(rise))
        yield block(walls, "wood/wood_wall002", (long, wide, 6), 160, along=True), at, (0, 0, -CLIMB)


# --- outside -----------------------------------------------------------------------------


def farm(stage):
    """koth_harvest, turned so that its blue farmhouse is in the door."""
    world = stage.world("koth_harvest_final")
    turn = math.degrees(math.atan2(WIDE, 160)) - FARM["yaw"]
    at = -angles((0, turn, 0)) @ np.array([*FARM["eye"], FARM["floor"]], float)
    outside = moved(world.pick(~world.made_of("tools/", "sky")), at, (0, turn, 0))
    stage.add("far", behind(outside, WIDE + 16))


def behind(mesh, wall):
    """What of a mesh is behind the wall: the large pieces of ground that
    go through it are cut there."""
    deep = mesh.place[..., 1] - wall
    kept = [mesh.pick(deep.min(1) >= 0)]
    for front in (1, 2):  # so many corners are on this side
        some = mesh.pick(((deep < 0).sum(1) == front) & (deep.max(1) > 0))
        first = np.argmax((some.place[..., 1] < wall) == (front == 1), 1)
        order = (first[:, None] + np.arange(3)) % 3
        rows = np.arange(len(some))[:, None]
        far = some.place[rows, order][..., 1] - wall
        share = far[:, :1] / (far[:, :1] - far[:, 1:])
        alone, flat = {}, {}
        for key in packs.KEYS:
            value = getattr(some, key)
            if key in ("material", "part"):
                alone[key] = flat[key] = value
                continue
            part = value[rows, order]
            mix = share.reshape(*share.shape, *[1] * (part.ndim - 2))
            cut = part[:, :1] + (part[:, 1:] - part[:, :1]) * mix
            alone[key] = np.stack([part[:, 0], cut[:, 0], cut[:, 1]], 1)
            flat[key] = np.stack([cut[:, 0], part[:, 1], part[:, 2]], 1)
            if front == 1:
                alone[key] = np.stack([cut[:, 0], part[:, 2], cut[:, 1]], 1)
        kept += [packs.Mesh(mesh.pack, alone)] + ([packs.Mesh(mesh.pack, flat)] if front == 1 else [])
    return join(kept)


def porch():
    """Before the farmhouse: a lamp by night."""
    turn = math.radians(math.degrees(math.atan2(WIDE, 160)) + 3)
    return 1750 * math.cos(turn), 1750 * math.sin(turn), 230


# --- what stands in the barn ----------------------------------------------------------------


def things(cast):
    out = []

    def put(name, at, yaw=0, scale=1.0, turn=(0, 0), low=True):
        mesh = grounded(cast.mesh(name)) if low else cast.mesh(name)
        out.append(moved(mesh, at, (turn[0], yaw, turn[1]), scale))

    x, y = GUN
    for z in (0, 13):
        put("pallet", (x, y, z), FACES + z * 0.4, 1.0)
    put("spool", (*SMALL[:2], 0), 20)
    # The bench under the shelves.
    for aside in (-52, 52):
        put("table", (DEEP - 34, SHELF + aside, 0), 0, 1.0)
    put("toolbox", (DEEP - 44, SHELF - 78, 38), 200, 1.15)
    put("magnifier", (DEEP - 30, SHELF - 30, 38), 160, 1.2)
    put("coffee", (DEEP - 30, SHELF + 74, 38), 180, 0.85)
    put("oil", (DEEP - 46, SHELF + 34, 38), 60, 0.62)
    put("hardhat", (DEEP - 44, SHELF - 2, 38), 215, 1.25)
    put("mug", (DEEP - 52, SHELF + 14, 38), 30, 1.3)
    put("upgrade-tools", (DEEP - 20, SHELF, SHELVES[0]), 180, 0.98)
    put("stool", (DEEP - 92, SHELF - 22, 0), 40, 1.1)
    # On the wall beside it: saw, gears, tools on a rack.
    put("saw", (DEEP - 6, 30, 150), 90, 0.95)
    for number, name in enumerate(("wrench", "wrench", "wrench")):
        out.append(moved(cast.mesh(name), (DEEP - 8, 4 - number * 24, 206 - 6 * number), (180, 0, 0), 1.7 - 0.25 * number))
    # By the door and in the corner.
    put("dispenser", (330, 420, 0), 236, 1.12)
    put("shelf", (440, WIDE - 24, 0), 180, 1.0)
    put("fuse-box", (356, WIDE - 6, 96), 180, 1.0)
    put("clock", (DEEP - 4, 74, 186), -90, 1.7, (0, 90), low=False)
    put("horseshoe", ((DOOR[0] + DOOR[1]) / 2, WIDE - 15, DOOR[2] + 1), 90, 1.0)
    put("fork", (DOOR[0] - 26, WIDE - 14, 0), 90, 1.5)
    put("bale", (DOOR[0] - 30, WIDE - 70, 0), 20, 1.1)
    put("bale", (DOOR[0] - 20, WIDE - 66, 28), 75, 1.0)
    put("tires", (250, 452, 0), 90, 0.62)
    put("wheel", (440, 206, 0), 60, 0.8)
    # Near the viewer.
    put("crate", (196, 62, 0), 200, 1.0)
    put("lantern", (LANTERN[0], LANTERN[1], 39), 60, 0.95)
    put("guitar", (176, 96, 32), 70, 1.35, (-68, 0))
    put("ladder", (LOFT[0] - 26, 128, 0), 180, 1.95, (-12, 0))
    put("fuel", (250, 150, 0), 30, 0.72)
    put("paint", (120, 330, 0), 200, 0.6)
    # Hay on the loft.
    for at, yaw in (((430, 400), 80), ((432, 330), 96), ((474, 365), 88), ((436, 60), 85), ((470, 120), 92)):
        put("bale", (*at, LOFT[1] + 7), yaw, 1.15)
    put("bale", (434, 366, LOFT[1] + 36), 86, 1.15)
    for x, y, z in (at for _, at, _ in LAMPS):
        out.append(moved(cast.mesh("lamp"), (x, y, z), scale=1.15))
        top = LOFT[1] - 14 if x > LOFT[0] - 10 else HIGH + 4
        out.append(string(cast, (x, y, z + 46), (x, y, top)))
    return out


def gun(cast, frame, down, side):
    """The sentry with its head turned: legs and ammunition stay in place."""
    mesh, other = cast.mesh(f"sentry-{frame}"), cast.mesh("sentry-20")
    first = cast.mesh("sentry-0")
    head = np.linalg.norm(first.place - other.place, axis=2).max(1) > 0.5
    hinge = np.array([5, 0, 37.0])
    top = moved(mesh.pick(head), -hinge)
    return join([mesh.pick(~head), moved(moved(top, turn=(down, 0, 0)), hinge, (0, side, 0))])


# --- lines and paper --------------------------------------------------------------------------

# A place in the pictures of the pack where one colour is.
PAPER = ("props_2fort/hardhat001", 0.0859, 0.0078)
CHALK = ("props_c17/clock01", 0.1328, 0.539)
DARK = ("props_spytech/hanging_ceiling_lamp", 0.4844, 0.4531)


def plain(pack, corners, tone):
    """Triangles of one colour, seen from both sides."""
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith(tone[0]))
    place = np.array(corners, np.float32).reshape(-1, 3, 3)
    cross = np.cross(place[:, 1] - place[:, 0], place[:, 2] - place[:, 0])
    cross /= np.maximum(np.linalg.norm(cross, axis=1, keepdims=True), 1e-6)
    count = len(place)
    arrays = {"place": place, "normal": np.repeat(cross[:, None], 3, 1).astype(np.float32)}
    arrays |= {"uv": np.tile(np.array(tone[1:], np.float32), (count, 3, 1)), "blend": np.zeros((count, 3), np.float32)}
    arrays |= {"material": np.full(count, number, np.int32), "part": np.zeros(count, np.int32)}
    return packs.Mesh(pack, arrays)


def string(cast, low, high, thick=0.7):
    """A cable straight up."""
    out = []
    for a, b in (((-1, 0), (1, 0)), ((0, -1), (0, 1))):
        p, q = (np.array([*side, 0.0]) * thick for side in (a, b))
        one, two = np.array(low, float), np.array(high, float)
        out += [one + p, one + q, two + q, one + p, two + q, two + p]
    return plain(cast, out, DARK)


def drawn(mesh, axes, fine=3.0):
    """What a draughtsman would draw of a model seen along one axis: its
    outline and its steps in depth. Short level strokes, in units."""
    away = 3 - sum(axes)
    many = np.ceil(np.linalg.norm(np.ptp(mesh.place, axis=1), axis=1) * fine * 1.5).astype(int) + 1
    low = mesh.place.min((0, 1))[list(axes)] - 1
    size = np.ceil((mesh.place.max((0, 1))[list(axes)] + 1 - low) * fine).astype(int)
    depth = np.full(size, -500.0)
    for steps in np.unique(many):
        some = mesh.place[many == steps]
        u, v = (part.ravel() / steps for part in np.meshgrid(range(steps + 1), range(steps + 1)))
        u, v = u[u + v <= 1.001], v[u + v <= 1.001]
        spots = some[:, :1] + u[None, :, None] * (some[:, 1:2] - some[:, :1]) + v[None, :, None] * (some[:, 2:] - some[:, :1])
        spots = spots.reshape(-1, 3)
        cell = ((spots[:, list(axes)] - low) * fine).astype(int)
        np.maximum.at(depth, (cell[:, 0], cell[:, 1]), spots[:, away])
    ink = np.zeros(size, bool)
    for axis in (0, 1):
        for step in (1, -1):
            ink |= depth - np.roll(depth, step, axis) > 1.6
    strokes = []
    for row in range(size[1]):
        ends = np.flatnonzero(np.diff(np.concatenate([[0], ink[:, row], [0]])))
        strokes += [(start, row, stop, row + 1) for start, stop in ends.reshape(-1, 2)]
    middle = np.array([*size, *size]) / 2
    return (np.array(strokes) - middle) / fine


def sheet(cast, at, size, turn, drawings):
    """A blueprint on a wall that is y = 0 here: blue paper and white lines.
    A drawing: model, the two axes, how large, where."""
    wide, tall, thin = *size, 0.35
    ink = []

    def box(left, low, right, high):
        ink.extend([(left, low, right, low + thin), (left, high - thin, right, high)])
        ink.extend([(left, low, left + thin, high), (right - thin, low, right, high)])

    box(2 - wide / 2, 2 - tall / 2, wide / 2 - 2, tall / 2 - 2)
    box(wide / 2 - 22, 2 - tall / 2, wide / 2 - 2, 9 - tall / 2)
    ink += [(wide / 2 - 20, 4 + n * 2 - tall / 2, wide / 2 - 5 - 4 * n, 4.5 + n * 2 - tall / 2) for n in range(2)]
    for name, axes, scale, right, up in drawings:
        found = drawn(cast.mesh(name), axes) * scale + (right, up, right, up)
        ink += list(found)
        left, low, end = found[:, 0].min(), found[:, 1].min() - 4, found[:, 2].max()
        # Its measure.
        ink += [(left, low, end, low + thin), (left, low - 1.5, left + thin, low + 1.5), (end - thin, low - 1.5, end, low + 1.5)]

    def flat(boxes, front, tone):
        four = [((a, front, b), (c, front, b), (c, front, d), (a, front, d)) for a, b, c, d in boxes]
        return moved(plain(cast, [box[i] for box in four for i in (0, 1, 2, 0, 2, 3)], tone), at, turn)

    return [flat([(-wide / 2, -tall / 2, wide / 2, tall / 2)], 0, PAPER), flat(ink, -0.35, CHALK)]


def sheets(cast):
    """The plans of what stands in this barn."""
    wall, side = (0, -90, 0), (0, 0, 0)
    out = sheet(cast, (DEEP - 2, 66, 112), (92, 66), wall, [("sentry-120", (0, 2), 0.62, -18, 4), ("sentry-120", (1, 2), 0.5, 26, 6)])
    out += sheet(cast, (DEEP - 3, 116, 58), (56, 44), wall, [("teleporter", (1, 0), 0.8, 0, 3)])
    out += sheet(cast, (DEEP - 2, -40, 104), (62, 78), wall, [("dispenser", (1, 2), 0.9, 0, 6)])
    out += sheet(cast, (340, WIDE - 3, 182), (54, 40), side, [("dispenser", (0, 2), 0.42, -10, 3), ("sentry-0", (0, 2), 0.36, 13, 3)])
    return out


# --- the frame ----------------------------------------------------------------------------


def frame(bench, cast):
    """A ring of blue steel with cartridges in it; at its foot the sentry
    looks out."""
    bench.ring(113, 17, BLUE, flat=0.5)
    bench.ring(103.5, 4, IRON)
    bench.ring(122.5, 4, STEEL)
    for number in range(60):
        turn = number * 6
        if 150 < turn < 210:
            continue
        bench.rod(3.0, 13, BRASS, (*on_ring(turn, 113), 6), turn, end=2.3, sides=16)
    for right, up, turn in around(6, 113, 0):
        if turn == 180:
            continue
        bench.box((15, 24, 15), IRON, (right, up, 5), turn, bevel=1.6)
        bench.disc(5.2, 3, STEEL, (right, up, 13), sides=6, bevel=0.5)
        bench.disc(3.4, 4, BULB, (right, up, 14), bevel=1.2)
    bench.put(moved(gun(cast, 120, 0, 0), (-5, 0, -48), (0, 0, 0)), (0, -96, 28), 0.68, (0, 180, 0))
