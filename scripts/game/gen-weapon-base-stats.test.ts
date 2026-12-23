// Weapon base stats (`bun run game:weapon-base-stats`): which weapons and which
// stats the site gets. The game files are not in the repo, so the generator
// runs here on a small schema.
import { expect, test } from "bun:test";

import { buildBaseStats } from "./gen-weapon-base-stats";
import { parseKeyValues } from "./keyvalues";

const ITEMS_GAME = `
"items_game"
{
	"prefabs"
	{
		"weapon_scattergun" { "item_slot" "primary" }
	}
	"items"
	{
		"13" { "name" "TF_WEAPON_SCATTERGUN" "prefab" "weapon_scattergun" }
		"45"
		{
			"name" "The Force-a-Nature"
			"prefab" "weapon_scattergun"
			"static_attrs" { "Fire Rate Bonus" "0.5" "min_viewmodel_offset" "10" }
			"attributes"
			{
				"damage penalty" { "attribute_class" "mult_dmg" "value" "0.9" }
				"unknown stat" { "value" "2" }
			}
		}
		"50" { "name" "A hat" "item_slot" "head" "attributes" { "damage penalty" { "value" "0.5" } } }
	}
	"attributes"
	{
		"1" { "name" "damage penalty" "description_string" "#a" }
		"6" { "name" "fire rate bonus" "description_string" "#b" }
		"817" { "name" "min_viewmodel_offset" "hidden" "1" "description_string" "#c" }
	}
}`;

test("each weapon's shown stats, none for hats and plain weapons", () => {
	expect(buildBaseStats(parseKeyValues(ITEMS_GAME))).toEqual({
		"45": "6=0.5 1=0.9",
	});
});
