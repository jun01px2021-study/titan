"""Badwater at Sundown: the mill tower and the desert of pl_badwater in the last
hour of the day, the sun low behind the bomb cart's track. Refs #1836."""

import math

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-pl_badwater", "cast-badwater-sundown")

ROOFS = {"eye": [360, 3393, 900]}
HILL = {"eye": [2793, -2481, 800]}
STANDS = ["mesa", "land"]
ORDER = STANDS
POSES = 6
CELL = 150
VIEWS = {
    # A red cliff left of the page's text, the joshua tree right of it.
    "page": {**HILL, "yaw": 152, "pitch": -4, "fov": 78, "layers": STANDS},
    "banner": {**ROOFS, "yaw": 266.5, "pitch": -2, "fov": 62, "layers": STANDS},
    "phone": {**HILL, "yaw": 132, "pitch": -9, "fov": 50, "layers": STANDS},
    "tile": {**ROOFS, "yaw": 260, "pitch": -3, "fov": 44, "layers": STANDS},
    "frame": bench_view("frame", 0),
    # What the act moves: the cart, who pushes it, and a tumbleweed.
    "cart": bench_view("cart", 1, 240, 200, sharp=1.5),
    "push": bench_view("push", 2, CELL * POSES, 170, sharp=1),
    "weed": bench_view("weed", 3, 160, sharp=1.5),
}

# The windows of the mill (props of the map) and which of them are always lit.
WINDOWS = ("window001.mdl", "window002.mdl", "window003.mdl")
HOME = (315, 323, 325, 319, 310)
RAIL = 139
# The edge of the cliff on the page, where the cart rolls by.
EDGE = (2086, 896)

# Sleepers the sun has bleached, from red paint to bare grey wood.
WOOD = (
    Look("#a8947c", dark="#64503f", rough=0.9, bump=1.8, grain=5),
    Look("#8f7862", dark="#503c30", rough=0.9, bump=1.8, grain=6),
    Look("#c0ae98", dark="#7e6a58", rough=0.95, bump=2.0, grain=4),
    Look("#94604e", dark="#54342a", rough=0.85, bump=1.6, grain=6),
)
EARTH = Look("#84503c", dark="#4a2a20", rough=1.0, bump=2.6, grain=5)
STONE = Look("#b48a72", dark="#74503f", rough=0.95, bump=1.8, grain=6)
RUST = Look("#7a4830", dark="#38201a", rough=0.5, metal=0.6, bump=0.8, grain=4)
SHINE = Look("#e0c8b4", dark="#a07860", rough=0.28, metal=0.9, grain=9)
STRAW = Look("#b98a52", dark="#6f4a28", rough=0.9)

LOOK = {
    "night": ({"sky": ("#3a4a86", 0.5), "after-page": ("#ff5a3c", 0.12), "after-banner": ("#ff5a3c", 0.12), "home": ("#ffb050", 1), "town": ("#ffb050", 0.6), "lamps": ("#ffc080", 0.6)}, [(0, "#0a0f24"), (0.7, "#2a2248"), (1, "#a03038")]),
    "day": ({"sky": ("#7f97d6", 0.45), "sun-page": ("#ffa060", 1.2), "sun-banner": ("#ffa060", 1.2)}, [(0, "#8f9cc8"), (0.6, "#f2b08a"), (1, "#ffd08a")]),
}


