"""Worn cosmetics and held weapons in the Golden and Ice skins' own material (titantf/titan#1487, #1549).

For every stock model listed in titan-cosmetics/skin_cast_data.sp: the stock .vvd and .dx90.vtx, and
an .mdl whose materials are the class models' gold and ice (golden-models.py). A cosmetic gets two
skins, 0 gold and 1 ice, so one set of files does for both statue skins. A weapon gets gold alone:
its copy takes the number of the weapon's own skin, which would show ice on the blue team.

A gold weapon is drawn over the real one (skin_weapons.sp), so its surface is moved out by a hair:
with both at the same place the real one shows through in patches.

golden-models.py calls build(). Made from Valve's files, so only the hashes go into git
(golden-files-cast.txt). Needs numpy.
"""

import os
import re
import struct
import sys

import numpy as np

PARTS = (".mdl", ".vvd", ".dx90.vtx")
DATA = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "../../game/tf/addons/sourcemod/scripting/titan-cosmetics/skin_cast_data.sp",
)
OUT = "models/titan/cast/"
SKINS = ("gold\\gold", "ice2\\ice2")
WEAPON_GROWTH = 0.05  # units (inches)
VERTEX = np.dtype([("bones", "V16"), ("pos", "<f4", 3), ("normal", "<f4", 3), ("uv", "<f4", 2)])


def names():
    """The stock models, below models/ and without the extension."""
    with open(DATA, encoding="utf-8") as f:
        rows = re.findall(r'^\t"([^"]+)",?$', f.read(), re.M)
    if not rows or len(set(rows)) != len(rows) or any(not re.fullmatch(r"[a-z0-9_/]+", r) for r in rows):
        sys.exit("skin_cast_data.sp: no rows, a double one or a bad name")
    return rows


def stock_paths():
    return [f"models/{n}{p}" for n in names() for p in PARTS]


def is_weapon(name):
    return "/c_models/" in name


def cast_mdl(mdl, name, skins):
    """The stock .mdl with `skins` (paths below materials/models/titan) as its skins, each on every mesh."""
    b = bytearray(mdl)
    if b[:4] != b"IDST" or not 44 <= struct.unpack_from("<i", b, 4)[0] <= 49:
        sys.exit(f"{name}.mdl: not a studio model")
    if struct.unpack_from("<i", b, 76)[0] != len(b):
        sys.exit(f"{name}.mdl: header length does not match the file")
    refs = struct.unpack_from("<i", b, 220)[0]
    b[12:76] = f"titan/cast/{name.rsplit('/', 1)[1]}.mdl".encode()[:63].ljust(64, b"\0")

    def add(data):
        while len(b) % 4:
            b.append(0)
        at = len(b)
        b.extend(data)
        return at

    folder = add(b"models\\titan\\\0")
    folders = add(struct.pack("<i", folder))
    texts = [add(s.encode() + b"\0") for s in skins]
    textures = add(bytes(64 * len(skins)))
    for i, at in enumerate(texts):
        struct.pack_into("<i", b, textures + 64 * i, at - (textures + 64 * i))
    table = add(b"".join(struct.pack("<h", i) * refs for i in range(len(skins))))
    add(b"")
    struct.pack_into("<7i", b, 204, len(skins), textures, 1, folders, refs, len(skins), table)
    struct.pack_into("<i", b, 76, len(b))
    return bytes(b)


def grown_vvd(vvd, name, by):
    """The .vvd with every vertex moved out by `by`; vertices at one place move as one, so no seam opens."""
    b = bytearray(vvd)
    if b[:4] != b"IDSV":
        sys.exit(f"{name}.vvd: not a vertex file")
    at, end = struct.unpack_from("<2i", b, 56)
    v = np.frombuffer(b, VERTEX, (end - at) // 48, at).copy()
    _, place = np.unique(np.round(v["pos"], 3), axis=0, return_inverse=True)
    place = place.reshape(-1)
    total = np.zeros((place.max() + 1, 3))
    np.add.at(total, place, v["normal"].astype(float))
    out = total[place]
    length = np.linalg.norm(out, axis=1, keepdims=True)
    # Two sides of a thin sheet at one place cancel out: each goes its own way.
    out = np.where(length > 0.3, out / np.maximum(length, 1e-6), v["normal"])
    v["pos"] += (out * by).astype("<f4")
    b[at : at + v.nbytes] = v.tobytes()
    return bytes(b)


def plain_vtx(vtx, name):
    """The .vtx as it is; none of ours may name a stock material for its far versions."""
    lods, at = struct.unpack_from("<2i", vtx, 20)
    if any(struct.unpack_from("<i", vtx, at + 8 * i)[0] for i in range(lods)):
        sys.exit(f"{name}.dx90.vtx: swaps materials in the distance, take it off the list")
    return vtx


def build(read, write):
    """`read(path)` gives a stock file, `write(path, data)` takes ours."""
    count = {True: 0, False: 0}
    for name in names():
        mdl, vvd, vtx = (read(f"models/{name}{p}") for p in PARTS)
        weapon = is_weapon(name)
        count[weapon] += 1
        write(f"{OUT}{name}.mdl", cast_mdl(mdl, name, SKINS[:1] if weapon else SKINS))
        write(f"{OUT}{name}.vvd", grown_vvd(vvd, name, WEAPON_GROWTH) if weapon else vvd)
        write(f"{OUT}{name}.dx90.vtx", plain_vtx(vtx, name))
    print(f"cast: {count[False]} cosmetics in gold and ice, {count[True]} weapons in gold")
