"""A TF2 map as plain triangles: world faces, displacements, brush entities,
overlays and props, plus its small 3D skybox blown up to its real size.

  tris = MapReader("koth_lakeside_event", files, library).read()

Every triangle has three places, normals, texture spots and blend values, a
material number and a part number (-1 the world, -2 a decal, 1 and up a prop).
Places stay in the game's units.
"""

import struct

import numpy as np

import models
from bsp import _unlzma, read_bsp
from tf_places import angles

# Lumps and record sizes: bspfile.h.
_PLANES, _TEXDATA, _VERTICES, _TEXINFO, _FACES = 1, 2, 3, 6, 7
_EDGES, _SURFEDGES, _MODELS, _DISPINFO, _DISP_VERTS = 12, 13, 14, 26, 33
_GAME, _PAK, _NAMES, _NAME_AT, _OVERLAYS = 35, 40, 43, 44, 45
_FACE = struct.Struct("<HBBihhh")
_FACE_SIZE, _DISP_SIZE, _MODEL_SIZE, _OVERLAY_SIZE = 56, 176, 48, 352
# Faces the game never draws: sky, trigger, hint, skip, nodraw.
_UNSEEN = 0x2 | 0x4 | 0x40 | 0x80 | 0x100 | 0x200
_NOT_DRAWN = (
    "trigger",
    "func_respawnroom",
    "func_nobuild",
    "func_regenerate",
    "func_areaportal",
    "func_occluder",
    "func_smokevolume",
    "func_dustcloud",
    "func_nogrenades",
    "func_capturezone",
    "func_nav",
)
WORLD, DECAL = -1, -2


def vec(text, count=3):
    values = [float(value) for value in (text or "").split()[:count]]
    return np.array(values + [0.0] * (count - len(values)))


class Triangles:
    """Triangles gathered piece by piece, then joined into arrays."""

    KEYS = ("place", "normal", "uv", "blend", "material", "part")

    def __init__(self):
        self._rows = {key: [] for key in self.KEYS}

    def add(self, place, normal, uv, blend, material, part):
        count = len(place)
        if not count:
            return
        rows = (place, normal, uv, blend, np.full(count, material), np.full(count, part))
        for key, row in zip(self.KEYS, rows):
            self._rows[key].append(np.asarray(row))

    def arrays(self):
        kinds = (np.float32, np.float32, np.float32, np.float32, np.int32, np.int32)
        shapes = ((0, 3, 3), (0, 3, 3), (0, 3, 2), (0, 3), (0,), (0,))
        out = {}
        for key, kind, shape in zip(self.KEYS, kinds, shapes):
            rows = self._rows[key]
            out[key] = np.concatenate(rows).astype(kind) if rows else np.zeros(shape, kind)
        return out


def _grid_triangles(grid):
    """A square grid of values as two triangles a cell."""
    a, b, c, d = grid[:-1, :-1], grid[1:, :-1], grid[1:, 1:], grid[:-1, 1:]
    shape = (-1, 3) + grid.shape[2:]
    return np.concatenate([np.stack([a, b, c], 2).reshape(shape), np.stack([a, c, d], 2).reshape(shape)])


def add_map_files(files, name):
    """The map, with its own models and textures added to the game's files."""
    bsp = read_bsp(f"{files.game}/maps/{name}.bsp")
    pak = bsp.lump(_PAK)
    if pak:
        files.add_pak(pak)
    return bsp