def build(stage):
    from made import Bench

    world = stage.world("pl_badwater")
    stage.add("mesa", world.pick(world.far))
    for thing in stage.layers["mesa"]:
        # The hills of the skybox stand all around: the low sun shines past them.
        thing.visible_shadow = False
    near = world.pick(~world.far & ~world.made_of("tools/"))
    panes = near.prop(*WINDOWS)
    stage.add("land", near.pick(~panes))
    home = np.isin(near.part, HOME)
    for parts, group in ((panes & home, "home"), (panes & ~home, "town")):
        stage.add("land", near.pick(parts))
        lit(stage.layers["land"][-1], group, stage)
    rail = moved(near.pick(near.part == RAIL))
    for number in range(3):
        stage.add("land", rail, (EDGE[0], -2900 + 255 * number, EDGE[1] + 3), (0, 90, 0))

    stage.sky()
    # The sun of each view, once with and once without its shadows: the
    # difference is the layer that grows over the land.
    for view, yaw, pitch in (("page", 23, 12), ("banner", 340, 12)):
        stage.sun(f"sun-{view}", yaw, pitch, soft=0.6, strength=3.0)
        thing, data = stage._light(f"flat-{view}", "SUN", 3.0)
        data.angle = math.radians(0.6)
        thing.matrix_world = sun_of(stage, f"sun-{view}").matrix_world.copy()
        data.use_shadow = False
        data.cycles.cast_shadow = False
    # The red line that stays over the horizon when the sun is gone.
    stage.sun("after-page", yaw=8, pitch=7, soft=40, strength=3.0)
    stage.sun("after-banner", yaw=70, pitch=7, soft=40, strength=3.0)
    stage.map_lamps(around=(-200, 900, 700), reach=3200, strength=0.6)

    cast = packs.load("cast-badwater-sundown")
    Bench(stage, "cart", 1).put(cast.mesh("cart"), (0, -34), 1.6, (0, -90, 0))
    push = Bench(stage, "push", 2)
    for number in range(POSES):
        push.put(standing(cast.mesh(f"push-{number}"), 14), ((number - (POSES - 1) / 2) * CELL - 12, -74), 1.75)
    weed(Bench(stage, "weed", 3))
    frame(Bench(stage, "frame", 0), cast)


def sun_of(stage, name):
    return next(thing for thing in stage.scene.collection.objects if thing.name == name)


def lit(thing, group, stage):
    """The black panes of a window glow, as a pass of their own."""
    from materials import Nodes

    thing.lightgroup = stage._group(group)
    for slot in thing.material_slots:
        made = slot.material.copy()
        nodes = Nodes(made.node_tree)
        picture = next(node for node in made.node_tree.nodes if node.type == "TEX_IMAGE")
        out = next(node for node in made.node_tree.nodes if node.type == "OUTPUT_MATERIAL")
        grey = nodes.new("ShaderNodeRGBToBW")
        nodes.plug(picture.outputs["Color"], grey.inputs[0])
        pane = nodes.math("LESS_THAN", grey.outputs[0], 0.03)
        # Only what faces out: the camera sees the other side as nothing.
        pane = nodes.math("MULTIPLY", pane, nodes.math("SUBTRACT", 1.0, nodes.out("ShaderNodeNewGeometry", "Backfacing")))
        plain = out.inputs["Surface"].links[0].from_socket
        shine = nodes.new("ShaderNodeEmission")
        nodes.plug(pane, shine.inputs["Strength"])
        both = nodes.new("ShaderNodeAddShader")
        made.node_tree.links.new(plain, both.inputs[0])
        made.node_tree.links.new(shine.outputs[0], both.inputs[1])
        made.node_tree.links.new(both.outputs[0], out.inputs["Surface"])
        slot.material = made


def moved(mesh):
    """The same shape around the origin."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    places = mesh.place.reshape(-1, 3)
    low, high = places.min(0), places.max(0)
    out.place = mesh.place - np.array([*(low + high)[:2] / 2, low[2]], np.float32)
    return out


def standing(mesh, lean):
    """A player's pose of the pack lies on its back: up again, side on to the
    viewer, and bent forward over his work."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    turn = math.radians(lean)

    def turned(points):
        side, up, ahead = np.moveaxis(points, -1, 0)
        ahead, up = ahead * math.cos(turn) + up * math.sin(turn), up * math.cos(turn) - ahead * math.sin(turn)
        return np.stack([side, -ahead, up], -1).astype(np.float32)

    out.place, out.normal = turned(mesh.place), turned(mesh.normal)
    return out


