"""Adds clips to a class's finished clip file without Blender.

  python -I tools/tf-assets/add_clips.py --clips schadenfreude,commending_clap,bear_hug
      [--out E:\\party-tf\\assets] [--game <TF2 install>\\tf] [--loose <folder>] [--classes demoman,scout] [--own]

anims.py converts every clip of a class again; this one leaves the clips
that are there as they are, byte for byte, and puts the named ones of
lists/anims.txt after them in <out>/anims/<class>.glb and <class>.json. It
reads the motion with mdl_anim.py, turns it into the bones' own frame as
stances.py does, and writes one key a frame. A clip the file already has is
left alone, so running it again is safe. Clips that are laid over another
pose (gestures) still need anims.py.

--own writes each clip to a file of its own, <out>/anims/<class>/<clip>.glb
(about 150 KB), and marks it "own" in the index. The class's shared file is
only read, for its skeleton: a page that shows one of these taunts loads that
one and not the 4 MB of the shared file.

--loose names a folder of game files (models/..., as in the VPKs) used in
place of the install.
"""

import argparse
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mdl_anim  # noqa: E402
from clip_list import CLASS_MODELS, class_sequences, expand, read_clip_list  # noqa: E402
from stances import ROOT_TURN, quat_mul  # noqa: E402
from toolkit import DEFAULT_ASSETS, DEFAULT_GAME  # noqa: E402
from vpk import Vpk  # noqa: E402

GLB_MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942
FLOAT = 5126
SHORT = 5122
SHORT_MAX = 32767
# A bone that moves less than this over the clip is held with one key.
STILL = 1e-4


def read_glb(data):
    """(document, binary chunk) of a GLB."""
    magic, version, _length = struct.unpack_from("<3I", data, 0)
    if magic != GLB_MAGIC or version != 2:
        raise ValueError("not a GLB 2 file")
    size = struct.unpack_from("<I", data, 12)[0]
    document = json.loads(data[20 : 20 + size])
    at = 20 + size
    size = struct.unpack_from("<I", data, at)[0]
    return document, data[at + 8 : at + 8 + size]


def write_glb(document, binary):
    text = json.dumps(document, separators=(",", ":")).encode("utf-8")
    text += b" " * (-len(text) % 4)
    binary += b"\0" * (-len(binary) % 4)
    total = 12 + 8 + len(text) + 8 + len(binary)
    return b"".join(
        [
            struct.pack("<3I", GLB_MAGIC, 2, total),
            struct.pack("<2I", len(text), JSON_CHUNK),
            text,
            struct.pack("<2I", len(binary), BIN_CHUNK),
            binary,
        ]
    )


def bone_tracks(data, ani, anim):
    """{bone name: ([quat a frame], [position a frame])}, frames a second
    and the frame count of one animation."""
    index = mdl_anim.animation_index(data)[anim]
    fps, frames = mdl_anim.animation_length(data, index)
    model_bones = mdl_anim.bones(data)
    tracks = {bone.name: ([], []) for bone in model_bones}
    for frame in range(frames):
        pose = mdl_anim.local_pose(model_bones, mdl_anim.frame_pose(data, ani, index, frame))
        for bone, (quat, pos) in zip(model_bones, pose):
            if bone.parent < 0:
                quat = quat_mul(ROOT_TURN, quat)
                pos = (pos[1], pos[2], pos[0])
            quats, positions = tracks[bone.name]
            # q and -q turn alike; the nearer one keeps the player from
            # turning the long way round between two keys.
            if quats and sum(a * b for a, b in zip(quats[-1], quat)) < 0:
                quat = tuple(-value for value in quat)
            quats.append(tuple(quat))
            positions.append(tuple(pos))
    return tracks, fps, frames


def held(values):
    """The keys to write: all of them, or the first when nothing moves."""
    first = values[0]
    if all(abs(a - b) <= STILL for value in values for a, b in zip(value, first)):
        return values[:1]
    return values


