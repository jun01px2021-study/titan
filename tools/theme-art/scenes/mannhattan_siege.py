"""Mannhattan Siege: the roofs and towers of mvm_mannhattan under two
searchlights, and the robots' tank on the front edge. Refs #1836."""

import math

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-mvm_mannhattan", "cast-mannhattan-siege")

STREET = {"eye": [-3000, -900, 800]}
YARD = {"eye": [-1500, 1800, 300], "yaw": 300, "pitch": -10, "fov": 80}
STANDS = ["far", "roofs"]
ORDER = [*STANDS, "deck-street", "edge-street", "deck-yard", "edge-yard"]
# The tank's four states, each with the tread in three places.
TANKS, TREADS, TANK = 4, 3, (290, 210)
POSES, BOT = 7, 100
VIEWS = {
    "page": {**YARD, "layers": STANDS},
    # The page's own roof alone: it reaches into a building of the map, which
    # would keep the light off it. Same camera and size as the page.
    "yard": {**YARD, "size": (2073, 1296), "over": 1.08, "layers": ["deck-yard", "edge-yard"]},
    "banner": {**STREET, "yaw": 20, "pitch": 3, "fov": 72, "layers": [*STANDS, "deck-street", "edge-street"]},
    "phone": {**YARD, "yaw": 282, "pitch": 4, "fov": 46, "layers": STANDS},
    "tile": {**STREET, "yaw": 17, "pitch": 3, "fov": 44, "layers": [*STANDS, "deck-street", "edge-street"]},
    "frame": bench_view("frame", 0),
    "tread": bench_view("tread", 1),
    "tank": bench_view("tank", 2, TANK[0] * TANKS, TANK[1] * TREADS, sharp=1),
    "robot": bench_view("robot", 3, BOT * POSES, BOT, sharp=1.5),
    "lamp": bench_view("lamp", 4, 360, 120, sharp=1.5),
    "face": bench_view("face", 5, 160, 160, sharp=1.5),
}
# The roof the tank rolls over: how far before the eye it begins, how high it
# is, and which way that eye looks.
EDGES = {"street": (STREET["eye"], 20, 900, 655), "yard": (YARD["eye"], 300, 800, 126)}
# Where on it the two beams meet: how far to the right of that line of sight.
HERO = {"street": 150, "yard": 560}

STEEL = Look("#5f7f9c", dark="#33424f", rough=0.42, metal=0.55, bump=0.5, grain=14)
WORN = Look("#7d97ab", dark="#4a4640", rough=0.5, metal=0.5, bump=0.8, grain=8)
IRON = Look("#3c444c", dark="#1d1f22", rough=0.5, metal=0.7, bump=0.6, grain=6)
LINK = Look("#8b8178", dark="#4a3c32", rough=0.45, metal=0.7, bump=0.6, grain=5)
GLASS = Look("#ffffff", glow=1, group="glass")

LOOK = {
    "night": ({"sky": ("#34507c", 0.5), "moon": ("#8fb4e6", 0.35), "windows": ("#ffd08a", 1), "lamps": ("#ffc080", 0.5), "glow": ("#ffffff", 0.4), "front": ("#dfeaff", 0.6), "hit-0": ("#f2f7ff", 0.5), "hit-1": ("#f2f7ff", 0.5), "glass": ("#ffffff", 1)}, [(0, "#0a1424"), (0.6, "#1c3350"), (1, "#456486")]),
    "day": ({"sky": ("#c3cfdb", 0.8), "sun": ("#ffeccb", 0.8), "front": ("#fff2dc", 0.8), "glass": ("#dfe8f0", 0.4)}, [(0, "#8fabc4"), (0.6, "#c6d0d4"), (1, "#eadfca")]),
}


