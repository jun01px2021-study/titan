"""Egypt Sandstorm: the pyramids and columns of cp_egypt_final, two stone jackals
that watch the storm come, palms in the wind and torches at night. Refs #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-cp_egypt_final",)

EYE = [-4539, -4691, -60]
HERO = [-5996, -3815]
STANDS = ["far", "land", "hero"]
VIEWS = {
    # One jackal stands in the right margin of the page, the big pyramid left.
    "page": {"eye": EYE, "yaw": 150, "pitch": -10, "fov": 75, "layers": [*STANDS, "guard", "palm-1", "palm-2", "palm-3"]},
    "banner": {"eye": EYE, "yaw": 150, "pitch": -3, "fov": 60, "layers": [*STANDS, "palm-4", "palm-5", "palm-6"]},
    "phone": {"eye": [-4950, -4480, -120], "yaw": 147.5, "pitch": -4, "fov": 31, "layers": [*STANDS, "palm-4", "palm-5"]},
    "tile": {"eye": [-4800, -4530, -90], "yaw": 152.5, "pitch": -2, "fov": 42, "layers": [*STANDS, "palm-4", "palm-5"]},
    "frame": bench_view("frame", 0),
    "slab": bench_view("slab", 1, 320, 80, sharp=3),
}

# (x, y, which way it turns, size) of every palm; the ground gives the height.
# They turn so that no leaf points at the camera, where it is only a black oval.
PALMS = {
    "palm-1": (-5536, -4790, 286, 1.0),
    "palm-2": (-6239, -4730, 146, 1.05),
    "palm-3": (-5075, -3440, 215, 1.05),
    "palm-4": (-6315, -4016, 259, 1.25),
    "palm-5": (-5984, -3576, 105, 0.92),
    "palm-6": (-5250, -3590, 230, 1.05),
}
PALM = 429
# (x, y, size, how bright) of the torches: two before the columns, one on the page.
TORCHES = ((-5869, -3714, 1.8, 1), (-5636, -3527, 1.8, 1), (-5207, -4740, 1.3, 0.5))
# The last one is a bowl on the broken column left of the page: its legs are in the stone.
PILLAR = -241
# Fire below the page's picture, at the feet of the guard: only its light shows.
LOW = (-4877, -4055, -235)
TORCH = 204
# Where each of them burns: (x, y, size, height), for the pictures.
FIRES = ((-5869, -3714, 1.8, -206), (-5636, -3527, 1.8, -210), (-5207, -4740, 1.3, -118))
# What would stand in the way: the map's own palms, a tent, two posts.
GONE = (371, 372, 373, 374, 428, 429, 430, 446, 601)
FENCE = ("barbed_wire", "grass_02", "wood_beam03")
STONE, SAND = "egypt/bumpy_wall_01", "sand_floor_blend_04"
# Narrow, and lower at the nose. By day they are dark holes in the stone.
EYES = ((54, 23, 236), (54, -23, 236))
EYE_SIZE, SLANT = (10, 5.4, 3.4), 0.3

ROCK = Look("#ecca92", dark="#cfa468", rough=0.85, bump=1.1, grain=16)
WORN = Look("#9a6c3a", dark="#6d4522", rough=0.9, bump=0.8, grain=9)
CUT = Look("#6e451f", dark="#4f2f14", rough=0.95, bump=0.4, grain=9)
# Fire burns behind the signs of the slab at night.
SIGN, GEM = Look("#ffffff", glow=1.0, group="signs"), Look("#ffffff", glow=1.0, group="gem")
GRAINS = Look("#f6d596", dark="#deb06a", rough=0.95, bump=0.9, grain=2.2)
GOLD = Look("#e0a83a", dark="#9a6414", rough=0.26, metal=0.95, bump=0.3)
TURQUOISE = Look("#1fa39c", dark="#0f6f74", rough=0.22, bump=0.25, grain=10)
LAPIS = Look("#1c4f86", dark="#12335c", rough=0.25, bump=0.2)

LOOK = {
    "night": ({"sky": ("#2f8088", 0.62), "sun": ("#3d8f98", 0.12), "rim": ("#8fe0dc", 0.5), "torch": ("#ff9a3c", 0.2), "low": ("#ff9a3c", 0.2), "eyes": ("#ffc04a", 0.4), "signs": ("#ff8a2c", 1.0), "gem": ("#3cf0dc", 1.0)}, [(0, "#0b2a33"), (1, "#1e6f78")]),
    "day": ({"sky": ("#deb280", 0.5), "sun": ("#ffd79a", 1.0), "rim": ("#ffe9c0", 0.8), "face": ("#ffdca4", 0.5), "torch": ("#ff9a3c", 0.02), "eyes": ("#4a2a12", 0.02), "signs": ("#4f2f14", 0.5), "gem": ("#1fa39c", 0.6)}, [(0, "#d9a860"), (1, "#f4dfb4")]),
}


def build(stage):
    from made import Bench

    world = stage.world("cp_egypt_final")
    stage.add("far", world.pick(world.far & ~world.made_of("skybox/cloud")))
    near = world.pick(~world.far & ~world.made_of("tools/"))
    palm, torch = near.pick(near.part == PALM), near.pick(near.part == TORCH)
    floor = near.pick(near.made_of("sand_", "ground", "floor") & (near.part < 1))
    # The posts of the fence stand right before the camera.
    posts = near.made_of("wood_wall002") & (np.linalg.norm(near.place.mean(1) - EYE, axis=-1) < 1000)
    stage.add("land", near.pick(~np.isin(near.part, GONE) & ~near.made_of(*FENCE) & ~posts))

    for layer, (x, y, turn, size) in PALMS.items():
        stage.add(layer, footed(palm), (x, y, ground(floor, x, y) - 6), (0, turn, 0), size)
    stick = footed(torch)
    for x, y, size, much in TORCHES:
        z = PILLAR if (x, y) == TORCHES[-1][:2] else ground(floor, x, y) - 4
        stage.add("land", stick, (x, y, z), scale=size)
        stage.lamp("torch", (x, y, z + 104 * size), 520 * size**2 * much, 7, (1.0, 0.62, 0.3), reach=1500)
    stage.lamp("low", LOW, 292, 7, (1.0, 0.62, 0.3), reach=1500)

    jackal = carved(near)
    for layer, (x, y), size, turn, top in (("hero", HERO, 1.1, -57, 212), ("guard", (-4935, -3880), 1.0, -90, 172)):
        at = (x, y, top - 366 * size)
        stage.add(layer, jackal, at, (0, turn, 0), size)
        # With the ground, so that no hard line shows where they meet.
        stage.add("land", heap(near, 330, 70), (x, y, ground(floor, x, y) - 8))
        for eye in EYES:
            glowing(stage, layer, placed(eye, at, turn, size), [part * size for part in EYE_SIZE], turn)
        # From the front left, a little higher than the head: along its nose.
        aside, high, off = turn - 30, 20, 600
        there = np.radians((aside, high))
        head = placed((40, 0, 215), at, turn, size)
        lamp = [head[0] + off * np.cos(there[0]) * np.cos(there[1]), head[1] + off * np.sin(there[0]) * np.cos(there[1]), head[2] + off * np.sin(there[1])]
        stage.spot("face", lamp, aside + 180, high, wide=62, strength=1600, size=14, edge=0.6)

    stage.sky()
    stage.sun("sun", yaw=100, pitch=40, soft=2.5, strength=3.4)
    stage.sun("rim", yaw=322, pitch=24, soft=5, strength=3.0)

    frame(Bench(stage, "frame", 0))
    slab(Bench(stage, "slab", 1))


def placed(spot, at, turn, size):
    spin = np.radians(turn)
    x, y, z = (part * size for part in spot)
    return (at[0] + x * np.cos(spin) - y * np.sin(spin), at[1] + x * np.sin(spin) + y * np.cos(spin), at[2] + z)


def footed(mesh):
    """The same shape with the middle of its foot at the origin."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    places = mesh.place.reshape(-1, 3)
    low = places[:, 2].min()
    foot = places[places[:, 2] < low + 12].mean(0)
    out.place = mesh.place - np.array([foot[0], foot[1], low], np.float32)
    return out


