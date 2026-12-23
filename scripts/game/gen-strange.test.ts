// Strange display generator (`bun run game:strange`): counters, rank lists and
// weapon names, and the committed table itself. The game files are not in the
// repo, so the generator runs here on a small schema.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	collectStrange,
	renderStrange,
	STRANGE_DATA_PATH,
} from "./gen-strange";
import { englishTokens } from "./gen-taunts";
import { parseKeyValues } from "./keyvalues";

const WEAPONS = `
	"13" { "name" "Scattergun" "prefab" "weapon" "item_name" "#TF_Scattergun" }
	"30" { "name" "Watch" "item_slot" "pda2" "item_name" "#TF_Watch" "attributes" { "kill eater score type" { "value" "58" } } }
	"40" { "name" "A Hat" "item_slot" "head" "item_name" "#TF_Hat" }
	"50" { "name" "Token" "item_slot" "melee" "item_class" "slot_token" "item_name" "#TF_Token" }
`;

const schema = (weapons = WEAPONS, second = "25") =>
	parseKeyValues(`
"items_game"
{
	"prefabs" { "weapon" { "item_slot" "primary" } }
	"items" { ${weapons} }
	"item_levels"
	{
		"KillEaterRank" { "0" { "score" "10" } "1" { "score" "${second}" } }
		"WatchRank" { "0" { "score" "100" } "1" { "score" "100" } }
	}
	"kill_eater_score_types"
	{
		"0" { "type_name" "Kills" }
		"7" { "type_name" "Nameless" }
		"58" { "type_name" "Seconds" "level_data" "WatchRank" }
	}
}
`);

const names = englishTokens(
	parseKeyValues(`
"lang"
{
	"Tokens"
	{
		"Kills" "Kills"
		"Seconds" "Seconds Cloaked"
		"KillEaterRank0" "Strange"
		"KillEaterRank1" "Hale's Own"
		"WatchRank0" "Ghostly"
		"WatchRank1" "Unseen"
		"TF_Scattergun" "Scattergun"
		"TF_Watch" "The \\"Watch\\""
	}
}
`)
);

describe("collectStrange", () => {
	test("reads counters, their rank lists and the weapons", () => {
		const data = collectStrange(schema(), names);
		// A counter without an English name is left out.
		expect(data.types).toEqual([
			{ id: 0, list: 0, name: "Kills" },
			{ id: 58, list: 1, name: "Seconds Cloaked" },
		]);
		expect(data.lists.map(({ key }) => key)).toEqual([
			"KillEaterRank",
			"WatchRank",
		]);
		expect(data.lists[0]?.ranks).toEqual([
			{ name: "Strange", score: 10 },
			{ name: "Hale's Own", score: 25 },
		]);
		// Hats and crafting tokens are not weapons.
		expect(data.weapons).toEqual([
			{ id: 13, name: "Scattergun", type: 0 },
			{ id: 30, name: 'The "Watch"', type: 58 },
		]);
	});

	test("stops on a rank list that goes down", () => {
		expect(() => collectStrange(schema(WEAPONS, "5"), names)).toThrow(
			"KillEaterRank"
		);
	});

	test("stops on a weapon with a counter it cannot name", () => {
		const odd =
			'"9" { "item_slot" "melee" "item_name" "#TF_Watch" "static_attrs" { "kill eater score type" "7" } }';
		expect(() => collectStrange(schema(odd), names)).toThrow(
			"unknown counter 7"
		);
	});
});

test("renderStrange writes list starts, ends and escaped names", () => {
	const text = renderStrange(collectStrange(schema(), names));
	expect(text).toContain("int g_iStrangeListStart[] =\n{\n\t0, 2, 4\n};");
	expect(text).toContain(
		"int g_iStrangeRankEnds[] =\n{\n\t10, 25, 100, 100\n};"
	);
	expect(text).toContain('"The \\"Watch\\""');
});

test("the committed table has the weapons and the ranks of the game", () => {
	const text = readFileSync(
		join(import.meta.dir, "..", "..", STRANGE_DATA_PATH),
		"utf8"
	);
	for (const name of ["Scattergun", "Wrench", "Hale's Own", "Sentry Kills"]) {
		expect(text).toContain(`"${name}"`);
	}
});
