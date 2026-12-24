"""The game files one theme scene needs: textures, materials and models, each
listed once with a number. pack.py fills it while it reads a map and writes it
into the pack; the renderer reads it back from there.
"""

import io
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tf-assets"))

import vmt  # noqa: E402
from vpk import Vpk, clean_path  # noqa: E402

GAME = "C:/Program Files (x86)/Steam/steamapps/common/Team Fortress 2/tf"
ARCHIVES = (
    "tf2_textures_dir.vpk",
    "tf2_misc_dir.vpk",
    "../hl2/hl2_textures_dir.vpk",
    "../hl2/hl2_misc_dir.vpk",
)
_SHADER = re.compile(r'^\s*"?(\w+)"?')
_NUMBER = re.compile(r"-?\d*\.?\d+")


class GameFiles:
    """Reads a file from the map's own pack first, then from the game."""

    def __init__(self, game=GAME):
        self.game = game
        paths = [os.path.join(game, name) for name in ARCHIVES]
        self.vpk = Vpk([path for path in paths if os.path.exists(path)])
        self.pak = {}

    def add_pak(self, data):
        archive = zipfile.ZipFile(io.BytesIO(data))
        self.pak.update({name.lower(): (archive, name) for name in archive.namelist()})

    def read(self, path):
        path = clean_path(path)
        if path in self.pak:
            archive, name = self.pak[path]
            # Valve packs some entries with LZMA; zipfile reads those too.
            return archive.read(name)
        return self.vpk.read(path)

    def text(self, path):
        data = self.read(path)
        return None if data is None else data.decode("latin1")


def _number(params, key):
    found = _NUMBER.search(params.get(key) or "")
    return float(found.group(0)) if found else 0.0


class Library:
    """Every material and texture in use, in the order they were asked for."""

    def __init__(self, files):
        self.files = files
        self.materials = []
        self.textures = {}  # number -> VTF bytes
        self.missing = set()
        self._material_at = {}
        self._texture_at = {}

    def texture(self, name):
        key = vmt.texture_key(name)
        if key not in self._texture_at:
            data = self.files.read(f"materials/{key}.vtf")
            if data is None:
                self.missing.add(f"texture {key}")
                self._texture_at[key] = -1
            else:
                number = len(self.textures)
                self.textures[number] = data
                self._texture_at[key] = number
        return self._texture_at[key]

    def _shader(self, path):
        text = vmt.strip_comments(self.files.text(path) or "")
        include = vmt.include_of(text)
        if include:
            return self._shader(include)
        found = _SHADER.match(text)
        return found.group(1).lower() if found else ""

    def material(self, path):
        path = os.path.normpath(clean_path(path)).replace("\\", "/")
        if path not in self._material_at:
            self._material_at[path] = len(self.materials)
            self.materials.append(self._read(path))
        return self._material_at[path]

    def _read(self, path):
        file = f"materials/{path}.vmt"
        params = vmt.params(self.files.text, file) or {}
        shader = self._shader(file)
        out = {
            "path": path,
            "shader": shader,
            "base": -1,
            "blend": -1,
            "tint": vmt.tint(params) if params else None,
            # solid, cut (alpha test), glass (translucent) or add
            "alpha": "solid",
            "two": bool(_number(params, "$nocull")),
            "glow": bool(_number(params, "$selfillum")) or shader == "unlitgeneric",
            "flat": None,
        }
        if params.get("$basetexture"):
            out["base"] = self.texture(params["$basetexture"])
        if params.get("$basetexture2"):
            out["blend"] = self.texture(params["$basetexture2"])
        if _number(params, "$alphatest"):
            out["alpha"] = "cut"
        elif _number(params, "$translucent"):
            out["alpha"] = "glass"
        if _number(params, "$additive"):
            out["alpha"] = "add"
        if "toolsblack" in path:
            out["flat"] = [0.0, 0.0, 0.0]
        elif shader == "water" or ("water/" in path and out["base"] < 0):
            out["flat"] = [0.07, 0.12, 0.13]
            out["water"] = True
        elif out["base"] < 0:
            out["flat"] = [0.35, 0.33, 0.3]
            self.missing.add(f"material {path} ({shader or 'no file'})")
        return out
