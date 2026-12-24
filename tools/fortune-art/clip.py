"""Cuts one landmark out of a map: the world's faces are cut at the sides of
its box, a prop stays whole when its middle is inside."""

import numpy as np

# What one row of a cut triangle's corner holds.
PLACE, NORMAL, UV, BLEND = slice(0, 3), slice(3, 6), slice(6, 8), 8


def corners(mesh, rows=slice(None)):
    """Everything a corner has side by side: (triangles, 3, 9)."""
    parts = (mesh.place[rows], mesh.normal[rows], mesh.uv[rows], mesh.blend[rows][..., None])
    return np.concatenate(parts, -1)


def cut_polygon(polygon, low, high):
    """A polygon without what lies outside the box, or [] when nothing is left."""
    for axis in range(3):
        for limit, sign in ((low[axis], 1), (high[axis], -1)):
            out = []
            for at, one in enumerate(polygon):
                two = polygon[(at + 1) % len(polygon)]
                from_one, from_two = sign * (one[axis] - limit), sign * (two[axis] - limit)
                if from_one >= 0:
                    out.append(one)
                if (from_one >= 0) != (from_two >= 0):
                    out.append(one + (two - one) * (from_one / (from_one - from_two)))
            polygon = out
            if len(polygon) < 3:
                return []
    return polygon


def props_inside(mesh, lowest, highest, low, high):
    """True for the triangles of the props whose middle is in the box."""
    is_prop = mesh.part > 0
    count = int(mesh.part.max(initial=0)) + 1
    prop_low, prop_high = np.full((count, 3), 1e9), np.full((count, 3), -1e9)
    parts = mesh.part[is_prop]
    np.minimum.at(prop_low, parts, lowest[is_prop])
    np.maximum.at(prop_high, parts, highest[is_prop])
    middle = (prop_low + prop_high) / 2
    inside = np.all((middle >= low) & (middle <= high), 1)
    out = np.zeros(len(mesh), bool)
    out[is_prop] = inside[parts]
    return is_prop, out


def clip(mesh, box, cut=()):
    """(corners, material of each triangle) of what stands in the box."""
    low, high = np.minimum(box[:3], box[3:]).astype(float), np.maximum(box[:3], box[3:]).astype(float)
    lowest, highest = mesh.place.min(1), mesh.place.max(1)
    touches = np.all((highest >= low) & (lowest <= high), 1)
    whole = np.all((lowest >= low) & (highest <= high), 1)
    is_prop, prop_kept = props_inside(mesh, lowest, highest, low, high)
    kept = np.where(is_prop, prop_kept, whole)
    made, made_of = [], []
    for row in np.flatnonzero(touches & ~whole & ~is_prop):
        polygon = cut_polygon(list(corners(mesh, slice(row, row + 1))[0]), low, high)
        for at in range(1, len(polygon) - 1):
            made.append(np.stack([polygon[0], polygon[at], polygon[at + 1]]))
            made_of.append(row)
    out, material = corners(mesh, kept), mesh.material[kept]
    if made:
        out = np.concatenate([out, np.stack(made).astype(np.float32)])
        material = np.concatenate([material, mesh.material[made_of]])
    if not len(out):
        raise ValueError(f"nothing stands in the box {list(box)}")
    middle, gone = out[..., PLACE].mean(1), np.zeros(len(out), bool)
    for hole in cut:
        hole_low, hole_high = np.minimum(hole[:3], hole[3:]), np.maximum(hole[:3], hole[3:])
        gone |= np.all((middle >= hole_low) & (middle <= hole_high), 1)
    return out[~gone], material[~gone]
