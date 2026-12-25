"""Gray Mann's Factory: a line of robots in front of the melting pot of
cp_foundry. Presses and arms on a rail put them together. Refs #1836."""

import math

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-cp_foundry", "cast-gray-mann-factory")

HALL = {"eye": [50, 4430, 150], "yaw": 103, "pitch": -10}
AISLE = {"eye": [50, 4420, 130], "yaw": 97, "pitch": -4}
# The belt of each eye: how far ahead it runs, and how far below the eye.
BELTS = {"hall": (HALL, 340, 80), "aisle": (AISLE, 488, 23)}
# The five places on it where something is done, to the right of the eye.
STOPS = (-228, -114, 0, 114, 228)
RAIL = 172  # how high above the belt the arms hang

# The sheets: what is on each, in pixels of one cell. A robot of the line is
# UNIT pixels a unit of the map there.
CELL, STAGES, UNIT = (230, 300), 8, 3.1
KINDS = ("heavy", "pyro")
TOOL, TOOLS = (200, 340), 6
SLAT, SLATS = 40, 8
VIEWS = {
    "page": {**HALL, "fov": 80, "layers": ["hall", "belt-hall"]},
    "banner": {**AISLE, "fov": 60, "layers": ["hall", "belt-aisle"]},
    "phone": {**HALL, "yaw": 93, "fov": 43, "layers": ["hall", "belt-hall"]},
    "tile": {**AISLE, "yaw": 85, "fov": 38, "layers": ["hall", "belt-aisle"]},
    "frame": bench_view("frame", 0),
    "line": bench_view("line", 1, CELL[0] * STAGES, CELL[1] * len(KINDS), sharp=1),
    "tools": bench_view("tools", 2, TOOL[0] * TOOLS, TOOL[1], sharp=1),
    "slats": bench_view("slats", 3, SLAT * SLATS, 72, sharp=2),
    "face": bench_view("face", 4, 160, 160, sharp=2),
}
# Where the middle of each eye is, and how large: (ahead, aside, high, across).
EYES = {"heavy": (2.3, 1.5, 82.6, 1.15), "pyro": (8.2, 2.1, 75.2, 3.0)}

STEEL = Look("#77787a", dark="#3b3a3a", rough=0.45, metal=0.6, bump=0.5, grain=12)
IRON = Look("#46423f", dark="#1e1b1a", rough=0.5, metal=0.7, bump=0.6, grain=6)
CHROME = Look("#b9babc", dark="#77706a", rough=0.25, metal=0.9, grain=20)
PAINT = Look("#d9a021", dark="#8a5a17", rough=0.55, metal=0.1, bump=0.4, grain=14)
BLACK = Look("#26221f", dark="#15120f", rough=0.6, metal=0.2, bump=0.4, grain=10)
RUBBER = Look("#5a524c", dark="#35302c", rough=0.7, metal=0.3, bump=0.5, grain=6)
EYE = Look("#ffffff", glow=1, group="eyes")
HOT = Look("#ffffff", glow=1, group="hot")

LOOK = {
    "night": ({"sky": ("#34507c", 0.35), "air": ("#5f86c4", 0.3), "lamps": ("#ffd2a0", 0.5), "glow": ("#ffffff", 0.9), "fire": ("#ff8a3a", 0.8), "work": ("#d8e6ff", 0.5), "front": ("#b8cbe8", 0.5), "rim": ("#ff9548", 1), "eyes": ("#6fd0ff", 1), "hot": ("#ff8030", 1)}, [(0, "#0a1424"), (1, "#1c3350")]),
    "day": ({"sky": ("#dfe6ea", 0.9), "air": ("#e6eef2", 1), "lamps": ("#ffe8cc", 0.4), "glow": ("#ffffff", 0.7), "fire": ("#ff9c55", 0.4), "work": ("#ffffff", 0.2), "front": ("#fff4e2", 0.9), "rim": ("#ffc79a", 0.4), "eyes": ("#6fd0ff", 1), "hot": ("#ff8030", 1)}, [(0, "#a9c3d6"), (1, "#e6ebea")]),
}