def tipped(mesh, turn, sideways):
    """Turned clockwise by `turn` as the viewer sees it. `sideways` is a thing
    that looks along the y axis of its pack: the bench turns it by 90 degrees."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    cos, sin = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    # Across the picture is x of such a thing, and -y of any other.
    across = np.array([1, 0, 0] if sideways else [0, -1, 0])
    up, deep = np.array([0, 0, 1]), np.array([0, 1, 0] if sideways else [1, 0, 0])
    spin = np.outer(across, across * cos - up * sin) + np.outer(up, across * sin + up * cos) + np.outer(deep, deep)
    spin = spin.astype(np.float32)
    out.place, out.normal = mesh.place @ spin, mesh.normal @ spin
    return out


def weed(bench, at=(0, 0, 0), big=1.0, twigs=120):
    """A tumbleweed: dry twigs bent around a ball of nothing."""
    random = np.random.default_rng(8)
    for _ in range(twigs):
        turn = np.linalg.qr(random.normal(size=(3, 3)))[0]
        radius, reach, start = random.uniform(38, 70), random.uniform(0.9, 2.6), random.uniform(0, 6.3)
        off = random.uniform(-26, 26)
        places = []
        for step in np.linspace(0, 1, 7):
            angle = start + reach * step
            way = np.array([math.cos(angle) * radius, math.sin(angle) * radius * 0.9, off]) + random.normal(0, 4.5, 3)
            places.append(tuple(float(x) for x in turn @ way * big + at))
        bench.cord(places, random.uniform(1.1, 2.6) * max(big, 0.5), STRAW)


def frame(bench, cast):
    """The track of the bomb cart, laid in a ring: red earth, bleached sleepers
    and two worn rails. The cart climbs it on the left, an Engineer behind it,
    and a tumbleweed has stopped on the right."""
    random = np.random.default_rng(5)
    bench.rough(bench.ring(109, 24, EARTH, flat=0.3), 3.4, 9, 1)
    for _ in range(90):
        spin, far = random.uniform(0, 2 * math.pi), random.choice((97.5, 109, 120.5)) + random.uniform(-2.5, 2.5)
        size = random.uniform(2.2, 5.2)
        bench.ball((size * 1.3, size, size), STONE, (far * math.sin(spin), far * math.cos(spin), 2.6), random.uniform(0, 180))
    for number, (right, up, turn) in enumerate(around(26, 109, 5)):
        tip, long = turn + random.uniform(-2.5, 2.5), random.uniform(30, 35)
        look = WOOD[random.choice(4, p=(0.4, 0.28, 0.24, 0.08))]
        bench.rough(bench.box((random.uniform(9, 11), long, 7), look, (right, up, 4), tip, bevel=1.2), 1.4, 7, number)
        for far in (100.5, 117.5):
            at = (far / 109 * right, far / 109 * up)
            bench.box((6, 9, 1.6), RUST, (*at, 8), turn, bevel=0.5)
            for side in (-3.4, 3.4):
                spike = (at[0] * (1 + side / far), at[1] * (1 + side / far), 9.4)
                bench.disc(1.2, 2, RUST, spike, sides=8, bevel=0.3)
    for radius in (100.5, 117.5):
        bench.ring(radius, 4.4, RUST, at=(0, 0, 10), flat=1.1)
        bench.ring(radius, 2.2, SHINE, at=(0, 0, 11.8), flat=1.0)
    for name, turn in (("cart", -36), ("push-2", -61)):
        thing, spin = cast.mesh(name), math.radians(turn)
        thing = thing if name == "cart" else standing(thing, 14)
        lift = 101 - thing.place[..., 2].min() * 0.46
        way = (0, -90, 0) if name == "cart" else (0, 0, 0)
        bench.put(tipped(thing, turn, name == "cart"), (lift * math.sin(spin), lift * math.cos(spin), 40), 0.46, way)
    for right, up, size in ((66, -98, 15), (52, -106, 9), (104, -56, 11)):
        stone = bench.ball((size * 1.4, size, size), STONE, (right, up, 12), random.uniform(0, 90))
        bench.rough(stone, 3, 6, int(size))
    weed(bench, (82, -76, 32), 0.33, 80)
