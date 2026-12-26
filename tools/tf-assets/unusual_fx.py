"""TF2's unusual effects as the site plays them: fx/<id>.json, the particle
systems of one effect in the game's own numbers, and fx/tex/*.png, their
sprites, each with the same picture as .webp next to it. The site's
fx-player.js plays them and scripts/game/measure-unusuals.ts measures them for
the titles over a player's head (#1725).

  python tools/tf-assets/unusual_fx.py --out E:\\titan-avatar-assets\\fx-all
      [--game "...\\Team Fortress 2\\tf"] [--ids 3227,701] [--no-textures]

It reads the effects of hats, taunts and weapons from the item schema, and the
Professional killstreakers' eye effects at their strongest (#2010). A file
that is already there is left as it is, so a run after a TF2 update adds the new
effects only; delete a file to make it again. Needs Pillow for the sprites.

The site serves the folder at /assets/tf2/fx-all. After a run write
served-manifest.json again (served-manifest.ts) and copy the new files to the
site's asset folder.
"""

import argparse
import json
import os
import re
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pcf
from taunts_effects import EFFECT_BLOCKS
from toolkit import DEFAULT_GAME
from vdf import decode_text, parse_vdf
from vmt import params, texture_key
from vpk import Vpk

MANIFEST = "particles/particles_manifest.txt"
# A weapon effect is a system per weapon model; the Scattergun's stands for all
# (contracts/unusual-effect-list.ts unusualGameSpec).
WEAPON_SUFFIX = "_scattergun"
# The killstreakers. The game adds 20000 to a killstreaker's number for the
# stronger effect it shows from 10 kills, the one the previews show; the first
# pair, "_teamcolor_", is no killstreaker any item has.
KILLSTREAK_BLOCK = "killstreak_eyeglows"
KILLSTREAK_FULL = 20000
_KILLSTREAKER = re.compile(r"killstreak_t[1-7]_lvl2")
# What the runtime takes for an attribute the file leaves out.
DEFAULTS = {
    "color": ("color", [255, 255, 255, 255]),
    "initial": ("initial_particles", 0),
    "max": ("max_particles", 1000),
    "radius": ("radius", 5),
    "rotation": ("rotation", 0),
    "rotationSpeed": ("rotation_speed", 0),
    "sequence": ("sequence_number", 0),
}
# Parameters the player has no use for: it does not fade whole operators.
_UNUSED = re.compile(r"operator (start|end) fade(in|out)|operator fade oscillate|Visibility .*|.* cp override")
# The functions apps/web's fx-system.js plays; it skips the others.
HANDLED = {
    "constraints": {"constrain distance to control point"},
    "emitters": {"emit noise", "emit_continuously", "emit_instantaneously"},
    "forces": {"pull towards control point", "random force", "twist around axis"},
    "initializers": {
        "alpha random", "color random", "lifetime from sequence", "lifetime random", "position from parent particles",
        "position modify offset random", "position within box random", "position within sphere random", "radius random",
        "remap control point to vector", "remap noise to scalar", "rotation random", "rotation speed random",
        "rotation yaw flip random", "sequence random", "trail length random", "velocity noise", "velocity random",
    },
    "operators": {
        "alpha fade and decay", "alpha fade in random", "alpha fade out random", "color fade", "lifespan decay",
        "movement basic", "movement dampen relative to control point", "movement lock to control point",
        "movement max velocity",
        "movement rotate particle around axis", "oscillate scalar", "oscillate vector", "radius scale",
        "rotation basic", "rotation spin roll", "rotation spin yaw", "set child control points from particle positions",
    },
    "renderers": {"render_animated_sprites", "render_rope", "render_sprite_trail"},
}
_SHEET = b"\x10\x00\x00"
_SHEET_IMAGES = {0: 1, 1: 4}


def _number(value, digits=4):
    if isinstance(value, list):
        return [_number(v, digits) for v in value]
    if isinstance(value, float):
        value = round(value, digits)
        return int(value) if value.is_integer() else value
    return value


def read_systems(vpk):
    """Every particle system the game loads, by lower-case name."""
    systems = {}
    for path in re.findall(r'"file"\s+"!?([^"]+)"', vpk.read(MANIFEST).decode("utf-8", "replace")):
        data = vpk.read(path)
        for name, system in (pcf.read_pcf(data) if data else {}).items():
            systems[name.lower()] = {**system, "name": name}
    return systems


def _functions(system, kind):
    return [
        {"fn": f["function"], **{k: _number(v) for k, v in f["params"].items() if not _UNUSED.fullmatch(k)}}
        for f in system[kind]
    ]


def effect_systems(systems, root):
    """The systems of one effect, the root first, as the player reads them: each
    once, with its children by their place in the list."""
    out, places = [], {}

    def add(name, above):
        key = name.lower()
        if key in places:
            return places[key]
        system = systems[key]
        attrs = system["params"]
        places[key] = len(out)
        entry = {key: _number(attrs.get(attr, default)) for key, (attr, default) in DEFAULTS.items()}
        entry["material"] = texture_key(attrs.get("material") or "").removesuffix(".vmt")
        entry["name"] = system["name"]
        for kind in pcf.FUNCTION_KINDS:
            entry[kind] = _functions(system, kind)
        entry["children"] = []
        out.append(entry)
        for child in system["children"]:
            below = child["system"].lower()
            if below in systems and below != key and below not in above:
                entry["children"].append({"delay": _number(child["delay"]), "i": add(below, above | {key})})
        return places[key]

    add(root, frozenset())
    return out


