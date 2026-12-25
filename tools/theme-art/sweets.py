"""Shapes with painted colours for a scene that is made from nothing: turned
things, bent tubes, spiral sweets, clouds and land. Plain numbers without
Blender, so a scene can be looked at anywhere; put() hands them to a stage.

Places are (right, up, near) in the scene's units, as on a Bench (made.py).
"""

import math
from dataclasses import dataclass, field

import numpy as np


def tone(text):
    """ "#rrggbb" as linear light."""
    value = np.array([int(text[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def blend(one, two, amount):
    """Between two colours, for many points at once."""
    amount = np.clip(np.asarray(amount, float), 0, 1)[..., None]
    return tone(one) * (1 - amount) + tone(two) * amount


def stripes(value, soft=0.08):
    """0 and 1 in turns, once for each whole number, with soft edges."""
    wave = np.abs((np.asarray(value) % 1) * 2 - 1)
    return np.clip((wave - 0.5) / soft + 0.5, 0, 1)


@dataclass
class Shape:
    """Corners, faces of four, and for each corner its colour and its glow."""

    place: np.ndarray
    faces: np.ndarray
    colour: np.ndarray
    glow: np.ndarray = field(default=None)

    def __post_init__(self):
        self.colour = np.broadcast_to(self.colour, self.place.shape).astype(np.float32)
        glow = 0.0 if self.glow is None else self.glow
        self.glow = np.broadcast_to(glow, self.place.shape[:1]).astype(np.float32)

    def moved(self, at=(0, 0, 0), turn=(0, 0, 0), size=1.0):
        """Made larger, turned (tipped to the viewer, round its own height,
        clockwise) and set down."""
        place = self.place * size @ spin(turn).T + np.array(at, float)
        return Shape(place, self.faces, self.colour, self.glow)


def spin(turn):
    tip, yaw, roll = (math.radians(v) for v in turn)
    a = np.array([[1, 0, 0], [0, math.cos(tip), -math.sin(tip)], [0, math.sin(tip), math.cos(tip)]])
    b = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
    c = np.array([[math.cos(roll), math.sin(roll), 0], [-math.sin(roll), math.cos(roll), 0], [0, 0, 1]])
    return c @ b @ a


def join(shapes):
    starts = np.cumsum([0, *(len(one.place) for one in shapes)])
    return Shape(
        np.concatenate([one.place for one in shapes]),
        np.concatenate([one.faces + start for one, start in zip(shapes, starts)]),
        np.concatenate([one.colour for one in shapes]),
        np.concatenate([one.glow for one in shapes]),
    )


def grid(rows, columns, closed):
    """The faces of rows of points; `closed` rows go all the way round."""
    row, column = np.mgrid[0 : rows - 1, 0 : columns if closed else columns - 1]
    after = (column + 1) % columns
    return np.stack([row, row, row + 1, row + 1], -1).reshape(-1, 4) * columns + np.stack(
        [column, after, after, column], -1
    ).reshape(-1, 4)


def around(rows, sides, twist):
    """Where each point lies, (along, way). `twist` turns the rows, in turns,
    one number a row: made to follow a slanted stripe, its edge lies on one
    line of points and is smooth. Without it the edge has teeth."""
    along, way = np.meshgrid(np.linspace(0, 1, rows), np.arange(sides) / sides, indexing="ij")
    return along, way + np.broadcast_to(twist, rows)[:, None]


def turned(line, paint, sides=48, wave=None, glow=0.0, twist=0.0):
    """A round thing that stands up, from its outline [(radius, height)].
    `paint(way, along)` gives the colours, `wave(way, along)` its folds: way
    is once round in 0..1, along is bottom to top."""
    line = np.array(line, float)
    along, way = around(len(line), sides, twist)
    wide = line[:, :1] * (1 if wave is None else wave(way, along))
    spot = way * 2 * np.pi
    place = np.stack([wide * np.sin(spot), np.broadcast_to(line[:, 1:], way.shape), wide * np.cos(spot)], -1)
    return Shape(place.reshape(-1, 3), grid(*way.shape, True), paint(way, along).reshape(-1, 3), glow)


def smooth(points, steps):
    """A soft line through some points (Catmull-Rom)."""
    points = np.array(points, float)
    points = np.concatenate([2 * points[:1] - points[1:2], points, 2 * points[-1:] - points[-2:-1]])
    at = np.linspace(0, len(points) - 3 - 1e-6, steps)
    cell, t = at.astype(int), (at % 1)[:, None]
    a, b, c, d = (points[cell + i] for i in range(4))
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)


def tube(path, wide, paint, sides=24, glow=0.0, twist=0.0):
    """A bent round stick along `path`; `wide` is its radius, or one a point."""
    path = np.array(path, float)
    wide = np.broadcast_to(np.asarray(wide, float), len(path))
    ahead = np.gradient(path, axis=0)
    ahead /= np.maximum(np.linalg.norm(ahead, axis=1, keepdims=True), 1e-9)
    side = np.cross(ahead[0], (0, 0, 1) if abs(ahead[0][2]) < 0.9 else (1, 0, 0))
    rows = []
    for way in ahead:
        # Carried on from the last one, so the stick does not twist.
        side = side - way * (side @ way)
        side /= np.linalg.norm(side)
        rows.append((side, np.cross(way, side)))
    rows = np.array(rows)
    along, way = around(len(path), sides, twist)
    spot = (way * 2 * np.pi)[..., None]
    place = path[:, None] + (rows[:, :1] * np.cos(spot) + rows[:, 1:] * np.sin(spot)) * wide[:, None, None]
    shine = np.broadcast_to(np.asarray(glow, float).reshape(-1, 1), way.shape).reshape(-1)
    return Shape(place.reshape(-1, 3), grid(*way.shape, True), paint(way, along).reshape(-1, 3), shine)


def horn(path, wide, paint, inside, deep=0.75, sides=40, glow=1.0, petals=6, twist=0.0):
    """A tube that opens at its end like a flower; one sees `inside` it."""
    path, wide = np.array(path, float), np.array(wide, float)
    back = slice(None, int(len(path) * deep), -1)
    outer = len(path)
    rows, radii = np.concatenate([path, path[back]]), np.concatenate([wide, wide[back] * 0.86])
    total = len(rows)

    def colours(way, along):
        row = np.round(along * (total - 1)).astype(int)
        made = paint(way, np.minimum(row / (outer - 1), 1))
        return np.where((row >= outer)[..., None], tone(inside), made)

    made = tube(path, wide, lambda way, along: np.zeros((*way.shape, 3)), sides, twist=twist)
    ring = made.place.reshape(outer, sides, 3)
    fold = 1 + 0.16 * np.cos(around(outer, sides, twist)[1] * 2 * np.pi * petals) * np.linspace(0, 1, outer)[:, None] ** 8
    ring = path[:, None] + (ring - path[:, None]) * fold[..., None]
    inner = path[back][:, None] + (ring[back] - path[back][:, None]) * 0.86
    place = np.concatenate([ring, inner]).reshape(-1, 3)
    turns = np.broadcast_to(twist, outer)
    along, way = around(total, sides, np.concatenate([turns, turns[back]]))
    shine = np.broadcast_to((np.arange(total) >= outer)[:, None] * glow, way.shape).reshape(-1)
    return Shape(place, grid(total, sides, True), colours(way, along).reshape(-1, 3), shine)


def ball(size, paint, sides=32, glow=0.0, lean=0.0):
    """An egg of (across, tall, deep); `lean` is its twist from end to end."""
    turn = np.linspace(0, np.pi, sides // 2 + 1)
    made = turned(np.stack([np.sin(turn), -np.cos(turn)], 1), paint, sides, glow=glow, twist=np.linspace(0, lean, len(turn)))
    made.place = made.place * np.array(size) / 2
    return made


def plain(colour):
    return lambda way, along: np.broadcast_to(tone(colour), (*np.shape(way), 3))


def swirl(wide, deep, one, two, arms=3, turns=1.1, sides=240, glow=0.0):
    """A round flat sweet that faces the viewer, with a spiral on it."""
    # Even steps over the flat side, then even steps round the rim.
    flat = np.arcsin(np.linspace(0, 0.9, 56) ** (1 / 0.55))
    half = np.concatenate([flat, np.linspace(flat[-1], np.pi / 2, 16)[1:]])
    turn = np.concatenate([half, np.pi - half[-2::-1]])
    line = np.stack([np.sin(turn) ** 0.55, -np.cos(turn)], 1)
    # The spiral runs from the middle over the rim to the middle of the back.
    far = np.where(turn < np.pi / 2, 2 - line[:, 0], line[:, 0]) * turns / 2

    def paint(way, along):
        lean = np.interp(along, np.linspace(0, 1, len(far)), far)
        return blend(one, two, stripes((way + lean) * arms + 0.25, 0.05))

    made = turned(line, paint, sides, glow=glow, twist=-far)
    made.place = made.place[:, [0, 2, 1]] * np.array([wide / 2, wide / 2, deep / 2])
    return made


def land(right, deep, high, paint, steps=(300, 260)):
    """Hills: `high(right, deep)` says how high, `deep` counts away from the
    viewer. The far rows stand wider apart, and so do the ones at the sides."""
    x = np.linspace(-1, 1, steps[0])
    x = np.mean(right) + np.sign(x) * np.abs(x) ** 1.5 * (right[1] - right[0]) / 2
    d = np.geomspace(*deep, steps[1])
    d, x = np.meshgrid(d, x, indexing="ij")
    up = high(x, d)
    return Shape(np.stack([x, up, -d], -1).reshape(-1, 3), grid(*x.shape, False), paint(x, d, up).reshape(-1, 3))


def cloud(seed, wide, high, deep, count, colour, sides=24):
    """Whipped cream in the air: large balls in the middle, small ones on top
    and at the ends, all flat on their underside."""
    random, parts = np.random.default_rng(seed), []
    for number in range(count):
        out = np.clip((number + 0.5) / count * 2 - 1 + random.uniform(-0.12, 0.12), -1, 1)
        big = high * (1 - 0.62 * abs(out) ** 1.6) * random.uniform(0.62, 1.05)
        up = big * 0.3 + random.uniform(0, 0.42) * high * (1 - abs(out))
        at = (out * wide / 2, up, random.uniform(-0.5, 0.9) * deep)
        parts.append(ball((big * 1.12, big, big), plain(colour), sides).moved(at))
    return join(parts)


# --- into Blender -------------------------------------------------------------------


def put(stage, layer, shape, group="", rough=0.32, coat=0.4, grain=0.0, size=6.0, shade=True):
    """Adds a shape to a layer. What glows in it burns in the pass `group`;
    `grain` is how deep sugar lies on it, `size` how large one grain is.
    Without `shade` it throws no shadow."""
    import bpy

    from materials import Nodes
    from stage import UNIT

    right, up, near = shape.place.T
    data = bpy.data.meshes.new(layer)
    data.from_pydata((np.stack([-near, -right, up], 1) * UNIT).tolist(), [], shape.faces.tolist())
    for name, kind, value in (("tone", "FLOAT_COLOR", shape.colour), ("shine", "FLOAT", shape.glow)):
        value = np.concatenate([value, np.ones((len(value), 1))], 1) if value.ndim == 2 else value
        spots = data.attributes.new(name, kind, "POINT").data
        spots.foreach_set("color" if value.ndim == 2 else "value", value.astype(np.float32).ravel())
    data.shade_smooth()
    material = bpy.data.materials.new(layer)
    material.use_nodes = True
    material.node_tree.nodes.clear()
    nodes = Nodes(material.node_tree)
    paint = nodes.new("ShaderNodeAttribute")
    paint.attribute_name = "tone"
    shader = nodes.principled(paint.outputs["Color"], rough)
    body = shader.node
    body.inputs["Coat Weight"].default_value = coat
    body.inputs["Coat Roughness"].default_value = 0.12
    if group:
        nodes.plug(paint.outputs["Color"], body.inputs["Emission Color"])
        nodes.plug(nodes.attribute("shine"), body.inputs["Emission Strength"])
    if grain:
        noise, bump = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeBump")
        nodes.plug(nodes.out("ShaderNodeNewGeometry", "Position"), noise.inputs["Vector"])
        noise.inputs["Scale"].default_value = 1 / (size * UNIT)
        bump.inputs["Distance"].default_value = grain * UNIT
        nodes.plug(noise.outputs["Fac"], bump.inputs["Height"])
        nodes.plug(bump.outputs[0], body.inputs["Normal"])
    nodes.finish(shader)
    data.materials.append(material)
    thing = bpy.data.objects.new(layer, data)
    thing.visible_shadow = shade
    if group:
        thing.lightgroup = stage._group(group)
    stage.scene.collection.objects.link(thing)
    stage.layers.setdefault(layer, []).append(thing)
    return thing
