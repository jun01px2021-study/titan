"""Clips put after the ones a class's file has (add_clips.py)."""

import json
import struct
import unittest

import add_clips
from tests.test_stances import REST, model, tracks

DOCUMENT = {
    "accessors": [],
    "animations": [{"channels": [], "name": "stand_primary", "samplers": []}],
    "buffers": [{"byteLength": 4}],
    "bufferViews": [],
    "nodes": [{"name": "bip_spine_0"}, {"children": [0], "name": "bip_pelvis"}],
}
OLD = b"old!"


def writer():
    return add_clips.ClipWriter(json.loads(json.dumps(DOCUMENT)), OLD)


class AddClipsTest(unittest.TestCase):
    def test_a_clip_goes_after_what_the_file_has(self):
        data, ani = model(REST, tracks(), [("stand", "ACT_STAND", 1)])
        made = writer()
        made.add("laugh", *add_clips.bone_tracks(data, ani, "@stand"))
        document, binary = add_clips.read_glb(made.glb())
        self.assertEqual([entry["name"] for entry in document["animations"]], ["stand_primary", "laugh"])
        self.assertTrue(binary.startswith(OLD))
        self.assertEqual(document["buffers"][0]["byteLength"], len(binary))
        clip = document["animations"][1]
        self.assertEqual({channel["target"]["node"] for channel in clip["channels"]}, {0, 1})
        [place] = [c for c in clip["channels"] if c["target"] == {"node": 1, "path": "translation"}]
        accessor = document["accessors"][clip["samplers"][place["sampler"]]["output"]]
        view = document["bufferViews"][accessor["bufferView"]]
        self.assertEqual(struct.unpack_from("<3f", binary, view["byteOffset"]), (5.0, 6.0, 4.0))

    def test_a_file_of_its_own_has_the_skeleton_and_no_other_clip(self):
        bare = add_clips.bare_skeleton({**DOCUMENT, "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [1]}]})
        self.assertEqual(bare["nodes"], DOCUMENT["nodes"])
        self.assertEqual(bare["scenes"], [{"nodes": [1]}])
        self.assertEqual((bare["animations"], bare["accessors"], bare["bufferViews"]), ([], [], []))

    def test_a_bone_that_never_moves_has_one_key(self):
        still, moving = [(0.0, 0.0, 0.0)] * 3, [(0.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 0.0)]
        self.assertEqual(len(add_clips.held(still)), 1)
        self.assertEqual(len(add_clips.held(moving)), 3)

    def test_knows_the_clips_it_has_and_refuses_a_strange_skeleton(self):
        made = writer()
        self.assertTrue(made.has("stand_primary"))
        self.assertFalse(made.has("laugh"))
        with self.assertRaises(ValueError):
            made.add("laugh", {"tail": ([(0, 0, 0, 1)], [(0, 0, 0)])}, 30.0, 1)

    def test_a_file_that_is_no_glb_is_an_error(self):
        with self.assertRaises(ValueError):
            add_clips.read_glb(bytes(20))


if __name__ == "__main__":
    unittest.main()
