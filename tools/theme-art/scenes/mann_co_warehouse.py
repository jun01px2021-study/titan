"""The Mann Co. warehouse: a long aisle between racks full of crates, windows
high above them, lamps on long cables. Three crates open. Refs #1836.

The hall is built here, of the walls and floors of mvm_mannhattan and of the
game's own crates. x goes along the aisle, y to the left, z up."""

import math

import numpy as np

import packs
from bench import Look, around, bench_view
from tf_places import angles

PACKS = ("map-mvm_mannhattan", "cast-mann-co-warehouse")

HALL = {"eye": [0, 10, 128], "yaw": 0, "pitch": -5}
AISLE = {"eye": [-150, 20, 124], "yaw": 0, "pitch": -1.5}
WALL, RACK, DEEP, LONG = 345, 215, 96, 2400  # half the hall, the racks, its end
FIRST, BAY, TIER, TIERS = 500, 200, 112, 4  # of the racks
SILL, HEAD, EAVES, RIDGE = 540, 760, 800, 980

# The three crates that open: (place, turned by, how large).
SIZE = 3.1
OPEN = {"a": ((400, 262, 14), 205), "b": ((402, -248, 28), 160), "c": ((960, 30, 14), 176)}
# How far the lid is up in each picture of it, in degrees.
LIDS = (0, 7, 19, 36, 54, 67, 74)
SUN = (242, 52)  # which way it shines and how steep
LAMPS = (420, 820, 1220, 1620, 2020)  # along the aisle
HUNG, CABLE, SWING = 790, 270, 50  # where the cables end; how far a lamp goes

# "behind": each lid is drawn alone, with the hall around it (render.py).
_LIDS = {"layers": [f"lid-{number}" for number in range(len(LIDS))], "behind": ["hall"]}
_STILL = {"layers": ["hall", "lid-0", f"lid-{len(LIDS) - 1}"], "behind": ["hall"]}
HATS = ("beanie", "sombrero", "crown", "viking", "fez", "tower")
HAT = (190, 170)
LAMP = (150, 300)
VIEWS = {
    "page": {**HALL, "fov": 78, "layers": ["hall"]},
    "banner": {**AISLE, "fov": 60, "layers": ["hall"]},
    "phone": {**HALL, "yaw": 3, "pitch": -4, "fov": 44, **_STILL},
    "tile": {**HALL, "yaw": 14, "fov": 58, **_STILL},
    "page-lids": {**HALL, "fov": 78, "size": (2073, 1296), "over": 1.08, **_LIDS},
    "banner-lids": {**AISLE, "fov": 60, "size": (1728, 432), "over": 1.08, **_LIDS},
    "frame": bench_view("frame", 0),
    "hats": bench_view("hats", 1, HAT[0] * len(HATS), HAT[1], sharp=2),
    "lamp": bench_view("lamp", 2, *LAMP, sharp=2),
}

IRON = Look("#4a4642", dark="#201d1b", rough=0.5, metal=0.7, bump=0.6, grain=6)
STEEL = Look("#9a9b9c", dark="#5a5654", rough=0.35, metal=0.8, bump=0.3, grain=12)
WOOD = Look("#a5784f", dark="#6d4a2e", rough=0.8, bump=0.9, grain=7)
PALE = Look("#b98f63", dark="#805a39", rough=0.8, bump=0.9, grain=6)
BULB = Look("#ffffff", glow=1, group="bulb")

LOOK = {
    "night": ({"sky": ("#4a6da8", 1.2), "air": ("#4a6da8", 0.15), "sun": ("#8fb4f0", 0.1), "swing-l": ("#ffb35c", 0.5), "swing-r": ("#ffb35c", 0.5), "glow": ("#ffb070", 1), "gold-a": ("#ffc850", 1), "gold-b": ("#ffc850", 1), "gold-c": ("#ffc850", 1), "front": ("#b8cbe8", 0), "bulb": ("#ffd9a0", 1)}, [(0, "#0a1424"), (1, "#1c3350")]),
    "day": ({"sky": ("#dfe9ee", 1.6), "air": ("#e8eef0", 0.6), "sun": ("#ffe2b0", 1), "swing-l": ("#ffe8cc", 0), "swing-r": ("#ffe8cc", 0), "glow": ("#ffb070", 0.7), "gold-a": ("#ffc850", 0.4), "gold-b": ("#ffc850", 0.4), "gold-c": ("#ffc850", 0.4), "front": ("#ffffff", 0), "bulb": ("#ffffff", 1)}, [(0, "#a9c3d6"), (1, "#e6ebea")]),
}


