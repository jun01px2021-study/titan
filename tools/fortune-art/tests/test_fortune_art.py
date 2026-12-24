"""Tests on a made-up box, so they need no game files. The workflow runs them
before it draws: python -m unittest discover tools/fortune-art/tests"""

import json
import os
import sys
import unittest

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "..")
sys.path[:0] = [TOOL, os.path.join(TOOL, "..", "theme-art"), os.path.join(TOOL, "..", "tf-assets")]

import backdrop  # noqa: E402
import looks  # noqa: E402
import render  # noqa: E402
import tracer  # noqa: E402
from clip import PLACE, clip  # noqa: E402
from packs import Mesh  # noqa: E402

SOLID = {"path": "brick", "base": 0, "blend": -1, "tint": None, "alpha": "solid", "two": False, "flat": None}


class MadePack:
    """A pack with one red texture and a material that lost its own."""

    name = "made"
    materials = [SOLID, {**SOLID, "path": "lost", "base": -1, "flat": [0.35, 0.33, 0.3]}]
    props = []

    def picture(self, _number):
        return Image.new("RGBA", (8, 8), (200, 40, 40, 255))


def box(low, high, material=0, part=-1):
    """The twelve triangles of a box, looking out."""
    low, high = np.array(low, float), np.array(high, float)
    place, normal = [], []
    for axis in range(3):
        one, two = (axis + 1) % 3, (axis + 2) % 3
        for end, sign in ((low, -1), (high, 1)):
            square = np.tile(end, (4, 1))
            square[:, one] = [low[one], high[one], high[one], low[one]]
            square[:, two] = [low[two], low[two], high[two], high[two]]
            place += [square[[0, 1, 2]], square[[0, 2, 3]]]
            normal += [np.tile(np.eye(3)[axis] * sign, (3, 1))] * 2
    place, count = np.array(place, np.float32), len(place)
    return {
        "place": place,
        "normal": np.array(normal, np.float32),
        "uv": place[..., :2] / 64,
        "blend": np.zeros((count, 3), np.float32),
        "material": np.full(count, material),
        "part": np.full(count, part),
    }


def mesh(*boxes):
    return Mesh(MadePack(), {key: np.concatenate([one[key] for one in boxes]) for key in boxes[0]})


class ClipTest(unittest.TestCase):
    def test_cuts_the_world_and_keeps_props_whole(self):
        world = box((-100, -100, 0), (100, 100, 50))
        near, far = box((40, 0, 0), (55, 10, 10), part=1), box((60, 0, 0), (90, 10, 10), part=2)
        corners, material = clip(mesh(world, near, far), [-50, -50, -10, 50, 50, 60])
        x = corners[..., PLACE].reshape(-1, 3)[:, 0]
        self.assertAlmostEqual(float(x.min()), -50)
        # The near prop's middle is inside, the far one's is not.
        self.assertAlmostEqual(float(x.max()), 55)
        self.assertEqual(len(corners), len(material))

    def test_leaves_out_a_hole(self):
        two = mesh(box((0, 0, 0), (10, 10, 10)), box((30, 0, 0), (40, 10, 10)))
        corners, _ = clip(two, [-5, -5, -5, 50, 50, 50], [[25, -5, -5, 45, 15, 15]])
        self.assertLessEqual(float(corners[..., 0].max()), 10)

    def test_says_when_a_box_is_empty(self):
        with self.assertRaises(ValueError):
            clip(mesh(box((0, 0, 0), (1, 1, 1))), [50, 50, 50, 60, 60, 60])


