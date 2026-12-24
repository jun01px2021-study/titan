"""The taunts the site has no clip for, class by class: which they are, a check of
each against items_game.txt, and the files of the ones that pass (titantf/titan#1880).
A taunt every class can do is one clip for each class (titantf/titan#1941).
Used by .github/workflows/taunt-clips.yml; writes files only, publishes nothing.

  python3 -I taunt_clips.py archives --game <tf>              VPK archives still to download
  python3 -I taunt_clips.py make --game <tf> --live <dir> --out <dir>

--live holds the site's own taunts.json and anims/<class>.json and .glb. The
site's clips are never made again: a clip the live index names is left alone.
--out gets clips/<class>/<clip>.glb, index/<class>.json (the live index with
the new clips at its end) and base.sha256 (the live indexes these replace, so
that an index that has changed since is not overwritten).

A clip passes when the scene its item names in items_game.txt plays the clip's
sequence, the item's prop model is in the game files, and the written file has
motion in it. The site shows a taunt without its prop and sound; the log names
both, and the sounds the game itself lacks (Valve's scenes name a few). For one
that is left out the log lists the class's sequences that could be it.

A line of lists/anims.txt with @scene as its sequence plays whatever the item's
scene plays; the log names that sequence, to be put in the list.
"""

import argparse
import hashlib
import json
import lzma
import os
import re
import shutil
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mdl  # noqa: E402
from add_clips import add_to_class, read_glb  # noqa: E402
from clip_list import CLASS_MODELS, class_sequences, expand, read_clip_list  # noqa: E402
from scene_image import SceneImage  # noqa: E402
from trade_goods import resolve  # noqa: E402
from vdf import lower_keys, parse_vdf  # noqa: E402
from vpk import VTX_EXTENSIONS, Vpk, clean_path  # noqa: E402

TABLE = os.path.join(HERE, "..", "..", "packages", "tf-equipped", "src", "taunt-clips.ts")
SCENES = "scenes/scenes.image"
SCENE_KEYS = ("custom_taunt_scene_per_class", "custom_taunt_outro_scene_per_class")
PROP_SCENE_KEYS = ("custom_taunt_prop_scene_per_class", "custom_taunt_prop_outro_scene_per_class")
_ROW = re.compile(r"^\t(\d+): \[(.*?)\]", re.MULTILINE)
_PART = re.compile(r"^(layer_)?(taunt_)?|(_(intro|outro|loop|start|end|layer))+$")
# In lists/anims.txt: the sequence the item's scene plays, for a taunt whose sequence nobody has read yet.
SCENE = "@scene"
# Taunts no clip can show as they are, by definition index.
NOT_DRAWN = {1172: "the merc sits in a bumper car, and the site has no vehicle models"}
# Parts of a name that say nothing of which taunt it is.
_PLAIN = {"allclass", "intro", "layer", "loop", "outro", "start", "taunt", *CLASS_MODELS, *CLASS_MODELS.values()}
# Fewer moving channels than this is a still pose and not a taunt.
MOVING = 5


def read_table(path):
    """{definition index: clip names} of taunt-clips.ts."""
    with open(path, encoding="utf-8") as handle:
        return {int(row): re.findall(r'"(\w+)"', names) for row, names in _ROW.findall(handle.read())}


def missing_taunts(taunts, table, indexes):
    """[(class, definition index, item)] of the taunts without a clip, for each class that can do them."""
    has = {cls: {clip["name"] for clip in index["clips"]} for cls, index in indexes.items()}
    out = []
    for defindex, item in taunts.items():
        names = table.get(int(defindex), [])
        out += [(cls, int(defindex), item) for cls in item["classes"] if not has[cls].intersection(names)]
    return sorted(out, key=lambda row: (list(CLASS_MODELS).index(row[0]), row[1]))


def per_class(taunt, key, cls):
    """What a per-class key of an item's taunt block says for one class."""
    block = taunt.get(key)
    if not isinstance(block, dict):
        return []
    found = block.get(cls) or block.get(CLASS_MODELS[cls]) or []
    return list(found.values()) if isinstance(found, dict) else [found] if isinstance(found, str) else []


