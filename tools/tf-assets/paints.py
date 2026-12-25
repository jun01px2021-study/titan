"""TF2's war paints and weapon skins as the site's 3D stage draws them: one
recipe per paint kit and the pictures the recipes use. Two minutes, no Blender.

  python tools/tf-assets/paints.py [--tf2 "<Team Fortress 2>"]
      [--out E:\\party-tf\\assets] [--kits 102,290]

TF2 has no finished picture of a painted weapon. It lays one together when the
weapon is drawn: a pattern here, bare metal there, scratches and dirt over it by
wear. How is in scripts/protodefs/proto_defs.vpd (proto_defs.py): a paint kit
names an operation (a tree of steps) and gives its variables a value, and each
weapon and each wear gives some of them another. That is 250 kits on 45 weapons
in five wears, so the stage lays the picture together too (weapon-paint.ts).

Writes

  <out>/paints/<kit>.json      the trees, and the variables of its weapons
  <out>/paints/<texture>.webp  the pictures, by their path under materials/

A step of the tree is one of
  {"tex": path, "red": path, "blu": path, levels, transform}
  {"mul"|"add"|"lerp": [step, ...]}      lerp: the second over the first by the third
  {"groups": path, "pick": [number]}     white where the weapon has that group
  {"stickers": [[path, weight], ...], "tl", "tr", "bl": "u v", "on": step, levels}
and any text starting with "$" is a variable. Numbers stay as TF2 writes them:
"65 85" is any number from 65 to 85.

Game files are Valve's: the output is served to players, never committed.
"""

import argparse
import io
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from PIL import Image  # noqa: E402

import vtf  # noqa: E402
from items import read_schema  # noqa: E402
from pet_models import game_reader  # noqa: E402
from proto_defs import message, read_proto_defs  # noqa: E402
from skin_data import older_weapons  # noqa: E402
from toolkit import DEFAULT_ASSETS, DEFAULT_GAME  # noqa: E402

DEFS = os.path.join("tf", "scripts", "protodefs", "proto_defs.vpd")
OPERATIONS, WEAPONS, KITS = 7, 8, 9
VERSION = 1
WEARS = 5
# The fields of a paint kit that hold its weapons.
FIRST_WEAPON_FIELD = 5
# Longest side of a picture: that of the one the stage lays together.
SIZE = 1024
QUALITY = 80

LEVELS = ("black", "range", "gamma")
MOVES = ("turn", "u", "v", "scale", "flipU", "flipV")
TEXTURE_FIELDS = dict(enumerate(("tex", "red", "blu", *LEVELS, *MOVES), 1))
COMBINES = {2: "add", 3: "lerp", 4: "mul"}
STICKER_FIELDS = dict(enumerate(("tl", "tr", "bl", *LEVELS), 2))
VARIABLE = re.compile(r"^\$")


def text(raw):
    return raw.decode("utf-8")


def first(fields, number, default=b""):
    return fields.get(number, [default])[0]


def reference(raw):
    """The definition a message points at, by its index."""
    return first(message(raw), 1, 0)


class Definition:
    """A proto definition with its header read."""

    def __init__(self, fields):
        self.fields = fields
        header = message(fields[1][0])
        self.index = first(header, 1, 0)
        self.template = bool(first(header, 5, 0))
        # [(name, value, whether a weapon may give it another)]
        self.variables = [
            (text(first(var, 1)), text(first(var, 3)), bool(first(var, 2, 1)))
            for var in map(message, header.get(6, []))
        ]


def by_index(fields):
    return {found.index: found for found in map(Definition, fields)}


def assigned(raws):
    """The (name, value) pairs of a list of variable fields."""
    return [(text(first(var, 1)), text(first(var, 9))) for var in map(message, raws)]


def value(raw):
    """What a field of a step holds: "$name" of a variable, or its text."""
    var = message(raw)
    return f"${text(var[1][0])}" if 1 in var else text(first(var, 9))


def named(fields, names):
    return {name: value(fields[number][0]) for number, name in names.items() if number in fields}