def build(stage):
    from made import Bench

    world = stage.world("cp_foundry")
    # The line needs the floor: the barrels and the point go.
    floor = world.prop("water_barrel", "barrel_crate", "cap_point_base", "corrugated_metal00", near=(100, 4900, 50), reach=720)
    here = world.box((-2600, 3300, -600), (3200, 7400, 1700))
    stage.add("hall", world.pick(here & ~world.far & ~floor & ~world.made_of("tools/", "skybox")))

    cast = packs.load("cast-gray-mann-factory")
    for name, (view, ahead, below) in BELTS.items():
        belt(stage, world, cast, f"belt-{name}", view, ahead, view["eye"][2] - below)

    stage.sky()
    # What comes in through the roof: soft light in the whole room.
    stage.lamp("air", (90, 4620, 400), 3000, 120)
    stage.map_lamps(around=(250, 5000, 150), reach=1800, strength=0.6)
    stage.lamp("fire", (385, 5600, 470), 3500, 60)
    stage.lamp("fire", (385, 5330, 170), 1500, 40)
    # Only for the benches: from the viewer's left, and from the fire behind.
    stage.sun("front", yaw=335, pitch=32, soft=8, strength=3.0)
    stage.sun("rim", yaw=150, pitch=12, soft=10, strength=5.0)

    robots = {kind: parts(cast.mesh(kind), kind) for kind in KINDS}
    line(Bench(stage, "line", 1), robots)
    tools(Bench(stage, "tools", 2), cast)
    slats(Bench(stage, "slats", 3))
    robot(Bench(stage, "face", 4), robots["heavy"], "heavy", ("head", "chest"), (0, -800), 9.6, 180, 180)
    frame(Bench(stage, "frame", 0), robots["heavy"])


def along(view, ahead, right, high):
    """A place `ahead` of the eye and `right` of its line of sight."""
    turn, eye = math.radians(view["yaw"]), view["eye"]
    x = eye[0] + ahead * math.cos(turn) + right * math.sin(turn)
    y = eye[1] + ahead * math.sin(turn) - right * math.cos(turn)
    return x, y, high


# --- the belt and its rail ------------------------------------------------------


def belt(stage, world, cast, layer, view, ahead, high):
    """The conveyor right across the picture without its hood, and the rail
    behind it that the arms hang from, on a post after every second stop."""
    turn = (0, view["yaw"], 0)
    frame = cast.mesh("belt")
    frame = frame.pick(frame.middle[:, 2] < 4)
    for number in range(-2, 3):
        stage.add(layer, frame, along(view, ahead, number * 512 + 60, high - 4), (0, view["yaw"] - 90, 0))

    def block(what, size, right, deep, up, repeat=64):
        stage.add(layer, crate(world, what, size, repeat), along(view, ahead + deep, right, high + up), turn)

    for up in (RAIL, RAIL + 26):
        block("metal/ibeam002", (26, 2600, 6), 0, 62, up)
    block("metal/ibeam002", (8, 2600, 20), 0, 62, RAIL + 6)
    step = STOPS[1] - STOPS[0]
    for number in (1, 3, 5):
        right = STOPS[0] + step * (number + 0.5)
        block("metal/ibeam002", (18, 16, RAIL + 100), right, 84, -100)
        block("metal/ibeam002", (24, 30, 8), right, 84, RAIL - 8)
    for right in STOPS:
        lamp = along(view, ahead - 40, right + 30, high + RAIL - 8)
        stage.spot("work", lamp, view["yaw"], 78, 70, 1500, 8, 0.6)


