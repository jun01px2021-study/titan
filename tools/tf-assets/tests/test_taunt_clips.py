"""The missing class taunts and their check (taunt_clips.py, scene_image.py)."""

import lzma
import struct
import unittest
import zlib

import taunt_clips
from scene_image import SceneImage

SEQUENCE, SPEAK, LOOP = 7, 5, 12
TEXTS = ["", "taunt_coffee_intro", "Taunt.Coffee", "Soldier"]
PATH = "scenes/player/soldier/low/taunt_coffee.vcd"


def event(kind, first):
    out = struct.pack("<BhffhhhB", kind, 0, 0.0, 4.0, first, 0, 0, 1) + struct.pack("<fB", 0.5, 255)
    out += struct.pack("<Bf", 0, 0.0) + struct.pack("<BhB", 1, 0, 9) + b"\0" + struct.pack("<BhH", 1, 0, 9) + b"\0"
    out += b"\0" + struct.pack("<BhBff", 1, 0, 2, 0.0, 1.0)
    sample = struct.pack("<fBH", 0.0, 1, 2)
    out += struct.pack("<H", 2) + sample * 2 + struct.pack("<H", 1) + sample
    return out + {LOOP: b"\1", SPEAK: struct.pack("<BhB", 0, 0, 0)}.get(kind, b"")


def scene():
    events = event(LOOP, 0) + event(SEQUENCE, 1) + event(SPEAK, 2)
    return b"bvcd" + struct.pack("<BI", 4, 1) + b"\0" + struct.pack("<BhBhB", 1, 3, 1, 0, 3) + events + b"\1\1" + b"\0\0"


def packed(data):
    alone = lzma.compress(data, format=lzma.FORMAT_ALONE)
    return b"LZMA" + struct.pack("<2I", len(data), len(alone) - 13) + alone[:5] + alone[13:]


def image(data, path=PATH):
    at, table, texts = 20 + 4 * len(TEXTS), [], b""
    for text in TEXTS:
        table.append(at + len(texts))
        texts += text.encode() + b"\0"
    entries = at + len(texts)
    crc = zlib.crc32(path.replace("/", "\\").encode())
    return SceneImage(
        b"VSIF"
        + struct.pack("<4i", 2, 1, len(TEXTS), entries)
        + struct.pack(f"<{len(table)}I", *table)
        + texts
        + struct.pack("<4I", crc, entries + 16, len(data), 0)
        + data
    )


def item(scenes, prop="models\\player\\items\\Cup.mdl"):
    entry = {
        "attributes": {"taunt success sound loop": {"value": "Taunt.Pour"}},
        "taunt": {
            "custom_taunt_prop_per_class": {"soldier": prop},
            "custom_taunt_scene_per_class": {"soldier": PATH},
        },
    }
    return taunt_clips.Item(entry, "soldier", scenes)


class TauntClipsTest(unittest.TestCase):
    def test_reads_what_a_scene_plays_packed_or_not(self):
        for data in (scene(), packed(scene())):
            found = image(data).scene(PATH.upper())
            self.assertEqual(found, {"sequences": ["taunt_coffee_intro"], "sounds": ["Taunt.Coffee"]})
        self.assertIsNone(image(scene()).scene("scenes/other.vcd"))

    def test_a_clip_passes_only_with_its_own_move_prop_and_sounds(self):
        paths, sounds = {"models/player/items/cup.mdl"}, {"taunt.coffee", "taunt.pour"}
        found = item(image(scene()))
        self.assertIsNone(taunt_clips.why_not(found, "taunt_coffee_intro", paths, sounds))
        self.assertIsNone(taunt_clips.why_not(found, "layer_taunt_coffee", paths, sounds))
        self.assertIn("the item plays", taunt_clips.why_not(found, "taunt_nuke", paths, sounds))
        self.assertIn("its prop", taunt_clips.why_not(found, "taunt_coffee", set(), sounds))
        self.assertIn("Taunt.Pour", taunt_clips.why_not(found, "taunt_coffee", paths, {"taunt.coffee"}))

    def test_the_parts_and_layers_of_one_move_count_as_that_move(self):
        for name in ("taunt_x_intro", "layer_taunt_x", "layer_x", "taunt_x_intro_loop", "Taunt_X_start_layer"):
            self.assertEqual(taunt_clips.stem(name), "x")
        self.assertNotEqual(taunt_clips.stem("taunt_x_two"), "x")

    def test_a_taunt_without_a_clip_gets_the_line_its_scene_asks_for(self):
        found = item(image(scene()))
        line = taunt_clips.proposal("soldier", found, {"taunt_coffee_intro": {"loop": False}})
        self.assertTrue(line.endswith("soldier: coffee taunt once taunt_coffee_intro"))
        self.assertIn("plays taunt_coffee_intro", taunt_clips.proposal("soldier", found, {}))

    def test_a_scene_that_is_missing_or_cut_short_fails_the_clip(self):
        for scenes in (image(scene(), "scenes/other.vcd"), image(scene()[:60]), image(packed(scene())[:60])):
            self.assertIn(PATH, taunt_clips.why_not(item(scenes), "taunt_coffee", set(), set()))

    def test_lists_only_the_one_class_taunts_without_a_clip(self):
        taunts = {
            "1": {"classes": ["scout"], "name": "Has one"},
            "2": {"classes": ["spy"], "name": "No file"},
            "3": {"classes": ["scout"], "name": "Not in the table"},
            "4": {"classes": ["scout", "spy"], "name": "Two classes"},
        }
        indexes = {"scout": {"clips": [{"name": "a"}]}, "spy": {"clips": [{"name": "a"}]}}
        found = taunt_clips.missing_taunts(taunts, {1: ["a"], 2: ["b"]}, indexes)
        self.assertEqual([(cls, defindex) for cls, defindex, _item in found], [("scout", 3), ("spy", 2)])

    def test_reads_the_table_the_site_uses(self):
        table = taunt_clips.read_table(taunt_clips.TABLE)
        self.assertGreater(len(table), 100)
        self.assertEqual(table[1113], ["coffee"])


if __name__ == "__main__":
    unittest.main()
