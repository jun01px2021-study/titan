"""Gathers what one profile theme's scene is made of, on a PC with TF2:
a map as plain triangles with its textures, or a cast of models, each held
still in a pose. The renderer (render.py, on a GitHub runner) reads the packs.

  python tools/theme-art/pack.py map koth_lakeside_event
  python tools/theme-art/pack.py cast skull-island
  python tools/theme-art/pack.py poses models/bots/merasmus/merasmus.mdl
  python tools/theme-art/pack.py find boss          (model paths with a word)

packs.json lists the maps and the casts; a long cast has a file of its own in
casts/. Reads the game's files, changes
none. A pack holds the game's own textures, so it never goes into git, a
public release or an artifact: `--upload` puts it on the draft release
`theme-art-packs`, which only people who can push here can see.
"""

import argparse
import json
import os
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from game_files import GAME, GameFiles, Library  # noqa: E402, I001 (it finds tools/tf-assets)
import models  # noqa: E402
from tf_map import MapReader, Triangles, add_map_files  # noqa: E402

RELEASE = "theme-art-packs"
REPO = "titantf/titan"
LIGHTS = ("light", "light_spot", "light_environment", "point_spotlight", "env_sprite")
_BLOCKS = {13: 8, 14: 16, 15: 16}
_BITS = {0: 32, 1: 32, 2: 24, 3: 24, 11: 32, 12: 32, 16: 32}