def ground(floor, x, y):
    """The height of the sand at a place."""
    a, b, c = (floor.place[:, i].astype(float) for i in range(3))
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    area = np.where(np.abs(area) < 1e-3, 1e9, area)
    u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / area
    v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / area
    hit = (u >= -1e-3) & (v >= -1e-3) & (u + v <= 1.002) & (np.abs(area) < 1e8)
    high = (a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2]))[hit]
    high = high[high < -150]
    return float(high.max()) if len(high) else -370.0


def glowing(stage, layer, at, size, turn):
    import bpy
    from materials import Nodes
    from stage import UNIT

    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=UNIT, location=[v * UNIT for v in at])
    thing = bpy.context.object
    thing.scale = size
    thing.rotation_euler = (0, np.arctan(SLANT), np.radians(turn))
    material = bpy.data.materials.new("eye")
    material.use_nodes = True
    nodes = Nodes(material.node_tree)
    material.node_tree.nodes.clear()
    nodes.finish(nodes.emission((1, 1, 1, 1), 7))
    thing.data.materials.append(material)
    thing.lightgroup = stage._group("eyes")
    stage.layers[layer].append(thing)


# --- the jackal: distances to its surface, then a net of triangles over it ---


def join(a, b, soft):
    h = np.clip(0.5 + 0.5 * (b - a) / soft, 0, 1)
    return b * (1 - h) + a * h - soft * h * (1 - h)