def crate(world, what, size, repeat):
    """A box of one of the map's materials, standing on its own middle:
    (deep, across, tall)."""
    number = next(i for i, m in enumerate(world.pack.materials) if m["path"].endswith(what))
    (dx, dy, dz), faces = (v / 2 for v in size), []
    for axis in range(3):
        for side in (-1, 1):
            one, two = (axis + 1) % 3, (axis + 2) % 3
            half = np.array([dx, dy, dz])
            corners = np.zeros((4, 3))
            corners[:, axis] = side * half[axis]
            corners[:, one] = np.array([-1, 1, 1, -1]) * half[one] * side
            corners[:, two] = np.array([-1, -1, 1, 1]) * half[two]
            normal = np.zeros(3)
            normal[axis] = side
            flat = {0: (1, 2), 1: (0, 2), 2: (1, 0)}[axis]
            uv = corners[:, flat] / repeat * (1, -1)
            for order in ((0, 1, 2), (0, 2, 3)):
                faces.append((corners[list(order)] + (0, 0, dz), np.tile(normal, (3, 1)), uv[list(order)]))
    count = len(faces)
    arrays = {
        "place": np.array([f[0] for f in faces], np.float32),
        "normal": np.array([f[1] for f in faces], np.float32),
        "uv": np.array([f[2] for f in faces], np.float32),
        "blend": np.zeros((count, 3), np.float32),
        "material": np.full(count, number, world.material.dtype),
        "part": np.zeros(count, world.part.dtype),
    }
    return packs.Mesh(world.pack, arrays)


# --- robots in parts ------------------------------------------------------------


def pieces(mesh):
    """A number for every triangle: the same for all that hang together."""
    _, corner = np.unique(np.round(mesh.place.reshape(-1, 3), 2), axis=0, return_inverse=True)
    corner = corner.reshape(-1, 3)
    over = np.arange(corner.max() + 1)

    def top(one):
        while over[one] != one:
            over[one] = over[over[one]]
            one = over[one]
        return one

    for a, b, c in corner:
        first = top(a)
        over[top(b)] = first
        over[top(c)] = first
    return np.array([top(a) for a in corner[:, 0]])


# What of a robot is its head, its arms and its chest: the lowest place of a
# head, how far aside an arm begins, and how high the chest does.
SPLIT = {"heavy": (72, 13, 43), "pyro": (66, 10.6, 46)}


def parts(mesh, kind):
    neck, aside, hip = SPLIT[kind]
    which, names = pieces(mesh), np.empty(len(mesh), "U5")
    for one in np.unique(which):
        mine = which == one
        places = mesh.place[mine].reshape(-1, 3)
        low, high = places.min(0), places.max(0)
        x, y, z = (low + high) / 2
        if low[2] >= neck and abs(y) < 5 and x > -4.5:
            name = "head"
        elif abs(y) > 18 or abs(y) > aside and high[2] > 34:
            name = "arms"
        else:
            name = "chest" if z > hip else "legs"
        names[mine] = name
    return {name: mesh.pick(names == name) for name in ("legs", "chest", "arms", "head")}


def turned(mesh, yaw):
    """Turned around the line that goes up."""
    out, turn = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS}), math.radians(yaw)
    spin = np.array([[math.cos(turn), math.sin(turn), 0], [-math.sin(turn), math.cos(turn), 0], [0, 0, 1]], np.float32)
    out.place, out.normal = mesh.place @ spin, mesh.normal @ spin
    return out


def robot(bench, made, kind, names, at, scale, yaw, look):
    """Some parts of a robot that is turned by `yaw`, its head by `look`. What
    is missing shows a bare joint."""
    near = at[2] if len(at) > 2 else 0

    def spot(x, y, z, by=yaw):
        turn = math.radians(by)
        ahead, left = x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn)
        return at[0] - left * scale, at[1] + z * scale, near - ahead * scale

    for name in names:
        bench.put(turned(made[name], look if name == "head" else yaw), at, scale)
    neck, aside, hip = SPLIT[kind]
    if "legs" in names and "chest" not in names:
        bench.rod(3.2 * scale, 20 * scale, CHROME, spot(-1, 0, hip + 4), bevel=1)
        bench.rod(6 * scale, 3 * scale, IRON, spot(-1, 0, hip - 1), bevel=1)
        for number in range(3):
            bench.rod(4.4 * scale, 1.6 * scale, IRON, spot(-1, 0, hip + 4 + number * 3.6), bevel=1)
    if "chest" in names and "head" not in names:
        bench.rod(2.6 * scale, 10 * scale, CHROME, spot(-2, 0, neck + 1), bevel=1)
        bench.rod(3.6 * scale, 2 * scale, IRON, spot(-2, 0, neck + 3), bevel=1)
    if "chest" in names and "arms" not in names:
        for side in (-1, 1):
            joint = 7 * scale
            bench.ball((joint, joint, joint), IRON, spot(-4, side * (aside - 1.5), neck - 8))
    if "head" in names:
        ahead, side, high, size = EYES[kind]
        for y in (-side, side):
            bench.ball((size * scale,) * 3, EYE, spot(ahead, y, high, look))


