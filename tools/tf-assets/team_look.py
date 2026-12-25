"""What changes when a TF2 model wears its BLU skin instead of its RED one.
skins.py and item_models.py write it to <out>/skins/blu.json, which the stage
reads (packages/tf-stage/src/team-skins.ts).
"""

import mdl
import vmt

WHITE = "#ffffff"


def team_pairs(read, model_path):
    """(RED material, BLU material) for each slot whose BLU material is
    another one, by path under materials/; None when the model is missing.
    `read(game path)` answers a game file's bytes or None."""
    data = read(model_path)
    if data is None:
        return None
    families = mdl.skins(data)
    if len(families) < 2:
        return []
    _, folders = mdl.materials(data)
    pairs = []
    for red, blu in zip(families[0], families[1]):
        if not (red and blu) or red == blu:
            continue
        red_path = mdl.material_path(red, folders, lambda path: read(path) is not None)
        blu_path = mdl.material_path(blu, folders, lambda path: read(path) is not None)
        if red_path and blu_path and red_path != blu_path:
            pairs.append((red_path, blu_path))
    return pairs


def params(read, material):
    """The parameters of the material at a path under materials/."""

    def text(path):
        data = read(path)
        return None if data is None else data.decode("utf-8", "replace")

    return vmt.params(text, f"materials/{material}.vmt") or {}


def blu_look(read, red_path, blu_path):
    """What the BLU material changes: {"map": texture} when it has another
    base texture, {"tint": "#rrggbb"} when another tint."""
    red, blu = params(read, red_path), params(read, blu_path)
    look = {}
    red_map = vmt.texture_key(red.get("$basetexture", ""))
    blu_map = vmt.texture_key(blu.get("$basetexture", ""))
    if blu_map and blu_map != red_map:
        look["map"] = blu_map
    red_tint, blu_tint = vmt.tint(red), vmt.tint(blu)
    if blu_tint != red_tint:
        look["tint"] = blu_tint or WHITE
    return look
