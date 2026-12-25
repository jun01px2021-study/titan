"""The blue casino hall of pl_embargo: down its carpet to a slot machine as
tall as the balcony, between rows of the usual ones. Refs #1836.

x goes along the wall with the door, y towards it, z up. The viewer stands on
the carpet and looks at that wall.
"""

import math

import numpy as np

import packs
from bench import Look, around, bench_view
from scenes.mann_co_warehouse import block, grounded, join, moved, on_ring
from tf_places import angles

PACKS = ("map-pl_embargo", "cast-casino-night")

FLOOR, MIDDLE = 480, -2623
EYE = (MIDDLE, 3760, 572)
LOW, HIGH = (-3202, 3640, 380), (-1966, 5060, 1110)  # the part of the map
FRONT = 180  # turned to the viewer

# Every machine that plays: where it stands, how it is turned, how large.
BIG = ((MIDDLE, 4600, FLOOR + 14), FRONT, 5.2)
SMALL = {
    "left": ((MIDDLE - 152, 3988, FLOOR + 20), FRONT + 36, 1.35),
    "right": ((MIDDLE + 152, 3988, FLOOR + 20), FRONT - 36, 1.35),
}
SIGN = (MIDDLE, 4630, 965)
ARCH = (400, 4664, 850, 200)  # across, where, how high its sides and its bow
LIGHTS = ((MIDDLE - 268, 4330, 950), (MIDDLE + 268, 4330, 950))  # chandeliers
WINDOWS = (-3192, -1974)

# Rows of bulbs: along both balconies and round the arch.
_LEFT = ((-3018, 3800), (-3018, 4800), (-3002, 4844), (-2979, 4882), (-2942, 4906), (-2896, 4922), (-2826, 4922))
_RIGHT = ((-2095, 4090), (-2095, 4800), (-2111, 4844), (-2134, 4882), (-2171, 4906), (-2216, 4922), (-2420, 4922))
STEP = 25.0

LOOKS = {"eye": list(EYE), "yaw": 90}
_LAYERS = {"layers": ["hall", "levers"]}
VIEWS = {
    "page": {**LOOKS, "pitch": -5, "fov": 82, **_LAYERS},
    "banner": {**LOOKS, "yaw": 102, "pitch": -11.6, "fov": 106, **_LAYERS},
    "phone": {**LOOKS, "pitch": -7, "fov": 36, **_LAYERS},
    "tile": {**LOOKS, "pitch": -8, "fov": 56, **_LAYERS},
    "coins": bench_view("coins", 1, 640, 128),
    "reels": bench_view("reels", 2, 6 * 92, 544, 1),
    "frame": bench_view("frame", 0),
}
COINS = 10  # turns of one coin
REELS = (0.017, 0.459, 0.236)  # where each is on the machine's texture, from the left

LOOK = {
    "night": ({"sky": ("#4a6da8", 0.3), "air": ("#3a5a9c", 0.1), "hall": ("#ffc27a", 1), "chandelier": ("#ffd08a", 1), "neon": ("#ff7a5c", 1), "bulbs": ("#ffc873", 1), "sun": ("#ffffff", 0), "glow": ("#ffffff", 1), "win": ("#ffb52e", 0), "front": ("#ffffff", 0)}, [(0, "#0a1230"), (1, "#27407c")]),
    "day": ({"sky": ("#e6eef4", 1), "air": ("#f2e8d8", 0.5), "hall": ("#fff0d8", 0.5), "chandelier": ("#ffe8c4", 0.4), "neon": ("#ff9a7c", 0.4), "bulbs": ("#ffe0a8", 0.4), "sun": ("#fff0d0", 1), "glow": ("#ffffff", 1), "win": ("#ffb52e", 0), "front": ("#ffffff", 0)}, [(0, "#8fc2ea"), (1, "#eef6fa")]),
}


