#!/usr/bin/env python3
"""The custom taunts' models (titantf/titan#1696, #1907): "models/titan/taunts/<taunt>_<class>_v<n>.mdl", a stock
class model that knows two sequences, both the dance.

A dancer's own model becomes this one (titan-cosmetics/custom_taunts_dance.sp), so it must hold the body. The first
Floss held only the movement, with the body worn on top: TF2 draws a worn model only when the one below it was drawn,
and one without a mesh never is, so the dancer was invisible (#1907).

The mesh files (.vvd, .dx90.vtx) are the stock ones; in the .mdl the stock animations are replaced by the dance's, bone
by bone by name, and it includes no other model. Bones the dance does not move stay as the class's skeleton has them.

Run by golden-models.py, which writes them with the statues and prints their lines for game/server/taunt-files.txt.
"""

import os
import struct

import taunt_dances

PARTS = ("mdl", "vvd", "dx90.vtx")
# Our file name -> the class, and the file with the movement below <own>. floss_scout_v2.mdl is the Floss of
# "MEDIC is DEAD" (gamebanana.com/mods/388986, CC BY 4.0), cut to a clean loop. v3 is a test file on the FastDL.
DANCES = {"floss_scout_v4": ("scout", "models/titan/taunts/floss_scout_v2.mdl")}
# "taunt-dances/<slug>.json" (taunt_dances.py) -> the classes that dance it: "<slug>_<class>_v1".
MOVES = {
    "moonwalk": ("scout", "spy"),
    "guitar": ("sniper", "demoman"),
    "drums": ("pyro",),
    "jacks": ("soldier", "medic"),
    "burpees": ("heavy",),
    "charleston": ("demoman", "engineer"),
    "bodyroll": ("spy",),
    "armpump": ("heavy",),
    "disco": ("pyro",),
    "twostep": ("engineer", "medic"),
    "dab": ("sniper", "pyro"),
    "ninjarun": ("scout",),
    "fistpump": ("soldier",),
}
# Classes whose stock file has another name.
STOCK = {"demoman": "demo"}
# "taunt_russian" is what the Kazotsky Kick's scene plays; the first sequence is the pose without one.
SEQUENCES = ("idle", "taunt_russian")
BONE, ANIM, SEQ = 216, 100, 212
ANIMPOS, ANIMROT, LOOPING = 0x04, 0x08, 0x01


def _u(b, at, fmt):
    return struct.unpack_from("<" + fmt, b, at)


def _name(b, at):
    return bytes(b[at : b.index(0, at)]).decode("latin-1")


def bones(b):
    """[(name, offset)] in the model's own order."""
    count, first = _u(b, 156, "2i")
    return [(_name(b, first + BONE * i + _u(b, first + BONE * i, "i")[0]), first + BONE * i) for i in range(count)]


def _value(b, at, frame):
    """One number of a run length coded track."""
    while b[at + 1] <= frame:
        frame -= b[at + 1]
        at += (b[at] + 1) * 2
    return _u(b, at + (min(frame, b[at] - 1) + 1) * 2, "h")[0]


def read_dance(b):
    """(fps, frames, box, {bone: (moves, turns)}): the change to the bone's rest place and angles, [x, y, z] a frame."""
    count, anim = _u(b, 180, "2i")
    if b[:4] != b"IDST" or count != 1 or _u(b, anim + 52, "i")[0] or _u(b, anim + 80, "i")[0]:
        raise SystemExit("the dance is not one plain animation")
    fps, _flags, frames = _u(b, anim + 8, "f2i")
    seq = _u(b, 192, "i")[0]
    names, tracks = bones(b), {}
    at = anim + _u(b, anim + 56, "i")[0]
    while b[at] != 255:
        bone, flags, following = _u(b, at, "BBh")
        if flags & ~(ANIMPOS | ANIMROT):
            raise SystemExit(f"{names[bone][0]}: a kind of track this does not know ({flags:#x})")
        part, read = at + 4, {}
        for flag, scale_at in ((ANIMROT, 84), (ANIMPOS, 72)):
            if flags & flag:
                scale, offs = _u(b, names[bone][1] + scale_at, "3f"), _u(b, part, "3h")
                read[flag] = [[_value(b, part + offs[c], f) * scale[c] if offs[c] else 0.0 for c in range(3)] for f in range(frames)]
                part += 6
        tracks[names[bone][0]] = (read.get(ANIMPOS), read.get(ANIMROT))
        if not following:
            break
        at += following
    return fps, frames, _u(b, seq + 36, "6f"), tracks


def _pack(values):
    out = bytearray()
    for i in range(0, len(values), 240):
        part = values[i : i + 240]
        out += struct.pack("<BBh", 1, len(part), part[0]) if len(set(part)) == 1 else struct.pack(f"<BB{len(part)}h", len(part), len(part), *part)
    return out


