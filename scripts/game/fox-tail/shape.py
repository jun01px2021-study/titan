"""The Fox Tail's bones, mesh and weights, in the space of the hip bone (make.py)."""

import math

import numpy as np

# The hip bone of the stock Scout: place, and turn about x (radians). The other classes have their own;
# the game puts the tail on whichever hip bone it finds.
HIP = "bip_pelvis"
HIP_PLACE = np.array([0.0, 47.332, -1.633])
HIP_TURN = 2 * math.atan2(0.98457, 0.17500)

# ---------------------------------------------------------------- shape

# The middle line, root to tip: x, height over the hip bone, distance behind it.
# The root starts inside the body. The backs of the nine classes are 4 to 9 behind the bone.
LINE = np.array([
    (0.0, -1.0, 1.5),
    (0.0, -1.7, 7.0),
    (0.5, -1.8, 12.5),
    (1.6, 0.2, 17.6),
    (2.6, 4.6, 21.6),
    (2.4, 10.2, 23.8),
    (0.8, 15.8, 25.4),
    (-1.6, 20.6, 28.0),
    (-3.8, 23.8, 32.4),
    (-4.8, 24.8, 37.6),
])  # fmt: skip
# Radius along the line: share of the length, inches.
RADIUS = np.array([
    (0.00, 1.5), (0.12, 1.75), (0.24, 2.5), (0.36, 4.0), (0.49, 5.7), (0.60, 6.3),
    (0.71, 5.5), (0.81, 3.9), (0.91, 1.9), (1.00, 0.1),
])  # fmt: skip
RINGS, SIDES = 18, 12
LOCKS = 6  # soft ridges around the body
LOCK_DEPTH = 0.07
LOCK_TWIST = 1.3  # how far they wind around the tail, radians

EDGE = 0.69  # where the cream tip begins

# Tufts: (start along the line, angle around it, length, half width, lift, kind). Angle 0 is below, 180 on top.
TUFTS = [
    (0.25, 172, 0.19, 1.9, 1.7, "orange"),
    (0.29, 22, 0.21, 2.2, 2.2, "belly"),
    (0.33, 112, 0.22, 2.4, 1.9, "orange"),
    (0.32, 248, 0.22, 2.4, 1.9, "orange"),
    (0.39, 188, 0.24, 2.8, 3.2, "orange"),
    (0.41, 322, 0.24, 2.7, 3.0, "belly"),
    (0.42, 62, 0.23, 2.7, 2.4, "belly"),
    (0.46, 142, 0.23, 2.6, 2.3, "orange"),
    (0.47, 236, 0.24, 2.7, 2.6, "orange"),
    # over the edge: orange teeth on cream
    (0.52, 282, 0.25, 2.8, 2.8, "orange"),
    (0.53, 10, 0.24, 2.8, 3.2, "belly"),
    (0.54, 100, 0.24, 2.7, 2.6, "orange"),
    (0.55, 194, 0.25, 2.9, 3.3, "orange"),
    (0.57, 330, 0.21, 2.4, 2.2, "belly"),
    (0.57, 56, 0.22, 2.5, 2.2, "orange"),
    (0.58, 148, 0.22, 2.4, 2.2, "orange"),
    (0.58, 240, 0.22, 2.4, 2.0, "orange"),
    # the tip
    (0.67, 338, 0.24, 2.5, 2.7, "cream"),
    (0.68, 182, 0.24, 2.6, 2.7, "cream"),
    (0.70, 112, 0.22, 2.3, 1.9, "cream"),
    (0.70, 258, 0.22, 2.3, 2.0, "cream"),
    (0.72, 40, 0.21, 2.2, 2.0, "cream"),
]
TUFT_STEPS = (0.0, 0.25, 0.5, 0.76, 1.0)
TUFT_SWIRL = 0.9  # they wind the same way as the ridges

# ---------------------------------------------------------------- bones

# Where each tail bone starts along the line. The first two stay still, the others swing.
BONES = (0.0, 0.16, 0.31, 0.46, 0.62, 0.79)


def smooth(points, at):
    """A smooth curve (Catmull-Rom) through rows of points, evaluated at 0..1."""
    points = np.asarray(points, float)
    n = len(points) - 1
    t = np.clip(np.atleast_1d(at), 0, 1) * n
    i = np.minimum(t.astype(int), n - 1)
    f = (t - i)[:, None]
    ends = np.vstack([2 * points[0] - points[1], points, 2 * points[-1] - points[-2]])
    a, b, c, d = (ends[i + k] for k in range(4))
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3)