def stem(sequence):
    """The move a sequence is part of: layer_taunt_x_intro, layer_x and taunt_x_outro are all x."""
    return _PART.sub("", sequence.lower())


class Item:
    """What items_game.txt and its scenes say of one taunt for one class."""

    def __init__(self, entry, cls, image):
        taunt = entry.get("taunt", {})
        # `notes` is what went wrong with the prop's own scenes: the site shows no prop, so a clip passes with it.
        self.problems, self.notes, self.sequences, self.sounds, self.scenes = [], [], [], [], []
        for key in (*SCENE_KEYS, *PROP_SCENE_KEYS):
            for path in per_class(taunt, key, cls):
                self._scene(image, path, key)
        self.props = [clean_path(path) for path in per_class(taunt, "custom_taunt_prop_per_class", cls)]
        for name, value in entry.get("attributes", {}).items():
            if name.endswith("sound loop") and isinstance(value, dict) and value.get("value"):
                self.sounds.append(value["value"])

    def _scene(self, image, path, key):
        problems = self.problems if key in SCENE_KEYS else self.notes
        self.scenes.append(path)
        try:
            scene = image.scene(path)
        except (ValueError, struct.error, lzma.LZMAError) as error:
            problems.append(f"{path}: {type(error).__name__} {error}")
            return
        if scene is None:
            problems.append(f"{path}: not in the game files")
            return
        self.sounds += scene["sounds"]
        if key in SCENE_KEYS:
            self.sequences += scene["sequences"]


def why_not(item, sequence, game_paths, sequences):
    """Why a clip of `sequence` is not this item's, or None when it passes.
    `sequences` are the class's: a layer of the one the scene plays passes too."""
    if item.problems:
        return "; ".join(item.problems)
    layers = [layer for name in item.sequences for layer in sequences.get(name.lower(), {}).get("layers", ())]
    if stem(sequence) not in {stem(name) for name in (*item.sequences, *layers)}:
        return f"the item plays {', '.join(item.sequences) or 'no sequence'}, the clip is {sequence}"
    for prop in item.props:
        if prop not in game_paths:
            return f"its prop {prop} is not in the game files"
    return None


def missing_sounds(item, names):
    """The sounds of an item that no sound script of the game has, each once.
    Only a note: the site plays no taunt sound."""
    scripted = [sound for sound in dict.fromkeys(item.sounds) if not sound.lower().endswith((".wav", ".mp3"))]
    return [sound for sound in scripted if sound.lower() not in names]


def sound_scripts(game):
    return [path for path in game.paths() if re.fullmatch(r"scripts/game_sounds\w*\.txt", path)]


def sound_names(game):
    """Every sound the game's scripts name, in lower case: a name stands before its block."""
    names = set()
    for path in sound_scripts(game):
        text = game.read(path).decode("utf-8", "replace")
        names.update(name.lower() for name in re.findall(r'"([^"\n]+)"[^"{}]*\{', text))
    if not names:
        raise SystemExit("no sound scripts in the game files")
    return names


def moving_channels(path):
    """How many channels of a one-clip file have more than one key."""
    with open(path, "rb") as handle:
        document, _binary = read_glb(handle.read())
    [clip] = document["animations"]
    return sum(document["accessors"][sampler["output"]]["count"] > 1 for sampler in clip["samplers"])


def archives(game):
    """The VPK archives the work needs and the folder lacks. The class models
    name their animation models, so the list grows once they are there."""
    wanted = [SCENES, *sound_scripts(game)]
    lacks = set()

    def there(path):
        entry = game.index.get(path)
        if entry is None or entry[2] == 0x7FFF or entry[4] == 0:
            return entry is not None
        if os.path.exists(f"{entry[1]}_{entry[2]:03d}.vpk"):
            return True
        lacks.add(entry[2])
        return False

    for model in CLASS_MODELS.values():
        base = f"models/player/{model}"
        wanted += [f"{base}.vvd", *(base + ext for ext in VTX_EXTENSIONS)]
        if there(f"{base}.mdl"):
            for include in mdl.includes(game.read(f"{base}.mdl")):
                wanted += [include.lower(), include.lower().removesuffix(".mdl") + ".ani"]
    for path in wanted:
        there(path)
    return sorted(lacks)