def build(stage):
    world = stage.world("pl_embargo")
    cast = packs.load("cast-casino-night")
    stage.add("hall", hall(world))
    stage.add("hall", join(built(world)))
    slot = machine(world, "embargo_slotma1_b")
    blue = machine(world, "embargo_slotma1_blue_b")
    for name, (at, turn, scale) in {"big": BIG, **SMALL}.items():
        body, lever = parted(slot if name in ("big", "right") else blue)
        stage.add("hall", body, at, (0, turn, 0), scale)
        stage.add("levers", lever, at, (0, turn, 0), scale)
    stage.add("hall", sign(world), SIGN, (0, 90, 0), 1.5)
    for at in LIGHTS:
        stage.add("hall", chandelier(world), at, scale=0.7)
    lights(stage)

    from made import Bench

    bench = Bench(stage, "coins", 1, 640)
    for number in range(COINS):
        bench.put(coin(cast, number), ((number - (COINS - 1) / 2) * 64, 0))
    strips = Bench(stage, "reels", 2)
    for number, (skin, reel) in enumerate((skin, reel) for skin in ("slotma1_b", "slotma1_blue_b") for reel in REELS):
        strips.put(strip(world.pack, skin, reel), ((number - 2.5) * 92, 0))
    frame(Bench(stage, "frame", 0), slot, cast)


def lights(stage):
    stage.sky()
    stage.sun("sun", yaw=22, pitch=36, soft=0.6, strength=9)
    # What the sun gives back to the room.
    stage.lamp("air", (MIDDLE, 4330, 860), 9000, 150)
    stage.lamp("air", (MIDDLE, 3800, 860), 5000, 120)
    for x in (LOW[0] + 74, HIGH[0] - 74):
        for y in (3703, 4272, 4823):
            stage.lamp("hall", (x, y, 700), 700, 8)
            stage.lamp("hall", (x, y, 990), 500, 8)
    for x, y, z in LIGHTS:
        stage.lamp("chandelier", (x, y, z - 95), 3200, 24)
    beside = [at for at, _ in bulbs()][::6]
    for x, y, z in beside:
        stage.lamp("bulbs", (x + math.copysign(9, MIDDLE - x), y - 12, z - 4), 130, 5)
    for side in (-110, -40, 30):
        stage.lamp("neon", (SIGN[0] + side, SIGN[1] - 40, SIGN[2]), 420, 10)
    # What a win lights: the lamp on top and the coins in the tray.
    (x, y, z), _, scale = BIG
    stage.lamp("win", (x, y - 6 * scale - 34, z + 74 * scale), 2600, 14)
    stage.lamp("win", (x, y - 200, z + 50), 2600, 40)
    for (x, y, z), turn, scale in SMALL.values():
        way = math.radians(turn + 90)
        stage.lamp("win", (x + 50 * math.cos(way), y + 50 * math.sin(way), z + 84 * scale), 260, 6)
    # Only for the benches: from the viewer's left.
    stage.sun("front", yaw=330, pitch=34, soft=8, strength=3.0)


# --- the hall ---------------------------------------------------------------------


def hall(world):
    """The room and what stands in it, but not what is in the way."""
    mesh = world.pick(world.box(LOW, HIGH) & ~world.far)
    gone = mesh.made_of("tools/", "gradient_window", "robot_butler", "chndlr")
    mesh = mesh.pick(~gone)
    # The walls behind the upper windows go, so the sky is there.
    middle, flat = mesh.middle, np.abs(mesh.normal[:, 0, 0]) > 0.9
    outer = (middle[:, 0] < WINDOWS[0] + 2) | (middle[:, 0] > WINDOWS[1] - 2)
    return mesh.pick(~(outer & flat & (mesh.place[..., 2].min(1) > 780)))


WOOD, NAVY = "cherry_wood_floor_003_-2602_3597_560", "concretefloor004_blu_-2602_3597_560"
GOLD, WHITE = "tile/sandy_curb_trim_001", "concrete/computerwall007"


def built(world):
    """The red carpet, the arch behind the tall machine, the steps under the
    machines, the bars of the windows and the bulbs."""
    pack = world.pack
    wide, y, side, bow = ARCH
    out = [
        carpet(pack),
        block(pack, GOLD, (356, 262, 8), 32, (MIDDLE, BIG[0][1] + 6, FLOOR)),
        block(pack, WOOD, (344, 250, 14), 128, (MIDDLE, BIG[0][1] + 6, FLOOR)),
        arch(pack, GOLD, (wide + 36, side, bow + 18), (MIDDLE, y, FLOOR), 20, 64),
        arch(pack, NAVY, (wide - 14, side, bow - 7), (MIDDLE, y - 4, FLOOR), 20, 256),
    ]
    for (x, at, _), turn, _ in SMALL.values():
        foot = join([block(pack, WOOD, (60, 60, 20), 64), block(pack, GOLD, (64, 64, 4), 32)])
        out.append(moved(foot, (x, at, FLOOR), (0, turn, 0)))
    for x in WINDOWS:
        out.append(block(pack, WOOD, (8, 1420, 86), 128, (x, 4350, 1024)))
        out.append(block(pack, WOOD, (8, 136, 226), 128, (x, 3708, 800)))
        for number in range(13):
            out.append(block(pack, WHITE, (8, 7, 224), 64, (x, 3776 + 104 * number, 800)))
        for high in (800, 908, 1018):
            out.append(block(pack, WHITE, (9, 1260, 7), 64, (x, 4400, high)))
    out += [ball(pack, at, size) for at, size in bulbs()]
    return out


