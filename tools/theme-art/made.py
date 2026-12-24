"""Things a scene builds itself, mostly the profile frame: rings, boxes and
balls of steel, bone or wood, far above the map so nothing of it shows.

  VIEWS["frame"] = bench_view("frame")
  bench = Bench(stage, "frame")
  bench.ring(112, 14, Look("#d8ccb0", bump=1.2))
  bench.box((40, 12, 10), at=(0, 118), turn=8, look=STEEL)

Places are (right, up) in the pixels of the finished picture, from its middle,
and an optional third number towards the viewer.
"""

import math

import bpy
from mathutils import Matrix, Vector

from bench import APART, MIDDLE
from materials import Nodes, _hex
from stage import UNIT


class Bench:
    def __init__(self, stage, layer, spot=0, size=264):
        self.stage, self.layer, self.size = stage, layer, size
        self.middle = Vector(MIDDLE) * UNIT + Vector((0, spot * APART * UNIT, 0))
        self.made = {}

    def spot(self, at):
        """A place on the bench in Blender's numbers."""
        right, up, near = (*at, 0)[:3]
        return self.middle + Vector((-near, -right, up)) * UNIT

    # --- shapes ---------------------------------------------------------------

    def ring(self, radius, thick, look, at=(0, 0), flat=1.0, edges=64):
        """A round frame, `thick` from its inner to its outer edge."""
        bpy.ops.mesh.primitive_torus_add(
            major_segments=192, minor_segments=edges, major_radius=radius * UNIT, minor_radius=thick / 2 * UNIT
        )
        return self._place(look, at, stretch=(1, 1, flat))

    def box(self, size, look, at=(0, 0), turn=0.0, tip=(0, 0), bevel=1.5):
        """A box of (across, tall, deep), turned clockwise by `turn`."""
        bpy.ops.mesh.primitive_cube_add(size=UNIT)
        thing = self._place(look, at, turn, tip, stretch=size)
        self._bevel(thing, bevel)
        return thing

    def rod(self, radius, long, look, at=(0, 0), turn=0.0, tip=(0, 0), end=None, sides=48, bevel=0.6):
        """A round stick that stands up; `end` is the radius of its top. With
        few sides it is a nut or a plank's peg."""
        top = radius if end is None else end
        bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=radius * UNIT, radius2=top * UNIT, depth=long * UNIT)
        thing = bpy.context.object
        thing.data.transform(Matrix.Rotation(math.radians(-90), 4, "X"))
        self._place(look, at, turn, tip)
        self._bevel(thing, bevel)
        return thing

    def disc(self, radius, deep, look, at=(0, 0), sides=96, bevel=0.8):
        """A coin, a bolt's head, a lamp's glass: it faces the viewer."""
        bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius * UNIT, depth=deep * UNIT)
        thing = self._place(look, at)
        self._bevel(thing, bevel)
        return thing

    def ball(self, size, look, at=(0, 0), turn=0.0, tip=(0, 0)):
        """An egg of (across, tall, deep)."""
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=UNIT / 2)
        return self._place(look, at, turn, tip, stretch=size)

    def cord(self, places, thick, look):
        """A round line through these places: a wire, a crack, a rail."""
        data = bpy.data.curves.new("cord", "CURVE")
        data.dimensions, data.bevel_depth, data.bevel_resolution = "3D", thick / 2 * UNIT, 6
        line = data.splines.new("NURBS")
        line.points.add(len(places) - 1)
        for point, at in zip(line.points, places):
            point.co = (*self.spot(at), 1)
        line.order_u, line.use_endpoint_u, line.resolution_u = 3, True, 8
        thing = bpy.data.objects.new("cord", data)
        self.stage.scene.collection.objects.link(thing)
        return self._dress(thing, look)

    def put(self, mesh, at=(0, 0), scale=1.0, turn=(0, 0, 0)):
        """A model of a pack on the bench."""
        self.stage.add(self.layer, mesh, at=[x / UNIT for x in self.spot(at)], turn=turn, scale=scale)

    # --- details --------------------------------------------------------------

    def cut(self, thing, other):
        """Takes the shape of `other` out of `thing`."""
        how = thing.modifiers.new("cut", "BOOLEAN")
        how.operation, how.object, how.solver = "DIFFERENCE", other, "EXACT"
        self.stage.layers[self.layer].remove(other)
        other.hide_render = True

    def rough(self, thing, depth, size, seed=0):
        """Dents and bulges: worn stone, bone, snow."""
        split = thing.modifiers.new("split", "SUBSURF")
        split.subdivision_type, split.levels, split.render_levels = "SIMPLE", 2, 3
        cloud = bpy.data.textures.new(f"cloud-{seed}", "CLOUDS")
        cloud.noise_scale, cloud.noise_depth = size * UNIT, 3
        how = thing.modifiers.new("rough", "DISPLACE")
        how.texture, how.strength, how.mid_level = cloud, depth * UNIT, 0.5
        how.texture_coords = "GLOBAL"
        return thing

    def _bevel(self, thing, width):
        if width > 0:
            how = thing.modifiers.new("bevel", "BEVEL")
            how.width, how.segments, how.limit_method = width * UNIT, 3, "ANGLE"

    def _place(self, look, at, turn=0.0, tip=(0, 0), stretch=(1, 1, 1)):
        """Stands the new shape upright, facing the viewer."""
        thing = bpy.context.object
        # x to the right, y up, z towards the viewer.
        face = Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))).to_4x4()
        spin = Matrix.Rotation(math.radians(-turn), 4, "Z")
        lean = Matrix.Rotation(math.radians(tip[0]), 4, "X") @ Matrix.Rotation(math.radians(tip[1]), 4, "Y")
        thing.data.transform(Matrix.Diagonal((*stretch, 1)))
        thing.matrix_world = Matrix.Translation(self.spot(at)) @ face @ spin @ lean
        for polygon in thing.data.polygons:
            polygon.use_smooth = True
        return self._dress(thing, look)

    def _dress(self, thing, look):
        thing.data.materials.clear()
        thing.data.materials.append(self._material(look))
        if look.glow:
            thing.lightgroup = self.stage._group(look.group or "glow")
        self.stage.layers.setdefault(self.layer, []).append(thing)
        return thing

    def _material(self, look):
        if look in self.made:
            return self.made[look]
        material = bpy.data.materials.new("made")
        material.use_nodes = True
        nodes = Nodes(material.node_tree)
        material.node_tree.nodes.clear()
        colour = (*_hex(look.colour), 1.0)
        if look.glow:
            nodes.finish(nodes.emission(colour, look.glow))
            self.made[look] = material
            return material
        grain = nodes.new("ShaderNodeTexNoise")
        nodes.plug(nodes.out("ShaderNodeNewGeometry", "Position"), grain.inputs["Vector"])
        grain.inputs["Scale"].default_value = 1 / (look.grain * UNIT)
        grain.inputs["Detail"].default_value = 6
        if look.dark:
            stain = nodes.new("ShaderNodeMapRange")
            nodes.plug(grain.outputs["Fac"], stain.inputs[0])
            stain.inputs[1].default_value, stain.inputs[2].default_value = 0.38, 0.6
            colour = nodes.mix_colour("MIX", stain.outputs[0], (*_hex(look.dark), 1.0), colour)
        shader = nodes.principled(colour, look.rough)
        body = shader.node
        body.inputs["Metallic"].default_value = look.metal
        if look.bump:
            bump = nodes.new("ShaderNodeBump")
            bump.inputs["Distance"].default_value = look.bump * UNIT
            nodes.plug(grain.outputs["Fac"], bump.inputs["Height"])
            nodes.plug(bump.outputs[0], body.inputs["Normal"])
        nodes.finish(shader)
        self.made[look] = material
        return material

