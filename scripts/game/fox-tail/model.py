"""The Fox Tail's .mdl, .vvd and .dx90.vtx (make.py)."""

import hashlib
import math
import struct

import numpy as np

from shape import BONES, HIP, HIP_PLACE, HIP_TURN, Line, build, skeleton, unit, weights

NAME = "fox_tail"
FOLDER = "models/titan/fox_tail"

# The swing, a row for each of the outer four bones: stiffness, damping, largest angle in degrees. Low damping
# keeps it swaying after a stop. The tail lags by speed * damping / stiffness, so a run takes it to the limits.
SWING = ((280, 4.6, 9), (250, 4.4, 13), (220, 4.2, 17), (200, 4.0, 21))
STILL = len(BONES) - len(SWING)

MODEL = f"titan/{NAME}/{NAME}"  # below models/
SURFACE = "default"
VERTEX = np.dtype([
    ("share", "<3f4"), ("bone", "u1", 3), ("bones", "u1"), ("place", "<3f4"), ("normal", "<3f4"), ("uv", "<2f4"),
])  # fmt: skip
STRIP_VERTEX = np.dtype([("slots", "u1", 3), ("bones", "u1"), ("vertex", "<u2"), ("ids", "u1", 3)])

# Sizes of the tables of a version 48 .mdl.
HEADER, HEADER2, BONE, JIGGLE, LINEAR, BOX, BOX_SET = 408, 256, 216, 140, 64, 68, 12
ANIM, SEQUENCE, TEXTURE, PART, SUBMODEL, MESH = 100, 212, 64, 16, 148, 116
# Bone flags: moved by code, has a hitbox, moves vertices.
MOVED, HAS_BOX, HAS_VERTICES = 0x4, 0x100, 0x400
JIGGLE_BONE = 5
FLEXIBLE, ANGLE_LIMIT, KEEP_LENGTH = 0x1, 0x10, 0x20
CACHE = 24  # corners a graphics card of that time remembers
POSITION_STEP, TURN_STEP = 128 / 32767, math.pi / 8 / 32767  # units of packed movement; nothing here moves


def even(values):
    """Five decimals. The last bit of a sine is not the same on every computer, and the files must be."""
    return np.round(np.asarray(values, float), 5) + 0.0  # + 0.0: no minus zero


def hip():
    """The hip bone in the model's space (y up, front +z)."""
    m = np.eye(4)
    c, s = math.cos(HIP_TURN), math.sin(HIP_TURN)
    m[:3, :3] = [[1, 0, 0], [0, c, -s], [0, s, c]]
    m[:3, 3] = HIP_PLACE
    return m


def tangents(places, normals, uvs, triangles):
    """Per vertex the way in which the picture runs to the right, and the side (1 or -1) of its other axis."""
    a, b, c = triangles.T
    e, f = places[b] - places[a], places[c] - places[a]
    (du, dv), (eu, ev) = (uvs[b] - uvs[a]).T, (uvs[c] - uvs[a]).T
    area = du * ev - eu * dv
    area = np.where(np.abs(area) < 1e-9, np.inf, area)[:, None]
    right, down = (e * ev[:, None] - f * dv[:, None]) / area, (f * du[:, None] - e * eu[:, None]) / area
    rights, downs = np.zeros_like(places), np.zeros_like(places)
    for corner in (a, b, c):
        np.add.at(rights, corner, unit(right))
        np.add.at(downs, corner, unit(down))
    along = rights - normals * (rights * normals).sum(1, keepdims=True)
    lost = np.linalg.norm(along, axis=1) < 1e-4  # no picture there: any way at right angles will do
    along[lost] = np.cross(normals[lost], np.where(np.abs(normals[lost][:, :1]) < 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]]))
    along = unit(along)
    side = np.where((np.cross(normals, along) * downs).sum(1) < 0, -1.0, 1.0)
    return np.column_stack([along, side]).astype("<f4")