class Paints:
    """The paint kits of one proto_defs.vpd, as read_proto_defs() gives it.
    `normal` turns an older skin's own weapon number into the normal weapon's."""

    def __init__(self, kinds, normal=None):
        self.normal = normal or {}
        self.operations = by_index(kinds.get(OPERATIONS, []))
        self.weapons = by_index(kinds.get(WEAPONS, []))
        self.kits = {index: kit for index, kit in by_index(kinds.get(KITS, [])).items() if not kit.template}

    def steps(self, raws):
        """The steps of some nodes, with those of the operations they name."""
        found = []
        for node in map(message, raws):
            if 2 in node:
                found += self.steps(self.operations[reference(node[2][0])].fields.get(2, []))
            if 1 in node:
                found.append(self.step(message(node[1][0])))
        return found

    def step(self, stage):
        ((kind, (raw, *_)),) = stage.items()
        fields = message(raw)
        if kind == 1:
            return named(fields, TEXTURE_FIELDS)
        if kind in COMBINES:
            return {COMBINES[kind]: self.steps(fields.get(11, []))}
        if kind == 5:
            return {"groups": value(fields[1][0]), "pick": [value(pick) for pick in fields.get(2, [])]}
        if kind != 6:
            raise ValueError(f"a paint step of an unknown kind ({kind})")
        stickers = [
            [value(sticker[1][0]), value(sticker[2][0]) if 2 in sticker else "1"]
            for sticker in map(message, fields.get(1, []))
        ]
        (on,) = self.steps(fields.get(9, []))
        return {"stickers": stickers, **named(fields, STICKER_FIELDS), "on": on}

    def tree(self, operation):
        (step,) = self.steps(self.operations[operation].fields.get(2, []))
        return step

    def looks(self, kit):
        """{weapon defindex: [(operation, variables) per wear]} of a kit."""
        found = {}
        for number in sorted(kit.fields):
            if number < FIRST_WEAPON_FIELD:
                continue
            for item in map(message, kit.fields[number]):
                if 1 not in item:
                    continue
                weapon = self.weapons[reference(item[1][0])]
                own = assigned(message(first(item, 5)).get(4, []))
                defindex = first(weapon.fields, 2, 0)
                found.setdefault(self.normal.get(defindex, defindex), self.wears(kit, weapon, own))
        return found

    def wears(self, kit, weapon, own):
        wears = [message(raw) for raw in weapon.fields[4]]
        return [self.look(kit, weapon, own, wears[min(at, len(wears) - 1)]) for at in range(WEARS)]

    def look(self, kit, weapon, own, wear):
        """A wear with an operation of its own takes that one's variables, in
        place of the kit's; then the kit's for this weapon, the weapon's and
        the wear's go over them, last one wins."""
        base, operation = kit, None
        if 1 in wear:
            operation = reference(wear[1][0])
            base = self.operations[operation]
        elif 3 in kit.fields:
            operation = reference(kit.fields[3][0])
        values = {name: given for name, given, _ in base.variables}
        free = {name for name, _, may in base.variables if may}
        given = [*own, *((name, var) for name, var, _ in weapon.variables), *assigned(wear.get(2, []))]
        values.update((name, var) for name, var in given if name in free)
        return operation, values


def leaves(step):
    """Every text of a tree of steps."""
    if isinstance(step, str):
        yield step
    elif isinstance(step, dict):
        for part in step.values():
            yield from leaves(part)
    else:
        for part in step:
            yield from leaves(part)


def shared(looks):
    """The variables that are the same in every one of some looks."""
    head, *rest = looks
    return {name: var for name, var in head.items() if all(look.get(name) == var for look in rest)}


def without(look, known):
    return {name: var for name, var in look.items() if known.get(name) != var}


def recipe(paints, kit):
    """What <kit>.json holds: each variable once, for the whole kit, a weapon
    or a wear. Most kits have one tree; the oldest have one for each wear."""
    trees, used, trimmed = [], [], {}
    for weapon, wears in paints.looks(kit).items():
        trimmed[weapon] = []
        for operation, values in wears:
            tree = paints.tree(operation)
            if tree not in trees:
                trees.append(tree)
                used.append({leaf[1:] for leaf in leaves(tree) if VARIABLE.match(leaf)})
            at = trees.index(tree)
            trimmed[weapon].append((at, {name: var for name, var in values.items() if name in used[at]}))
    known = shared([look for wears in trimmed.values() for _, look in wears])
    weapons = {}
    for weapon, wears in sorted(trimmed.items()):
        own = shared([look for _, look in wears])
        weapons[str(weapon)] = {
            "vars": without(own, known),
            "wears": [{"tree": at, "vars": without(look, own)} for at, look in wears],
        }
    return {"trees": trees, "v": VERSION, "vars": known, "weapons": weapons}


