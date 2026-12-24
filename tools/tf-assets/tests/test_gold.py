import os
import tempfile
import unittest
from unittest import mock

try:
    import gold
except ImportError:  # gold.py needs Pillow.
    gold = None

FOLDER = "models/weapons/c_items"
# One parameter a line, as the game's own files have them (vmt.py).
PLAIN = '"VertexLitGeneric"\n{\n"$basetexture" "models/weapons/c_items/pan_gold"\n}'
SHINY = PLAIN.replace("}", '"$envmap" "cubemaps/cubemap_gold001"\n}')


class FakeGame:
    def __init__(self, gold_vmt):
        self.files = {
            f"materials/{FOLDER}/pan.vmt": '"VertexLitGeneric" { }',
            f"materials/{FOLDER}/pan_gold.vmt": gold_vmt,
            "models/pan.mdl": "a model",
        }

    def read(self, path):
        return self.files.get(path)

    text = read

    def exists(self, path):
        return path in self.files


def looks(gold_vmt, skin):
    with (
        mock.patch.object(gold.mdl, "skins", return_value=[["pan"], ["pan"], ["pan_gold"]]),
        mock.patch.object(gold.mdl, "materials", return_value=(["pan", "pan_gold"], [FOLDER + "/"])),
        mock.patch.object(gold.mdl, "material_path", lambda name, folders, exists: folders[0] + name),
    ):
        return gold.gold_looks(FakeGame(gold_vmt), "pan", skin)


@unittest.skipUnless(gold, "needs Pillow")
class GoldTest(unittest.TestCase):
    def test_a_plain_material_takes_its_gold_texture_by_path_and_by_name(self):
        look = {"map": f"{FOLDER}/pan_gold"}
        self.assertEqual(looks(SHINY, 2), {f"{FOLDER}/pan": look, "pan": look})

    def test_a_skin_that_is_not_gold_is_refused(self):
        for vmt, skin in ((PLAIN, 2), (SHINY, 1), (SHINY, 9)):
            with self.assertRaises(ValueError):
                looks(vmt, skin)

    def test_a_file_that_is_there_is_left_alone(self):
        with tempfile.TemporaryDirectory() as folder:
            path = gold.web_file(folder, "icons", "a/b")
            self.assertTrue(gold.write_new(path, lambda: b"one"))
            self.assertFalse(gold.write_new(path, lambda: b"two"))
            self.assertTrue(os.path.exists(path))
            with self.assertRaises(ValueError):
                gold.write_new(path + "2", lambda: None)


if __name__ == "__main__":
    unittest.main()
