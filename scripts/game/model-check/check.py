#!/usr/bin/env python3
"""The small files around model-check.exe (run.sh):

    check.py extra <folder with our files> <model without .mdl> <client.dll>
    check.py sheet <folder with .ppm pictures> <sheet.png>

`extra` puts the test's own files beside ours: a grey material for the bodies, a damaged copy of the model, and stand-ins
for the two stock textures our material names, which the free server does not have. It also looks up the material's proxies
in the client. `sheet` puts all pictures in one PNG.
"""

import re
import struct
import sys
import zlib
from pathlib import Path

GREY = '"VertexLitGeneric"\n{\n\t"$basetexture" "titan_check/grey"\n\t"$model" "1"\n}\n'


def vtf(colour):
    """An 8 by 8 texture of one colour, no smaller sizes (VTF 7.1, BGR888)."""
    head = struct.pack("<4sIIIHHIHH4x3f4xfIBIBBx", b"VTF\0", 7, 1, 64, 8, 8, 0x300, 1, 0, 1, 1, 1, 1, 3, 1, 0xFFFFFFFF, 0, 0)
    assert len(head) == 64, len(head)
    return head + bytes(colour) * 64


def extra(ours, model, client):
    ours, bad = Path(ours), 0
    texture = lambda name: ours / f"materials/{name}.vtf"
    for name, colour in (
        ("titan_check/grey", (118, 118, 118)),
        ("models/player/pyro/pyro_lightwarp", (150, 150, 150)),
        ("effects/tiledfire/firelayeredslowtiled512", (0, 60, 160)),
    ):
        texture(name).parent.mkdir(parents=True, exist_ok=True)
        texture(name).write_bytes(vtf(colour))
    (ours / "materials/titan_check/grey.vmt").write_text(GREY)

    # The same files under another name, with one changed byte: the vertex file no longer belongs to the model.
    for end in (".mdl", ".vvd", ".dx90.vtx"):
        data = bytearray((ours / (model + end)).read_bytes())
        if end == ".vvd":
            data[8] ^= 0xFF
        if end == ".mdl":
            data = data.replace(b"/fox_tail.mdl", b"/_damaged.mdl")  # what its messages call it
        (ours / (model + "_damaged" + end)).write_bytes(data)

    game = Path(client).read_bytes().lower()
    for vmt in sorted((ours / "materials").glob("**/*.vmt")):
        text = re.sub(r"//.*", "", vmt.read_text())
        for proxies in re.findall(r'"Proxies"\s*\{((?:[^{}]*\{[^{}]*\})*)', text, re.I):
            for name in re.findall(r'"(\w+)"\s*\{', proxies):
                known = b"\0" + name.lower().encode() + b"\0" in game
                bad += not known
                print("ok" if known else "BAD", f"the client {'has' if known else 'does not have'} the material proxy {name}")
    return bad


def sheet(folder, out):
    pictures = []
    for path in sorted(Path(folder).glob("*.ppm")):
        magic, size, _, pixels = path.read_bytes().split(b"\n", 3)
        assert magic == b"P6"
        wide, tall = map(int, size.split())
        pictures.append((wide, tall, pixels))
    if not pictures:
        print("no pictures")
        return 1
    wide, tall, columns = pictures[0][0], pictures[0][1], 6
    rows = -(-len(pictures) // columns)
    lines = bytearray()
    for row in range(rows):
        cells = pictures[row * columns : (row + 1) * columns]
        for y in range(tall):
            line = b"".join(p[2][y * wide * 3 : (y + 1) * wide * 3] for p in cells)
            lines += b"\0" + line.ljust(columns * wide * 3, b"\0")
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    head = struct.pack(">IIBBBBB", wide * columns, tall * rows, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(bytes(lines), 9)) + chunk(b"IEND", b"")
    Path(out).write_bytes(png)
    return 0


if __name__ == "__main__":
    sys.exit(1 if {"extra": extra, "sheet": sheet}[sys.argv[1]](*sys.argv[2:]) else 0)
