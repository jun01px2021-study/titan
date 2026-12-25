"""paints.py on small made-up paint kits, without the game's files."""

import unittest

import paints

GUN, KIT = 205, 7


def plain(trees, variables, wears):
    return {"trees": trees, "v": 1, "vars": variables, "weapons": {str(GUN): {"vars": {}, "wears": wears}}}


class OnePaint(paints.Paints):
    """A kit on one weapon: its variables by wear, and a tree of its own for
    the last wear when `worn` says so."""

    def __init__(self, looks, trees):
        super().__init__({})
        self.given = looks
        self.trees = trees

    def looks(self, kit):
        return {GUN: self.given}

    def tree(self, operation):
        return self.trees[operation]


class PaintsTest(unittest.TestCase):
    def test_a_recipe_holds_each_variable_once_and_no_unused_one(self):
        tree = {"mul": [{"tex": "$pattern", "turn": "$turn"}, {"tex": "$dirt"}]}
        looks = [(1, {"pattern": "camo", "turn": "0 360", "dirt": dirt, "unused": "x"}) for dirt in ("none", "mud")]
        self.assertEqual(
            paints.recipe(OnePaint(looks, {1: tree}), KIT),
            plain(
                [tree],
                {"pattern": "camo", "turn": "0 360"},
                [{"tree": 0, "vars": {"dirt": "none"}}, {"tree": 0, "vars": {"dirt": "mud"}}],
            ),
        )

    def test_a_wear_can_have_a_tree_of_its_own(self):
        clean, worn = {"tex": "$pattern"}, {"mul": [{"tex": "$pattern"}, {"tex": "scratches"}]}
        looks = [(1, {"pattern": "camo"}), (1, {"pattern": "camo"}), (2, {"pattern": "camo"})]
        made = paints.recipe(OnePaint(looks, {1: clean, 2: worn}), KIT)
        self.assertEqual(made["trees"], [clean, worn])
        self.assertEqual([wear["tree"] for wear in made["weapons"][str(GUN)]["wears"]], [0, 0, 1])

    def test_the_pictures_of_a_recipe_and_how_each_is_read(self):
        tree = {
            "stickers": [["Stickers/Skull.tga", "1"]],
            "tl": "0 0",
            "tr": "1 0",
            "bl": "0 1",
            "on": {"lerp": [{"tex": "$pattern"}, {"red": "red", "blu": "blu"}, {"groups": "$map", "pick": ["16"]}]},
        }
        recipe = plain([tree], {"map": "Maps\\Gun_Groups"}, [{"tree": 0, "vars": {"pattern": "/Camo"}}])
        self.assertEqual(
            paints.pictures(recipe),
            {
                "stickers/skull": {"sticker"},
                "camo": {"colour"},
                "red": {"colour"},
                "blu": {"colour"},
                "maps/gun_groups": {"groups"},
            },
        )

    def test_a_variable_with_nothing_in_it_names_no_picture(self):
        recipe = plain([{"tex": "$pattern"}], {"pattern": ""}, [{"tree": 0, "vars": {}}])
        self.assertEqual(paints.pictures(recipe), {})


if __name__ == "__main__":
    unittest.main()