def egg(p, at, size):
    q = (p - np.array(at)) / np.array(size)
    far, steep = np.linalg.norm(q, axis=-1), np.linalg.norm(q / np.array(size), axis=-1)
    return far * (far - 1) / np.maximum(steep, 1e-6)


def box(p, at, half, soft=6):
    q = np.abs(p - np.array(at)) - np.array(half) + soft
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - soft


def limb(p, a, b, thick, thin, flat=(1, 1, 1)):
    p, a, b = (np.asarray(v, float) * np.array(flat) for v in (p, a, b))
    way = b - a
    t = np.clip(((p - a) @ way) / (way @ way), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * way, axis=-1) - (thick + (thin - thick) * t)


def ear(p, wide, deep, low, high, x, y0, y1):
    t = np.clip((p[..., 2] - low) / (high - low), 0, 1)
    much = wide * (np.maximum(np.sin(np.pi * (0.32 + 0.68 * t)), 0) ** 0.8 + 0.02)
    q = np.stack([(p[..., 0] - x + 14 * t) / deep, (p[..., 1] - y0 - (y1 - y0) * t) / wide], -1)
    far = np.linalg.norm(q, axis=-1) * wide
    return np.maximum(np.maximum(far - much, low - p[..., 2]), p[..., 2] - high) * 0.55 * min(1, deep / wide * 1.6)


