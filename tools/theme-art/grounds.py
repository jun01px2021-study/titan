"""Buildings and land a scene makes itself, standing in the world (made.py is
for small things on a bench). Places are (right, far, up) in the game's units,
as a camera that looks along yaw 0 sees them; parts of one look are one mesh."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from made import Bench
from materials import Nodes, _hex
from stage import UNIT

# (right, far, up) as Blender has it.
WORLD = Matrix(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))


def bumps(right, far, size, seed=0.0, octaves=6):
    """Soft random hills, about -1 to 1."""
    return noise.fractal(Vector((right / size, far / size, seed)), 1.0, 2.0, octaves)


class Site:
    """Everything of one look in one layer: `with` it, add shapes, done."""

    def __init__(self, stage, layer, look, bevel=0.0, smooth=False, body=""):
        self.bench, self.look = Bench(stage, layer), look
        self.bevel, self.smooth, self.body = bevel, smooth, body

    def __enter__(self):
        self.mesh = bmesh.new()
        return self

    def __exit__(self, *fault):
        if fault[0] is None:
            bmesh.ops.recalc_face_normals(self.mesh, faces=self.mesh.faces)
            for face in self.mesh.faces:
                face.smooth = self.smooth
            self.mesh.transform(Matrix.Scale(UNIT, 4) @ WORLD)
            data = bpy.data.meshes.new("site")
            self.mesh.to_mesh(data)
            thing = bpy.data.objects.new("site", data)
            self.bench.stage.scene.collection.objects.link(thing)
            self.bench._dress(thing, self.look)
            if self.body:
                self._shell(thing)
            self.bench._bevel(thing, self.bevel)
            if self.smooth:
                how = thing.modifiers.new("edges", "EDGE_SPLIT")
                how.split_angle = math.radians(42)
        self.mesh.free()

    def _shell(self, thing):
        """What glows also has a colour of its own, for while it is off."""
        material = thing.data.materials[0]
        if material.get("shell"):
            return
        material["shell"] = True
        nodes = Nodes(material.node_tree)
        out = next(node for node in material.node_tree.nodes if node.type == "OUTPUT_MATERIAL")
        glow = out.inputs["Surface"].links[0].from_socket
        colour = (*_hex(self.body), 1.0)
        material.node_tree.links.new(nodes.add(nodes.principled(colour, 0.5), glow), out.inputs["Surface"])

    def box(self, size, at, turn=0.0, lean=0.0):
        """(across, deep, tall) with its middle at a place."""
        spin = Matrix.Rotation(math.radians(-turn), 4, "Z") @ Matrix.Rotation(math.radians(lean), 4, "Y")
        bmesh.ops.create_cube(self.mesh, size=1, matrix=Matrix.Translation(at) @ spin @ Matrix.Diagonal((*size, 1)))

    def beam(self, start, end, thick, end_thick=None, sides=10):
        """A round pole between two places."""
        start, end = Vector(start), Vector(end)
        way = end - start
        turn = way.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(
            self.mesh,
            cap_ends=True,
            segments=sides,
            radius1=thick / 2,
            radius2=(thick if end_thick is None else end_thick) / 2,
            depth=way.length,
            matrix=Matrix.Translation((start + end) / 2) @ turn,
        )

    def ball(self, at, size):
        shape = Matrix.Translation(at) @ Matrix.Diagonal((*(v / 2 for v in size), 1))
        bmesh.ops.create_uvsphere(self.mesh, u_segments=20, v_segments=12, radius=1, matrix=shape)

    def round(self, line, at, sides=48, petals=0, deep=0.0, part=None):
        """A round thing from its outline [(radius, height)]; `petals` waves
        its edge, `part` = (n, of) keeps every n-th stripe of the petals."""
        rings = []
        for radius, high in line:
            ring = []
            for number in range(sides):
                way = 2 * math.pi * number / sides
                wave = 1 + deep * abs(math.sin(petals * way / 2)) if petals else 1
                ring.append(
                    self.mesh.verts.new(
                        (at[0] + radius * wave * math.cos(way), at[1] + radius * wave * math.sin(way), at[2] + high)
                    )
                )
            rings.append(ring)
        for low, high in zip(rings, rings[1:]):
            for number in range(sides):
                if part and number * petals // sides % part[1] != part[0]:
                    continue
                after = (number + 1) % sides
                self.mesh.faces.new((low[number], low[after], high[after], high[number]))

    def sheet(self, rows, keep=None):
        """A skin through rows of places; `keep` picks faces by their middle."""
        made = [[self.mesh.verts.new(at) for at in row] for row in rows]
        for low, high in zip(made, made[1:]):
            for number in range(len(low) - 1):
                corners = (low[number], low[number + 1], high[number + 1], high[number])
                if keep is None or keep(sum((corner.co for corner in corners), Vector()) / 4):
                    self.mesh.faces.new(corners)

    def slab(self, outline, far, deep):
        """A flat shape [(right, up)] with a thickness, facing the viewer."""
        sides = [[self.mesh.verts.new((right, far + step, up)) for right, up in outline] for step in (0, deep)]
        self.mesh.faces.new(sides[0])
        self.mesh.faces.new(sides[1][::-1])
        for number in range(len(outline)):
            after = (number + 1) % len(outline)
            self.mesh.faces.new((sides[0][number], sides[0][after], sides[1][after], sides[1][number]))


def words(stage, layer, look, text, at, tall, deep=4.0, bold=0.018):
    """Letters that stand in the world and face the viewer."""
    data = bpy.data.curves.new("words", "FONT")
    data.body, data.align_x, data.align_y = text, "CENTER", "CENTER"
    data.size, data.extrude, data.space_character = tall * UNIT, deep / 2 * UNIT, 1.08
    data.offset = tall * bold * UNIT
    thing = bpy.data.objects.new("words", data)
    stage.scene.collection.objects.link(thing)
    stand = WORLD @ Matrix.Rotation(math.radians(90), 4, "X")
    thing.matrix_world = Matrix.Translation(WORLD @ (Vector(at) * UNIT)) @ stand
    return Bench(stage, layer)._dress(thing, look)
