"""A dodgeball court: a rocket launcher in the middle, RED's half on the left
and BLU's on the right, Pyros on both who blow its rockets back, and the other
classes on a catwalk behind the fence. Refs #1836.

The game has no map for this, so the court is built here, of the walls and
floors of cp_foundry and of the game's own models. x goes to the right, y away
from the viewer, z up.
"""

import math

import numpy as np

import packs
from bench import Look, around, bench_view
from scenes.mann_co_warehouse import block, grounded, join, moved, on_ring

PACKS = ("map-cp_foundry", "cast-dodgeball-court")

EYE = (0, -380, 128)  # of every view: so one picture of a Pyro fits them all
HALF, DEEP = 520, 640  # the court goes from -HALF to HALF, from 0 to DEEP
MID = 430  # how far back the launcher stands
WALK = (752, 84)  # the catwalk: how far back, how high
WALL = 900  # the two foundries behind it
RED, BLU = (-200, 112), (204, 124)  # where the two Pyros stand
FACES = {"red": -14, "blu": 194}
SUN = (24, 17)  # which way it shines by day and how steep
POLES = ((-452, 716), (452, 716))  # the floodlights
LAMP = 318  # how high they are
# Where the last rocket ends: at BLU's feet, or between the two.
BOOM = {"boom": (160, 112, 40), "clash": (14, 210, 70)}

# How a Pyro blows a rocket back: how low, how far forward, how far round.
POSES = (
    (0, 0, 0),
    (0.15, 2, 2),
    (0.4, -6, 14),
    (0.75, -13, 26),
    (0.6, 6, 6),
    (0.4, 21, -13),
    (0.3, 11, -8),
    (0.2, -5, 0),
    (0.3, -26, 14),
    (0.6, -13, 6),
)

LOOKS = {"eye": list(EYE), "yaw": 90, "pitch": 5}
_LAYERS = {"layers": ["far", "hall", "stand"]}


def aimed(spot):
    x, y = spot[0] - EYE[0], spot[1] - EYE[1]
    return {"eye": list(EYE), "yaw": math.degrees(math.atan2(y, x)), "pitch": 9.5, "fov": 17, "size": (960, 840), "behind": ["hall"]}


VIEWS = {
    "page": {**LOOKS, "fov": 50, **_LAYERS},
    "banner": {**LOOKS, "yaw": 93, "pitch": 6.8, "fov": 64, **_LAYERS},
    "phone": {**LOOKS, "pitch": 13, "fov": 50, **_LAYERS},
    "tile": {**LOOKS, "pitch": 6.5, "fov": 50, **_LAYERS},
    "red": {**aimed(RED), "layers": [f"red-{i}" for i in range(len(POSES))]},
    "blu": {**aimed(BLU), "layers": [f"blu-{i}" for i in range(len(POSES))]},
    "rocket": bench_view("rocket", 1, 240, 80),
    "frame": bench_view("frame", 0),
}

STEEL = Look("#8e8f90", dark="#55504c", rough=0.4, metal=0.8, bump=0.3, grain=10)
IRON = Look("#4a4642", dark="#201d1b", rough=0.5, metal=0.7, bump=0.6, grain=6)
REDS = Look("#a8382c", dark="#6b2620", rough=0.5, metal=0.2, bump=0.4, grain=9)
BLUES = Look("#41719a", dark="#2a4b69", rough=0.5, metal=0.2, bump=0.4, grain=9)
YELLOW = Look("#d9a02c", dark="#8f6718", rough=0.5, metal=0.1, bump=0.3, grain=9)
BLACK = Look("#26231f", dark="#151311", rough=0.6, bump=0.2, grain=9)
BULB = Look("#ffffff", glow=1, group="bulb")

LOOK = {
    "night": ({"sky": ("#4a6da8", 0.4), "sun": ("#8fb4f0", 0), "flood": ("#dce9ff", 1), "red": ("#ff6a48", 1), "blu": ("#58a4ff", 1), "walk": ("#ffb35c", 1), "boom": ("#ff9a3c", 0), "clash": ("#ff9a3c", 0), "glow": ("#ffffff", 1), "front": ("#ffffff", 0), "bulb": ("#ffe0b0", 1)}, [(0, "#0a1424"), (1, "#2b4a72")]),
    "day": ({"sky": ("#c9d6ea", 1), "sun": ("#ffc88a", 1), "flood": ("#ffffff", 0), "red": ("#ffffff", 0), "blu": ("#ffffff", 0), "walk": ("#ffcf90", 0.4), "boom": ("#ff9a3c", 0), "clash": ("#ff9a3c", 0), "glow": ("#ffffff", 1), "front": ("#ffffff", 0), "bulb": ("#ffffff", 1)}, [(0, "#6f93bd"), (1, "#f6c486")]),
}