def statue(p):
    """A bust of Anubis on its base: x is where it looks, z is up."""
    raw = p[..., 1]
    p = np.stack([p[..., 0], np.abs(raw), p[..., 2]], -1)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    body = join(box(p, (-6, 0, 40), (46, 74, 62), 22), limb(p, (-6, 0, 104), (-6, 66, 96), 40, 36), 22)
    # A broad collar in rows, cut into the chest.
    far = np.hypot(np.hypot(x + 6, y) * 0.92, (z - 168) * 0.95)
    chest = (x > -20) & (z > 50)
    for reach in (74, 88, 102):
        body = np.where(chest, body + 2.2 * np.exp(-(((far - reach) / 1.8) ** 2)), body)
    body = np.where(chest, body - 3.0 * np.clip((105 - far) / 2, 0, 1), body)
    head = join(egg(p, (8, 0, 226), (50, 39, 41)), limb(p, (28, 0, 220), (104, 0, 201), 29, 15, (1, 1.12, 1)), 14)
    head = join(head, egg(p, (113, 0, 207), (11, 11, 9)), 5)
    head = join(head, limb(p, (48, 9, 247), (30, 33, 250), 8, 7), 7)
    low = np.stack([x, y, z + SLANT * (x - 52)], -1)
    head = np.maximum(head, -egg(low, (52, 25, 236), (17, 10, 5.6)))
    # A line of paint behind the eye, cut into the stone.
    head = np.maximum(head, -limb(p, (40, 34, 239), (22, 42, 236), 2.6, 1.6))
    head = head + 2.6 * np.exp(-(((z - (196 - (x - 60) * 0.16)) / 2.2) ** 2)) * np.clip((x - 52) / 14, 0, 1)
    head = join(head, limb(p, (0, 0, 120), (4, 0, 200), 34, 32), 10)
    # The striped cloth over its head and down both sides of the neck.
    wig = join(egg(p, (-16, 0, 214), (56, 62, 64)), limb(p, (-14, 30, 205), (-8, 52, 150), 34, 28), 16)
    wig = join(wig, box(p, (37, 45, 128), (13, 20, 66), 9), 14)
    rows = np.cos(np.where(z > 205, np.arctan2(z - 190, np.abs(y) + 20) * 22, z * 2 * np.pi / 13))
    wig = np.maximum(wig + 1.5 * np.clip(rows - 0.2, 0, 1), -egg(p, (62, 0, 214), (50, 34, 46)))
    out = join(join(body, wig, 4), head, 3)
    wear = 1.1 * np.sin(x * 0.11 + 1) * np.sin(y * 0.13 + z * 0.07) + 0.7 * np.sin(z * 0.21 + x * 0.17) * np.sin(y * 0.19 + 2)
    out = out + wear
    ears = np.maximum(ear(p, 21, 10, 252, 366, 2, 26, 40), -ear(p, 14, 9, 262, 356, 11, 26.5, 39))
    # One ear lost its tip long ago.
    ears = np.where(raw > 0, np.maximum(ears, (z - 334 + (y - 36) * 0.6 + 2 * np.sin(y * 0.9)) * 0.8), ears)
    out = join(out, ears, 5)
    base = np.minimum(box(p, (0, 0, -34), (68, 92, 13), 3), box(p, (0, 0, -110), (60, 84, 80), 3))
    base = base + 2.4 * np.exp(-(((z + 78) / 2.5) ** 2)) + 2.4 * np.exp(-(((z + 122) / 2.5) ** 2))
    for at, big in (((70, 88, -30), 20), ((-60, 90, -60), 17), ((62, 40, -118), 13)):
        base = np.maximum(base, -egg(p + np.stack([0 * x, 0 * y, 9 * (raw > 0)], -1), at, (big, big * 0.8, big * 0.7)))
    return np.minimum(out, base + wear * 0.8)


def net(shape, low, high, step):
    """Triangles over the surface where `shape` is zero (surface nets)."""
    axes = [np.arange(a, b + step, step, dtype=np.float32) for a, b in zip(low, high, strict=True)]
    value = np.stack([shape(np.stack(np.meshgrid([x], axes[1], axes[2], indexing="ij"), -1))[0] for x in axes[0]])
    inside = value < 0
    counts, total = np.zeros([s - 1 for s in value.shape], np.float32), np.zeros([s - 1 for s in value.shape] + [3], np.float32)
    corners = [np.array(c) for c in np.ndindex(2, 2, 2)]
    cut = lambda grid, c: grid[tuple(slice(o, grid.shape[i] - 1 + o) for i, o in enumerate(c))]  # noqa: E731
    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = a.copy()
            b[axis] = 1
            va, vb = cut(value, a), cut(value, b)
            cross = (va < 0) != (vb < 0)
            t = np.where(cross, va / np.where(cross, va - vb, 1), 0)
            counts += cross
            for i in range(3):
                total[..., i] += cross * (a[i] + (t if i == axis else 0))
    cells = np.argwhere(counts > 0)
    number = np.full(counts.shape, -1, np.int64)
    number[tuple(cells.T)] = np.arange(len(cells))
    points = (cells + total[tuple(cells.T)] / counts[tuple(cells.T)][:, None]) * step + np.array(low)
    faces = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        first = [slice(None)] * 3
        second = [slice(None)] * 3
        first[axis], second[axis] = slice(0, -1), slice(1, None)
        at = np.argwhere(inside[tuple(first)] != inside[tuple(second)])
        at = at[(at[:, u] > 0) & (at[:, v] > 0) & (at[:, u] < counts.shape[u]) & (at[:, v] < counts.shape[v])]
        square = []
        for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
            cell = at.copy()
            cell[:, u] -= du
            cell[:, v] -= dv
            square.append(number[tuple(cell.T)])
        q = np.stack(square, -1)
        faces += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return points, np.concatenate(faces)


