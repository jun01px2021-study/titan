"""The models of new TF2 items as GLBs for the site's 3D merc, in plain Python:
half a minute for a whole update, no Blender (pipeline.py needs it).

  python tools/tf-assets/item_models.py --models <list> [--tf2 "<Team Fortress 2>"]
      [--out E:\\party-tf\\assets]

The list has one model a line, by path under models/ without .mdl, as the ones
items.py writes. Writes <out>/models/<model>.glb for each that has no file yet,
as convert_items.py does: the RED look, the first choice of each body group,
and on every material what the stage reads (rn_tint, rn_mask, rn_alpha:
packages/tf-stage/src/materials.ts). What BLU changes goes into
<out>/skins/blu.json, with its textures beside it: start from the file the site
has, for this adds to it.

Game files are Valve's: the output is served to players, never committed.
"""

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mdl_glb  # noqa: E402
import vmt  # noqa: E402
import vtf  # noqa: E402
from add_clips import read_glb, write_glb  # noqa: E402
from mdl_material import as_multiplied, over_base  # noqa: E402
from pet_models import game_reader  # noqa: E402
from taunt_props import ITEM_TURN  # noqa: E402
from team_look import blu_look, params, team_pairs  # noqa: E402
from toolkit import DEFAULT_ASSETS, DEFAULT_GAME, read_list  # noqa: E402

TEXTURE_SIZE = 512
INDEX = os.path.join("skins", "blu.json")


def stage_extras(kv):
    """What the stage reads of a material, from the game's own parameters."""

    def on(name):
        return kv.get(name, "0") not in ("", "0")

    out = {}
    tint = vmt.tint(kv)
    if tint:
        out["rn_tint"] = tint
    if on("$blendtintbybasealpha"):  # the alpha says where the paint goes
        out["rn_mask"] = 1
    elif on("$translucent") or on("$additive"):
        out["rn_alpha"] = "blend"
    elif on("$alphatest"):
        out["rn_alpha"] = "test"
    return out


def for_stage(glb):
    """The GLB with the stage's notes on its materials instead of the game's."""
    document, binary = read_glb(glb)
    for material in document["materials"]:
        extras = stage_extras(material.pop("extras", {}).get("kv", {}))
        if extras:
            material["extras"] = extras
        if "rn_mask" in extras:
            material.pop("alphaMode", None)
            material.pop("alphaCutoff", None)
            material["pbrMetallicRoughness"].pop("baseColorFactor", None)
    return write_glb(document, binary)


def item_model(read, model):
    """(GLB, warnings) of an item's model."""
    look = mdl_glb.Look(body=0, masks=True, rotation=ITEM_TURN)
    glb, warnings = mdl_glb.convert(read, model, TEXTURE_SIZE, web=True, look=look)
    return for_stage(glb), warnings


def save_texture(read, name, path, over):
    """A game texture as a WebP of the size the items have, alpha kept. `over`:
    how far its paint takes the place of its colour."""
    image = vtf.load(read(f"materials/{name}.vtf")).convert("RGBA")
    image.thumbnail((TEXTURE_SIZE, TEXTURE_SIZE))
    if over:
        image = as_multiplied(image, over)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    image.save(path, "WEBP", quality=88, method=4, exact=True)


def add_blu(read, models, out):
    """Notes what BLU changes on the models; answers the textures written."""
    index_path = os.path.join(out, INDEX)
    with open(index_path, encoding="utf-8") as handle:
        index = json.load(handle)
    written = []
    for model in models:
        for red, blu in team_pairs(read, model) or ():
            look = {} if red in index["materials"] else blu_look(read, red, blu)
            if not look:
                continue
            index["materials"][red] = look
            if "map" in look:
                path = os.path.join(out, "skins", *look["map"].split("/")) + ".webp"
                if not os.path.exists(path):
                    save_texture(read, look["map"], path, over_base(params(read, blu)))
                    written.append(path)
    with open(index_path, "w", encoding="utf-8") as handle:
        json.dump(index, handle, indent="\t", sort_keys=True)
    return written


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--models", action="append", required=True, help="a list of models")
    parser.add_argument("--tf2", default=os.path.dirname(DEFAULT_GAME), help="the Team Fortress 2 folder")
    parser.add_argument("--out", default=DEFAULT_ASSETS)
    args = parser.parse_args(argv)
    read = game_reader(args.tf2)
    keys = read_list(args.models)
    made, failed = 0, 0
    for key in keys:
        path = os.path.join(args.out, "models", *key.split("/")) + ".glb"
        if os.path.exists(path):
            continue
        try:
            glb, warnings = item_model(read, f"models/{key}.mdl")
        except (ValueError, FileNotFoundError) as error:
            failed += 1
            print(f"{key}: FAILED, {error}")
            continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as handle:
            handle.write(glb)
        made += 1
        print(f"{key}: {len(glb) // 1024} KB" + "".join(f"\n  {w}" for w in warnings))
    textures = add_blu(read, [f"models/{key}.mdl" for key in keys], args.out)
    print(f"{made} models, {len(textures)} BLU textures, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