def build(stage):
    works = packs.load("map-cp_foundry")
    cast = packs.load("cast-dodgeball-court")
    stage.add("hall", join([*court(works), *middle(works), *catwalk(works)]))
    stage.add("hall", join([*things(cast), *fans(cast), *others(cast)]))
    stage.add("far", join(foundries(works)))
    stage.add("far", join(skyline(cast)))
    for side, spot in (("red", RED), ("blu", BLU)):
        for number, pose in enumerate(POSES):
            stage.add(f"{side}-{number}", pyro(cast, side, *pose), (*spot, 0), (0, FACES[side], 0))
        stage.add("stand", pyro(cast, side, *POSES[0]), (*spot, 0), (0, FACES[side], 0))

    stage.sky()
    stage.sun("sun", yaw=SUN[0], pitch=SUN[1], soft=0.6, strength=7)
    for x, y in POLES:
        yaw = math.degrees(math.atan2(240 - y, -x * 0.45))
        stage.spot("flood", (x, y - 26, LAMP), yaw, 30, 100, 9000, 9, 0.5)
        # The two behind the viewer.
        stage.spot("flood", (x * 1.1, -520, 420), math.degrees(math.atan2(820, -x * 1.3)), 24, 80, 8500, 9, 0.5)
    stage.lamp("red", (-400, WALL - 60, 250), 1300, 14)
    stage.lamp("blu", (400, WALL - 60, 250), 1300, 14)
    stage.lamp("red", (-700, 300, 160), 1500, 40)
    stage.lamp("blu", (700, 300, 160), 1500, 40)
    for x in SHADES:
        stage.spot("walk", (x, WALK[0] + 20, 193), 90, 90, 140, 260, 5, 0.7)
    for name, place in BOOM.items():
        stage.lamp(name, place, 2600, 20)
    # Only for the benches: from the viewer's left.
    stage.sun("front", yaw=330, pitch=34, soft=8, strength=3.0)
    from made import Bench

    frame(Bench(stage, "frame", 0), cast)
    Bench(stage, "rocket", 1).put(moved(cast.mesh("rocket"), turn=(0, -90, 0)), (0, 0), 5.4, (0, 0, 0))


# --- colours and flat things -----------------------------------------------------------


def dyed(pack, what, tint):
    """The name of a copy of a material in another colour."""
    name = f"{what}-{tint.strip('#')}"
    if not any(held["path"].endswith(name) for held in pack.materials):
        first = next(held for held in pack.materials if held["path"].endswith(what))
        pack.materials.append({**first, "path": name, "tint": tint})
    return name


def flat(pack, what, size, at, turn=(0, 0, 0)):
    """One whole picture on a board: wide and tall, seen from the front (y
    towards the viewer), then turned and put on its middle."""
    number = next(i for i, held in enumerate(pack.materials) if held["path"].endswith(what))
    wide, tall = size[0] / 2, size[1] / 2
    corners = np.array([(-wide, 0, -tall), (wide, 0, -tall), (wide, 0, tall), (-wide, 0, tall)])
    spots = np.array([(0, 1), (1, 1), (1, 0), (0, 0)])
    order = np.array([(0, 1, 2), (0, 2, 3)])
    arrays = {"place": corners[order].astype(np.float32), "uv": spots[order].astype(np.float32)}
    arrays |= {"normal": np.tile(np.float32((0, -1, 0)), (2, 3, 1)), "blend": np.zeros((2, 3), np.float32)}
    arrays |= {"material": np.full(2, number, np.int32), "part": np.zeros(2, np.int32)}
    return moved(packs.Mesh(pack, arrays), at, turn)


DOWN = (0, 0, -90)  # a flat thing on the floor


# --- the court --------------------------------------------------------------------------------

