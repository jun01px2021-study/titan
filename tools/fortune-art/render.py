"""Draws the pictures of one Fort Fortune map (#686) from its pack
(map_pack.py): five landmarks in three looks, the ground and the sky.

  python tools/fortune-art/render.py pl_hoodoo_final --packs packs --out art
  python tools/fortune-art/render.py pl_hoodoo_final --packs packs --out art --quick

art/fortune/ has the shape of apps/web/public/arcade/fortune/. art/sheet.png
shows everything at once, art/scene.txt is the map's entry for SCENES in
fortune-art.ts. The pack must be complete: a picture that is missing its
texture stops the run, it never becomes a stand-in.
"""

import argparse
import io
import json
import math
import os
import re
import sys
import time
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "theme-art"), os.path.join(HERE, "..", "tf-assets")]

import vtf  # noqa: E402
from packs import Pack  # noqa: E402
from PIL import Image  # noqa: E402

import backdrop  # noqa: E402
from looks import SAVE, looks  # noqa: E402

QUICK = {"size": 420, "sharp": 1, "bounces": 3}
# The share of a landmark that may show a material without a texture.
LOST = 0.005
# The single numbers --change may set, next to "box" and "cut".
VIEW = ("yaw", "pitch", "key", "fill")


def is_number(value):
    return type(value) in (int, float) and math.isfinite(value)


def is_box(value):
    return isinstance(value, list) and len(value) == 6 and all(map(is_number, value))


def changed(entry, text):
    """The map's entry with other views of its landmarks, only numbers:
    {"red-house": {"yaw": 215, "cut": [[0, 0, 0, 9, 9, 9]]}}"""
    try:
        change = json.loads(text)
    except ValueError as error:
        raise SystemExit(f"--change is no JSON: {error}") from None
    names = {piece["id"] for piece in entry["pieces"]}
    if not isinstance(change, dict) or not change.keys() <= names:
        raise SystemExit(f"--change takes the landmarks {', '.join(sorted(names))}")
    for name, view in change.items():
        for key, value in view.items() if isinstance(view, dict) else [("", view)]:
            if key == "cut":
                good = isinstance(value, list) and all(map(is_box, value))
            elif key == "box":
                good = is_box(value)
            else:
                good = key in VIEW and is_number(value)
            if not good:
                raise SystemExit(f"--change: {name} has a wrong {key or 'view'}")
    return {**entry, "pieces": [{**piece, **change.get(piece["id"], {})} for piece in entry["pieces"]]}


def extra(pack, name):
    """One of the pictures map_pack.py adds to a pack."""
    try:
        return vtf.load(pack.zip.read(f"extras/{name}.vtf"))
    except KeyError:
        raise SystemExit(f"{pack.name} has no {name}: make it with tools/fortune-art/map_pack.py") from None