def carved(near):
    points, faces = net(statue, (-84, -104, -170), (130, 104, 372), 2.2)
    side = np.stack([statue(points + d) - statue(points - d) for d in np.eye(3) * 0.9], -1)
    side /= np.maximum(np.linalg.norm(side, axis=-1, keepdims=True), 1e-6)
    return made(near, STONE, points[faces], side[faces], 150)


def heap(near, reach, high):
    """Sand blown against something: a low hill, longer to one side."""
    line = np.linspace(-reach, reach, 61)
    x, y = np.meshgrid(line, line, indexing="ij")
    far = np.hypot(x / 1.0, y / 0.8) / reach
    z = high * np.exp(-((far * 2.1) ** 2)) * (1 + 0.25 * np.sin(x / 46 + y / 70)) + 1.6 * np.sin((x + y * 0.4) / 9 + 2 * np.sin(y / 40)) * np.clip(1 - far, 0, 1)
    z -= 170 * np.clip(far - 0.5, 0, 1)
    slope = np.stack([-np.gradient(z, line, axis=0), -np.gradient(z, line, axis=1), np.ones_like(z)], -1)
    slope /= np.linalg.norm(slope, axis=-1, keepdims=True)
    points, number = np.stack([x, y, z], -1).reshape(-1, 3), np.arange(x.size).reshape(x.shape)
    a, b, c, d = number[:-1, :-1].ravel(), number[1:, :-1].ravel(), number[1:, 1:].ravel(), number[:-1, 1:].ravel()
    faces = np.concatenate([np.stack([a, b, c], -1), np.stack([a, c, d], -1)])
    return made(near, SAND, points[faces], slope.reshape(-1, 3)[faces], 256)


def made(near, material, place, normal, tile):
    """Triangles of our own in one of the map's materials, its picture laid on
    from the side each of them faces."""
    count = len(place)
    axis = np.abs(normal.mean(1)).argmax(-1)
    row = np.arange(count)
    uv = np.stack([place[row, :, np.where(axis == 0, 1, 0)], place[row, :, np.where(axis == 2, 1, 2)]], -1) / tile
    number = next(i for i, m in enumerate(near.pack.materials) if material in m["path"])
    arrays = {
        "place": place.astype(np.float32),
        "normal": normal.astype(np.float32),
        "uv": uv.astype(np.float32),
        "blend": np.zeros((count, 3), near.blend.dtype),
        "material": np.full(count, number, near.material.dtype),
        "part": np.full(count, -1, near.part.dtype),
    }
    return packs.Mesh(near.pack, arrays)


# --- the small pictures ------------------------------------------------------


def turned(radius, turn):
    return radius * np.sin(np.radians(turn)), radius * np.cos(np.radians(turn))


