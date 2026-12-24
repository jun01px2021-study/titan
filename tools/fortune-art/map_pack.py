"""Gathers what the pictures of one Fort Fortune map are drawn from, on a PC
with TF2: the map as plain triangles with its textures (theme-art's pack.py
does that part), its sky, its ground, the Engineer's blueprint paper and the
scorch mark. render.py (on a GitHub runner) reads the pack.

  python tools/fortune-art/map_pack.py pl_hoodoo_final
  python tools/fortune-art/map_pack.py pl_hoodoo_final --upload

Reads the game's files, changes none. A pack holds the game's own textures:
it never goes into git, a public release or an artifact. `--upload` puts it on
the draft release `theme-art-packs`, which only people who can push here see.
"""

import argparse
import json
import os
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "theme-art"), os.path.join(HERE, "..", "tf-assets")]

import pack as theme_pack  # noqa: E402
import vmt  # noqa: E402
from game_files import GAME, GameFiles  # noqa: E402

PAPER = "models/buildables/sentry1/blueprint_build"
SCORCH = "decals/scorch1model"
# The side faces of a skybox, the way the camera turns.
SIDES = ("ft", "rt", "bk", "lf")


def texture_of(files, material, key="$basetexture"):
    """The name of the texture a material draws with."""
    params = vmt.params(files.text, f"materials/{material}.vmt") or {}
    return vmt.texture_key(params[key]) if params.get(key) else material


def extras(files, sky, ground):
    """{name in the pack: texture name}. A sky that has one picture for all
    its sides is listed once."""
    sides = [texture_of(files, f"skybox/{sky}{side}") for side in SIDES]
    if len(set(sides)) == 1:
        sides = sides[:1]
    out = {f"sky-{at}": name for at, name in enumerate(sides)}
    return {**out, "ground": texture_of(files, *ground), "paper": PAPER, "scorch": SCORCH}


def add_extras(path, files, ground):
    with zipfile.ZipFile(path, "a", zipfile.ZIP_DEFLATED) as archive:
        sky = json.loads(archive.read("pack.json"))["sky"]
        names = extras(files, sky, ground)
        for name, texture in names.items():
            data = files.read(f"materials/{texture}.vtf")
            if data is None:
                raise SystemExit(f"the game has no texture {texture} ({name})")
            archive.writestr(f"extras/{name}.vtf", data)
        archive.writestr("extras.json", json.dumps(names, indent=1))
    return names


def main():
    with open(os.path.join(HERE, "maps.json"), encoding="utf-8") as handle:
        maps = json.load(handle)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("map", choices=sorted(maps))
    parser.add_argument("--game", default=GAME, help="the game's tf folder")
    parser.add_argument("--limit", type=int, default=1024, help="the largest texture side kept")
    parser.add_argument("--out", default=os.path.join(tempfile.gettempdir(), "fortune-art"))
    parser.add_argument("--upload", action="store_true")
    parser.add_argument("--rate", type=int, default=1_500_000, help="upload bytes a second at most")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    # The map reader opens the game's files itself, at the usual place.
    theme_pack.GameFiles = lambda: GameFiles(args.game)
    path, library = theme_pack.pack_map(args.map, args.out, args.limit)
    for name, texture in add_extras(path, GameFiles(args.game), maps[args.map]["ground"]).items():
        print(f"{name}: {texture}")
    print(f"{path}: {os.path.getsize(path) / 1e6:.1f} MB, {len(library.textures)} textures")
    for line in sorted(library.missing):
        print("  missing", line)
    if args.upload:
        theme_pack.upload(path, args.rate)


if __name__ == "__main__":
    main()
