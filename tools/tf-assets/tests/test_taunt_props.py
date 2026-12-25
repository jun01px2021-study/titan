"""taunt_props.py on small made-up items and models, without the game's files."""

import unittest

import taunt_props
from add_clips import read_glb, write_glb

TURN = (0.0, 0.0, 0.0, 1.0)


class Scenes:
    """The scenes of the game: here only the car's."""

    def scene(self, path):
        return {"sequences": ["car_drive"], "sounds": []} if path == "scenes/car.vcd" else None


def glb():
    document = {
        "accessors": [],
        "asset": {"version": "2.0"},
        "bufferViews": [],
        "buffers": [{"byteLength": 4}],
        "nodes": [{"name": "car", "children": [1]}, {"name": "wheel"}, {"mesh": 0, "name": "wheel_mesh"}],
    }
    return write_glb(document, b"\0" * 4)


class TauntPropsTest(unittest.TestCase):
    def test_a_class_has_the_model_and_scene_its_item_names(self):
        taunt = {
            "custom_taunt_prop_per_class": {"scout": "models\\Props\\Car.mdl", "soldier": "models/props/cup.mdl"},
            "custom_taunt_prop_scene_per_class": {"scout": "scenes/car.vcd", "soldier": "scenes/lost.vcd"},
        }
        self.assertEqual(
            taunt_props.props_of({"taunt": taunt}, Scenes()),
            {"scout": ("models/props/car.mdl", ("car_drive",)), "soldier": ("models/props/cup.mdl", ())},
        )
        self.assertEqual(taunt_props.props_of({}, Scenes()), {})

    def test_its_own_scene_moves_bones_no_class_has(self):
        tracks = {
            "car": ([TURN, TURN], [(0, 0, 0), (0, 0, 9)]),
            "wheel": ([TURN, TURN], [(1, 2, 3), (1, 2, 3)]),
        }
        document, _ = read_glb(taunt_props.with_clip(glb(), tracks, 30, 2))
        self.assertEqual([node["name"] for node in document["nodes"]], ["own_car", "own_wheel", "wheel_mesh"])
        self.assertEqual(document["nodes"][1]["translation"], [1, 2, 3])
        self.assertEqual([clip["name"] for clip in document["animations"]], [taunt_props.CLIP])

    def test_only_a_prop_he_takes_the_place_of_says_when(self):
        plain = glb()
        self.assertEqual(taunt_props.with_swap(plain, "models/props/cup.mdl"), plain)
        document, _ = read_glb(taunt_props.with_swap(plain, "models/player/items/taunts/yeti/yeti.mdl"))
        self.assertGreater(document["extras"]["swap"], 0)


if __name__ == "__main__":
    unittest.main()