def build(stage):
    from made import Bench

    world = stage.world("mvm_mannhattan")
    city = world.far | world.made_of("urban_skybuildings", "urban_skytower") | (world.middle[:, 0] > 4300)
    bare = ~world.made_of("tools/", "sky_fakeblue")
    towers = world.made_of("urban_skybuildings", "urban_skytower")
    stage.add("far", world.pick(city & bare & ~towers))
    stage.add("far", world.pick(towers))
    lit(stage.layers["far"][-1], stage, "towers", 260)
    glass = world.made_of("glass/glasswindow006c", "glass/glasswindow001a") & ~city
    stage.add("roofs", world.pick(~city & bare & ~glass))
    stage.add("roofs", world.pick(glass))
    lit(stage.layers["roofs"][-1], stage, "panes", 220)
    for name, (eye, yaw, ahead, high) in EDGES.items():
        edge(stage, world, name, eye, yaw, ahead, high)
        # The two beams, as they fall on that roof.
        for number, side in enumerate((-700, 700)):
            lamp = along(eye, yaw, ahead - 420, HERO[name] + side, high + 520)
            stage.spot(f"hit-{number}", lamp, *aim(lamp, along(eye, yaw, ahead + 150, HERO[name], high + 40)), 26, 9000, 20, 0.5)

    stage.sky()
    stage.sun("moon", yaw=70, pitch=38, soft=2, strength=3.0)
    stage.sun("sun", yaw=325, pitch=30, soft=1.5, strength=3.0)
    # What only the things on the benches are lit by, from the viewer's left.
    stage.sun("front", yaw=335, pitch=28, soft=6, strength=3.0)
    stage.map_lamps(around=(0, 0, 100), reach=5000, strength=0.6)

    cast = packs.load("cast-mannhattan-siege")
    tanks(Bench(stage, "tank", 2), cast)
    robots(Bench(stage, "robot", 3), cast)
    searchlight(Bench(stage, "lamp", 4))
    heavy = cast.mesh("heavy")
    Bench(stage, "face", 5).put(turned(heavy.pick(heavy.middle[:, 2] > 60), 180), (0, -168), 2.2)
    frame(Bench(stage, "frame", 0))
    tread(Bench(stage, "tread", 1))


def lit(thing, stage, kind, cell):
    """Some of the windows are lit, in a pass of their own. Red says how much
    the steady ones shine, green the few that go on and off."""
    from materials import Nodes

    thing.lightgroup = stage._group("windows")
    for slot in thing.material_slots:
        made = slot.material.copy()
        tree, nodes = made.node_tree, Nodes(made.node_tree)
        picture = next(node for node in tree.nodes if node.type == "TEX_IMAGE")
        out = next(node for node in tree.nodes if node.type == "OUTPUT_MATERIAL")
        grey, parts = nodes.new("ShaderNodeRGBToBW"), nodes.new("ShaderNodeSeparateColor")
        nodes.plug(picture.outputs["Color"], grey.inputs[0])
        nodes.plug(picture.outputs["Color"], parts.inputs[0])
        if kind == "towers":
            # The painted windows are dark and bluer than any wall.
            pane = nodes.math("LESS_THAN", grey.outputs[0], 0.16)
            blue = nodes.math("GREATER_THAN", parts.outputs[2], nodes.math("MULTIPLY", parts.outputs[0], 0.95))
            pane = nodes.math("MULTIPLY", pane, nodes.math("MULTIPLY", blue, nodes.math("GREATER_THAN", grey.outputs[0], 0.006)))
        else:
            pane = nodes.math("LESS_THAN", grey.outputs[0], 0.03)
        front = nodes.math("SUBTRACT", 1.0, nodes.out("ShaderNodeNewGeometry", "Backfacing"))
        pane = nodes.math("MULTIPLY", pane, front)
        chance = dice(nodes, cell)
        steady = nodes.math("GREATER_THAN", chance, 0.66)
        blink = nodes.math("MULTIPLY", nodes.math("LESS_THAN", chance, 0.1), 1.0)
        colour = nodes.new("ShaderNodeCombineColor")
        nodes.plug(steady, colour.inputs[0])
        nodes.plug(blink, colour.inputs[1])
        colour.inputs[2].default_value = 0
        both = nodes.new("ShaderNodeAddShader")
        tree.links.new(out.inputs["Surface"].links[0].from_socket, both.inputs[0])
        tree.links.new(nodes.emission(colour.outputs[0], pane), both.inputs[1])
        tree.links.new(both.outputs[0], out.inputs["Surface"])
        slot.material = made


def dice(nodes, cell):
    """One number from 0 to 1 for each block of `cell` units: a room."""
    from stage import UNIT

    spot = nodes.new("ShaderNodeVectorMath")
    spot.operation = "SCALE"
    nodes.plug(nodes.out("ShaderNodeNewGeometry", "Position"), spot.inputs[0])
    spot.inputs["Scale"].default_value = 1 / (cell * UNIT)
    whole = nodes.new("ShaderNodeVectorMath")
    whole.operation = "FLOOR"
    nodes.plug(spot.outputs[0], whole.inputs[0])
    white = nodes.new("ShaderNodeTexWhiteNoise")
    nodes.plug(whole.outputs[0], white.inputs["Vector"])
    return white.outputs["Value"]


def along(eye, yaw, ahead, right, high):
    """A place `ahead` of the eye and `right` of its line of sight."""
    turn = math.radians(yaw)
    x = eye[0] + ahead * math.cos(turn) + right * math.sin(turn)
    y = eye[1] + ahead * math.sin(turn) - right * math.cos(turn)
    return x, y, high