class Line:
    """The middle line by its own length, with a frame at each spot."""

    def __init__(self):
        fine = smooth(LINE, np.linspace(0, 1, 400))
        fine = np.stack([fine[:, 0], -fine[:, 1], fine[:, 2]], 1)  # height up to y down
        steps = np.linalg.norm(np.diff(fine, axis=0), axis=1)
        self.length = steps.sum()
        self.share = np.concatenate([[0], np.cumsum(steps)]) / self.length
        self.points = fine

    def place(self, s):
        """Past the end the line goes straight on, for tufts that reach over the tip."""
        s = np.atleast_1d(np.asarray(s, float))
        on = np.stack([np.interp(s, self.share, self.points[:, k]) for k in range(3)], 1)
        past = np.maximum(s - 1, 0)[:, None] * self.length
        end = self.points[-1] - self.points[-8]
        return on + past * end / np.linalg.norm(end)

    def frame(self, s):
        """(forward, left, up) at s: rows, each at right angles to the others."""
        s = np.clip(np.atleast_1d(np.asarray(s, float)), 0.012, 0.988)
        forward = self.place(s + 0.012) - self.place(s - 0.012)
        forward /= np.linalg.norm(forward, axis=1, keepdims=True)
        up = np.cross(forward, [1.0, 0.0, 0.0])
        up /= np.linalg.norm(up, axis=1, keepdims=True)
        return forward, np.cross(up, forward), up

    def around(self, s, angle):
        """The way out from the line at an angle: 0 below, a half turn on top."""
        _, left, up = self.frame(s)
        angle = np.atleast_1d(angle)[:, None]
        return left * np.sin(angle) - up * np.cos(angle)


def radius(s):
    s = np.atleast_1d(np.asarray(s, float))
    curve = smooth(RADIUS, np.linspace(0, 1, 200))
    return np.interp(np.clip(s, 0, 1), curve[:, 0], np.maximum(curve[:, 1], 0.1))


def lock(s, angle):
    """The soft ridges of the body: 1 on a ridge, -1 in a groove."""
    return np.cos(LOCKS * (np.asarray(angle) - LOCK_TWIST * np.asarray(s)))


def lock_depth(s):
    return LOCK_DEPTH * np.clip((np.asarray(s) - 0.12) / 0.25, 0, 1)


# ---------------------------------------------------------------- mesh

# The texture, in shares of its width and height: the body on the left, tufts in a column on the right.
BODY_BOX = (0.012, 0.708)
GUTTER = 0.724
TUFT_BOX = {
    "orange": (0.742, 0.012, 0.988, 0.328),
    "belly": (0.742, 0.345, 0.988, 0.655),
    "cream": (0.742, 0.672, 0.988, 0.988),
}