def load(path):
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def played(item, sequences):
    """The first sequence of the item's scenes that the class has, or None."""
    return next((name for name in item.sequences if name.lower() in sequences), None)


def by_scene(entries, names, item, sequences):
    """The list with @scene of this item's clips (`names`) filled in."""
    found = played(item, sequences)
    return [
        {**entry, "sequences": [found]} if found and entry["clip"] in names and SCENE in entry["sequences"] else entry
        for entry in entries
    ]


def candidates(item, names, sequences, most=12):
    """The class's sequences with a word of the item's scenes, sequences or
    clip names in their name, the likeliest first, for a person to pick from."""
    texts = [*names, *item.sequences, *(re.split(r"[/\\.]", path)[-2] for path in item.scenes if "." in path)]
    words = {word for text in texts for word in text.lower().split("_") if len(word) > 3} - _PLAIN
    found = sorted((-sum(word in name for word in words), name) for name in sequences)
    out = []
    for hits, name in found[:most]:
        if hits:
            sequence = sequences[name]
            layers = ", ".join(sequence.get("layers", ()))
            out.append(name + (" (empty)" if sequence.get("empty") else "") + (f" (layers: {layers})" if layers else ""))
    return out


def proposal(cls, item, sequences):
    """The line lists/anims.txt needs for a taunt that gets no clip from it."""
    known = played(item, sequences)
    if known is None:
        plays = "; ".join(item.problems) or f"its scene plays {', '.join(item.sequences) or 'nothing'}"
        return f"no clip in the table and list; {plays}, no sequence of the class"
    looped = "loop" if sequences[known.lower()]["loop"] else "once"
    return f"no clip in the table and list; line for lists/anims.txt: {cls}: {stem(known)} taunt {looped} {known}"


def make(args):
    taunts = load(os.path.join(args.live, "taunts.json"))["items"]
    folder = os.path.join(args.live, "anims")
    indexes = {cls: load(os.path.join(folder, f"{cls}.json")) for cls in CLASS_MODELS}
    table, entries = read_table(TABLE), read_clip_list(os.path.join(HERE, "lists", "anims.txt"))
    todo = missing_taunts(taunts, table, indexes)
    print(f"taunts without a clip before, each class counted: {len(todo)}")
    game = Vpk([os.path.join(args.game, "tf2_misc_dir.vpk")])
    root = os.path.join(args.out, "..", "taunt-clips-work")
    with open(os.path.join(args.game, "scripts", "items", "items_game.txt"), encoding="utf-8", errors="replace") as handle:
        schema = lower_keys(parse_vdf(handle.read(), escapes=False))["items_game"]
    image, names, passed = SceneImage(game.read(SCENES)), sound_names(game), {}
    for cls in CLASS_MODELS:
        rows = [(defindex, item) for owner, defindex, item in todo if owner == cls]
        if not rows:
            continue
        sequences = class_sequences(game, CLASS_MODELS[cls], root)
        for defindex, item in rows:
            what = f"{cls} {defindex} {item['name']}"
            entry = schema["items"].get(str(defindex))
            if entry is None:
                print(f"LEFT OUT {what}: not in items_game.txt")
                continue
            found = Item(resolve(entry, schema["prefabs"]), cls, image)
            wanted = table.get(defindex, [])
            if defindex in NOT_DRAWN:
                print(f"LEFT OUT {what}: {NOT_DRAWN[defindex]}; its scene plays {', '.join(found.sequences) or 'nothing'}")
                continue
            lines = by_scene(entries, wanted, found, sequences)
            clips = {clip["clip"]: clip for clip in expand(lines, cls, sequences)[0]}
            clip = next((clips[name] for name in wanted if name in clips), None)
            if clip is None:
                why = proposal(cls, found, sequences)
            else:
                why = why_not(found, clip["sequence"], game.index, sequences)
            if why is None:
                why = write(game, root, folder, cls, clip["clip"], lines)
            if why:
                maybe = ", ".join(candidates(found, wanted, sequences)) or "none"
                print(f"LEFT OUT {what}: {why} | sequences of the class that could be it: {maybe}")
                continue
            passed.setdefault(cls, []).append(clip["clip"])
            lacks = missing_sounds(found, names)
            print(
                f"OK {what}: {clip['clip']} plays {clip['sequence']} {clip['seconds']:.1f} s"
                f" | prop, not shown: {', '.join(found.props) or 'none'} | sound, not played: {', '.join(found.sounds) or 'none'}"
                + (f" | note, the game lacks its sound: {', '.join(lacks)}" if lacks else "")
                + (f" | note, the prop's scene: {'; '.join(found.notes)}" if found.notes else "")
                + (f" | {SCENE} in lists/anims.txt is {played(found, sequences)}" if lines != entries else "")
            )
    collect(args.out, folder, passed, indexes)
    after = missing_taunts(taunts, table, {cls: load(os.path.join(folder, f"{cls}.json")) for cls in CLASS_MODELS})
    print(f"made: {sum(map(len, passed.values()))}; taunts without a clip once published: {len(after)}")


