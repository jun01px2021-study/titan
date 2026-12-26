"""Where a cosmetic sits (items_game's equip regions), its paint and its holiday, in the catalog."""

import unittest

from item_catalog import build, equip_regions

TOKENS = {
    "hat": "Batter's Helmet",
    "mask": "Horace",
    "beard": "Bearded Bombardier",
    "medal": "First Place",
    "bat": "Bat",
    "dog": "War Dog",
}


def cosmetic(token, **more):
    return {"item_name": f"#{token}", "item_slot": "head", "model_player": f"models/player/{token}.mdl", **more}


SCHEMA = {
    "equip_conflicts": {"whole_head": {"hat": "1", "face": "1"}, "glasses": {"face": "1", "lenses": "1"}},
    "prefabs": {"hat": {"equip_region": "hat", "capabilities": {"paintable": "1"}}},
    "items": {
        "0": {"item_name": "#bat", "item_slot": "melee", "used_by_classes": {"scout": "1"},
              "equip_region": "hat", "model_world": "models/bat.mdl"},
        "52": cosmetic("hat", prefab="hat"),
        "100": cosmetic("mask", equip_region="Whole_Head", holiday_restriction="halloween_or_fullmoon"),
        "101": cosmetic("beard", prefab="hat", equip_regions={"beard": "1", "Glasses": "1"}),
        "102": cosmetic("medal"),
        "103": cosmetic("dog", equip_region={"Whole_Head": "1", "head_skin": "1"}),
    },
}


class EquipRegionsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = build(SCHEMA, TOKENS).classes["scout"]

    def test_the_region_and_paint_come_through_the_prefab(self):
        self.assertEqual(self.items["52"]["r"], ["hat"])
        self.assertEqual(self.items["52"]["p"], 1)
        self.assertNotIn("h", self.items["52"])

    def test_own_regions_come_first_then_what_they_cover(self):
        self.assertEqual(self.items["100"]["r"], ["whole_head", "face", "hat"])
        self.assertEqual(self.items["101"]["r"], ["beard", "glasses", "face", "lenses"])

    def test_the_one_region_can_be_a_list(self):
        self.assertEqual(self.items["103"]["r"], ["whole_head", "head_skin", "face", "hat"])

    def test_a_holiday_item_names_its_holiday(self):
        self.assertEqual(self.items["100"]["h"], "halloween_or_fullmoon")
        self.assertNotIn("p", self.items["100"])

    def test_an_item_without_a_region_and_a_weapon_say_nothing(self):
        self.assertNotIn("r", self.items["102"])
        self.assertNotIn("r", self.items["0"])
        self.assertEqual(equip_regions({}, {}), [])


if __name__ == "__main__":
    unittest.main()