def build(stage):
    from made import Bench

    walls = packs.load("map-mvm_mannhattan")
    cast = packs.load("cast-mann-co-warehouse")
    stage.add("hall", join(shell(walls) + racks(walls)))
    for turn, aside in ((-1, WALL / 2), (1, -WALL / 2)):
        lean = math.degrees(math.atan2(RIDGE - EAVES, WALL)) * turn
        roof = block(walls, "wood/wood_bridge001", (LONG + 600, math.hypot(WALL, RIDGE - EAVES) + 24, 10), 256)
        stage.add("hall", roof, (LONG / 2 - 100, aside, (EAVES + RIDGE) / 2 + 4), (0, 0, lean))
    stage.add("hall", join(goods(cast)))
    for name, (at, turn) in OPEN.items():
        stage.add("hall", body(cast), at, (0, turn, 0), SIZE)
        stage.lamp(f"gold-{name}", (at[0], at[1], at[2] + 45), 90, 14)
        stage.lamp(f"gold-{name}", (at[0], at[1], at[2] + 125), 110, 24)
        for number, up in enumerate(LIDS):
            stage.add(f"lid-{number}", lid(cast, up), at, (0, turn, 0), SIZE)

    stage.sky()
    stage.sun("sun", yaw=SUN[0], pitch=SUN[1], soft=0.6, strength=9)
    # What the open doors behind the viewer let in, and the pale roof.
    stage.lamp("air", (-160, 0, 420), 2600, 160)
    stage.lamp("air", (1100, 0, 700), 2600, 160)
    for along in LAMPS:
        for group, side in (("swing-l", SWING), ("swing-r", -SWING)):
            tip = math.degrees(math.asin(side / CABLE))
            stage.spot(group, (along, side, HUNG - CABLE - 6), 90, 90 - tip, 138, 2100, 10, 0.5)
    # Only for the benches: from the viewer's left.
    stage.sun("front", yaw=330, pitch=34, soft=8, strength=3.0)

    hats(Bench(stage, "hats", 1), cast)
    lamp(Bench(stage, "lamp", 2), cast)
    frame(Bench(stage, "frame", 0), cast)


# --- meshes ----------------------------------------------------------------------


def moved(mesh, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
    """The triangles somewhere else; `scale` is one number or one an axis."""
    out, spin = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS}), angles(turn)
    out.place = (mesh.place * np.float32(scale) @ spin.T + at).astype(np.float32)
    out.normal = (mesh.normal / np.float32(scale) @ spin.T).astype(np.float32)
    return out


def join(meshes):
    """Meshes of one pack as one."""
    arrays = {key: np.concatenate([getattr(mesh, key) for mesh in meshes]) for key in packs.KEYS}
    return packs.Mesh(meshes[0].pack, arrays)


def block(pack, what, size, repeat, at=(0, 0, 0), along=False):
    """A box of one of the map's materials, standing on the middle of its
    foot: (long, across, tall). `along` lays the picture along the aisle."""
    number = next(i for i, m in enumerate(pack.materials) if m["path"].endswith(what))
    half, faces = np.array(size) / 2, []
    for axis in range(3):
        one, two = (axis + 1) % 3, (axis + 2) % 3
        for side in (-1, 1):
            corners = np.zeros((4, 3))
            corners[:, axis] = side * half[axis]
            corners[:, one] = np.array([-1, 1, 1, -1]) * half[one] * side
            corners[:, two] = np.array([-1, -1, 1, 1]) * half[two]
            normal = np.eye(3)[axis] * side
            corners += np.array(at) + (0, 0, half[2])
            flat = {0: (1, 2), 1: (0, 2), 2: (0, 1) if along else (1, 0)}[axis]
            uv = corners[:, flat] / repeat * (1, -1)
            faces += [(corners[list(o)], np.tile(normal, (3, 1)), uv[list(o)]) for o in ((0, 1, 2), (0, 2, 3))]
    count = len(faces)
    place, normal, uv = (np.array([face[i] for face in faces], np.float32) for i in range(3))
    arrays = {"place": place, "normal": normal, "uv": uv, "blend": np.zeros((count, 3), np.float32)}
    arrays |= {"material": np.full(count, number, np.int32), "part": np.zeros(count, np.int32)}
    return packs.Mesh(pack, arrays)