def write(game, root, folder, cls, name, entries):
    """Makes one clip's own file; answers why it failed, or None. The index
    beside the live files is put back when the file is not good."""
    index = os.path.join(folder, f"{cls}.json")
    with open(index, "rb") as handle:
        before = handle.read()
    try:
        _added, left = add_to_class(game, root, folder, cls, [name], entries, own=True)
        if name in left:
            return left[name]
        moving = moving_channels(os.path.join(folder, cls, f"{name}.glb"))
        why = None if moving >= MOVING else f"only {moving} channels move"
    except Exception as error:  # noqa: BLE001 - one unreadable animation must not cost the others
        why = f"{type(error).__name__}: {error}"
    if why:
        with open(index, "wb") as handle:
            handle.write(before)
    return why


def collect(out, folder, passed, indexes):
    os.makedirs(os.path.join(out, "index"), exist_ok=True)
    sums = []
    for cls, names in passed.items():
        known = {clip["name"] for clip in indexes[cls]["clips"]}
        if known.intersection(names):
            raise SystemExit(f"{cls}: the site already has {known.intersection(names)}")
        os.makedirs(os.path.join(out, "clips", cls), exist_ok=True)
        for name in names:
            shutil.copy(os.path.join(folder, cls, f"{name}.glb"), os.path.join(out, "clips", cls))
        shutil.copy(os.path.join(folder, f"{cls}.json"), os.path.join(out, "index"))
        with open(os.path.join(folder, f"{cls}.json.live"), "rb") as handle:
            sums.append(f"{hashlib.sha256(handle.read()).hexdigest()}  {cls}.json\n")
    with open(os.path.join(out, "base.sha256"), "w", encoding="utf-8", newline="\n") as handle:
        handle.writelines(sums)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("command", choices=("archives", "make"))
    parser.add_argument("--game", required=True, help="the tf folder with tf2_misc_dir.vpk")
    parser.add_argument("--live", help="copies of the site's own files")
    parser.add_argument("--out")
    args = parser.parse_args(argv)
    if args.command == "archives":
        print(*(f"{number:03d}" for number in archives(Vpk([os.path.join(args.game, "tf2_misc_dir.vpk")]))))
        return 0
    if not args.live or not args.out:
        parser.error("make needs --live and --out")
    for cls in CLASS_MODELS:
        path = os.path.join(args.live, "anims", f"{cls}.json")
        shutil.copy(path, path + ".live")
    make(args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