def save(image, *path):
    path = os.path.join(*path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = io.BytesIO()
    image.save(data, "WEBP", **SAVE)
    with open(path, "wb") as handle:
        handle.write(data.getvalue())


def draw(path, piece, number, folder, quick):
    """One landmark in its three looks; answers its size on the site."""
    import tracer  # needs embreex, which only the runner has

    began, pack = time.time(), Pack(path)
    picture, lost = tracer.render(pack, pack.mesh("near"), piece, **(QUICK if quick else {}))
    if lost > LOST:
        raise SystemExit(f"{piece['id']}: {lost:.1%} of the picture has no texture")
    done = looks(picture, extra(pack, "paper"), extra(pack, "scorch"), number)
    for ending, image in done.items():
        save(image, folder, f"{piece['id']}{ending}.webp")
    print(f"{piece['id']}: {done[''].size}, {time.time() - began:.0f} s", flush=True)
    return done[""].size


def scene_text(entry, sizes, colours):
    """The entry of SCENES in fortune-art.ts, its keys in order."""

    def key(text):
        return text if re.fullmatch(r"[a-z]\w*", text) else f'"{text}"'

    rows = []
    for piece in sorted(entry["pieces"], key=lambda piece: piece["id"]):
        numbers = (piece["w"], *sizes[piece["id"]], *piece["at"])
        rows.append(f"\t\t\t{key(piece['id'])}: piece({', '.join(map(str, numbers))}),")
    lines = [f"\t{key(entry['id'])}: {{", "\t\tdecor: [],"]
    lines += [f'\t\t{name}: "{colours[name]}",' for name in ("ground", "haze")]
    lines += ["\t\tpieces: {", *rows, "\t\t},", f'\t\tsky: "{colours["sky"]}",', "\t},"]
    return "\n".join(lines) + "\n"


def sheet(entry, folder):
    """Every picture on one page, on the map's own ground."""
    slug, cell = entry["id"], 420
    looks_shown = ("", "-plan", "-hit")
    page = Image.new("RGB", (cell * len(looks_shown), cell * (len(entry["pieces"]) + 1)), "#333333")
    ground = Image.open(os.path.join(folder, "ground", f"{slug}.webp")).convert("RGB").resize((cell, cell))
    for row, piece in enumerate(entry["pieces"]):
        for column, ending in enumerate(looks_shown):
            with Image.open(os.path.join(folder, "maps", slug, f"{piece['id']}{ending}.webp")) as file:
                image = file.convert("RGBA")
            image.thumbnail((cell - 20, cell - 20))
            at = (cell * column, cell * row)
            page.paste(ground, at)
            spot = (at[0] + (cell - image.width) // 2, at[1] + cell - 10 - image.height)
            page.paste(image, spot, image)
    low = cell * len(entry["pieces"])
    sky = Image.open(os.path.join(folder, "sky", f"{slug}.webp")).convert("RGB")
    sky.thumbnail((page.width, cell))
    page.paste(sky, (0, low))
    page.paste(ground.resize((cell // 2, cell // 2)), (0, low + cell // 2))
    return page


def main():
    with open(os.path.join(HERE, "maps.json"), encoding="utf-8") as handle:
        maps = json.load(handle)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("map", choices=sorted(maps))
    parser.add_argument("--packs", default="packs", help="the folder the packs lie in")
    parser.add_argument("--out", required=True)
    parser.add_argument("--quick", action="store_true", help="small and coarse, for a first look")
    parser.add_argument("--change", default="", help="other views to try, as JSON; see README.md")
    parser.add_argument("--workers", type=int, default=2, help="landmarks at a time, about 5 GB each")
    args = parser.parse_args()
    path, entry = os.path.join(args.packs, f"map-{args.map}.zip"), maps[args.map]
    if args.change:
        entry = changed(entry, args.change)
    if not os.path.exists(path):
        raise SystemExit(f"no pack {path}: make it with tools/fortune-art/map_pack.py")
    folder, slug, pack = os.path.join(args.out, "fortune"), entry["id"], Pack(path)

    ground = backdrop.ground(extra(pack, "ground"))
    sides = sorted(name for name in json.loads(pack.zip.read("extras.json")) if name.startswith("sky-"))
    sky = backdrop.sky([extra(pack, name) for name in sides])
    save(ground, folder, "ground", f"{slug}.webp")
    save(sky, folder, "sky", f"{slug}.webp")

    with ProcessPoolExecutor(args.workers) as pool:
        jobs = {
            piece["id"]: pool.submit(draw, path, piece, number, os.path.join(folder, "maps", slug), args.quick)
            for number, piece in enumerate(entry["pieces"])
        }
        sizes = {name: job.result() for name, job in jobs.items()}
    text = scene_text(entry, sizes, backdrop.colours(ground, sky))
    print(text)
    with open(os.path.join(args.out, "scene.txt"), "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    sheet(entry, folder).save(os.path.join(args.out, "sheet.png"))


if __name__ == "__main__":
    main()
