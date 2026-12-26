"""The eyes of a Source model whose material has the older "Eyes" shader (the
Half-Life 2 characters): the white of the eye is a texture on the mesh, and the
engine lays the iris over it from the front. A web file has one colour texture,
so `with_iris` paints the iris into it. TF2's own eyes ("EyeRefract") need none
of this: their iris texture has the white in it.

Used by mdl_mesh.py (where the iris falls) and mdl_material.py (the picture).
"""

import struct

# mstudiomodel_t: numeyeballs, eyeballindex; mstudiomesh_t: materialtype, materialparam
_EYEBALLS = 100
_MESH_EYE = 24
# mstudioeyeball_t, from its bone on: bone, org, zoffset, radius, up, forward,
# texture, unused, iris_scale
_EYEBALL_SIZE = 172
_EYEBALL = struct.Struct("<i3f2f3f3f2if")
# The side of a painted eye: both of its textures are 64.
SIZE = 128


def _dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(a):
    length = _dot(a, a) ** 0.5 or 1.0
    return tuple(x / length for x in a)


def _local(matrix, point):
    return tuple(_dot(matrix[row * 4 : row * 4 + 3], point) + matrix[row * 4 + 3] for row in range(3))


def iris_spots(data, model, mesh, bones, positions):
    """Where each vertex of a mesh is on the iris texture when the eye looks
    ahead, as the engine works it out (R_StudioEyeballPosition), or None when
    the mesh is no eye. `model`, `mesh`: where their blocks start."""
    kind, number = struct.unpack_from("<2i", data, mesh + _MESH_EYE)
    count, index = struct.unpack_from("<2i", data, model + _EYEBALLS)
    if kind != 1 or not 0 <= number < count or not positions:
        return None
    values = _EYEBALL.unpack_from(data, model + index + number * _EYEBALL_SIZE + 4)
    centre, inward, up, ahead, scale = values[1:4], values[4], values[6:9], values[9:12], values[14]
    points = [
        tuple(a - b for a, b in zip(_local(bones[values[0]].pose_to_bone, position), centre))
        for position in positions
    ]
    # Some models store it the wrong way round: the engine takes what the
    # character looks at instead, which is on the side of the eye one sees.
    if sum(_dot(point, ahead) for point in points) < 0:
        ahead = tuple(-x for x in ahead)
    right = _unit(_cross(ahead, up))
    ahead = _unit(tuple(a + inward * r for a, r in zip(ahead, right)))
    right = _unit(_cross(ahead, up))
    up = _unit(_cross(right, ahead))
    return [(0.5 - scale * _dot(point, right), 0.5 - scale * _dot(point, up)) for point in points]


def _corners(part):
    """Each triangle as what turns a spot of the white into one of the iris:
    (first corner, the two sides, their area) on the one, corners on the other."""
    for at in range(0, len(part.indices), 3):
        a, b, c = part.indices[at : at + 3]
        (ax, ay), (bx, by), (cx, cy) = part.uvs[a], part.uvs[b], part.uvs[c]
        area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) > 1e-9:
            yield (ax, ay, bx - ax, by - ay, cx - ax, cy - ay, area), [part.iris[i] for i in (a, b, c)]


def _spot(triangles, u, v):
    """The spot of the iris texture over a spot of the white. Beside the mesh
    the nearest triangle goes on, so its edge shows no seam."""
    best, found = None, None
    for (ax, ay, bx, by, cx, cy, area), corners in triangles:
        second = ((u - ax) * cy - (v - ay) * cx) / area
        third = ((v - ay) * bx - (u - ax) * by) / area
        shares = (1 - second - third, second, third)
        if best is None or min(shares) > best:
            best, found = min(shares), (shares, corners)
    shares, corners = found
    return [sum(share * corner[axis] for share, corner in zip(shares, corners)) for axis in (0, 1)]


def _sample(pixels, width, height, u, v):
    """The colour at a spot of an RGBA picture, mixed from the four around it;
    nothing outside of it."""
    if not (0 <= u <= 1 and 0 <= v <= 1):
        return (0, 0, 0, 0)
    x, y = min(max(u * width - 0.5, 0), width - 1), min(max(v * height - 0.5, 0), height - 1)
    left, top = min(int(x), width - 2), min(int(y), height - 2)
    x, y = x - left, y - top
    four = (
        (pixels[left, top], (1 - x) * (1 - y)),
        (pixels[left + 1, top], x * (1 - y)),
        (pixels[left, top + 1], (1 - x) * y),
        (pixels[left + 1, top + 1], x * y),
    )
    return tuple(sum(colour[band] * share for colour, share in four) for band in range(4))


def with_iris(white, iris, parts):
    """The picture of the white of an eye with the iris on it, where the
    triangles of `parts` have it."""
    triangles = [triangle for part in parts if part.iris for triangle in _corners(part)]
    out = white.convert("RGB").resize((SIZE, SIZE), 2)
    if not triangles:
        return out
    pixels, painted = iris.convert("RGBA").load(), out.load()
    for y in range(SIZE):
        for x in range(SIZE):
            u, v = _spot(triangles, (x + 0.5) / SIZE, (y + 0.5) / SIZE)
            *colour, alpha = _sample(pixels, *iris.size, u, v)
            if alpha:
                alpha /= 255
                painted[x, y] = tuple(
                    round(under + (over - under) * alpha) for under, over in zip(painted[x, y], colour)
                )
    return out