GROUND, SMOOTH = "concrete/concretefloor007", "concrete/concretewall013"
PALE, TREAD, BEAM = "metal/wall014d", "metal/imetal005", "metal/ibeam001b"
HAZARD = "signs/hazard_yellow001"


def court(works):
    """The floor in two colours, its lines, and the marks of old rockets."""
    white = dyed(works, PALE, "#fff1dc")
    halves = (dyed(works, SMOOTH, "#d2583f"), dyed(works, SMOOTH, "#4f8fc4"))
    out = [block(works, GROUND, (3200, 2300, 10), 256, (0, 500, -10))]
    for side, tone in zip((-1, 1), halves):
        out.append(block(works, tone, (HALF, DEEP, 1.2), 300, (side * HALF / 2, DEEP / 2, 0)))
        out.append(block(works, white, (7, DEEP + 7, 0.5), 128, (side * HALF, DEEP / 2, 1.2)))
        # The line a Pyro stays behind.
        out.append(block(works, white, (5, DEEP, 0.4), 128, (side * 262, DEEP / 2, 1.2)))
    for y in (0, DEEP):
        out.append(block(works, white, (HALF * 2, 7, 0.5), 128, (0, y, 1.2)))
    out.append(block(works, white, (7, DEEP, 0.45), 128, (0, DEEP / 2, 1.2)))
    out += ring(works, white, 128, 6, 0.6)
    for x, y, wide in ((-86, 336, 84), (330, 548, 96), (-404, 470, 90)):
        out.append(flat(works, "overlays/stain016", (wide, wide), (x, y, 2.2), (0, x, -90)))
    return out


def ring(works, what, radius, wide, high, low=1.2, steps=60):
    long = 2 * math.pi * radius / steps * 1.04
    for number in range(steps):
        turn = 360 * number / steps
        right, up = on_ring(turn, radius)
        yield moved(block(works, what, (long, wide, high), 128), (right, MID + up, low), (0, -turn, 0))


def middle(works):
    """What the launcher stands on: a round block with a striped edge, and
    its mast."""
    out = []
    for number in range(24):
        # Twelve blocks across each other make a round one.
        if number < 12:
            out.append(moved(block(works, SMOOTH, (118, 15.6, 16), 200), (0, MID, 1), (0, number * 15, 0)))
        right, up = on_ring(number * 15, 60)
        out.append(moved(flat(works, HAZARD, (15.9, 9), (0, 0, 0)), (right, MID + up, 10), (0, 180 - number * 15, 0)))
    out += list(ring(works, BEAM, 59, 5, 3, 16, 24))
    out.append(block(works, BEAM, (22, 22, 36), 64, (0, MID, 17)))
    out.append(block(works, TREAD, (34, 34, 6), 64, (0, MID, 17)))
    for side in (-1, 1):
        out.append(block(works, BEAM, (16, 5, 40), 64, (0, MID + side * 24, 48)))
    out.append(block(works, BEAM, (20, 53, 7), 64, (0, MID, 46)))
    return out


# --- behind the court ----------------------------------------------------------------------------

SHADES = (-420, -210, 0, 210, 420)


def catwalk(works):
    """Where the others look on: a deck of tread plate on beams, and the
    poles of the floodlights."""
    back, high = WALK
    out = [
        block(works, TREAD, (1240, 74, 5), 96, (0, back + 24, high - 5)),
        block(works, HAZARD, (1240, 2, 8), 64, (0, back - 14, high - 7), True),
        block(works, BEAM, (1240, 8, 12), 128, (0, back + 56, high - 17), True),
    ]
    for x in range(-600, 601, 200):
        out.append(block(works, BEAM, (10, 10, high - 5), 128, (x, back - 6, 0)))
        out.append(block(works, BEAM, (10, 10, 128 + high), 128, (x, back + 58, 0)))
    out.append(block(works, BEAM, (1240, 8, 10), 128, (0, back + 58, high + 124), True))
    for x, y in POLES:
        out.append(block(works, BEAM, (13, 13, LAMP + 14), 128, (x, y, 0)))
        out.append(block(works, BEAM, (112, 9, 9), 128, (x, y - 4, LAMP), True))
        out.append(block(works, HAZARD, (20, 20, 34), 64, (x, y, 0)))
    return out