def smaller(vtf, limit):
    """The VTF without its largest mips, down to `limit` pixels. Mips are
    stored smallest first, so this is a cut at the end and a new header."""
    width, height = struct.unpack_from("<HH", vtf, 16)
    frames = max(struct.unpack_from("<H", vtf, 24)[0], 1)
    kind, mips = struct.unpack_from("<i", vtf, 52)[0], vtf[56]
    if kind not in _BLOCKS and kind not in _BITS:
        return vtf
    out, end = bytearray(vtf), len(vtf)
    while max(width, height) > limit and mips > 1:
        if kind in _BLOCKS:
            size = max(1, (width + 3) // 4) * max(1, (height + 3) // 4) * _BLOCKS[kind]
        else:
            size = width * height * _BITS[kind] // 8
        end -= size * frames
        width, height, mips = max(1, width // 2), max(1, height // 2), mips - 1
    struct.pack_into("<HH", out, 16, width, height)
    out[56] = mips
    return bytes(out[:end])


def write(path, library, meshes, meta, limit):
    """One zip: a .npy an array, a .vtf a texture and pack.json."""
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as archive:
        for mesh, arrays in meshes.items():
            for key, array in arrays.items():
                with archive.open(f"{mesh}/{key}.npy", "w", force_zip64=True) as handle:
                    np.lib.format.write_array(handle, np.ascontiguousarray(array))
        for number, data in library.textures.items():
            archive.writestr(f"textures/{number}.vtf", smaller(data, limit))
        meta = {**meta, "materials": library.materials, "meshes": list(meshes)}
        archive.writestr("pack.json", json.dumps(meta))
    return path


def pack_map(name, folder, limit):
    files = GameFiles()
    library = Library(files)
    reader = MapReader(name, files, library)
    meshes = reader.read()
    lights = [entity for entity in reader.entities if entity.get("classname") in LIGHTS]
    world = next((e for e in reader.entities if e.get("classname") == "worldspawn"), {})
    named = [
        {key: entity[key] for key in ("classname", "targetname", "origin", "angles", "model") if key in entity}
        for entity in reader.entities
        if entity.get("origin") and entity.get("classname") not in LIGHTS
    ]
    meta = {
        "map": name,
        "sky": world.get("skyname"),
        "sky_at": None if reader.sky_at is None else [*reader.sky_at, reader.sky_scale],
        "lights": lights,
        "entities": named,
        "props": reader.props,
    }
    for mesh, arrays in meshes.items():
        print(f"{mesh}: {len(arrays['place'])} triangles")
    return write(os.path.join(folder, f"map-{name}.zip"), library, meshes, meta, limit), library


def cast_of(slug, listed):
    """The cast from packs.json, or from its own file in casts/."""
    if slug in listed:
        return listed[slug]
    with open(os.path.join(HERE, "casts", f"{slug}.json"), encoding="utf-8") as handle:
        return json.load(handle)


def pack_cast(slug, cast, folder, limit):
    """Every model of the cast on its own place, in its own units; a pose is
    {"model", "skin", "anim", "frame", "groups", "on"}: `on` is who holds it.
    `map` names the map whose own files have the model."""
    files = GameFiles()
    for name in sorted({held["map"] for held in cast.values() if "map" in held}):
        add_map_files(files, name)
    library, meshes = Library(files), {}
    for name, held in cast.items():
        triangles = Triangles()
        pose = {key: held[key] for key in ("skin", "anim", "frame", "groups", "on") if key in held}
        for place, normal, uv, material in models.read(files, library, held["model"], **pose):
            triangles.add(place, normal, uv, np.zeros(place.shape[:2]), material, 1)
        meshes[name] = triangles.arrays()
        low, high = meshes[name]["place"].min((0, 1)), meshes[name]["place"].max((0, 1))
        print(f"{name}: {len(meshes[name]['place'])} triangles, box {low.round()} to {high.round()}")
    return write(os.path.join(folder, f"cast-{slug}.zip"), library, meshes, {"cast": cast}, limit), library


class SlowFile:
    """A file read at no more than `rate` bytes a second, so an upload leaves
    the line free for whoever plays on it."""

    def __init__(self, handle, rate):
        self.handle, self.rate = handle, rate

    def read(self, size=-1):
        block = self.handle.read(min(size, self.rate // 8) if size > 0 else self.rate // 8)
        time.sleep(len(block) / self.rate)
        return block


def _github(url, token, **kwargs):
    request = urllib.request.Request(url, **kwargs)
    request.add_header("Authorization", f"Bearer {token}")
    request.add_header("Accept", "application/vnd.github+json")
    with urllib.request.urlopen(request, timeout=600) as answer:
        body = answer.read()
    return json.loads(body) if body else None


def upload(path, rate):
    """Puts the pack on the draft release, in place of an older copy."""
    token = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=True).stdout.strip()
    releases = _github(f"https://api.github.com/repos/{REPO}/releases?per_page=100", token)
    draft = next((r for r in releases if r["tag_name"] == RELEASE and r["draft"]), None)
    if draft is None:
        raise SystemExit(f"no draft release called {RELEASE}")
    name = os.path.basename(path)
    for asset in draft["assets"]:
        if asset["name"] == name:
            _github(asset["url"], token, method="DELETE")
    url = f"{draft['upload_url'].split('{')[0]}?name={name}"
    headers = {"Content-Type": "application/zip", "Content-Length": str(os.path.getsize(path))}
    with open(path, "rb") as handle:
        _github(url, token, method="POST", data=SlowFile(handle, rate), headers=headers)
    print(f"uploaded {name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=("map", "cast", "poses", "find"))
    parser.add_argument("name")
    parser.add_argument("--limit", type=int, default=1024, help="the largest texture side kept")
    parser.add_argument("--out", default=os.path.join(tempfile.gettempdir(), "theme-art"))
    parser.add_argument("--upload", action="store_true")
    parser.add_argument("--rate", type=int, default=1_500_000, help="upload bytes a second at most")
    args = parser.parse_args()
    if args.what == "find":
        for path in sorted(GameFiles(GAME).vpk.paths()):
            if path.endswith(".mdl") and args.name.lower() in path:
                print(path)
        return
    if args.what == "poses":
        for name, activity, frames in models.sequence_names(GameFiles(GAME), args.name):
            print(f"{name}\t{activity}\t{frames}")
        return
    with open(os.path.join(HERE, "packs.json"), encoding="utf-8") as handle:
        listed = json.load(handle)
    os.makedirs(args.out, exist_ok=True)
    if args.what == "map":
        limit = listed["maps"].get(args.name, {}).get("limit", args.limit)
        path, library = pack_map(args.name, args.out, limit)
    else:
        path, library = pack_cast(args.name, cast_of(args.name, listed["casts"]), args.out, args.limit)
    print(f"{path}: {os.path.getsize(path) / 1e6:.1f} MB, {len(library.textures)} textures")
    for line in sorted(library.missing):
        print("  missing", line)
    if args.upload:
        upload(path, args.rate)


if __name__ == "__main__":
    main()