def carpet(pack):
    """The runner of a TF2 manor, its dark hems along both sides."""
    mesh = block(pack, "cp_manor/carpet01", (176, 850, 1.5), 176, (MIDDLE, 4050, FLOOR), True)
    mesh.uv[..., 0] -= (MIDDLE - 88) / 176
    return mesh


def arch(pack, what, size, at, deep, repeat):
    """A board with a round top that faces the viewer: (across, height of its
    sides, height of the bow), `at` is the middle of its foot."""
    wide, side, bow = size[0], size[1] - at[2], size[2]
    rim = [(-wide / 2, 0), *bend(wide, side, bow, 40), (wide / 2, 0)]
    faces = []
    for (x, z), (right, top) in zip(rim[:-1], rim[1:]):
        flat = np.array([[0, 0, side / 2], [x, 0, z], [right, 0, top]])
        faces.append((flat, (0, -1, 0), flat[:, (0, 2)]))
        normal = np.array([z - top, 0, right - x]) / max(math.hypot(right - x, top - z), 1e-6)
        long = math.hypot(right - x, top - z)
        one = np.array([[x, 0, z], [right, 0, top], [right, deep, top], [x, deep, z]])
        uv = np.array([[0, 0], [long, 0], [long, deep], [0, deep]])
        faces += [(one[list(o)], normal, uv[list(o)]) for o in ((0, 1, 2), (0, 2, 3))]
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith(what))
    return mesh_of(pack, number, [(place + at, normal, uv / repeat) for place, normal, uv in faces])


def bend(wide, side, bow, count):
    """(across, up) along the round top, from left to right."""
    for number in range(count + 1):
        turn = math.pi * number / count
        yield -wide / 2 * math.cos(turn), side + bow * math.sin(turn)


def mesh_of(pack, number, faces):
    count = len(faces)
    place = np.array([face[0] for face in faces], np.float32)
    normal = np.array([np.broadcast_to(face[1], (3, 3)) for face in faces], np.float32)
    arrays = {"place": place, "normal": normal, "uv": np.array([face[2] for face in faces], np.float32)}
    arrays |= {"blend": np.zeros((count, 3), np.float32), "part": np.zeros(count, np.int32)}
    return packs.Mesh(pack, arrays | {"material": np.full(count, number, np.int32)})


def ball(pack, at, size):
    """A small round bulb of white plaster; what lights it is mixed later."""
    rows = [(math.sin(math.pi * r / 8), math.cos(math.pi * r / 8)) for r in range(9)]
    turns = [(math.cos(math.pi * t / 6), math.sin(math.pi * t / 6)) for t in range(13)]
    dots = np.array([[(w * x, w * y, z) for x, y in turns] for w, z in rows])
    faces = []
    for r in range(8):
        for t in range(12):
            four = (dots[r, t], dots[r + 1, t], dots[r + 1, t + 1], dots[r, t + 1])
            faces += [np.array([four[i] for i in o]) for o in ((0, 1, 2), (0, 2, 3))]
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith("plaster/plaster_white"))
    spots = np.zeros((3, 2))
    return mesh_of(pack, number, [(face * size + at, face, spots) for face in faces])


def bulbs():
    """[(place, size)] of every bulb, row by row, each row from the viewer on."""
    out = [((x, y, 776), 3.4) for row in (_LEFT, _RIGHT) for x, y in walk(row, STEP)]
    wide, y, side, bow = ARCH
    line = [(-wide / 2, 34), *((x, z - FLOOR) for x, z in bend(wide, side, bow, 60)), (wide / 2, 34)]
    return out + [((MIDDLE + x, y - 6, FLOOR + z), 4.6) for x, z in walk(line, STEP)]