def foundries(works):
    """RED's building on the left, BLU's on the right, open between them."""
    red, blue, grey = "metal/wall014d_harbor", "metal/wall016_harbor", "concrete/concretewall009"
    out = []

    def add(what, size, at, repeat=256, along=False):
        out.append(block(works, what, size, repeat, at, along))

    for side, wall, high in ((-1, red, 330), (1, blue, 350)):
        x = side * 620
        add(wall, (880, 300, high), (x, WALL + 150, 0))
        add(grey, (884, 306, 64), (x, WALL + 150, 0))
        add(BEAM, (900, 316, 14), (x, WALL + 150, high), 128, True)
        add(BEAM, (884, 306, 8), (x, WALL + 150, 64), 128, True)
        # A higher part behind.
        add(wall, (420, 260, high + 130), (x + side * 140, WALL + 420, 0))
        add(BEAM, (436, 276, 14), (x + side * 140, WALL + 420, high + 130), 128, True)
        for step in range(5):
            add(BEAM, (12, 6, high), (side * (186 + step * 217), WALL - 3, 0), 128)
    # A wall between them, lower.
    add("brick/brickwall002b", (380, 20, 150), (0, WALL + 210, 0))
    add(BEAM, (380, 26, 8), (0, WALL + 210, 150), 128, True)
    return out


def skyline(cast):
    """Stacks and blast furnaces far behind, large ones."""
    out = []
    for name, x, y, yaw, scale in (("furnace", -70, 2500, 20, 5.0), ("stack", 210, 2300, 0, 11.5), ("stack", 330, 2500, 0, 12.5), ("ovens", 90, 2900, 70, 6.5), ("stack", -330, 2100, 0, 12), ("tower", 40, 1500, 30, 1.0)):
        out.append(moved(grounded(cast.mesh(name)), (x, y, 0), (0, yaw, 0), scale))
    out.append(moved(cast.mesh("sign-red"), (-352, WALL - 6, 262), (0, -90, 0), 0.62))
    out.append(moved(cast.mesh("sign-blu"), (352, WALL - 14, 249), (0, -90, 0), 0.61))
    return out


def things(cast):
    out = []

    def put(name, at, yaw=0, scale=1.0, turn=(0, 0), low=True):
        mesh = grounded(cast.mesh(name)) if low else cast.mesh(name)
        out.append(moved(mesh, at, (turn[0], yaw, turn[1]), scale))

    # The launcher, too large for anyone's shoulder.
    put("launcher", (4, MID, 92), 180, 2.5, (-52, 0), low=False)
    for number in range(5):
        x = (number - 2) * 256
        put("fence-low", (x, 694, 0), 0, 1.0)
    for side in (-1, 1):
        for number in range(3):
            put("fence", (side * (HALF + 36), 150 + number * 238, 0), 90, 0.92)
    for number in (-1, 0, 1):
        put("rail", (number * 440, WALK[0] - 10, WALK[1]), 90, 1.0)
    for x in SHADES:
        put("shade", (x, WALK[0] + 60, 204), 0, 0.8, low=False)
    for x, y in POLES:
        yaw = math.degrees(math.atan2(240 - y, -x * 0.45))
        for aside in (-40, 0, 40):
            put("floodlight", (x + aside, y - 20, LAMP - 8), yaw, 1.7, (24, 0), low=False)
        put("speaker", (x - math.copysign(14, x), y - 12, 200), -90 + math.copysign(20, -x), 1.1, low=False)
    for side, name in ((-1, "flag-red"), (1, "flag-blu")):
        for x in (142, 590):
            put(name, (side * x, WALK[0] - 34, 214), -90, 0.62, low=False)
    # Near the viewer, at the sides.
    for side in (-1, 1):
        put("cone", (side * 128, -16, 0), 20, 0.7)
        put("crate", (side * 590, 330, 0), side * 8, 1.0)
        put("locker", (side * 600, 520, 0), -90 - side * 40, 1.1)
    put("crate", (-606, 210, 0), 30, 0.8)
    put("block", (596, 210, 0), 70, 0.8)
    put("ball", (98, -22, 0), 215, 0.5)
    return out


def upright(mesh):
    """The poses of the players lie on their side: y is up in them."""
    turn = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], np.float32)
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    out.place, out.normal = mesh.place @ turn.T, mesh.normal @ turn.T
    return out


