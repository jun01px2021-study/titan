"""TF2's gold weapons (Australium, the Golden Frying Pan, the Saxxy), from the
game's VPKs to web files for the stage and the item lists.

  python -I tools/tf-assets/gold.py --out E:\\party-tf\\assets [--game <TF2 install>\\tf] [--quality 90]

A gold weapon is the plain weapon's model in another skin: its gold material
has a dark brown texture, whose alpha says where a gold reflection is added on
top. The plain texture alone is what made the Golden Frying Pan black on the
site (#1883). For every weapon in WEAPONS this reads the model's skin families
(mdl.py) and writes

  <out>/skins/gold.json       per plain material, the gold texture it takes;
                              the same layout as blu.json (skins.py)
  <out>/skins/<texture>.webp  the gold textures it names, colours kept where
                              the alpha is 0 (retexture.py)
  <out>/skins/cubemaps/cubemap_gold001.webp   the reflection, as a sphere map
  <out>/icons/<picture>.webp  the weapons' gold backpack pictures

The stage (packages/tf-stage/src/gold.ts) lays both on the plain model, so a
weapon is loaded once whichever it is. It takes a minute or two and needs
only Pillow, no Blender. A file that is there already is left alone.
"""

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Run with python -I, which leaves the script's folder off the path.
sys.path.insert(0, HERE)

import mdl  # noqa: E402
import vmt  # noqa: E402
import vtf  # noqa: E402
from retexture import Game, exact_webp, from_game  # noqa: E402
from toolkit import DEFAULT_ASSETS, DEFAULT_GAME, make_log  # noqa: E402

INDEX_VERSION = 1
SHINE = "cubemaps/cubemap_gold001"
# As pipeline.py and skins.py write theirs.
ICON_PX, TEXTURE_PX = 192, 512

_C, _W = "weapons/c_models/", "workshop/weapons/c_models/"
_W_ICON, _C_ICON = "backpack/weapons/w_models/", "backpack/weapons/c_models/"
# Model, its gold skin and its gold picture (None where the item's own picture
# is gold): items_game's style 1 of each Australium weapon, style 0 of the
# Golden Frying Pan. The Golden Wrench takes the gold of the Wrench. The same
# weapons as packages/contracts/src/tf2-items/gold.ts.
WEAPONS = (
    (_C + "c_scattergun", 8, _W_ICON + "w_scattergun_gold"),
    (_C + "c_double_barrel", 2, _C_ICON + "c_double_barrel_gold"),
    (_C + "c_rocketlauncher/c_rocketlauncher", 8, _W_ICON + "w_rocketlauncher_gold"),
    (_W + "c_blackbox/c_blackbox", 2, "backpack/workshop/weapons/c_models/c_blackbox/c_blackbox_gold"),
    (_C + "c_flamethrower/c_flamethrower", 8, _C_ICON + "c_flamethrower/c_flamethrower_gold"),
    (_C + "c_axtinguisher/c_axtinguisher_pyro", 2, _C_ICON + "c_axtinguisher/c_axtinguisher_pyro_gold"),
    (_C + "c_grenadelauncher/c_grenadelauncher", 2, _W_ICON + "w_grenadelauncher_gold"),
    (_C + "c_stickybomb_launcher/c_stickybomb_launcher", 8, _W_ICON + "w_stickybomb_launcher_gold"),
    (_C + "c_claymore/c_claymore", 2, _C_ICON + "c_claymore/c_claymore_gold"),
    (_C + "c_minigun/c_minigun", 8, _W_ICON + "w_minigun_gold"),
    (_W + "c_tomislav/c_tomislav", 2, "backpack/workshop/weapons/c_models/c_tomislav/c_tomislav_gold"),
    (_C + "c_wrench/c_wrench", 8, _W_ICON + "w_wrench_gold"),
    (_C + "c_frontierjustice/c_frontierjustice", 2, _C_ICON + "c_frontierjustice/c_frontierjustice_gold"),
    (_C + "c_medigun/c_medigun", 8, _W_ICON + "w_medigun_gold"),
    (_C + "c_leechgun/c_leechgun", 2, _C_ICON + "c_leechgun/c_leechgun_gold"),
    (_C + "c_sniperrifle/c_sniperrifle", 8, _W_ICON + "w_sniperrifle_gold"),
    (_C + "c_smg/c_smg", 2, _C_ICON + "c_smg/c_smg_gold"),
    (_C + "c_knife/c_knife", 8, _W_ICON + "w_knife_gold"),
    (_C + "c_ambassador/c_ambassador", 2, _C_ICON + "c_ambassador/c_ambassador_gold"),
    (_C + "c_frying_pan/c_frying_pan", 2, None),
    # Gold in its own skin: only its alpha and the reflection are missing.
    (_C + "c_saxxy/c_saxxy", 0, None),
)