def aim(start, end):
    """The (yaw, pitch) of a light at `start` that shines on `end`; down is more."""
    x, y, z = (b - a for a, b in zip(start, end))
    return math.degrees(math.atan2(y, x)), math.degrees(math.atan2(-z, math.hypot(x, y)))


def edge(stage, world, name, eye, yaw, ahead, high):
    """A flat roof right across the picture. Its edge is brick with a red
    coping and posts, and hides the feet of who comes close; its deck, with
    what stands on a roof, is a layer of its own that they walk over."""
    turn = (0, yaw, 0)

    def block(what, size, right, deep, up, repeat=256, part="edge"):
        thing = crate(world, what, size, repeat)
        stage.add(f"{part}-{name}", thing, along(eye, yaw, ahead + deep, right, high + up), turn)

    block("brick/brickwall006", (40, 3600, 700), 0, 20, -700)
    block("concrete/concretewall008", (420, 3600, 20), 0, 250, -20, 512, "deck")
    block("metal/wall027", (62, 3600, 13), 0, 20, 0)
    for number in range(-4, 5):
        right = 370 * number + 120
        block("brick/brickwall006", (54, 60, 26), right, 20, 0)
        block("metal/wall027", (70, 76, 10), right, 20, 26)
    for path, right, deep, up, spin, scale in (
        ("roof_vent001.mdl", -560, 330, 0, 0, 0.9),
        ("chimney006.mdl", 640, 360, 0, 0, 0.8),
        ("roof_vent001.mdl", 905, 300, 0, 0, 0.7),
    ):
        number = next(i for i, prop in enumerate(world.pack.props, 1) if path in prop[0] and abs(prop[4]) < 1)
        thing = moved(world.pick(world.part == number))
        stage.add(f"deck-{name}", thing, along(eye, yaw, ahead + deep, right, high + up), (0, yaw + spin, 0), scale)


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


def copy(mesh):
    return packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})


def moved(mesh):
    """The same shape on the origin."""
    out, places = copy(mesh), mesh.place.reshape(-1, 3)
    low, high = places.min(0), places.max(0)
    out.place = mesh.place - np.array([*(low + high)[:2] / 2, low[2]], np.float32)
    return out


def turned(mesh, yaw):
    """Turned around the line that goes up."""
    out, turn = copy(mesh), math.radians(yaw)
    spin = np.array([[math.cos(turn), math.sin(turn), 0], [-math.sin(turn), math.cos(turn), 0], [0, 0, 1]], np.float32)
    out.place, out.normal = mesh.place @ spin, mesh.normal @ spin
    return out


def standing(mesh, front=False):
    """A pose of the pack lies on its back: up again, running to the right or
    looking at the viewer."""
    out = copy(mesh)

    def up(points):
        side, high, ahead = np.moveaxis(points, -1, 0)
        return np.stack([-ahead, -side, high] if front else [side, -ahead, high], -1).astype(np.float32)

    out.place, out.normal = up(mesh.place), up(mesh.normal)
    return out


def tanks(bench, cast):
    """The tank from its right side, whole to wrecked from left to right, the
    tread a little further on in every row."""
    for column in range(TANKS):
        body = cast.mesh("tank" if column == 0 else f"tank-{column}")
        for row in range(TREADS):
            at = ((column - (TANKS - 1) / 2) * TANK[0], ((TREADS - 1) / 2 - row) * TANK[1] - 96)
            # Its right side to the viewer: it rolls to the right.
            bench.put(turned(body, -90), at, 1.08)
            track = copy(cast.mesh(f"tread-{row}"))
            track.place = track.place + np.array([0, -54, 0], np.float32)
            bench.put(turned(track, -90), at, 1.08)


def robots(bench, cast):
    """Six steps of a run, and one caught in the light."""
    for number in range(POSES):
        front = number == POSES - 1
        thing = standing(cast.mesh("stand" if front else f"run-{number}"), front)
        bench.put(thing, ((number - (POSES - 1) / 2) * BOT, -46), 1.15)