def walk(line, step):
    """Places along a line, `step` apart."""
    left = 0.0
    for (x, y), (right, up) in zip(line[:-1], line[1:]):
        long = math.hypot(right - x, up - y)
        while left <= long:
            yield x + (right - x) * left / long, y + (up - y) * left / long
            left += step
        left -= long


def chandelier(world):
    """The hall's own lamp, back on its own place, with a shorter chain."""
    prop = next(p for p in world.pack.meta["props"] if "chndlr" in p[0])
    mesh = world.pick(world.prop("chndlr", near=tuple(prop[1:4]), reach=8))
    return moved(mesh, -np.array(prop[1:4]))


def machine(world, skin):
    """One slot machine of the map, back on its own place, facing y."""
    pack = world.pack
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith(skin))
    middles = world.middle[world.material == number]
    for prop in pack.meta["props"]:
        at = np.array(prop[1:4])
        if "slotma1" in prop[0] and np.abs(middles - at).max(1).min() < 45:
            mesh = world.pick(world.prop("slotma1", near=tuple(at), reach=8))
            if (mesh.material == number).any():
                spin = angles(prop[4:7])
                back = moved(mesh, -at)
                back.place, back.normal = back.place @ spin, back.normal @ spin
                return back
    raise ValueError(skin)


def parted(mesh):
    """The machine without its lever, and the lever's rod and ball."""
    middle = mesh.middle
    lever = (middle[:, 0] < -18.05) & (middle[:, 2] > 37)
    return mesh.pick(~lever), mesh.pick(lever)


def sign(world):
    """The neon sign of the red hall, back on its own place."""
    prop = next(p for p in world.pack.meta["props"] if "neonsign1" in p[0])
    mesh = world.pick(world.prop("neonsign1", near=tuple(prop[1:4]), reach=8))
    back = moved(mesh, -np.array(prop[1:4]))
    spin = angles(prop[4:7])
    back.place, back.normal = back.place @ spin, back.normal @ spin
    return back


# --- what the canvas draws ----------------------------------------------------------


def strip(pack, skin, start):
    """One reel, unrolled: 92 across, 544 tall, a bit more than once round."""
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith(f"embargo_{skin}"))
    flat = np.array([[0, 46, 272], [0, -46, 272], [0, -46, -272], [0, 46, -272]])
    uv = np.array([[start, 0], [start + 0.179, 0], [start + 0.179, 1.0625], [start, 1.0625]])
    return mesh_of(pack, number, [(flat[list(o)], (-1, 0, 0), uv[list(o)]) for o in ((0, 1, 2), (0, 2, 3))])


def coin(cast, number):
    mesh = cast.mesh("coin")
    low, high = mesh.place.min((0, 1)), mesh.place.max((0, 1))
    size = 52 / (high - low).max()
    return moved(moved(mesh, -(low + high) / 2), turn=(0, 180 * number / COINS, 0), scale=size)


# --- the profile frame ---------------------------------------------------------------

BRASS = Look("#c9954a", dark="#8a5a26", rough=0.32, metal=0.8, bump=0.2, grain=8)
BLUE = Look("#24416e", dark="#182c4c", rough=0.45, metal=0.1, bump=0.3, grain=9)
BULB = Look("#ffffff", glow=1, group="bulb")


def frame(bench, slot, cast):
    """A navy ring between brass hoops with bulbs all round, and at its foot
    a slot machine with coins on both sides."""
    bench.ring(113, 20, BLUE, flat=0.5)
    bench.ring(124, 5, BRASS)
    bench.ring(102.5, 5, BRASS)
    for right, up, turn in around(28, 113.5):
        if 156 < turn < 204:
            continue
        bench.disc(5, 4, BRASS, (right, up, 5), bevel=0.8)
        bench.ball((6.6, 6.6, 6.6), BULB, (right, up, 9))
    for number, (turn, size, lean) in enumerate(((157, 0.42, 5), (203, 0.42, 14), (149, 0.34, 3), (211, 0.34, 16))):
        bench.put(moved(coin(cast, 0), turn=(0, lean * 2 - 20, 0)), (*on_ring(turn, 114), 22 + number), size)
    bench.put(moved(slot, (0, 0, -38), (0, 90, 0)), (0, -98, 30), 0.64, (-6, 0, 0))