def picture_path(name):
    """The path of a texture as a kit names it, which can end in ".tga"."""
    return re.sub(r"\.(tga|vtf|psd)$", "", name.strip().lower().replace("\\", "/").lstrip("/"))


def pictures(paint):
    """{path: how it is read} of a recipe: a sticker's alpha cuts it out, and
    a group map is numbers, which no lossy picture may blur."""
    found = {}

    def note(name, use, values):
        name = values.get(name[1:], "") if VARIABLE.match(name) else name
        if name:
            found.setdefault(picture_path(name), set()).add(use)

    def walk(step, values):
        for key in ("tex", "red", "blu"):
            if key in step:
                note(step[key], "colour", values)
        if "groups" in step:
            note(step["groups"], "groups", values)
        for sticker, _ in step.get("stickers", []):
            note(sticker, "sticker", values)
        for key in COMBINES.values():
            for part in step.get(key, []):
                walk(part, values)
        if "on" in step:
            walk(step["on"], values)

    for weapon in paint["weapons"].values():
        for wear in weapon["wears"]:
            walk(paint["trees"][wear["tree"]], {**paint["vars"], **weapon["vars"], **wear["vars"]})
    return found


def webp(data, uses):
    """A texture of the game as the stage loads it."""
    image = vtf.load(data)
    size = tuple(max(1, side * SIZE // max(SIZE, *image.size)) for side in image.size)
    out = io.BytesIO()
    if "groups" in uses:
        image.convert("RGB").getchannel("R").resize(size, Image.Resampling.NEAREST).save(out, "WEBP", lossless=True, method=6)
        return out.getvalue()
    image = image.convert("RGBA" if "sticker" in uses else "RGB")
    if image.size != size:
        image = image.resize(size, Image.Resampling.LANCZOS)
    image.save(out, "WEBP", quality=QUALITY, method=6, exact=True)
    return out.getvalue()


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(data)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--tf2", default=os.path.dirname(DEFAULT_GAME.rstrip("\\/")))
    parser.add_argument("--out", default=DEFAULT_ASSETS)
    parser.add_argument("--kits", help="only these, by number")
    args = parser.parse_args(argv)
    with open(os.path.join(args.tf2, DEFS), "rb") as handle:
        kinds = read_proto_defs(handle.read())
    schema, _ = read_schema(os.path.join(args.tf2, "tf"))
    paints = Paints(kinds, older_weapons(schema, kinds))
    only = {int(kit) for kit in args.kits.split(",")} if args.kits else set(paints.kits)
    folder = os.path.join(args.out, "paints")
    wanted, size = {}, 0
    for index in sorted(only):
        paint = recipe(paints, paints.kits[index])
        for path, uses in pictures(paint).items():
            wanted.setdefault(path, set()).update(uses)
        data = json.dumps(paint, separators=(",", ":"), sort_keys=True).encode("utf-8")
        write(os.path.join(folder, f"{index}.json"), data)
        size += len(data)
    print(f"{len(only)} paints, {size / 1e6:.1f} MB of recipes")
    read = game_reader(args.tf2)

    def convert(path):
        data = read(f"materials/{path}.vtf")
        if data is None:
            return path, None
        made = webp(data, wanted[path])
        write(os.path.join(folder, *path.split("/")) + ".webp", made)
        return path, len(made)

    with ThreadPoolExecutor(max(2, (os.cpu_count() or 4) // 3)) as pool:
        done = dict(pool.map(convert, sorted(wanted)))
    missing = [path for path, made in done.items() if made is None]
    print(f"{len(done) - len(missing)} pictures, {sum(filter(None, done.values())) / 1e6:.0f} MB")
    for path in missing:
        print(f"  not in the game: {path}")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