class Mesh:
    """Loose lists of vertices and triangles; `spot` is a vertex's share of the length, for its weights."""

    def __init__(self):
        self.places, self.normals, self.uvs, self.spots, self.triangles = [], [], [], [], []

    def add(self, places, uvs, spots, triangles, normals=None):
        """One smooth sheet of vertices. Corners listed twice (seams) must bring their own normals."""
        places, first = np.asarray(places, float), sum(map(len, self.places))
        triangles = np.asarray(triangles, int)
        self.places.append(places)
        self.normals.append(corner_normals(places, triangles) if normals is None else normals)
        self.uvs.append(np.asarray(uvs, float))
        self.spots.append(np.asarray(spots, float))
        self.triangles.append(triangles + first)

    def done(self):
        return tuple(map(np.concatenate, (self.places, self.normals, self.uvs, self.spots, self.triangles)))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def corner_normals(places, triangles):
    a, b, c = (places[triangles[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    out = np.zeros_like(places)
    for k in range(3):
        np.add.at(out, triangles[:, k], face)
    return unit(out)


def add_body(mesh, line):
    # Rings stand closer together where the outline turns.
    s = np.interp(np.linspace(0, 1, RINGS), [0, 0.12, 0.8, 1], [0, 0.16, 0.85, 0.985])
    angles = np.linspace(0, 2 * math.pi, SIDES + 1)
    places, uvs, spots, triangles = [], [], [], []
    for ring in s:
        turn = angles + LOCK_TWIST * ring  # corners follow the ridges
        r = radius(ring) * (1 + lock_depth(ring) * lock(ring, turn))
        places.append(line.place(ring) + line.around(np.full(len(turn), ring), turn) * r[:, None])
        uvs.append(np.stack([np.interp(angles, [0, 2 * math.pi], BODY_BOX), np.full(len(turn), ring)], 1))
        spots.append(np.full(len(turn), ring))
    wide = SIDES + 1
    for i in range(RINGS - 1):
        for j in range(SIDES):
            a, b, c, d = i * wide + j, i * wide + j + 1, (i + 1) * wide + j, (i + 1) * wide + j + 1
            triangles += [(a, b, c), (b, d, c)] if (i + j) % 2 else [(a, b, d), (a, d, c)]
    places, uvs = np.concatenate(places), np.concatenate(uvs)
    # The cap over the root and the point at the tip.
    end = (RINGS - 1) * wide
    root, tip = len(places), len(places) + 1
    places = np.vstack([places, line.place(0), line.place(1)])
    uvs = np.vstack([uvs, (sum(BODY_BOX) / 2, 0), (sum(BODY_BOX) / 2, 1)])
    spots = np.concatenate([*spots, [0, 1]])
    for j in range(SIDES):
        triangles += [(root, j + 1, j), (tip, end + j, end + j + 1)]
    # First and last corner of a ring are the same place: one normal for both.
    triangles = np.array(triangles)
    one = np.arange(len(places))
    one[wide - 1 : RINGS * wide : wide] = np.arange(0, RINGS * wide, wide)
    normals = corner_normals(places, one[triangles])[one]
    mesh.add(places, uvs, spots, triangles, normals)


def add_tuft(mesh, line, start, degrees, length, half, lift, kind):
    """A pointed lock with a ridge: it grows out of the body, wraps around it and ends free."""
    x0, y0, x1, y1 = TUFT_BOX[kind]
    across = np.array([-1.0, -0.5, 0.0, 0.5, 1.0])
    crown = np.array([0.0, 0.72, 1.0, 0.72, 0.0])  # how the lock bulges between its sides
    tops, unders, outs, uvs, spots = [], [], [], [], []
    for t in TUFT_STEPS:
        s = start + length * t
        angle = math.radians(degrees) + TUFT_SWIRL * length * t
        r = radius(s)[0]
        width = half * (0.8 + 0.9 * t - 1.7 * t * t)
        # The sides start under the skin, so the root melts into the body, and come free towards the tip.
        side = r - 0.55 * (1 - t) ** 2 + lift * t**1.5
        thick = half * 0.95 * (t + 0.02) ** 0.8 * (1 - t) ** 0.9  # nothing to see of its root
        turn = angle + across * width / max(side, 2.2)
        out = line.around(np.full(5, s), turn)
        middle = line.place(s)[0]
        tops.append(middle + out * (side + crown * thick)[:, None])
        unders.append(middle + out[2] * (side - 0.5 * thick))
        outs.append(out)
        uvs.append(np.stack([x0 + (x1 - x0) * (across + 1) / 2, np.full(5, y0 + (y1 - y0) * t)], 1))
        spots.append(start + length * t * 0.6)  # a lock bends less than the body
    last = len(tops) - 1
    # Outer side and under side are smooth sheets of their own, with a clear edge between them.
    for columns, under in ((5, False), (3, True)):
        if under:
            rows = [np.array([tops[i][4], unders[i], tops[i][0]]) for i in range(last)]
            row_uvs = [uvs[i][[4, 2, 0]] for i in range(last)]
        else:
            rows, row_uvs = tops[:last], uvs[:last]
        places = np.vstack([*rows, tops[last][2]])
        triangles = []
        for i in range(last):
            for j in range(columns - 1):
                a, b, c, d = i * columns + j, i * columns + j + 1, (i + 1) * columns + j, (i + 1) * columns + j + 1
                if i == last - 1:
                    triangles.append((a, b, len(places) - 1))
                elif j >= (columns - 1) / 2:
                    triangles += [(a, b, d), (a, d, c)]
                else:
                    triangles += [(a, b, c), (b, d, c)]
        triangles = np.array(triangles)
        normals = corner_normals(places, triangles)
        if not under:  # softer light: lean the normals to those of the round body, fully so at the root
            round_out = np.vstack([*outs[:last], outs[last][2]])
            lean = np.repeat([*(1 - 0.75 * np.sqrt(TUFT_STEPS[:last])), 0.3], [columns] * last + [1])[:, None]
            normals = unit(normals * (1 - lean) + round_out * lean)
        spot = np.append(np.repeat(spots[:last], columns), spots[last])
        mesh.add(places, np.vstack([*row_uvs, uvs[last][2]]), spot, triangles, normals)


def build():
    """(places, normals, uvs, spots, triangles) of the whole tail, in the space of the hip bone."""
    line, mesh = Line(), Mesh()
    add_body(mesh, line)
    for tuft in TUFTS:
        add_tuft(mesh, line, *tuft)
    return mesh.done()


def weights(spots):
    """Per vertex the shares of the hip bone and the tail bones: at most three, smooth along the tail."""
    starts = np.array(BONES)
    out = np.zeros((len(spots), len(BONES) + 1))
    # Each joint is soft over a stretch around the start of its bone.
    passed = [np.ones(len(spots))]
    for start in starts:
        soft = 0.075 if start else 0.03
        t = np.clip((np.asarray(spots) - start + soft) / (2 * soft), 0, 1)
        passed.append(t * t * (3 - 2 * t))
    passed.append(np.zeros(len(spots)))
    for k in range(len(BONES) + 1):
        out[:, k] = passed[k] - passed[k + 1]
    out[out < 0.01] = 0
    return out / out.sum(1, keepdims=True)


def skeleton():
    """4x4 rest places of the tail bones in the space of the hip bone. The z axis of a bone looks along the
    tail: the game's swinging bones are built that way."""
    line, out = Line(), []
    ends = [*BONES, 1.0]
    for start, end in zip(ends, ends[1:]):
        a, b = line.place(start)[0], line.place(end)[0]
        forward = unit(b - a)
        left = unit(np.cross([0.0, -1.0, 0.0], forward))
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = left, np.cross(forward, left), forward, a
        out.append(m)
    return out
