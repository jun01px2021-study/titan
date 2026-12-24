"""The missing taunts and their check (taunt_clips.py, scene_image.py)."""

import lzma
import struct
import unittest
import zlib

import taunt_clips
from scene_image import SceneImage

SEQUENCE, SPEAK, LOOP = 7, 5, 12
TEXTS = ["", "taunt_coffee_intro", "Taunt.Coffee", "Soldier"]
PATH = "scenes/player/soldier/low/taunt_coffee.vcd"


def ramp(points):
    """A curve as TF2 writes it: only the low byte of its count, then every point."""
    return bytes([points % 256]) + b"".join(struct.pack("<fB", i / 24, 9) for i in range(points))


def event(kind, first, points=1):
    out = struct.pack("<Bhffhhh", kind, 0, 0.0, 4.0, first, 0, 0) + ramp(points)
    out += struct.pack("<Bf", 0, 0.0) + struct.pack("<BhB", 1, 0, 9) + b"\0" + struct.pack("<BhH", 1, 0, 9) + b"\0"
    out += b"\0" + struct.pack("<BhBff", 1, 0, 2, 0.0, 1.0)
    sample = struct.pack("<fBH", 0.0, 1, 2)
    out += struct.pack("<H", 2) + sample * 2 + struct.pack("<H", 1) + sample
    return out + {LOOP: b"\1", SPEAK: struct.pack("<BhB", 0, 0, 0)}.get(kind, b"")


def scene(points=1):
    events = event(LOOP, 0) + event(SEQUENCE, 1, points) + event(SPEAK, 2)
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


def item(scenes, prop="models\\player\\items\\Cup.mdl", **taunt):
    entry = {
        "attributes": {"taunt success sound loop": {"value": "Taunt.Pour"}},
        "taunt": {
            "custom_taunt_prop_per_class": {"soldier": prop},
            "custom_taunt_scene_per_class": {"soldier": PATH},
            **taunt,
        },
    }
    return taunt_clips.Item(entry, "soldier", scenes)