def in_cache_order(triangles):
    """The triangles in an order that uses each corner again while the graphics card still remembers it."""
    left, cache, out = [tuple(map(int, t)) for t in triangles], [], []
    of = {}
    for i, t in enumerate(left):
        for v in t:
            of.setdefault(v, set()).add(i)
    todo = set(range(len(left)))
    while todo:
        near = {i for v in cache for i in of[v]} or {min(todo)}

        def worth(i):
            known = sum(CACHE - cache.index(v) if v in cache else 0 for v in left[i])
            return known + sum(12 / len(of[v]) for v in left[i]), -i

        best = max(near, key=worth)
        todo.discard(best)
        out.append(left[best])
        for v in left[best]:
            of[v].discard(best)
            if v in cache:
                cache.remove(v)
            cache.insert(0, v)
        del cache[CACHE:]
    return np.array(out)


def ready_mesh():
    """(vertices, tangents, triangles) as the files want them."""
    places, normals, uvs, spots, triangles = build()
    turn = hip()
    places, normals, uvs = even(places @ turn[:3, :3].T + turn[:3, 3]), even(normals @ turn[:3, :3].T), even(uvs)
    side = even(tangents(places, normals, uvs, triangles)).astype("<f4")
    triangles = in_cache_order(triangles[:, [0, 2, 1]])  # the game's triangles run clockwise
    share = even(weights(spots))
    order = np.argsort(-share, axis=1, kind="stable")[:, :3]
    share = np.take_along_axis(share, order, 1)
    share[:, 0] = even(1 - share[:, 1] - share[:, 2])
    out = np.zeros(len(places), VERTEX)
    out["share"], out["bone"], out["bones"] = share, np.where(share > 0, order, 0), (share > 0).sum(1)
    out["place"], out["normal"], out["uv"] = places, normals, uvs
    return out, side, triangles


def vvd(vertices, side):
    count = len(vertices)
    at = 64 + vertices.nbytes
    head = struct.pack("<4s3i8i4i", b"IDSV", 4, 0, 1, *[count] * 8, 0, 64, 64, at)
    return bytearray(head + vertices.tobytes() + side.tobytes())


def vtx(vertices, triangles):
    """One strip group with one strip. The tables follow each other; an offset counts from its own table."""
    names, first, corners = np.unique(triangles.ravel(), return_index=True, return_inverse=True)
    rank = np.argsort(np.argsort(first))  # vertices in the order of their first use
    group = np.zeros(len(names), STRIP_VERTEX)
    group["vertex"][rank] = names
    group["slots"] = (0, 1, 2)
    group["bones"], group["ids"] = vertices["bones"][group["vertex"]], vertices["bone"][group["vertex"]]
    indices = rank[corners.ravel()].astype("<u2")
    bones = range(len(BONES) + 1)
    head, tables = 36, (8, 8, 8, 12, 9, 25, 27)  # material swaps, part, model, detail level, mesh, group, strip
    swaps, part, model, level, mesh, strips, strip = (head + sum(tables[:i]) for i in range(len(tables)))
    at_vertices = head + sum(tables) + 1  # +1: the 16 bit numbers at even places
    at_indices = at_vertices + group.nbytes
    at_indices += at_indices % 2
    at_bones = at_indices + indices.nbytes
    at_bones += -at_bones % 4
    out = bytearray(at_bones)
    # version, cache size, most bones of a strip, a triangle and a vertex, checksum, detail levels
    struct.pack_into("<2i2H6i", out, 0, 7, CACHE, 53, 9, 3, 0, 1, swaps, 1, part)
    struct.pack_into("<2i", out, swaps, 0, 8)
    struct.pack_into("<2i", out, part, 1, model - part)
    struct.pack_into("<2i", out, model, 1, level - model)
    struct.pack_into("<2if", out, level, 1, mesh - level, 0.0)
    struct.pack_into("<2iB", out, mesh, 1, strips - mesh, 0)
    n, m = len(group), len(indices)
    struct.pack_into("<6iB", out, strips, n, at_vertices - strips, m, at_indices - strips, 1, strip - strips, 2)
    most = int(vertices["bones"].max())
    struct.pack_into("<4ihB2i", out, strip, m, 0, n, 0, most, 1, len(bones), at_bones - strip)
    out[at_vertices : at_vertices + group.nbytes] = group.tobytes()
    out[at_indices : at_indices + indices.nbytes] = indices.tobytes()
    return out + b"".join(struct.pack("<2i", k, k) for k in bones)