def footed(mesh):
    return moved(mesh, (0, 0, -float(mesh.place[..., 2].min())))


def fans(cast):
    """The others on the catwalk; RED's on the left."""
    rows = (("heavy", -452), ("medic", -352), ("scout", -262), ("engineer", -170), ("scout-blu", 92), ("sniper", 176), ("demo", 282), ("soldier", 376), ("engineer-blu", 470))
    for number, (name, x) in enumerate(rows):
        mesh = footed(upright(cast.mesh(f"fan-{name}")))
        yield moved(mesh, (x, WALK[0] + 14 + 8 * (number % 2), WALK[1]), (0, -90 - x * 0.05, 0))


def others(cast):
    """More Pyros, farther back: two at the launcher, two on the run."""
    for side, pose, x, y, yaw in (("red", "crouch", -112, 500, 8), ("blu", "stand", 118, 520, 184), ("red", "run", -252, 560, 14), ("blu", "run", 262, 588, 172)):
        body = join([upright(cast.mesh(f"{side}-{pose}")), upright(cast.mesh(f"{side}-{pose}-gun"))])
        yield moved(footed(body), (x, y, 1.2), (0, yaw, 0))


# --- the two Pyros -------------------------------------------------------------------------------


def pyro(cast, side, low, lean, turn):
    """One pose between standing and crouching, bent and turned over the
    hips; the boots stay where they are."""
    body = []
    for part in ("", "-gun"):
        one, two = (upright(cast.mesh(f"{side}-{pose}{part}")) for pose in ("stand", "crouch"))
        one.place = one.place * (1 - low) + two.place * low
        one.normal = one.normal * (1 - low) + two.normal * low
        body.append(one)
    mesh, gun = body
    hip = 33 - 9 * low
    for one, share in ((mesh, None), (gun, 1.0)):
        if share is None:
            share = np.clip((one.place[..., 2] - hip) / 16, 0, 1)
            share = (share * share * (3 - 2 * share))[..., None]
        way = {}
        for key, base in (("place", np.float32((0, 0, hip))), ("normal", np.float32((0, 0, 0)))):
            way[key] = bent(getattr(one, key) - base, lean * share, turn * share) + base
        one.place, one.normal = way["place"].astype(np.float32), way["normal"].astype(np.float32)
    out = join([mesh, gun])
    return moved(out, (0, 0, 1.2 - float(mesh.place[..., 2].min())))


def bent(at, lean, turn):
    """Every corner leaned forward and turned by its own degrees."""
    lean, turn = np.radians(lean), np.radians(turn)
    x, y, z = at[..., :1], at[..., 1:2], at[..., 2:]
    x, z = x * np.cos(lean) + z * np.sin(lean), z * np.cos(lean) - x * np.sin(lean)
    return np.concatenate([x * np.cos(turn) - y * np.sin(turn), x * np.sin(turn) + y * np.cos(turn), z], -1)


# --- the frame ----------------------------------------------------------------------------------


def frame(bench, cast):
    """A ring half RED and half BLU, a striped band in it, lamps on it, and a
    rocket across its foot."""
    bench.ring(113, 17, IRON, flat=0.5)
    bench.ring(103.5, 4, STEEL)
    bench.ring(122.5, 4, STEEL)
    for number in range(36):
        turn = number * 10 + 5
        if 148 < turn < 212:
            continue
        look = BLUES if turn < 180 else REDS
        bench.box((17.5, 12, 8), look, (*on_ring(turn, 113), 5), turn, bevel=1.2)
    for right, up, turn in around(6, 113, 0):
        if turn == 180:
            continue
        bench.box((26, 23, 15), BLACK, (right, up, 5), turn, bevel=1.6)
        for aside in (-4.4, 4.4):
            bench.box((4.6, 23.4, 15.4), YELLOW, (*on_ring(turn + aside, 113), 5.2), turn, bevel=0.8)
        bench.disc(5.6, 3, STEEL, (right, up, 13), sides=6, bevel=0.5)
        bench.disc(3.8, 4, BULB, (right, up, 14), bevel=1.2)
    bench.put(moved(cast.mesh("rocket"), turn=(0, -90, 0)), (0, -112, 30), 3.6, (0, 0, 0))