class TauntClipsTest(unittest.TestCase):
    def test_reads_what_a_scene_plays_packed_or_not(self):
        for data in (scene(), packed(scene())):
            found = image(data).scene(PATH.upper())
            self.assertEqual(found, {"sequences": ["taunt_coffee_intro"], "sounds": ["Taunt.Coffee"]})
        self.assertIsNone(image(scene()).scene("scenes/other.vcd"))

    def test_reads_a_curve_whose_count_does_not_fit_its_byte(self):
        for points in (0, 3, 255, 256, 259, 600):
            with self.subTest(points=points):
                found = image(scene(points)).scene(PATH)
                self.assertEqual(found, {"sequences": ["taunt_coffee_intro"], "sounds": ["Taunt.Coffee"]})

    def test_a_scene_with_bytes_left_over_is_an_error(self):
        with self.assertRaisesRegex(ValueError, "2 bytes left"):
            image(scene() + b"\0\0").scene(PATH)

    def test_a_clip_passes_only_with_its_own_move_and_prop(self):
        paths = {"models/player/items/cup.mdl"}
        found = item(image(scene()))
        self.assertIsNone(taunt_clips.why_not(found, "taunt_coffee_intro", paths, {}))
        self.assertIsNone(taunt_clips.why_not(found, "layer_taunt_coffee", paths, {}))
        self.assertIn("the item plays", taunt_clips.why_not(found, "taunt_nuke", paths, {}))
        self.assertIn("its prop", taunt_clips.why_not(found, "taunt_coffee", set(), {}))

    def test_a_layer_of_the_scenes_own_sequence_passes_by_any_name(self):
        paths = {"models/player/items/cup.mdl"}
        sequences = {"taunt_coffee_intro": {"layers": ["Cup_Motion"]}, "taunt_nuke": {"layers": ["Nuke_Motion"]}}
        found = item(image(scene()))
        self.assertIsNone(taunt_clips.why_not(found, "cup_motion", paths, sequences))
        self.assertIn("the item plays", taunt_clips.why_not(found, "nuke_motion", paths, sequences))

    def test_a_prop_scene_that_cannot_be_read_is_a_note(self):
        found = item(image(scene()), custom_taunt_prop_scene_per_class={"soldier": "scenes/cup.vcd"})
        self.assertEqual(found.notes, ["scenes/cup.vcd: not in the game files"])
        self.assertIsNone(taunt_clips.why_not(found, "taunt_coffee", {"models/player/items/cup.mdl"}, {}))

    def test_a_sound_the_game_lacks_is_a_note_and_not_a_reason(self):
        found = item(image(scene()))
        self.assertEqual(taunt_clips.missing_sounds(found, {"taunt.coffee", "taunt.pour"}), [])
        self.assertEqual(taunt_clips.missing_sounds(found, {"taunt.coffee"}), ["Taunt.Pour"])
        found.sounds = ["Taunt.Gone", "Taunt.Gone", "a/file.WAV"]
        self.assertEqual(taunt_clips.missing_sounds(found, set()), ["Taunt.Gone"])
        self.assertIsNone(taunt_clips.why_not(found, "taunt_coffee", {"models/player/items/cup.mdl"}, {}))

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
            self.assertIn(PATH, taunt_clips.why_not(item(scenes), "taunt_coffee", set(), {}))

    def test_a_line_with_scene_takes_the_sequence_the_scene_plays(self):
        found = item(image(scene()))
        lines = [{"clip": "coffee", "sequences": ["@scene"]}, {"clip": "nuke", "sequences": ["@scene"]}]
        filled = taunt_clips.by_scene(lines, ["coffee"], found, {"taunt_coffee_intro": {}})
        self.assertEqual([line["sequences"] for line in filled], [["taunt_coffee_intro"], ["@scene"]])
        self.assertEqual(taunt_clips.by_scene(lines, ["coffee"], found, {}), lines)

    def test_names_the_sequences_that_could_be_a_taunt_left_out(self):
        sequences = {
            "a_coffee_break": {},
            "layer_fresh_coffee": {},
            "taunt_soldier_intro": {},
            "taunt_fresh_coffee": {"empty": True, "layers": ["layer_fresh_coffee"]},
        }
        found = taunt_clips.candidates(item(image(scene())), ["fresh_brew"], sequences)
        best = ["layer_fresh_coffee", "taunt_fresh_coffee (empty) (layers: layer_fresh_coffee)"]
        self.assertEqual(found, [*best, "a_coffee_break"])

    def test_lists_a_taunt_for_each_class_without_its_clip(self):
        taunts = {
            "1": {"classes": ["scout"], "name": "Has one"},
            "2": {"classes": ["spy"], "name": "No file"},
            "3": {"classes": ["scout"], "name": "Not in the table"},
            "4": {"classes": ["spy", "scout"], "name": "Two classes, neither has it"},
            "5": {"classes": ["scout", "spy"], "name": "Two classes, one has it"},
        }
        indexes = {"scout": {"clips": [{"name": "a"}, {"name": "d"}]}, "spy": {"clips": [{"name": "a"}]}}
        found = taunt_clips.missing_taunts(taunts, {1: ["a"], 2: ["b"], 4: ["c"], 5: ["d"]}, indexes)
        found = [(cls, defindex) for cls, defindex, _item in found]
        self.assertEqual(found, [("scout", 3), ("scout", 4), ("spy", 2), ("spy", 4), ("spy", 5)])

    def test_reads_the_table_the_site_uses(self):
        table = taunt_clips.read_table(taunt_clips.TABLE)
        self.assertGreater(len(table), 100)
        self.assertEqual(table[1113], ["coffee"])
        self.assertTrue(set(taunt_clips.NOT_DRAWN) < set(table))


if __name__ == "__main__":
    unittest.main()