def quaternion(m):
    """x, y, z, w of a turn."""
    w = math.sqrt(max(0.0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    x = math.copysign(math.sqrt(max(0.0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2, m[2, 1] - m[1, 2])
    y = math.copysign(math.sqrt(max(0.0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2, m[0, 2] - m[2, 0])
    z = math.copysign(math.sqrt(max(0.0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2, m[1, 0] - m[0, 1])
    return x, y, z, w


def angles(m):
    """The three turns of a matrix: about x, then y, then z. A half turn is always written as plus."""
    turns = math.atan2(m[2, 1], m[2, 2]), math.asin(np.clip(-m[2, 0], -1, 1)), math.atan2(m[1, 0], m[0, 0])
    return [abs(turn) if abs(turn) > 3.14159 else turn for turn in turns]


class Tables:
    """A file that grows at its end."""

    def __init__(self, size):
        self.b = bytearray(size)

    def add(self, data):
        self.b += bytes(-len(self.b) % 4)
        self.b += data if isinstance(data, (bytes, bytearray)) else bytes(data)
        return len(self.b) - (len(data) if isinstance(data, (bytes, bytearray)) else data)

    def text(self, s):
        self.b += s.encode() + b"\0"
        return len(self.b) - len(s) - 1

    def ints(self, at, *values):
        struct.pack_into(f"<{len(values)}i", self.b, at, *values)

    def floats(self, at, *values):
        struct.pack_into(f"<{len(values)}f", self.b, at, *values)


def add_bones(t, vertices):
    """The bone table, each bone's swing, the same numbers once more in rows, and a hitbox for each bone."""
    names = [HIP, *(f"{NAME}_{k + 1}" for k in range(len(BONES)))]
    n = len(names)
    rest = [hip(), *(hip() @ m for m in skeleton())]
    line, ends = Line(), [*BONES, 1.0]
    table = t.add(BONE * n)
    t.ints(156, n, table)
    rows = {key: [] for key in ("flags", "parent", "place", "quat", "turn", "to_bone", "step", "turn_step", "align")}
    for k, m in enumerate(rest):
        at, local, swings = table + BONE * k, m if k == 0 else np.linalg.inv(rest[k - 1]) @ m, k > STILL
        row = {
            "flags": [HAS_VERTICES | HAS_BOX | (MOVED if swings else 0)],
            "parent": [k - 1],
            "place": even(local[:3, 3]),
            "quat": even(quaternion(local)),
            "turn": even(angles(local)),
            "to_bone": even(np.linalg.inv(m)[:3].ravel()),
            "step": [POSITION_STEP] * 3,
            "turn_step": [TURN_STEP] * 3,
            "align": [0.0] * 4,
        }
        for key, values in row.items():
            rows[key] += [*values]
        t.ints(at, t.text(names[k]) - at, k - 1, *[-1] * 6)
        t.floats(at + 32, *row["place"], *row["quat"], *row["turn"], *row["step"], *row["turn_step"], *row["to_bone"])
        t.ints(at + 160, row["flags"][0], JIGGLE_BONE if swings else 0)
        t.ints(at + 176, t.surface - at, 1)
        if swings:
            stiff, damp, limit = SWING[k - 1 - STILL]
            length = even(np.linalg.norm(line.place(ends[k]) - line.place(ends[k - 1])))
            swing = t.add(JIGGLE)
            t.ints(swing, FLEXIBLE | ANGLE_LIMIT | KEEP_LENGTH)
            # length, weight of the tip, sideways, up and down, along (not used: the length is kept), limit
            t.floats(swing + 4, length, 0, stiff, damp, stiff, damp, 100, 0, math.radians(limit))
            t.ints(at + 168, swing - at)
    t.ints(364, t.add(bytes(sorted(range(n), key=lambda k: names[k]))))

    linear = t.add(LINEAR)
    t.ints(linear, n)
    for i, (key, values) in enumerate(rows.items()):
        kind = "i" if key in ("flags", "parent") else "f"
        t.ints(linear + 4 + 4 * i, t.add(struct.pack(f"<{len(values)}{kind}", *values)) - linear)
    t.ints(t.second + 16, linear - t.second)

    boxes = t.add(BOX_SET)
    first = t.add(BOX * n)
    t.ints(172, 1, boxes)
    t.ints(boxes, t.text("default") - boxes, n, first - boxes)
    for k, m in enumerate(rest):
        mine = vertices["place"][vertices["bone"][:, 0] == k]
        mine = mine if len(mine) else m[None, :3, 3]
        own = np.column_stack([mine, np.ones(len(mine))]) @ np.linalg.inv(m)[:3].T
        t.ints(first + BOX * k, k, 0)
        t.floats(first + BOX * k + 8, *even(own.min(0)), *even(own.max(0)))
    return n, rest[0]


def add_pose(t, bones, root, box):
    """One pose that stands still. Only the hip bone is written down; the others rest where the table has them."""
    bits = 0
    quat = even(quaternion(root))
    for i, v in enumerate(quat[:3]):
        bits |= min(int(v * 2**20) + 2**20, 2**21 - 1) << (21 * i)
    bits |= (quat[3] < 0) << 63
    anim = t.add(ANIM)
    pose = t.add(struct.pack("<BBhQ3e", 0, 0x20 | 0x01, 0, bits, *root[:3, 3]))  # whole turn, whole place
    t.ints(anim, -anim, t.text("@idle") - anim)
    t.floats(anim + 8, 30.0)
    t.ints(anim + 16, 1)
    t.ints(anim + 56, pose - anim)
    t.ints(180, 1, anim)

    seq = t.add(SEQUENCE)
    t.ints(seq, -seq, t.text("idle") - seq, t.empty - seq, 0, -1)
    t.floats(seq + 32, *box)
    t.ints(seq + 56, 1, t.add(struct.pack("<h", 0)) - seq, 0, 1, 1, -1, -1)
    t.floats(seq + 104, 0.2, 0.2)
    t.ints(seq + 156, t.add(struct.pack(f"<{bones}f", *[1.0] * bones)) - seq)
    t.ints(188, 1, seq)


def mdl(vertices):
    t = Tables(HEADER)
    box = [*vertices["place"].min(0).tolist(), *vertices["place"].max(0).tolist()]
    struct.pack_into("<4s2i64s", t.b, 0, b"IDST", 48, 0, f"{MODEL}.mdl".encode())
    t.floats(92, *((a + b) / 2 for a, b in zip(box, box[3:])), *box)  # where it takes its light, its size
    t.ints(152, 1)  # the hitboxes were worked out from the vertices
    t.second = t.add(HEADER2)
    t.ints(400, t.second)
    t.ints(t.second + 20, t.text(f"{MODEL}.mdl") - t.second)
    t.empty, t.surface = t.text(""), t.text(SURFACE)
    t.ints(308, t.surface, t.empty, 0)
    t.floats(328, 1.0)  # weight
    t.ints(332, 1)  # solid
    t.ints(348, t.empty)

    bones, root = add_bones(t, vertices)
    add_pose(t, bones, root, box)

    skin = t.add(TEXTURE)
    t.ints(skin, t.text(NAME) - skin)
    t.ints(204, 1, skin)
    folder = t.text(FOLDER.replace("/", "\\") + "\\")
    t.ints(212, 1, t.add(struct.pack("<i", folder)), 1, 1, t.add(struct.pack("<h", 0)))

    count = len(vertices)
    part, model, mesh = t.add(PART), t.add(SUBMODEL), t.add(MESH)
    t.ints(part, t.text("tail") - part, 1, 1, model - part)
    t.b[model : model + 64] = NAME.encode().ljust(64, b"\0")
    t.ints(model + 72, 1, mesh - model, count)
    t.ints(mesh, 0, model - mesh, count)
    t.ints(mesh + 52, *[count] * 8)
    t.ints(232, 1, part)
    # The kinds of table it does not have: none of them, at the end.
    t.add(0)
    for at in (164, 240, 260, 268, 276, 284, 292, 300, 320, 336):
        t.ints(at, 0, len(t.b))
    t.ints(76, len(t.b))
    return t.b


def model_files():
    vertices, side, triangles = ready_mesh()
    files = {".mdl": mdl(vertices), ".vvd": vvd(vertices, side), ".dx90.vtx": vtx(vertices, triangles)}
    # The three carry one number, and another one after every change.
    number = hashlib.sha1(b"".join(files.values())).digest()[:4]
    for end, at in ((".mdl", 8), (".vvd", 8), (".dx90.vtx", 16)):
        files[end][at : at + 4] = number
    print(f"{len(vertices)} vertices, {len(triangles)} triangles, {len(BONES) + 1} bones")
    return files