AHEAD = 232  # it looks along the belt, a little to the viewer


def line(bench, robots):
    """Legs, chest, arms, head, then the head that turns to the viewer, and
    the chest and the head alone, all standing on the same spot of a cell."""
    whole = ("legs", "chest", "arms", "head")
    cells = [(whole[:1], AHEAD), (whole[:2], AHEAD), (whole[:3], AHEAD), (whole, AHEAD), (whole, 206), (whole, 180), (("chest",), AHEAD), (("head",), AHEAD)]
    for row, kind in enumerate(KINDS):
        for column, (names, look) in enumerate(cells):
            at = ((column - (STAGES - 1) / 2) * CELL[0], ((len(KINDS) - 1) / 2 - row) * CELL[1] - CELL[1] / 2 + 14)
            robot(bench, robots[kind], kind, names, at, UNIT, AHEAD, look)


# --- the tools --------------------------------------------------------------------


def stripes(bench, at, wide, tall, near, count):
    """Black and yellow, as on everything that moves in a factory."""
    each = wide / count
    for number in range(count):
        right = at[0] + (number - (count - 1) / 2) * each
        bench.box((each, tall, 4), BLACK if number % 2 else PAINT, (right, at[1], near), bevel=0.6)


def bolts(bench, places, near, size=5):
    for right, up in places:
        bench.disc(size, 4, CHROME, (right, up, near), sides=6, bevel=0.6)


def joint(bench, at, near, size=17):
    bench.disc(size, 16, IRON, (*at, near), bevel=2)
    bench.disc(size * 0.62, 6, CHROME, (*at, near + 9), bevel=1.5)
    bolts(bench, [at], near + 13, size * 0.3)


ARM = (150, 160)  # from joint to joint, and from the last joint to the torch


