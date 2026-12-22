"""TF2's proto definitions (scripts/protodefs/proto_defs.vpd): the binary file
that holds, among other things, every war paint and weapon skin.

  defs = read_proto_defs(data)  # {9: [{1: [...], 5: [...]}, ...], ...}

The file is a row of blocks, one per kind of definition: the kind and how many
follow (two 32-bit numbers), then each definition as its size and a protobuf
message. A message is read into {field number: [values]}; a value is a whole
number, or bytes for text and for a message inside it (message() reads those).
The field numbers used are in skin_data.py.
"""

import struct

VARINT, FIXED64, BYTES, FIXED32 = 0, 1, 2, 5


def _varint(data, pos):
    value = shift = 0
    while True:
        if pos >= len(data) or shift > 63:
            raise ValueError("a number runs past the end of its message")
        byte = data[pos]
        pos += 1
        value |= (byte & 0x7F) << shift
        if byte < 0x80:
            return value, pos
        shift += 7


def message(data):
    """A protobuf message as {field number: [values, in file order]}."""
    fields, pos = {}, 0
    while pos < len(data):
        tag, pos = _varint(data, pos)
        number, wire = tag >> 3, tag & 7
        if wire == VARINT:
            value, pos = _varint(data, pos)
        else:
            if wire == BYTES:
                size, pos = _varint(data, pos)
            elif wire in (FIXED32, FIXED64):
                size = 4 if wire == FIXED32 else 8
            else:
                raise ValueError(f"wire type {wire} is not one protobuf uses")
            if pos + size > len(data):
                raise ValueError("a value runs past the end of its message")
            value, pos = data[pos : pos + size], pos + size
        fields.setdefault(number, []).append(value)
    return fields


def read_proto_defs(data):
    """Every definition by kind: {kind: [message, ...]}."""
    kinds, pos = {}, 0

    def number():
        nonlocal pos
        if pos + 4 > len(data):
            raise ValueError("the proto definitions end inside a block")
        pos += 4
        return struct.unpack_from("<I", data, pos - 4)[0]

    while pos < len(data):
        kind, count = number(), number()
        for _ in range(count):
            size = number()
            if pos + size > len(data):
                raise ValueError("a proto definition runs past the end of the file")
            kinds.setdefault(kind, []).append(message(data[pos : pos + size]))
            pos += size
    return kinds
