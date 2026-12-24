"""What the Loadout's item picker filters by (item_facts.py), in the catalog."""

import unittest

from item_catalog import CLASSES, build
from item_facts import season

TOKENS = {"bat": "Bat", "fish": "Holy Mackerel", "crit": "Crit-a-Cola Bat", "hat": "Batter's Helmet", "hood": "Hood", "plain": "Plain Cap"}
ONLY_SCOUT = {"scout": "1"}


def weapon(token, **more):
    return {"item_name": f"#{token}", "item_slot": "melee", "item_class": "tf_weapon_bat",
            "model_world": f"models/{token}.mdl", "used_by_classes": ONLY_SCOUT, **more}


def cosmetic(token, model=None, **more):
    return {"item_name": f"#{token}", "item_slot": "head", "name": token.title(),
            "model_player": f"models/{model or 'player/' + token}.mdl", **more}


SCHEMA = {
    "attributes": {
        "1": {"name": "damage penalty", "description_string": "#dmg"},
        "2": {"name": "kill eater", "description_string": "#kills"},
    },
    "client_loot_lists": {"crate_1": {"crate_1_rare": "1"}, "crate_1_rare": {"Hood": "1"}},
    "revolving_loot_lists": {"crate_1": "1"},
    "prefabs": {"festive": {"tags": {"can_be_festivized": "1"}}},
    "items": {
        "0": weapon("bat", baseitem="1", prefab="festive"),
        "221": weapon("fish", item_class="tf_weapon_bat_fish", attributes={"kill eater": {"value": "1"}}),
        "450": weapon("crit", attributes={"damage penalty": {"value": "0.8"}}),
        "52": cosmetic("hat", used_by_classes=ONLY_SCOUT, visuals={"styles": {"0": {}, "1": {}}}),
        "100": cosmetic("hood", model="workshop/player/items/all_class/hwn2023_hood/hwn2023_hood"),
        "101": cosmetic("plain", visuals={"styles": {"0": {}}}),
    },
}


class ItemFactsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = build(SCHEMA, TOKENS).classes["scout"]

    def facts(self, defindex):
        return {key: value for key, value in self.items[defindex].items() if key in "cdefky"}

    def test_a_weapon_is_stock_a_reskin_or_says_nothing(self):
        self.assertEqual(self.facts("0"), {"c": 1, "f": 1, "k": "stock"})
        self.assertEqual(self.facts("221"), {"c": 1, "k": "reskin"})
        self.assertEqual(self.facts("450"), {"c": 1})

    def test_styles_count_from_two(self):
        self.assertEqual(self.facts("52"), {"c": 1, "y": 1})
        self.assertEqual(self.facts("101"), {})

    def test_a_crate_item_for_every_class_with_its_season(self):
        self.assertEqual(self.facts("100"), {"d": 1, "e": "halloween"})

    def test_every_class_gets_the_same_facts(self):
        catalog = build(SCHEMA, TOKENS)
        for class_id, _ in CLASSES:
            self.assertEqual(catalog.classes[class_id]["100"]["e"], "halloween")

    def test_the_season_in_a_file_name(self):
        self.assertEqual(season({"model_player": "models/workshop/player/items/spy/dec25_coat/dec25_coat.mdl"}), "smissmas")
        self.assertEqual(season({"image_inventory": "backpack/workshop/player/items/spy/sum24_hat/sum24_hat"}), "summer")
        self.assertIsNone(season({"model_player": "models/player/items/spy/summit.mdl"}))


if __name__ == "__main__":
    unittest.main()
