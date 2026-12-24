"""Reading TF2's compiled choreography scenes (scenes/scenes.image): what a
taunt plays. A taunt item names a scene (.vcd) in items_game.txt, and only the
scene says which sequence the class model plays and which sounds go with it.

  image = SceneImage(data)
  image.scene("scenes/player/heavy/low/taunt_table_flip_intro.vcd")
      -> {"sequences": [...], "sounds": [...]}, or None if there is no such scene

The layouts are the engine's (scenefilecache: SceneImageHeader_t and
SceneImageEntry_t; choreoevent: CChoreoEvent::RestoreFromBuffer).
"""

import lzma
import struct
import zlib

_IMAGE = b"VSIF"
_SCENE = b"bvcd"
_LZMA = b"LZMA"
_HEADER = 20
# CChoreoEvent types
_SPEAK, _GESTURE, _SEQUENCE, _LOOP = 5, 6, 7, 12
_TYPES = 17
# flexanimation track flag: it has a second list of samples
_COMBO = 0x02


def unpack_lzma(data):
    """Valve's LZMA block: "LZMA", both sizes, the 5 property bytes."""
    if data[:4] != _LZMA:
        return data
    size, packed = struct.unpack_from("<2I", data, 4)
    alone = data[12:17] + struct.pack("<Q", size) + data[17 : 17 + packed]
    return lzma.LZMADecompressor(format=lzma.FORMAT_ALONE).decompress(alone, size)


class _Reader:
    def __init__(self, data, strings):
        self.data, self.at, self.strings = data, 0, strings

    def take(self, code):
        value = struct.unpack_from("<" + code, self.data, self.at)[0]
        self.at += struct.calcsize("<" + code)
        return value

    def text(self):
        return self.strings(self.take("h"))

    def skip(self, size):
        self.at += size
        if self.at > len(self.data):
            raise ValueError("the scene ends early")

    def many(self, size, code="B"):
        """A list of entries of a fixed size, not needed here."""
        self.skip(self.take(code) * size)

    def ramp(self):
        """A curve: a one-byte count, then a time and a value per point. TF2
        writes every point of a curve with more than 255 of them, but only the
        low byte of their count (The Jumping Jack's faces: 259 points, count 3).
        Times never go back, so 256 more points that go on in time are part of
        the curve."""
        count = self.take("B")
        self.skip(count * 5)
        last = self._time(self.at - 5) if count else float("-inf")
        while self.at + 256 * 5 <= len(self.data):
            times = [last, *(self._time(self.at + i * 5) for i in range(256))]
            if not all(a <= b for a, b in zip(times, times[1:])):
                break
            self.skip(256 * 5)
            last = times[-1]

    def _time(self, at):
        return struct.unpack_from("<f", self.data, at)[0]


def _event(reader):
    """(type, first parameter) of one event."""
    kind = reader.take("B")
    if kind >= _TYPES:
        raise ValueError(f"event type {kind}")
    reader.skip(2 + 4 + 4)  # name, start, end
    first = reader.text()
    reader.skip(2 + 2)  # the other parameters
    reader.ramp()
    reader.skip(1 + 4)  # flags, distance to the target
    reader.many(3)  # relative tags
    reader.many(3)  # timing tags
    reader.many(4)  # absolute tags, played
    reader.many(4)  # absolute tags, original
    if kind == _GESTURE:
        reader.skip(4)
    if reader.take("B") == 1:
        reader.skip(2 + 2)
    for _track in range(reader.take("B")):
        reader.skip(2)
        flags = reader.take("B")
        reader.skip(4 + 4)
        reader.many(7, "H")
        if flags & _COMBO:
            reader.many(7, "H")
    if kind == _LOOP:
        reader.skip(1)
    if kind == _SPEAK:
        reader.skip(1 + 2 + 1)
    return kind, first


def _events(reader):
    return [_event(reader) for _ in range(reader.take("B"))]


def read_scene(data, strings):
    """The sequences and sounds of one compiled scene, in its own order."""
    data = unpack_lzma(data)
    if data[:4] != _SCENE:
        raise ValueError("not a compiled scene")
    reader = _Reader(data, strings)
    reader.skip(4 + 1 + 4)  # tag, version, source checksum
    events = _events(reader)
    for _actor in range(reader.take("B")):
        reader.skip(2)
        for _channel in range(reader.take("B")):
            reader.skip(2)
            events += _events(reader)
            reader.skip(1)
        reader.skip(1)
    reader.ramp()
    reader.skip(1)  # ignore phonemes
    if reader.at != len(data):
        raise ValueError(f"{len(data) - reader.at} bytes left after the scene")
    return {
        "sequences": [first for kind, first in events if kind in (_SEQUENCE, _GESTURE) and first],
        "sounds": [first for kind, first in events if kind == _SPEAK and first],
    }


class SceneImage:
    def __init__(self, data):
        if data[:4] != _IMAGE:
            raise ValueError("not a scene image")
        _version, scenes, self._texts, entries = struct.unpack_from("<4i", data, 4)
        self._data = data
        self._scenes = {}
        for i in range(scenes):
            crc, offset, length, _summary = struct.unpack_from("<4I", data, entries + i * 16)
            self._scenes[crc] = (offset, length)

    def _text(self, index):
        if not 0 <= index < self._texts:
            raise ValueError(f"string {index} of {self._texts}")
        start = struct.unpack_from("<I", self._data, _HEADER + index * 4)[0]
        return self._data[start : self._data.index(b"\0", start)].decode("utf-8", "replace")

    def scene(self, path):
        """The image finds a scene by the CRC of its path in lower case with backslashes."""
        key = zlib.crc32(path.lower().replace("/", "\\").encode("utf-8"))
        if key not in self._scenes:
            return None
        offset, length = self._scenes[key]
        return read_scene(self._data[offset : offset + length], self._text)