# --- the hall -----------------------------------------------------------------------


def shell(walls):
    """Floor, walls with their high windows, the far wall with its door, and
    the beams under the roof."""
    out = []

    def add(what, size, at, repeat=256, along=False):
        out.append(block(walls, what, size, repeat, at, along))

    middle, whole, brick = LONG / 2 - 100, LONG + 600, "brick/brickwall002b"
    add("concrete/concretefloor006a", (whole, 2 * WALL, 10), (middle, 0, -10), 300)
    for side in (-1, 1):
        y = side * (WALL + 10)
        add(brick, (whole, 20, SILL), (middle, y, 0))
        add(brick, (whole, 20, EAVES - HEAD + 10), (middle, y, HEAD))
        add("concrete/concretewall009", (whole, 32, 14), (middle, y, SILL - 7), 128)
        add("signs/hazard_yellow001_decal", (whole, 9, 0.6), (middle, side * (RACK - 16), 0), 64, True)
        for x in np.arange(-300, LONG, BAY):
            add(brick, (44, 20, HEAD - SILL), (x, y, SILL))
            for bar in (50, 100, 150):
                add("metal/ibeam001b", (5, 6, HEAD - SILL), (x + bar, y, SILL), 128)
            for bar in (73, 146):
                add("metal/ibeam001b", (BAY, 5, 5), (x + 100, y, SILL + bar), 128)
            add("wood/wood_floor001", (18, 16, EAVES), (x, side * (WALL - 8), 0), 128)
    # The far wall: a rolling door under the sign, three windows above it.
    add(brick, (20, 2 * WALL, SILL), (LONG + 10, 0, 0))
    add(brick, (20, 2 * WALL, RIDGE - HEAD), (LONG + 10, 0, HEAD))
    for y in (-WALL, -115, 115, WALL):
        add(brick, (20, 44, HEAD - SILL), (LONG + 10, y, SILL))
    for y in np.arange(-300, 310, 60):
        add("metal/ibeam001b", (6, 5, HEAD - SILL), (LONG + 10, y, SILL), 128)
    for z in (73, 146):
        add("metal/ibeam001b", (5, 2 * WALL, 5), (LONG + 10, 0, SILL + z), 128)
    add("metal/metaldoor001", (8, 250, 250), (LONG - 4, 0, 0), 128)
    add("concrete/concretewall009", (16, 290, 20), (LONG - 8, 0, 250), 128)
    for x in np.arange(-100, LONG, BAY):
        add("wood/wood_floor001", (16, 2 * WALL, 20), (x, 0, HUNG), 128)
        add("wood/wood_floor001", (12, 12, RIDGE - HUNG), (x, 0, HUNG), 128)
        for side in (-1, 1):
            add("wood/wood_floor001", (12, 12, 80), (x, side * 150, HUNG), 128)
    return out


def racks(walls):
    """Blue posts and orange beams with boards on them, on both sides."""
    out = []
    for side in (-1, 1):
        for x in np.arange(FIRST, LONG + 1, BAY):
            for y in (RACK, RACK + DEEP):
                post = (x, side * y, 0)
                out.append(block(walls, "concrete/concretewall003b", (8, 8, TIERS * TIER - 40), 190, post))
            for z in range(40, TIERS * TIER - 60, 56):
                out.append(block(walls, "concrete/concretewall003b", (3, DEEP, 4), 190, (x, side * (RACK + DEEP / 2), z)))
        long = LONG - FIRST
        for tier in range(1, TIERS):
            high = tier * TIER
            for y in (RACK, RACK + DEEP):
                beam = (FIRST + long / 2, side * y, high - 14)
                out.append(block(walls, "soho/computerwall003", (long, 5, 12), 256, beam))
            deck = (FIRST + long / 2, side * (RACK + DEEP / 2), high - 2)
            out.append(block(walls, "wood/wood_floor003", (long, DEEP, 3), 128, deck))
    return out


