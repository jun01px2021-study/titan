"""Things hung up on the buildings of a map: strings of coloured lights,
stars, wreaths. Places are the map's own; every light has its pass.

  trims = Trims(stage)
  trims.string("front", (3369, -1500, 588), (3829, -1500, 583))
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from materials import Nodes, _hex
from stage import UNIT

COLOURS = ("#ff3b2f", "#ffc13d", "#3dff6e")


def hanging(start, end, sag, step):
    """Places on a cord between two points, `step` apart."""
    start, end = np.array(start, float), np.array(end, float)
    count = max(2, round(np.linalg.norm(end - start) / step))
    along = np.linspace(0, 1, count + 1)[:, None]
    down = 4 * along * (1 - along) * sag
    return start + (end - start) * along - down * np.array([0, 0, 1])


class Trims:
    def __init__(self, stage):
        self.stage = stage
        self.made = {}

    def string(self, layer, start, end, sag=18, step=34, size=6, groups=("bulbs-a", "bulbs-b"), colours=COLOURS):
        """A cord with bulbs; neighbours belong to other passes."""
        places = hanging(start, end, sag, step)
        self.cord(layer, places, 1.6)
        for turn, group in enumerate(groups):
            for number, colour in enumerate(colours):
                mine = [at for i, at in enumerate(places) if i % len(groups) == turn and i // len(groups) % len(colours) == number]
                self.beads(layer, mine, size, colour, group)

    def cord(self, layer, places, thick, colour="#10160f"):
        data = bpy.data.curves.new("cord", "CURVE")
        data.dimensions, data.bevel_depth = "3D", thick / 2 * UNIT
        line = data.splines.new("POLY")
        line.points.add(len(places) - 1)
        for point, at in zip(line.points, places):
            point.co = (*[x * UNIT for x in at], 1)
        return self._stand(layer, data, colour)

    def beads(self, layer, places, size, colour, group, power=7.0):
        """Glowing balls, all in one mesh."""
        if not len(places):
            return None
        ball = bmesh.new()
        for at in places:
            bmesh.ops.create_icosphere(
                ball, subdivisions=2, radius=size / 2 * UNIT, matrix=Matrix.Translation([x * UNIT for x in at])
            )
        data = bpy.data.meshes.new("beads")
        ball.to_mesh(data)
        ball.free()
        return self._stand(layer, data, colour, group, power)

    def star(self, layer, at, size, group="star", colour="#ffd35a", points=5, power=5.0):
        """A star that is one from every side: two that cross."""
        for yaw in (22, 112):
            shape = bmesh.new()
            turns = [math.pi / 2 + math.pi * i / points for i in range(points * 2)]
            ring = [
                shape.verts.new((0, math.cos(t) * size / 2 * (1 if i % 2 == 0 else 0.45), math.sin(t) * size / 2 * (1 if i % 2 == 0 else 0.45)))
                for i, t in enumerate(turns)
            ]
            for side in (-1, 1):
                tip = shape.verts.new((side * size * 0.12, 0, 0))
                for i, corner in enumerate(ring):
                    shape.faces.new((tip, corner, ring[(i + 1) % len(ring)]))
            data = bpy.data.meshes.new("star")
            shape.to_mesh(data)
            shape.free()
            thing = self._stand(layer, data, colour, group, power)
            thing.matrix_world = Matrix.Translation(Vector(at) * UNIT) @ Matrix.Rotation(math.radians(yaw), 4, "Z") @ Matrix.Scale(UNIT, 4)

    def wreath(self, layer, at, size, yaw):
        """Fir twigs in a ring with a red bow, facing towards yaw."""
        random = np.random.default_rng(int(size))
        twigs = bmesh.new()
        for i in range(260):
            turn, around = random.uniform(0, 2 * math.pi), random.uniform(0, 2 * math.pi)
            thick = size * 0.13
            out = size * 0.37 + math.cos(around) * thick * 0.6
            spot = Matrix.Translation((math.sin(around) * thick * 0.6, math.cos(turn) * out, math.sin(turn) * out))
            lean = Matrix.Rotation(turn, 4, "X") @ Matrix.Rotation(around, 4, "Z") @ Matrix.Rotation(random.uniform(0.5, 1.3), 4, "Y")
            bmesh.ops.create_cone(
                twigs, cap_ends=False, segments=5, radius1=size * 0.035, radius2=0, depth=size * 0.2, matrix=spot @ lean
            )
        data = bpy.data.meshes.new("wreath")
        twigs.to_mesh(data)
        twigs.free()
        bow = bmesh.new()
        for side, wide, tall, down in ((-1, 0.2, 0.12, 0), (1, 0.2, 0.12, 0), (-0.6, 0.07, 0.22, -0.13), (0.6, 0.07, 0.22, -0.13), (0, 0.08, 0.09, 0)):
            where = Matrix.Translation((size * 0.1, side * size * 0.1, size * (-0.36 + down)))
            lean = Matrix.Rotation(side * 0.35, 4, "X")
            shape = Matrix.Diagonal((size * 0.05, size * wide, size * tall, 1))
            bmesh.ops.create_uvsphere(bow, u_segments=20, v_segments=12, radius=0.5, matrix=where @ lean @ shape)
        ribbon = bpy.data.meshes.new("bow")
        bow.to_mesh(ribbon)
        bow.free()
        for mesh, colour in ((data, "#1f5a2c"), (ribbon, "#c31f22")):
            thing = self._stand(layer, mesh, colour)
            thing.matrix_world = Matrix.Translation(Vector(at) * UNIT) @ Matrix.Rotation(math.radians(yaw), 4, "Z") @ Matrix.Scale(UNIT, 4)

    def _stand(self, layer, data, colour, group=None, power=0.0):
        data.materials.append(self._material(colour, power))
        thing = bpy.data.objects.new(data.name, data)
        self.stage.scene.collection.objects.link(thing)
        if group:
            thing.lightgroup = self.stage._group(group)
        self.stage.layers.setdefault(layer, []).append(thing)
        return thing

    def _material(self, colour, power):
        key = (colour, power)
        if key not in self.made:
            material = bpy.data.materials.new("trim")
            material.use_nodes = True
            material.node_tree.nodes.clear()
            nodes = Nodes(material.node_tree)
            tone = (*_hex(colour), 1.0)
            nodes.finish(nodes.emission(tone, power) if power else nodes.principled(tone, 0.7))
            self.made[key] = material
        return self.made[key]