class TracerTest(unittest.TestCase):
    piece = {"id": "box", "box": [-60, -60, -10, 60, 60, 90], "yaw": 35, "pitch": 28}

    def test_draws_the_texture_on_a_clear_background(self):
        house = mesh(box((-50, -50, 0), (50, 50, 80)))
        image, lost = tracer.render(MadePack(), house, self.piece, size=80, sharp=1, bounces=2)
        pixels = np.asarray(image)
        self.assertAlmostEqual(max(image.size), 80, delta=1)
        self.assertEqual(pixels[0, 0, 3], 0)
        self.assertEqual(lost, 0)
        red, green, _blue, alpha = pixels[image.height // 2, image.width // 2]
        self.assertEqual(alpha, 255)
        self.assertGreater(int(red), int(green) + 40)

    def test_tells_how_much_has_no_texture(self):
        house = mesh(box((-50, -50, 0), (50, 50, 80), material=1))
        _image, lost = tracer.render(MadePack(), house, self.piece, size=60, sharp=1, bounces=1)
        self.assertEqual(lost, 1)


class LooksTest(unittest.TestCase):
    def test_three_looks_of_one_size_without_loose_bits(self):
        picture = np.zeros((1100, 1100, 4), np.uint8)
        picture[100:1000, 100:1050] = (120, 90, 60, 255)
        picture[5:10, 5:10] = 255
        paper = Image.new("RGB", (8, 8), (40, 60, 120))
        paper.paste((220, 230, 250), (0, 0, 8, 5))
        scorch = Image.new("RGBA", (8, 8), (0, 0, 0, 200))
        done = looks.looks(Image.fromarray(picture), paper, scorch, 1)
        self.assertEqual(set(done), {"", "-plan", "-hit"})
        self.assertEqual({image.size for image in done.values()}, {(960, round(912 * 960 / 962))})
        built, burnt = (np.asarray(done[look])[..., :3].mean() for look in ("", "-hit"))
        self.assertLess(burnt, built)


class BackdropTest(unittest.TestCase):
    def test_sizes_and_colours(self):
        side = Image.new("RGB", (64, 64), (10, 20, 30))
        self.assertEqual(backdrop.sky([side] * 4).size, (2048, 256))
        self.assertEqual(backdrop.sky([side]).size, (1024, 256))
        ground = backdrop.ground(Image.new("RGB", (64, 64), (1, 2, 3)))
        self.assertEqual(ground.size, (512, 512))
        found = backdrop.colours(ground, backdrop.sky([side]))
        self.assertEqual(found, {"ground": "#010203", "haze": "#0a141e", "sky": "#0a141e"})


class MapsTest(unittest.TestCase):
    def test_every_map_has_five_landmarks_and_a_scene(self):
        with open(os.path.join(TOOL, "maps.json"), encoding="utf-8") as handle:
            maps = json.load(handle)
        for entry in maps.values():
            names = [piece["id"] for piece in entry["pieces"]]
            self.assertEqual(len(set(names)), 5)
            text = render.scene_text(
                entry, dict.fromkeys(names, (960, 700)), dict.fromkeys(("ground", "haze", "sky"), "#000000")
            )
            self.assertEqual(text.count("piece("), 5)

    def test_tries_other_views_but_only_numbers(self):
        entry = {"id": "made", "pieces": [{"id": "a", "yaw": 35, "w": 9}, {"id": "b", "yaw": 35}]}
        tried = render.changed(entry, '{"a": {"yaw": 215, "cut": [[0, 0, 0, 1, 1, 1]]}}')
        self.assertEqual(tried["pieces"][0], {"id": "a", "yaw": 215, "w": 9, "cut": [[0, 0, 0, 1, 1, 1]]})
        self.assertEqual(tried["pieces"][1], entry["pieces"][1])
        self.assertEqual(entry["pieces"][0]["yaw"], 35)
        wrong = ("{", "[]", '{"c": {}}', '{"a": 1}', '{"a": {"id": 1}}', '{"a": {"yaw": "1"}}')
        for text in (*wrong, '{"a": {"box": [1]}}', '{"a": {"cut": [1]}}', '{"a": {"yaw": NaN}}'):
            with self.subTest(text), self.assertRaises(SystemExit):
                render.changed(entry, text)


if __name__ == "__main__":
    unittest.main()
