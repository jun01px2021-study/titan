"""Reads the packs pack.py makes: arrays of triangles, materials, textures."""

import json
import os
import sys
import zipfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tf-assets"))

KEYS = ("place", "normal", "uv", "blend", "material", "part")


class Mesh:
    """Triangles of one pack, and which of its materials and props they are."""

    def __init__(self, pack, arrays):
        self.pack = pack
        for key in KEYS:
            setattr(self, key, arrays[key])

    def __len__(self):
        return len(self.place)

    def pick(self, mask):
        return Mesh(self.pack, {key: getattr(self, key)[mask] for key in KEYS})

    @property
    def middle(self):
        """The middle of every triangle."""
        return self.place.mean(1)

    def made_of(self, *words):
        """True for the triangles whose material path has one of the words."""
        hit = [any(word in m["path"] for word in words) for m in self.pack.materials]
        return np.array(hit, bool)[self.material]

    def prop(self, *words, near=None, reach=200):
        """True for the triangles of props whose model path has one of the
        words; `near` keeps only the props that stand close to that place."""
        hit = np.zeros(len(self.pack.props) + 1, bool)
        for number, (path, *place) in enumerate(self.pack.props, 1):
            close = near is None or np.linalg.norm(np.subtract(place[:3], near)) < reach
            hit[number] = close and any(word in path for word in words)
        return hit[np.maximum(self.part, 0)]

    def box(self, low, high):
        """True for the triangles whose middle is inside the box."""
        middle = self.middle
        return np.all((middle >= low) & (middle <= high), 1)

    def wider(self, reach, drop=1):
        """A flat surface, here a lake, as one square that goes on for `reach`
        units to all sides, a little lower: for where the map stops."""
        at = self.place.reshape(-1, 3).astype(float)
        flat = np.column_stack([at[:, :2], np.ones(len(at))])
        spread = np.linalg.lstsq(flat[:3], self.uv.reshape(-1, 2)[:3], rcond=None)[0]
        (left, low), (right, high) = at[:, :2].min(0) - reach, at[:, :2].max(0) + reach
        square = [(left, low), (right, low), (right, high), (left, low), (right, high), (left, high)]
        place = [(x, y, at[:, 2].mean() - drop) for x, y in square]
        one = self.pick(np.array([0, 0]))
        one.place = np.array(place, np.float32).reshape(2, 3, 3)
        one.uv = np.array([np.dot((x, y, 1), spread) for x, y in square], np.float32).reshape(2, 3, 2)
        return one


class Pack:
    def __init__(self, path):
        self.zip = zipfile.ZipFile(path)
        self.meta = json.loads(self.zip.read("pack.json"))
        self.materials = self.meta["materials"]
        self.props = self.meta.get("props", [])
        self.name = os.path.splitext(os.path.basename(path))[0]

    def mesh(self, name):
        arrays = {}
        for key in KEYS:
            with self.zip.open(f"{name}/{key}.npy") as handle:
                arrays[key] = np.lib.format.read_array(handle)
        return Mesh(self, arrays)

    def picture(self, number):
        """A texture as a Pillow image, or None when it cannot be read."""
        import vtf

        try:
            return vtf.load(self.zip.read(f"textures/{number}.vtf"))
        except (KeyError, vtf.VtfError) as fault:
            print(f"{self.name}: texture {number}: {fault}")
            return None


def folder():
    """Where the packs lie: THEME_PACKS, or packs/ next to this file."""
    return os.environ.get("THEME_PACKS") or os.path.join(HERE, "packs")


def load(name):
    return Pack(os.path.join(folder(), f"{name}.zip"))