def frame(bench):
    """A ring of old sandstone blocks, a beetle of turquoise and gold on top,
    and the sand that gathers in its lower right corner."""
    random = np.random.default_rng(12)
    bench.rough(bench.ring(111, 21, WORN, flat=0.62), 1.4, 9, 2)
    for number, (right, up, turn) in enumerate(around(22, 111.5, 8)):
        size = (28.5 + random.uniform(-1.5, 1.5), 21 + random.uniform(-1.6, 1.6), 15 + random.uniform(-2, 2))
        block = bench.box(size, ROCK, (right, up, 0), turn + random.uniform(-1.5, 1.5), (random.uniform(-3, 3), 0), bevel=2.4)
        bench.rough(block, 2.6, 8, 3 + number % 3)
    # Two bands cut around it.
    for radius in (103.8, 119.2):
        bench.rough(bench.ring(radius, 1.6, GOLD, (0, 0, 8.2), flat=0.8), 0.6, 16, 6)
    for sign in (-1, 1):
        # Its wings lie along the ring, three rows of feathers each.
        for row, (radius, look, first, last) in enumerate(((121.5, TURQUOISE, 7, 47), (114.5, LAPIS, 7, 41), (107.5, TURQUOISE, 7, 35))):
            count = 9 - row
            for step in range(count):
                turn = sign * (first + (last - first) * step / count)
                bench.ball((15, 6.4, 5), look, (*turned(radius, turn), 14 - step * 0.35), turn + sign * 7)
            bench.cord([(*turned(radius - 3.6, sign * t), 13.5) for t in np.linspace(first - 2, last, 9)], 1.7, GOLD)
        # Legs that hold the sun above it.
        bench.cord([(sign * 7, 117, 17), (sign * 11.5, 121, 18), (sign * 7, 125.5, 18)], 2.4, GOLD)
        bench.cord([(sign * 9, 104, 16), (sign * 16, 101, 17), (sign * 14, 96, 17)], 2.4, GOLD)
    bench.ball((25, 28, 17), TURQUOISE, (0, 107, 15))
    bench.ball((19, 10, 13), TURQUOISE, (0, 117.5, 17))
    bench.ball((9.5, 9.5, 8), GOLD, (0, 125, 18))
    bench.cord([(0, 114, 25), (0, 106, 24.5), (0, 95, 19)], 1.6, GOLD)
    bench.cord([(-10.5, 112.5, 20), (0, 111, 25), (10.5, 112.5, 20)], 1.7, GOLD)
    # The sand: a heap that covers the stone, and what lies on the blocks.
    for turn, big, lift in ((128, 25, 1), (139, 32, 2), (117, 17, 2), (151, 22, 2), (161, 13, 3), (107, 11, 4)):
        lump = bench.ball((big * 1.75, big, 20), GRAINS, (*turned(116.5, turn), 6 + lift), turn)
        bench.rough(lump, 1.8, 5, 9)
    for _ in range(90):
        turn, big = random.normal(136, 20), random.uniform(1.0, 2.6)
        bench.ball((big, big, big), GRAINS, (*turned(random.uniform(99, 127), turn), random.uniform(13, 18)))


def slab(bench):
    """A slab for the nameplate: signs are cut into its right part, and sand
    has blown over that end."""
    from stage import UNIT

    random = np.random.default_rng(4)
    bench.rough(bench.box((336, 92, 16), ROCK, (0, 0, -8), bevel=1), 1.2, 26, 11)
    for up in (-34.5, 34.5):
        bench.box((330, 2.4, 3), CUT, (0, up, 1), bevel=0.4)
    for right in (32, 68, 104):
        bench.box((2.2, 66, 3), CUT, (right, 0, 1), bevel=0.3)
    # Life, an eye, water: each a dark line with a thin bright one on it.
    bench.ring(8, 4.6, CUT, (50, 13, 1.6), flat=0.7)
    bench.ring(8, 2.8, SIGN, (50, 13, 2.6), flat=0.7)
    for look, less, near in ((CUT, 0, 1.6), (SIGN, 1.8, 3.2)):
        bench.box((4.8 - less, 32 - less, 3.4), look, (50, -9, near), bevel=0.8)
        bench.box((23 - less, 4.8 - less, 3.4), look, (50, 2.5, near), bevel=0.8)
    lines = [[(72, 6), (79, 14), (90, 14), (100, 6)], [(72, 6), (80, -1), (91, -1), (100, 6)], [(73, 17), (82, 22), (92, 21), (101, 13)]]
    lines += [[(84, -1), (83, -13), (78, -22)], [(90, -1), (96, -14), (92, -21), (87, -17), (91, -13)]]
    lines += [[(108 + 6 * i, 22 - row * 8 + (3 if i % 2 else -3)) for i in range(9)] for row in range(3)]
    for line in lines:
        bench.cord([(*at, 2) for at in line], 3.9, CUT)
        bench.cord([(*at, 3.2) for at in line], 2.4, SIGN)
    bench.disc(5.2, 3, TURQUOISE, (86, 6.4, 3.4))
    bench.disc(4.2, 3, GEM, (86, 6.4, 4.6))
    # A torch stands past the right end.
    bench.stage.lamp("torch", np.array(bench.spot((196, 4, 46))) / UNIT, 90, 8, reach=700)
    for turn, big in ((0, 1.0), (1, 0.8), (2, 0.6)):
        lump = bench.ball((92 * big, 44 * big, 26), GRAINS, (136 - turn * 31, -42 + turn * -3, 2), 4)
        bench.rough(lump, 2.2, 8, 13)
    for _ in range(70):
        big = random.uniform(1, 2.4)
        bench.ball((big, big, big), GRAINS, (random.uniform(60, 158), random.normal(-20, 9), random.uniform(2, 7)))