def upright(mesh):
    """What lies along the left, standing up."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    out.place, out.normal = (value[..., [0, 2, 1]] * np.float32((1, -1, 1)) for value in (mesh.place, mesh.normal))
    return out


def tools(bench, cast):
    """The press, its cylinder, the two halves of an arm, the shoe it hangs
    from, and the chain with the hook."""
    lefts = [(number - (TOOLS - 1) / 2) * TOOL[0] for number in range(TOOLS)]
    left = lefts[0]
    bench.rod(15, 250, CHROME, (left, 40), bevel=1)
    bench.rod(26, 16, IRON, (left, -84), bevel=2)
    bench.box((150, 34, 110), STEEL, (left, -108), bevel=4)
    stripes(bench, (left, -134), 158, 16, 58, 12)
    bench.box((158, 18, 112), IRON, (left, -134), bevel=2)
    bolts(bench, [(left + right, -106) for right in (-62, -36, 36, 62)], 57)

    left = lefts[1]
    bench.rod(30, 190, PAINT, (left, 40), bevel=3)
    for up in (134, 40, -52):
        bench.rod(37, 16, IRON, (left, up), bevel=3)
    bench.cord([(left + 40, 120, 10), (left + 62, 70, 10), (left + 58, 0, 10), (left + 36, -44, 10)], 7, BLACK)
    bench.box((110, 14, 70), IRON, (left, 146), bevel=2)

    for number, long in ((2, ARM[0]), (3, ARM[1])):
        left = lefts[number]
        end = long / 2 if number == 2 else long / 2 - 34
        middle = (long / 2 - end) / 2
        bench.box((30 if number == 2 else 24, long / 2 + end, 26), PAINT, (left, middle), bevel=4)
        bench.box((12, (long / 2 + end) * 0.55, 6), BLACK, (left, middle, 14), bevel=1)
        bench.put(upright(cast.mesh("ram")), (left + 21, middle, 4), 0.82)
        joint(bench, (left, long / 2), 14)
        if number == 2:
            joint(bench, (left, -long / 2), 14, 15)
            continue
        bench.rod(10, 26, IRON, (left, -end - 6), bevel=2)
        bench.rod(3.5, 34, CHROME, (left, -long / 2 + 12), end=6, bevel=0.6)
        bench.cord([(left - 12, 30, 12), (left - 26, -10, 12), (left - 9, -end - 4, 10)], 6, BLACK)

    left = lefts[4]
    bench.box((96, 22, 60), IRON, (left, 60), bevel=3)
    stripes(bench, (left, 60), 88, 14, 31, 8)
    bench.box((40, 64, 34), STEEL, (left, 24), bevel=4)
    bolts(bench, [(left + right, up) for right in (-13, 13) for up in (36, 12)], 18, 4)
    joint(bench, (left, -6), 20, 20)

    left = lefts[5]
    chain = cast.mesh("chain")
    places = chain.place.reshape(-1, 3)
    middle, size = (places.min(0) + places.max(0)) / 2, np.ptp(places, 0)
    scale = 250 / size[2]
    chain.place = chain.place - middle.astype(np.float32)
    bench.put(chain, (left, 50), scale)
    hook = cast.mesh("hook")
    places = hook.place.reshape(-1, 3)
    hook.place = hook.place - ((places.min(0) + places.max(0)) / 2).astype(np.float32)
    bench.put(turned(hook, 90), (left, -110), 105 / np.ptp(places[:, 2]))


def slats(bench):
    """A piece of the moving belt from a little above; it starts again after
    its last slat."""
    for number in range(-1, SLATS + 1):
        right = (number - (SLATS - 1) / 2) * SLAT
        bench.box((SLAT - 2, 7, 196), RUBBER, (right, 0), tip=(14, 0), bevel=1.2)
        bench.box((3, 2, 150), IRON, (right, 4), tip=(14, 0), bevel=0.5)
    bench.box((SLAT * (SLATS + 4), 6, 190), BLACK, (0, -9), tip=(14, 0), bevel=0)


# --- the frame ----------------------------------------------------------------------


def on_ring(turn, radius):
    spin = math.radians(turn)
    return radius * math.sin(spin), radius * math.cos(spin)


def frame(bench, made):
    """A gear with hot slits at its top, warning stripes at its sides, and the
    head of a robot at its foot."""
    bench.ring(113, 17, IRON, flat=0.7)
    bench.ring(103.5, 5, STEEL)
    for right, up, turn in around(30, 124, 6):
        bench.box((13, 12, 11), IRON, (right, up), turn, bevel=1.6)
    for number in range(-4, 5):
        turn = number * 11
        bench.box((17, 15, 6), STEEL, (*on_ring(turn, 113), 5), turn, bevel=1.4)
        bench.box((7, 10.5, 3), HOT, (*on_ring(turn, 113), 8.2), turn, bevel=0.6)
    for side in (-1, 1):
        for number in range(12):
            turn = side * (62 + number * 6.4)
            bench.box((13.2, 15, 5), BLACK if number % 2 else PAINT, (*on_ring(turn, 113), 5), turn + 24, bevel=0.8)
        for turn in (55, 139):
            bench.disc(9.5, 9, STEEL, (*on_ring(side * turn, 113), 7), bevel=1.6)
            bench.disc(4.5, 5, CHROME, (*on_ring(side * turn, 113), 12), sides=6)
    bench.box((74, 22, 12), IRON, (0, -116), bevel=3)
    robot(bench, made, "heavy", ("head",), (0, -110 - 80.5 * 4.0, 26), 4.0, 180, 180)