# --- crates -------------------------------------------------------------------------

BACK = -25.2  # the crate of the game is only its front half: the hinge is here
TOP = 26.8


def on_crate(name, local):
    """Where a place of the crate `name` is in the hall."""
    at, turn = OPEN[name]
    return angles((0, turn, 0)) @ (np.array(local, float) * SIZE) + at


def lid_box(name):
    """The corners of the space its lid moves in."""
    return [on_crate(name, (x, y, z)) for x in (BACK + 7, 18) for y in (-23, 23) for z in (TOP - 1, TOP + 37)]


def body(cast):
    """The whole crate without a lid: the model and itself from behind."""
    half = cast.mesh("crate")
    return moved(join([half, moved(half, (BACK + 8, 0, 0), (0, 180, 0))]), (8.6, 0, 0))


def lid(cast, up=0.0):
    """Its front board, laid flat on top and lifted by `up` degrees."""
    half = cast.mesh("crate")
    middle = half.middle
    board = half.pick((middle[:, 0] > 7.2) & (np.abs(middle[:, 1]) < 20.4) & (np.ptp(half.place[..., 0], 1) < 1))
    x, y, z = np.moveaxis(board.place, -1, 0)
    turn = math.radians(up)
    ahead, high = (25.7 - z) * 1.4 - 0.4, (x - 7.2) * 2.2
    flat = moved(board)
    flat.place = np.stack([BACK + ahead * math.cos(turn) - high * math.sin(turn) + 8.6, y * 1.07, TOP + ahead * math.sin(turn) + high * math.cos(turn)], -1).astype(np.float32)
    normal = np.moveaxis(board.normal, -1, 0)
    ahead, high = -normal[2], normal[0]
    flat.normal = np.stack([ahead * math.cos(turn) - high * math.sin(turn), normal[1], ahead * math.sin(turn) + high * math.cos(turn)], -1)
    return flat


# What lies on the racks: how wide and tall it is, how large, how often.
KINDS = {
    "crate": (43 * 2.15, 27.5 * 2.15, 2.15, 6),
    "crate-wood": (82, 78, 1.0, 2),
    "crate-old": (88, 88, 0.86, 2),
    "crate-tall": (66, 94, 0.8, 1),
    "case-large": (90, 46, 1.0, 1.5),
    "case-small": (48, 46, 1.0, 1),
}


def goods(cast):
    """The racks full of crates, no two alike, and what stands on the floor."""
    random = np.random.default_rng(1836)
    made = {name: grounded(cast.mesh(name)) for name in KINDS if name != "crate"}
    made["crate"] = join([body(cast), lid(cast)])
    pallet, out = grounded(cast.mesh("pallet")), []
    names = list(KINDS)
    chance = np.array([KINDS[name][3] for name in names])

    def put(name, x, y, z, yaw, scale=None):
        out.append(moved(made[name], (x, y, z), (0, yaw, 0), scale or KINDS[name][2]))

    for side in (-1, 1):
        for bay in np.arange(FIRST, LONG - 1, BAY):
            for tier in range(TIERS):
                floor, right = tier * TIER + (2 if tier else 11), 10.0
                if not tier:
                    out += [moved(pallet, (bay + x, side * (RACK + 47), 0), (0, 90, 0), 0.95) for x in (54, 146)]
                while right < BAY - 50:
                    name = names[random.choice(len(names), p=chance / chance.sum())]
                    wide, tall, *_ = KINDS[name]
                    if right + wide > BAY - 6:
                        break
                    x, y = bay + right + wide / 2, side * (RACK + 47 + random.uniform(-5, 5))
                    put(name, x, y, floor, -90 * side + random.uniform(-5, 5))
                    if tall < 50 and random.random() < 0.45:
                        put("case-small", x, y, floor + tall, -90 * side + random.uniform(-14, 14))
                    right += wide + random.uniform(4, 14)
    for at, turn in OPEN.values():
        for high in range(0, at[2], 14):
            out.append(moved(pallet, (at[0], at[1], high), (0, turn + 90, 0), 1.25))
    put("crate-wood", 640, 150, 0, 170, 1.05)
    put("crate", 640, 150, 81, 190, 2.0)
    put("crate-old", 760, -150, 0, 12, 0.95)
    put("case-large", 640, -165, 0, 160, 1.1)
    put("case-small", 645, -160, 51, 175, 1.1)
    put("crate", 1270, 110, 0, 170, 2.6)
    put("crate-tall", 1400, -130, 0, 20, 1.0)
    out.append(moved(grounded(cast.mesh("fork-lift")), (1010, 135, 0), (0, 205, 0), 1.15))
    sign = cast.mesh("sign")
    sign = sign.pick(sign.place[..., 1].min(1) > 21)
    # Small enough to hang whole between the last posts of the racks.
    out.append(moved(sign, (LONG - 40, 17, 262), (0, 90, 0), 0.76))
    return out