def gold_looks(game, model, skin):
    """{plain material: {"map": gold texture}} of one model. A material is
    named by its path, as most GLBs name it, and by its last part alone, as a
    few do (the Axtinguisher's)."""
    data = game.read(f"models/{model}.mdl")
    if data is None:
        raise ValueError(f"{model}: not in the game files")
    families = mdl.skins(data)
    if len(families) <= skin:
        raise ValueError(f"{model}: no skin {skin}")
    _, folders = mdl.materials(data)
    looks = {}
    for plain, gold in zip(families[0], families[skin], strict=True):
        if not (plain and gold) or (skin and plain == gold):
            continue
        plain_path = mdl.material_path(plain, folders, game.exists)
        gold_path = mdl.material_path(gold, folders, game.exists)
        if not (plain_path and gold_path):
            continue
        params = vmt.params(game.text, f"materials/{gold_path}.vmt") or {}
        texture = vmt.texture_key(params.get("$basetexture", ""))
        if texture and vmt.texture_key(params.get("$envmap", "")) == SHINE:
            looks[plain_path] = looks[plain_path.rsplit("/", 1)[-1]] = {"map": texture}
    if not looks:
        raise ValueError(f"{model}: skin {skin} is not gold")
    return looks


def write_new(path, make):
    """Writes what `make()` answers, unless the file is there. True when written."""
    if os.path.exists(path):
        return False
    data = make()
    if data is None:
        raise ValueError(f"{path}: not in the game files")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(data)
    return True


def web_file(out, folder, key):
    return os.path.join(out, folder, *key.split("/")) + ".webp"


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=DEFAULT_ASSETS)
    parser.add_argument("--game", default=DEFAULT_GAME)
    parser.add_argument("--textures", default=None)
    parser.add_argument("--quality", type=int, default=90)
    args = parser.parse_args(argv)
    log = make_log()
    game = Game(args.game, args.textures or args.game, None)

    looks, written = {}, 0
    for model, skin, icon in WEAPONS:
        looks.update(gold_looks(game, model, skin))
        if icon:
            large = icon + "_large"
            source = large if game.exists(f"materials/{large}.vtf") else icon
            written += write_new(
                web_file(args.out, "icons", icon),
                lambda source=source: from_game(game, source, (ICON_PX, ICON_PX), args.quality),
            )
    for texture in sorted({look["map"] for look in looks.values()}):
        written += write_new(
            web_file(args.out, "skins", texture),
            lambda texture=texture: from_game(game, texture, (TEXTURE_PX, TEXTURE_PX), args.quality),
        )
    written += write_new(
        web_file(args.out, "skins", SHINE),
        lambda: exact_webp(vtf.load_sphere(game.read(f"materials/{SHINE}.vtf")).convert("RGB"), args.quality),
    )
    index = json.dumps({"materials": looks, "version": INDEX_VERSION}, indent="\t", sort_keys=True)
    with open(os.path.join(args.out, "skins", "gold.json"), "w", encoding="utf-8", newline="\n") as handle:
        handle.write(index)
    log("done:", len(WEAPONS), "gold weapons,", written, "new pictures")


if __name__ == "__main__":
    main()