class MapReader:
    def __init__(self, name, files, library):
        self.bsp = add_map_files(files, name)
        self.files, self.library = files, library
        self.entities = self.bsp.entities()
        # Part 1 is props[0]: its model, place and angles.
        self.props = []
        self._read_tables()
        camera = next((e for e in self.entities if e.get("classname") == "sky_camera"), None)
        self.sky_room, self.sky_at, self.sky_scale = None, None, 16.0
        if camera:
            self.sky_at = vec(camera["origin"])
            self.sky_scale = float(camera.get("scale") or 16)
            self.sky_room = self.bsp.area_bounds(self.bsp.leaf_at(self.sky_at).area)

    def _read_tables(self):
        lump = self.bsp.lump
        self.vertices = np.frombuffer(lump(_VERTICES), "<f4").reshape(-1, 3).astype(float)
        self.edges = np.frombuffer(lump(_EDGES), "<u2").reshape(-1, 2)
        self.surfedges = np.frombuffer(lump(_SURFEDGES), "<i4")
        info = lump(_TEXINFO)
        self.tex_axes = np.frombuffer(info, "<f4").reshape(-1, 18)
        self.tex_flags = np.frombuffer(info, "<i4").reshape(-1, 18)[:, 16:18]
        self.tex_data = np.frombuffer(lump(_TEXDATA), "<i4").reshape(-1, 8)
        starts, strings = np.frombuffer(lump(_NAME_AT), "<i4"), lump(_NAMES)
        self.names = [
            strings[starts[i] : strings.index(b"\0", starts[i])].decode("latin1").lower()
            for i in self.tex_data[:, 3]
        ]
        self.planes = np.frombuffer(lump(_PLANES), "<f4").reshape(-1, 5)
        self.faces, self.disps = lump(_FACES), lump(_DISPINFO)
        self.disp_verts = np.frombuffer(lump(_DISP_VERTS), "<f4").reshape(-1, 5)

    def in_sky_room(self, point):
        if self.sky_room is None:
            return False
        low, high = self.sky_room
        return all(low[k] <= point[k] <= high[k] for k in range(3))

    def read(self):
        """{"near": triangles of the map, "far": the skybox at its real size}"""
        near, far = Triangles(), Triangles()
        self._brushes(near, far)
        self._overlays(near, far)
        self._props(near, far)
        out = {"near": near.arrays(), "far": far.arrays()}
        if self.sky_at is not None:
            out["far"]["place"] = ((out["far"]["place"] - self.sky_at) * self.sky_scale).astype(np.float32)
        return out

    def _brush_models(self):
        """Which brush models are drawn, and where: {number: (origin, turn)}"""
        out = {0: (np.zeros(3), np.eye(3))}
        for entity in self.entities:
            model = entity.get("model", "")
            hidden = entity.get("classname", "").startswith(_NOT_DRAWN) or entity.get("rendermode") == "10"
            if model.startswith("*") and not hidden:
                out[int(model[1:])] = (vec(entity.get("origin")), angles(vec(entity.get("angles"))))
        return out

    def _brushes(self, near, far):
        records = self.bsp.lump(_MODELS)
        for number, (origin, turn) in self._brush_models().items():
            first, count = struct.unpack_from("<ii", records, number * _MODEL_SIZE + 40)
            for face in range(first, first + count):
                self._face(face, origin, turn, near, far)

    def _face(self, face, origin, turn, near, far):
        plane, _side, _on, first, count, info, disp = _FACE.unpack_from(self.faces, face * _FACE_SIZE)
        if info < 0 or count < 3:
            return
        flags, data = self.tex_flags[info]
        name = self.names[data]
        if flags & _UNSEEN or (name.startswith("tools/") and "toolsblack" not in name):
            return
        around = self.surfedges[first : first + count]
        points = self.vertices[np.where(around >= 0, self.edges[np.abs(around), 0], self.edges[np.abs(around), 1])]
        axes, (width, height) = self.tex_axes[info], self.tex_data[data, 4:6]

        def spots(at):
            u = (at @ axes[0:3] + axes[3]) / width
            v = (at @ axes[4:7] + axes[7]) / height
            return np.stack([u, v], -1)

        normal, material = self.planes[plane, :3].astype(float), self.library.material(name)
        placed = points @ turn.T + origin
        into = far if self.in_sky_room(placed.mean(0)) else near
        if disp >= 0 and count == 4:
            place, normals, uv, blend = self._displacement(disp, points, normal, spots)
            into.add(place, normals, uv, blend, material, WORLD)
            return
        fan = np.array([[0, j, j + 1] for j in range(1, count - 1)])
        normals = np.broadcast_to(turn @ normal, (len(fan), 3, 3))
        into.add(placed[fan], normals, spots(points)[fan], np.zeros((len(fan), 3)), material, WORLD)

    def _displacement(self, disp, points, normal, spots):
        start = np.array(struct.unpack_from("<3f", self.disps, disp * _DISP_SIZE))
        first, _tris, power = struct.unpack_from("<iii", self.disps, disp * _DISP_SIZE + 12)
        corners = np.roll(points, -int(np.argmin(((points - start) ** 2).sum(1))), 0)
        size = (1 << power) + 1
        u, w = np.meshgrid(np.linspace(0, 1, size), np.linspace(0, 1, size), indexing="ij")
        one = corners[0] + (corners[1] - corners[0]) * u[..., None]
        two = corners[3] + (corners[2] - corners[3]) * u[..., None]
        flat = one + (two - one) * w[..., None]
        verts = self.disp_verts[first : first + size * size].reshape(size, size, 5)
        grid = flat + verts[..., :3] * verts[..., 3:4]
        normals = np.cross(np.gradient(grid, axis=0), np.gradient(grid, axis=1))
        normals /= np.linalg.norm(normals, axis=-1, keepdims=True) + 1e-9
        if (normals @ normal).mean() < 0:
            normals = -normals
        blend = verts[..., 4] / 255.0
        return tuple(_grid_triangles(part) for part in (grid, normals, spots(flat), blend))

    def _overlays(self, near, far):
        records = self.bsp.lump(_OVERLAYS)
        for at in range(0, len(records) - _OVERLAY_SIZE + 1, _OVERLAY_SIZE):
            info = struct.unpack_from("<h", records, at + 4)[0]
            spots = struct.unpack_from("<4f", records, at + 264)
            points = np.array(struct.unpack_from("<18f", records, at + 280)).reshape(6, 3)
            origin, normal = points[4], points[5]
            across = np.array([points[0, 2], points[1, 2], points[2, 2]])
            up = np.cross(normal, across) * (-1 if points[3, 2] == 1 else 1)
            # A hair in front of the wall, so the two never fight.
            quad = np.stack([origin + across * points[k, 0] + up * points[k, 1] + normal * 0.4 for k in range(4)])
            u0, u1, v0, v1 = spots
            uv = np.array([[u0, v0], [u0, v1], [u1, v1], [u1, v0]])
            pair = np.array([[0, 1, 2], [0, 2, 3]])
            material = self.library.material(self.names[self.tex_flags[info, 1]])
            into = far if self.in_sky_room(origin) else near
            into.add(quad[pair], np.broadcast_to(normal, (2, 3, 3)), uv[pair], np.zeros((2, 3)), material, DECAL)

    def _static_props(self):
        """[(model, origin, angles, skin)] from the map's static prop list."""
        games, data = self.bsp.lump(_GAME), self.bsp._data
        for i in range(struct.unpack_from("<i", games)[0] if games else 0):
            name, _flags, _version, start, length = struct.unpack_from("<iHHii", games, 4 + i * 16)
            if b"sprp" not in (name.to_bytes(4, "big"), name.to_bytes(4, "little")):
                continue
            if data[start : start + 4] == b"LZMA":
                packed = struct.unpack_from("<I", data, start + 8)[0]
                return _static_prop_list(_unlzma(data[start : start + 17 + packed]))
            return _static_prop_list(data[start : start + length])
        return []

    def _entity_props(self):
        for entity in self.entities:
            shown = entity.get("startdisabled", "0") != "1" and entity.get("rendermode") != "10"
            model = entity.get("model", "")
            if shown and entity.get("classname", "").startswith("prop_") and model.endswith(".mdl"):
                skin = int(float(entity.get("skin") or 0))
                yield model, vec(entity.get("origin")), vec(entity.get("angles")), skin

    def _props(self, near, far):
        seen = {}
        for path, origin, turned, skin in [*self._static_props(), *self._entity_props()]:
            key = (path.lower(), skin)
            if key not in seen:
                seen[key] = self._model(path, skin)
            self.props.append([path.lower(), *(round(float(x), 2) for x in (*origin, *turned))])
            part, turn = len(self.props), angles(turned)
            into = far if self.in_sky_room(origin) else near
            for place, normal, uv, material in seen[key]:
                into.add(place @ turn.T + origin, normal @ turn.T, uv, np.zeros(place.shape[:2]), material, part)

    def _model(self, path, skin):
        try:
            return models.read(self.files, self.library, path, skin)
        except (ValueError, IndexError, struct.error) as fault:
            self.library.missing.add(f"model {path}: {fault}")
            return []


def _static_prop_list(data):
    count = struct.unpack_from("<i", data)[0]
    names = [data[4 + k * 128 : 132 + k * 128].split(b"\0")[0].decode() for k in range(count)]
    at = 4 + count * 128
    at += 4 + 2 * struct.unpack_from("<i", data, at)[0]
    count = struct.unpack_from("<i", data, at)[0]
    at += 4
    size = (len(data) - at) // max(count, 1)
    out = []
    for k in range(count):
        values = struct.unpack_from("<6fH", data, at + k * size)
        skin = struct.unpack_from("<i", data, at + k * size + 32)[0]
        out.append((names[values[6]], np.array(values[:3]), values[3:6], skin))
    return out