def _track(b, bone_at, scale_at, track, room):
    """Sets the bone's scale to fit the track; its three offsets (from their own start) and its data."""
    offs, data = [], bytearray()
    for c in range(3):
        most = max(abs(v[c]) for v in track)
        if most < 1e-6:
            offs.append(0)
            continue
        scale = most / 32000
        struct.pack_into("<f", b, bone_at + scale_at + 4 * c, scale)
        offs.append(room + len(data))
        data += _pack([round(v[c] / scale) for v in track])
    return offs, data


def dance_mdl(stock, header, dance):
    """The stock class .mdl with the dance as its only animation."""
    fps, frames, box, tracks = dance
    b = bytearray(stock)
    ident, version = _u(b, 0, "4si")
    if ident != b"IDST" or not 44 <= version <= 49 or _u(b, 76, "i")[0] != len(b) or _u(b, 232, "i")[0] < 1:
        raise SystemExit(f"{header}: not a studio model with a body")
    if len(header) > 63:
        raise SystemExit(f"{header}: the name is too long")
    b[12:76] = header.encode().ljust(64, b"\0")
    names = bones(b)
    found = [(i, at, tracks[name]) for i, (name, at) in enumerate(names) if name in tracks and any(tracks[name])]
    if len(found) < 15:
        raise SystemExit(f"{header}: only {len(found)} bones of the dance are in the class")

    def align(n):
        b.extend(bytes(-len(b) % n))

    align(16)
    anim = len(b)
    b.extend(bytes(ANIM))
    align(4)
    keys = len(b)
    for n, (bone, bone_at, (moves, turns)) in enumerate(found):
        record = bytearray(4)
        kinds = [k for k in ((ANIMROT, 84, turns), (ANIMPOS, 72, moves)) if k[2]]
        body, data = bytearray(), bytearray()
        for k, (flag, scale_at, track) in enumerate(kinds):
            record[1] |= flag
            offs, more = _track(b, bone_at, scale_at, track, 6 * (len(kinds) - k) + len(data))
            body += struct.pack("<3h", *offs)
            data += more
        record += body + data
        record[0] = bone
        if len(record) > 32767:
            raise SystemExit(f"{header}: too many frames in one piece")
        struct.pack_into("<h", record, 2, 0 if n == len(found) - 1 else len(record))
        b += record
    b += struct.pack("<BBh", 255, 0, 0)
    align(4)
    # The bones' second copy (studiohdr2) has the stock scales: without it the game reads the bones above.
    if second := _u(b, 400, "i")[0]:
        struct.pack_into("<i", b, second + 16, 0)

    seqs = len(b)
    b.extend(bytes(SEQ * len(SEQUENCES)))
    weights = len(b)
    b += struct.pack(f"<{len(names)}f", *[1.0] * len(names))
    blend = len(b)
    b.extend(bytes(4))  # the one animation, number 0; also the empty activity name
    for i, label in enumerate(SEQUENCES):
        at, text = seqs + SEQ * i, len(b)
        b += label.encode() + b"\0"
        struct.pack_into("<5i", b, at, -at, text - at, blend - at, LOOPING, -1)
        struct.pack_into("<i6f", b, at + 32, 1, *box)
        struct.pack_into("<i", b, at + 60, blend - at)
        struct.pack_into("<4i", b, at + 68, 1, 1, -1, -1)
        struct.pack_into("<2f", b, at + 104, 0.2, 0.2)
        struct.pack_into("<i", b, at + 156, weights - at)
    text = len(b)
    b += b"dance\0"
    struct.pack_into("<2if2i", b, anim, -anim, text - anim, fps, LOOPING, frames)
    struct.pack_into("<i", b, anim + 56, keys - anim)
    align(4)
    struct.pack_into("<4i", b, 180, 1, anim, len(SEQUENCES), seqs)
    struct.pack_into("<i", b, 336, 0)  # no included models
    struct.pack_into("<i", b, 352, 0)  # no animation blocks
    struct.pack_into("<i", b, 76, len(b))
    return bytes(b)


def build(stock, own, write):
    def one(name, cls, dance):
        for part in PARTS:
            data = stock(f"models/player/{STOCK.get(cls, cls)}.{part}")
            write(f"models/titan/taunts/{name}.{part}", dance_mdl(data, f"titan/taunts/{name}.mdl", dance) if part == "mdl" else data)
        print(f"{name}: {dance[1]} frames at {dance[0]:g} a second, {len(dance[3])} bones")

    for name, (cls, source) in DANCES.items():
        one(name, cls, read_dance(own(source)))
    for slug, classes in MOVES.items():
        moves = taunt_dances.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "taunt-dances", f"{slug}.json"))
        for cls in classes:
            model = stock(f"models/player/{STOCK.get(cls, cls)}.mdl")
            one(f"{slug}_{cls}_v1", cls, taunt_dances.tracks(moves, bones(model), model))