def searchlight(bench):
    """Left the drum of a searchlight that shines up, then its yoke, and right
    a plate that the tank loses."""
    left = -120
    bench.rod(30, 52, IRON, (left, -2), end=34, bevel=2)
    bench.rod(36, 7, STEEL, (left, 27), bevel=2)
    bench.rod(35, 5, STEEL, (left, 6), bevel=1.5)
    bench.rod(31.5, 5, STEEL, (left, -16), bevel=1.5)
    bench.rod(31, 2, GLASS, (left, 31), bevel=0)
    bench.ball((50, 26, 50), IRON, (left, -28))
    for side in (-1, 1):
        bench.box((9, 56, 20), STEEL, (side * 42, -12), bevel=2)
        bench.disc(9, 26, IRON, (side * 42, 6))
    bench.box((94, 10, 26), STEEL, (0, -38), bevel=2)
    bench.rod(17, 14, IRON, (0, -48), bevel=2)
    bench.rod(34, 6, IRON, (0, -57), bevel=2)
    torn = [(-46, 24), (-14, 27), (10, 24), (44, 29), (50, 4), (42, -8), (46, -25), (12, -21), (-10, -28), (-50, -22), (-44, -4)]
    plate(bench, [(120 + right, up) for right, up in torn], 6, STEEL, 0)
    rivets(bench, [(120 + right, up) for right, up in ((-38, 16), (-12, 18), (14, 16), (36, 19), (-40, -15), (-14, -18), (14, -14), (36, -16))], WORN, 2.6)


def rivets(bench, places, look=WORN, size=3.0):
    for right, up in places:
        bench.ball((size * 2, size * 2, size * 1.5), look, (right, up, 9))


def on_ring(turn, radius):
    spin = math.radians(turn)
    return radius * math.sin(spin), radius * math.cos(spin)


OPEN = (42, 138)  # where the frame lets the tread show, clockwise from the top


def frame(bench):
    """Plates of the tank's hull, riveted to a ring that is open on the right,
    where the tread runs, with its two wheels at the ends."""
    start, end = OPEN[1] + 8, OPEN[0] + 360 - 8
    count = 7
    each = (end - start) / count
    for number in range(count):
        middle = start + each * (number + 0.5)
        points = []
        for radius in (103, 125):
            row = [on_ring(middle + (each / 2 - 1.1) * share, radius) for share in np.linspace(-1, 1, 15)]
            points += row if radius == 103 else row[::-1]
        look = WORN if number in (1, 4) else STEEL
        plate(bench, points, 7, look, 3)
        for turn in (middle - each / 2 + 4, middle + each / 2 - 4):
            rivets(bench, [on_ring(turn, radius) for radius in (107.5, 120.5)])
        rivets(bench, [on_ring(middle, 120.5)])
    # What holds the plates, seen in the gaps and along the inner edge.
    for radius, thick in ((102.5, 4.5), (125.5, 4)):
        steps = np.linspace(start - 3, end + 3, 60)
        bench.cord([(*on_ring(turn, radius), 5) for turn in steps], thick, IRON)
    for turn in OPEN:
        right, up = on_ring(turn, 114)
        bench.disc(17, 10, IRON, (right, up, 9))
        bench.disc(13, 4, STEEL, (right, up, 15))
        bench.disc(4.5, 5, WORN, (right, up, 18))
        for _, _, around_turn in around(6, 1):
            x, y = on_ring(around_turn, 9)
            bench.disc(1.7, 3, WORN, (right + x, up + y, 17))
    # The tank's own white lamp at the top left.
    right, up = on_ring(318, 114)
    bench.disc(11, 10, IRON, (right, up, 10))
    bench.disc(7.5, 3, GLASS, (right, up, 16))


def plate(bench, points, deep, look, near):
    """A flat shape cut out of steel."""
    import bpy

    data = bpy.data.meshes.new("plate")
    from stage import UNIT

    count = len(points)
    flat = [(right * UNIT, up * UNIT, side * deep / 2 * UNIT) for side in (-1, 1) for right, up in points]
    sides = [(i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)]
    data.from_pydata(flat, [], [tuple(range(count)), tuple(range(count, 2 * count)), *sides])
    data.update()
    thing = bpy.data.objects.new("plate", data)
    bench.stage.scene.collection.objects.link(thing)
    bpy.context.view_layer.objects.active = thing
    thing.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bench._place(look, (0, 0, near))
    for polygon in thing.data.polygons:
        polygon.use_smooth = False
    bench._bevel(thing, 1.3)
    return thing


LINKS = 36


def tread(bench):
    """The whole tread as a ring: the frame turns it one link on and starts
    again, and its plates hide all but the right side."""
    bench.ring(114, 15, IRON, flat=0.35)
    for right, up, turn in around(LINKS, 114):
        bench.box((15.5, 21, 6), LINK, (right, up, 2), turn, bevel=1.6)
        bench.box((5, 23, 5), IRON, (right, up, 6), turn, bevel=1)
        x, y = on_ring(turn + 180 / LINKS, 114)
        bench.box((4, 13, 5), IRON, (x, y, 1), turn + 180 / LINKS, bevel=1)