def unsupported(parts):
    """The functions of an effect the player skips, for whoever looks why it differs."""
    return sorted({f"{kind}: {f['fn']}" for p in parts for kind in HANDLED for f in p[kind] if f["fn"].lower() not in HANDLED[kind]})


def read_sheet(vtf):
    """The sprite sheet in a VTF: sequences of frames [u0, v0, u1, v1, seconds],
    or None when it has none."""
    major, minor = struct.unpack_from("<2I", vtf, 4)
    if (major, minor) < (7, 3):
        return None
    for i in range(struct.unpack_from("<I", vtf, 68)[0]):
        tag, offset = struct.unpack_from("<3sxI", vtf, 80 + i * 8)
        if tag == _SHEET:
            break
    else:
        return None
    reader = pcf.Reader(vtf, offset + 4)
    version, count = reader.take("<2I")
    sheet = {}
    for _ in range(count):
        number, clamp, frames, _total = reader.take("<3If")
        sequence = []
        for _ in range(frames):
            seconds = reader.one("<f")
            images = [reader.take("<4f") for _ in range(_SHEET_IMAGES[version])]
            sequence.append([_number(v, 5) for v in (*images[0], seconds)])
        sheet[number] = {"clamp": clamp != 0, "frames": sequence}
    return [sheet.get(n) for n in range(max(sheet) + 1)] if sheet else None


def _float(value):
    try:
        return _number(float(value or 0))
    except ValueError:
        return 0


def read_material(vpk, name):
    """(the material as the player reads it, its texture's VTF), or None."""
    def text(path):
        data = vpk.read(path)
        return data.decode("utf-8", "replace") if data is not None else None

    path = f"materials/{name}.vmt"
    material = params(text, path)
    texture = texture_key(material.get("$basetexture") or "") if material else ""
    vtf = vpk.read(f"materials/{texture}.vtf") if texture else None
    if vtf is None:
        return None
    width, height = struct.unpack_from("<2H", vtf, 16)
    shader = re.search(r'^\s*"?([\w]+)"?', re.sub(r"//[^\n]*", "", text(path)))
    return {
        "additive": _float(material.get("$additive")) > 0,
        "addself": _float(material.get("$addself")),
        "h": height,
        "overbright": _float(material.get("$overbrightfactor")),
        "png": f"fx/tex/{name.replace('/', '__')}.png",
        "shader": shader.group(1).lower() if shader else "",
        "sheet": read_sheet(vtf),
        "w": width,
    }, vtf


def schema_effects(schema_text):
    """[(id, the schema's entry, the particle system)] of hats, taunts, weapons and killstreakers."""
    schema = parse_vdf(schema_text)["items_game"]
    blocks = schema["attribute_controlled_attached_particles"]
    out = []
    for kind, block in EFFECT_BLOCKS.items():
        for number, attach in blocks[block].items():
            suffix = WEAPON_SUFFIX if kind == "weapon" else ""
            out.append((int(number), attach, attach["system"] + suffix))
    for number, attach in blocks.get(KILLSTREAK_BLOCK, {}).items():
        if int(number) > KILLSTREAK_FULL and _KILLSTREAKER.fullmatch(attach["system"]):
            out.append((int(number), attach, attach["system"]))
    return out


def export(vpk, systems, number, attach, system, name=None):
    """(fx/<id>.json, {png path: VTF bytes}), or None for a system the game lacks."""
    if system.lower() not in systems:
        return None
    parts = effect_systems(systems, system)
    materials, textures = {}, {}
    for key in sorted({p["material"] for p in parts if p["material"]}):
        found = read_material(vpk, key)
        if found:
            materials[key], textures[found[0]["png"]] = found
    return {
        "attach": attach,
        "id": number,
        "materials": materials,
        "name": name or system,
        "systems": parts,
        "unsupported": unsupported(parts),
    }, textures


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("--out", required=True)
    parser.add_argument("--game", default=DEFAULT_GAME)
    parser.add_argument("--ids", default="")
    parser.add_argument("--no-textures", action="store_true")
    args = parser.parse_args(argv)
    # Later folders win: TF2's own files over the Half-Life 2 ones it ships with.
    folders = [os.path.join(args.game, "..", "hl2", "hl2"), os.path.join(args.game, "tf2")]
    vpk = Vpk([f"{folder}_{part}_dir.vpk" for folder in folders for part in ("misc", "textures")])
    systems = read_systems(vpk)
    wanted = {int(i) for i in args.ids.split(",") if i}
    os.makedirs(os.path.join(args.out, "fx", "tex"), exist_ok=True)
    with open(os.path.join(args.game, "scripts", "items", "items_game.txt"), "rb") as handle:
        schema = decode_text(handle.read())
    made = 0
    for number, attach, system in schema_effects(schema):
        path = os.path.join(args.out, "fx", f"{number}.json")
        if (wanted and number not in wanted) or os.path.exists(path):
            continue
        found = export(vpk, systems, number, attach, system)
        if found is None:
            print(f"{number} {system}: not in the game's particle files")
            continue
        effect, textures = found
        if not args.no_textures:
            import vtf

            for png, data in textures.items():
                missing = vtf.unsaved(os.path.join(args.out, *png.split("/")))
                picture = vtf.load(data) if missing else None
                for target in missing:
                    vtf.save(picture, target)
        with open(path, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(effect, handle, separators=(",", ":"))
        made += 1
    print(f"{made} effects written to {args.out}")


if __name__ == "__main__":
    main()
