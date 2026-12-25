"""More shapes for a Bench (made.py), each one mesh of many parts: boards and
tiles, bottles turned on a lathe, and soft bodies and feathers made of eggs."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from stage import UNIT

# (right, up, near) as Blender has it: away from the viewer, left, up.
FACE = Matrix(((0, 0, -1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def _thing(bench, mesh, look, at, smooth=True):
    for face in mesh.faces:
        face.smooth = smooth
    mesh.transform(Matrix.Scale(UNIT, 4) @ FACE)
    data = bpy.data.meshes.new("shape")
    mesh.to_mesh(data)
    mesh.free()
    thing = bpy.data.objects.new("shape", data)
    bench.stage.scene.collection.objects.link(thing)
    thing.matrix_world = Matrix.Translation(bench.spot(at))
    return bench._dress(thing, look)


def boards(bench, parts, look, bevel=0.6):
    """Many boxes of one look: [((across, tall, deep), (right, up, near), turn)]."""
    mesh = bmesh.new()
    for size, at, *turn in parts:
        spin = Matrix.Rotation(math.radians(-turn[0]), 4, "Z") if turn else Matrix()
        bmesh.ops.create_cube(mesh, size=1, matrix=Matrix.Translation(at) @ spin @ Matrix.Diagonal((*size, 1)))
    thing = _thing(bench, mesh, look, (0, 0), smooth=False)
    bench._bevel(thing, bevel)
    return thing


def lathe(bench, line, look, at=(0, 0), sides=40, turn=0.0, scale=1.0):
    """A round thing from its outline, bottom to top: [(radius, height)]."""
    mesh = bmesh.new()
    rings = []
    for radius, high in line:
        ring = []
        for number in range(sides):
            way = 2 * math.pi * number / sides
            ring.append(mesh.verts.new((radius * scale * math.cos(way), high * scale, radius * scale * math.sin(way))))
        rings.append(ring)
    for low, high in zip(rings, rings[1:]):
        for number in range(sides):
            after = (number + 1) % sides
            mesh.faces.new((low[number], high[number], high[after], low[after]))
    mesh.faces.new(rings[0])
    mesh.faces.new(rings[-1][::-1])
    if turn:
        mesh.transform(Matrix.Rotation(math.radians(-turn), 4, "Z"))
    thing = _thing(bench, mesh, look, at)
    how = thing.modifiers.new("edges", "EDGE_SPLIT")
    how.split_angle = math.radians(50)
    return thing


def egg(at, size, turn=0.0):
    """One egg of (long, tall, deep), its front end turned up by `turn`."""
    return Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Diagonal((*(v / 2 for v in size), 1))


def feather(root, way, flat, long, wide, thick=0.5):
    """An egg from its root along `way`; `flat` is the side it shows."""
    way, flat = Vector(way).normalized(), Vector(flat).normalized()
    across = flat.cross(way).normalized()
    flat = way.cross(across).normalized()
    turn = Matrix((way, across, flat)).transposed().to_4x4()
    middle = Vector(root) + way * long / 2
    return Matrix.Translation(middle) @ turn @ Matrix.Diagonal((long / 2, wide / 2, thick / 2, 1))


def eggs(bench, parts, look, at=(0, 0), whole=None, melt=0.0, sides=24):
    """Many eggs as one mesh. `whole` moves them all; with `melt` they grow
    together into one body, that many pixels fine."""
    mesh = bmesh.new()
    for part in parts:
        bmesh.ops.create_uvsphere(mesh, u_segments=sides, v_segments=sides // 2, radius=1, matrix=(whole or Matrix()) @ part)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    thing = _thing(bench, mesh, look, at)
    if melt:
        how = thing.modifiers.new("melt", "REMESH")
        how.mode, how.voxel_size, how.use_smooth_shade = "VOXEL", melt * UNIT, True
        how = thing.modifiers.new("soft", "SMOOTH")
        how.factor, how.iterations = 0.5, 10
    return thing