def grounded(mesh):
    places = mesh.place.reshape(-1, 3)
    low, high = places.min(0), places.max(0)
    return moved(mesh, (-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, -low[2]))


# --- what the canvas draws --------------------------------------------------------------


# How each hat is turned to the viewer, and how large it is on its cell.
WORN = {"beanie": (150, 11.5), "sombrero": (165, 5.8), "crown": (160, 12.5), "viking": (165, 8.6), "fez": (155, 11), "tower": (150, 8.8)}


def hat(cast, name):
    mesh = cast.mesh(f"hat-{name}")
    if name == "fez":  # it comes with dark glasses
        mesh = mesh.pick(mesh.place[..., 2].max(1) > 79.4)
    return grounded(mesh)


def hats(bench, cast):
    for number, name in enumerate(HATS):
        yaw, scale = WORN[name]
        at = ((number - (len(HATS) - 1) / 2) * HAT[0], -HAT[1] / 2 + 16)
        bench.put(moved(hat(cast, name), turn=(0, yaw, 0)), at, scale, (-9, 0, 0))


def lamp(bench, cast):
    """A lamp from below, its cable cut where the canvas goes on with it."""
    mesh = cast.mesh("lamp")
    bench.put(moved(mesh), (0, -60), 3.6, (-17, 0, 0))
    bench.disc(30, 6, BULB, (0, -66, -8))


# --- the frame ----------------------------------------------------------------------------


def on_ring(turn, radius):
    spin = math.radians(turn)
    return radius * math.sin(spin), radius * math.cos(spin)


def frame(bench, cast):
    """A ring of crate boards held by iron straps; at its foot a crate is
    open, a hat above it."""
    bench.ring(113, 15, IRON, flat=0.5)
    for number in range(18):
        turn = number * 20 + 10
        bench.box((37, 17, 12), PALE if number % 2 else WOOD, (*on_ring(turn, 113), 3), turn, bevel=1.4)
        for aside in (-5.6, 5.6):
            bench.disc(1.5, 2, IRON, (*on_ring(turn + aside, 116), 10), sides=12, bevel=0.3)
    bench.ring(103.5, 4, IRON)
    for right, up, turn in around(6, 113, 0):
        if turn == 180:
            continue
        bench.box((13, 23, 17), IRON, (right, up, 4), turn, bevel=1.6)
        for high in (106, 120):
            bench.disc(2.2, 3, STEEL, (*on_ring(turn, high), 13), sides=6, bevel=0.4)
    tip = (-14, 0, 0)
    bench.put(moved(join([body(cast), lid(cast, 74)]), turn=(0, 184, 0)), (0, -121, 28), 1.05, tip)
    bench.box((40, 4, 20), BULB, (0, -97, 26), bevel=0)
    bench.put(moved(hat(cast, "beanie"), turn=(0, 150, 0)), (0, -95, 29), 2.9, tip)
