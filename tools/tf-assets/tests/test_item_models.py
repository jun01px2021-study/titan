"""item_models.py and what it notes for the stage, without the game's files."""

import json
import os
import tempfile
import unittest
from unittest import mock

from PIL import Image

import item_models
import mdl_material
import team_look
from add_clips import read_glb, write_glb

RED, BLU = "models/hat/hat", "models/hat/hat_blue"
FILES = {
    f"materials/{RED}.vmt": b'"VertexLitGeneric"\n{\n"$basetexture" "models/hat/red"\n"$color2" "{ 255 0 0 }"\n}',
    f"materials/{BLU}.vmt": b'"VertexLitGeneric"\n{\n"$basetexture" "models/hat/blue"\n}',
}


def light(byte):
    """What the stage and the game read a colour's byte as."""
    value = byte / 255
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def painted(pixel, tint):
    """The light the stage draws (PAINT_FRAGMENT in packages/tf-stage/src/materials.ts)."""
    mask = pixel[3] / 255
    return [light(colour) * (1 - mask + paint * mask) for colour, paint in zip(pixel, tint)]


class ItemModelsTest(unittest.TestCase):
    def test_the_stage_is_told_how_a_material_is_drawn(self):
        self.assertEqual(item_models.stage_extras({}), {})
        self.assertEqual(item_models.stage_extras({"$translucent": "1"}), {"rn_alpha": "blend"})
        self.assertEqual(item_models.stage_extras({"$alphatest": "1"}), {"rn_alpha": "test"})
        self.assertEqual(
            item_models.stage_extras(
                {"$blendtintbybasealpha": "1", "$additive": "1", "$color2": "{ 255 0 0 }"}
            ),
            {"rn_mask": 1, "rn_tint": "#ff0000"},
        )

    def test_painted_cloth_is_never_see_through(self):
        kv = {"$blendtintbybasealpha": "1", "$additive": "1"}
        material = {
            "alphaMode": "BLEND",
            "extras": {"kv": kv},
            "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 0.35]},
        }
        glb = item_models.for_stage(write_glb({"asset": {"version": "2.0"}, "materials": [material]}, b""))
        self.assertEqual(
            read_glb(glb)[0]["materials"], [{"extras": {"rn_mask": 1}, "pbrMetallicRoughness": {}}]
        )

    def test_paint_that_takes_the_place_of_the_colour(self):
        self.assertEqual(mdl_material.over_base({"$blendtintcoloroverbase": "1"}), 0)
        self.assertEqual(
            mdl_material.over_base({"$blendtintbybasealpha": "1", "$blendtintcoloroverbase": "0.86"}), 0.86
        )
        tint = (0.9, 0.8, 0.4)
        for grey, mask, much in ((0, 255, 1), (0, 128, 1), (90, 200, 0.86), (40, 0, 1)):
            with self.subTest(grey=grey, mask=mask, much=much):
                image = Image.new("RGBA", (1, 1), (grey, grey, grey, mask))
                drawn = painted(mdl_material.as_multiplied(image, much).getpixel((0, 0)), tint)
                for colour, paint in zip(drawn, tint):
                    under = light(grey)
                    over = under * paint * (1 - much) + paint * much
                    self.assertAlmostEqual(colour, under + (over - under) * mask / 255, delta=0.006)

    def test_what_blu_changes(self):
        self.assertEqual(
            team_look.blu_look(FILES.get, RED, BLU), {"map": "models/hat/blue", "tint": "#ffffff"}
        )

    def test_the_index_grows_and_keeps_what_it_has(self):
        with tempfile.TemporaryDirectory() as out:
            os.makedirs(os.path.join(out, "skins"))
            path = os.path.join(out, item_models.INDEX)
            with open(path, "w", encoding="utf-8") as handle:
                json.dump({"materials": {"old": {"tint": "#000000"}}, "version": 1}, handle)
            with (
                mock.patch.object(item_models, "team_pairs", return_value=[("old", BLU), (RED, BLU)]),
                mock.patch.object(item_models, "save_texture") as save,
            ):
                written = item_models.add_blu(FILES.get, ["models/hat.mdl"], out)
            with open(path, encoding="utf-8") as handle:
                index = json.load(handle)
            self.assertEqual(
                index["materials"],
                {"old": {"tint": "#000000"}, RED: {"map": "models/hat/blue", "tint": "#ffffff"}},
            )
            self.assertEqual(save.call_count, 1)
            self.assertEqual(len(written), 1)


if __name__ == "__main__":
    unittest.main()