class ClipWriter:
    """Puts animations at the end of a GLB's binary chunk."""

    def __init__(self, document, binary):
        self.document = document
        self.binary = bytearray(binary)
        self.nodes = {node["name"]: i for i, node in enumerate(document["nodes"]) if "name" in node}

    def has(self, name):
        return any(entry.get("name") == name for entry in self.document["animations"])

    def _accessor(self, raw, **fields):
        self.binary += b"\0" * (-len(self.binary) % 4)
        views = self.document["bufferViews"]
        views.append({"buffer": 0, "byteLength": len(raw), "byteOffset": len(self.binary)})
        self.binary += raw
        self.document["accessors"].append({"bufferView": len(views) - 1, **fields})
        return len(self.document["accessors"]) - 1

    def _times(self, count, fps):
        times = [frame / fps for frame in range(count)]
        raw = struct.pack(f"<{count}f", *times)
        stored = struct.unpack(f"<{count}f", raw)
        return self._accessor(raw, componentType=FLOAT, count=count, max=[stored[-1]], min=[0], type="SCALAR")

    def _turns(self, quats):
        flat = [round(max(-1.0, min(1.0, value)) * SHORT_MAX) for quat in quats for value in quat]
        raw = struct.pack(f"<{len(flat)}h", *flat)
        return self._accessor(raw, componentType=SHORT, count=len(quats), normalized=True, type="VEC4")

    def _places(self, positions):
        flat = [value for position in positions for value in position]
        raw = struct.pack(f"<{len(flat)}f", *flat)
        return self._accessor(raw, componentType=FLOAT, count=len(positions), type="VEC3")

    def add(self, name, tracks, fps, frames):
        every, still = self._times(frames, fps), self._times(1, fps)
        channels, samplers = [], []
        for bone, (quats, positions) in tracks.items():
            node = self.nodes.get(bone)
            if node is None:
                continue
            for path, values, write in (("rotation", quats, self._turns), ("translation", positions, self._places)):
                keys = held(values)
                samplers.append(
                    {"input": still if len(keys) == 1 < frames else every, "interpolation": "LINEAR", "output": write(keys)}
                )
                channels.append({"sampler": len(samplers) - 1, "target": {"node": node, "path": path}})
        if not channels:
            raise ValueError(f"{name}: no bone of the class skeleton")
        self.document["animations"].append({"channels": channels, "name": name, "samplers": samplers})

    def glb(self):
        self.binary += b"\0" * (-len(self.binary) % 4)
        self.document["buffers"][0]["byteLength"] = len(self.binary)
        return write_glb(self.document, bytes(self.binary))


def bare_skeleton(document):
    """The nodes and the scene of a clip file, with no clip in it."""
    kept = {key: document[key] for key in ("asset", "nodes", "scene", "scenes") if key in document}
    return {**kept, "accessors": [], "animations": [], "bufferViews": [], "buffers": [{"byteLength": 0}]}


def index_entry(clip):
    """The clip as anims.py lists it in <class>.json."""
    return {
        "category": clip["category"],
        "length": round(clip["seconds"], 3),
        "loop": clip["loop"],
        "name": clip["clip"],
        "title": clip["title"],
    }


def add_to_class(game, root, folder, cls, wanted, entries, own=False):
    """Adds the wanted clips the class has and its file lacks, each in a file
    of its own with `own`. Answers the names added and {name: why} for the
    rest."""
    clips, _missing = expand(entries, cls, class_sequences(game, CLASS_MODELS[cls], root))
    by_name = {clip["clip"]: clip for clip in clips}
    glb_path, index_path = (os.path.join(folder, f"{cls}{ext}") for ext in (".glb", ".json"))
    with open(glb_path, "rb") as handle:
        writer = ClipWriter(*read_glb(handle.read()))
    with open(index_path, encoding="utf-8") as handle:
        index = json.load(handle)
    added, left = [], {}
    for name in wanted:
        clip = by_name.get(name)
        if clip is None:
            left[name] = "not in this class"
        elif writer.has(name):
            left[name] = "already there"
        elif clip["base"]:
            left[name] = "laid over another pose; use anims.py"
        else:
            data = game.extract(clip["source"], root)
            ani = game.extract(clip["source"][: -len(".mdl")] + ".ani", root)
            tracks = bone_tracks(data, ani, clip["anim"])
            entry = index_entry(clip)
            if own:
                alone = ClipWriter(bare_skeleton(writer.document), b"")
                alone.add(name, *tracks)
                os.makedirs(os.path.join(folder, cls), exist_ok=True)
                with open(os.path.join(folder, cls, f"{name}.glb"), "wb") as handle:
                    handle.write(alone.glb())
                entry["own"] = True
            else:
                writer.add(name, *tracks)
            index["clips"] = [other for other in index["clips"] if other["name"] != name] + [entry]
            added.append(name)
    if added:
        if not own:
            with open(glb_path, "wb") as handle:
                handle.write(writer.glb())
        with open(index_path, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(index, handle, indent="\t")
    return added, left


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--clips", required=True, help="clip names of the list, by commas")
    parser.add_argument("--list", default=os.path.join(HERE, "lists", "anims.txt"))
    parser.add_argument("--game", default=DEFAULT_GAME)
    parser.add_argument("--loose", help="a folder of game files, in place of the install")
    parser.add_argument("--out", default=DEFAULT_ASSETS)
    parser.add_argument("--own", action="store_true", help="write each clip to a file of its own")
    parser.add_argument("--classes", default=",".join(CLASS_MODELS))
    args = parser.parse_args(argv)
    game = Vpk([] if args.loose else [os.path.join(args.game, "tf2_misc_dir.vpk")])
    root = args.loose or os.path.join(args.out, "..", "work", "tf")
    entries = read_clip_list(args.list)
    wanted = [name.strip() for name in args.clips.split(",") if name.strip()]
    for cls in [name.strip() for name in args.classes.split(",") if name.strip()]:
        added, left = add_to_class(game, root, os.path.join(args.out, "anims"), cls, wanted, entries, args.own)
        print(f"{cls}: added {', '.join(added) or 'nothing'}", *(f"({name}: {why})" for name, why in left.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
