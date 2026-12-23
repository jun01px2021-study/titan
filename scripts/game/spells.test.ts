// The Halloween spells (#1681) are listed twice: SPELLS in the game contract
// (what the API accepts, one per kind) and include/titan/spells.inc (what the
// plugin shows). A spell missing on one side would be refused or never seen, so
// this compares functions, names and kinds. The values are pinned to the spell
// tools 8900-8925 of the game's own items_game.txt.
// Source pins: there is no SourcePawn VM in CI.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { SPELLS } from "../../packages/game-contract/src/domains/store/spells";

const source = readFileSync(
	join(
		import.meta.dir,
		"../../game/tf/addons/sourcemod/scripting/include/titan/spells.inc"
	),
	"utf8"
).replaceAll("\r\n", "\n");

/** The rows of a table: the text between its braces, one row per line. */
function rows(table: string): string[] {
	const start = source.indexOf(` ${table}[`);
	const open = source.indexOf("= {\n", start);
	if (start === -1 || open === -1) {
		throw new Error(`table ${table} not found`);
	}
	return source
		.slice(open + "= {\n".length, source.indexOf("\n};", open))
		.split("\n")
		.map((row) => row.trim().replace(",", "").replaceAll('"', ""));
}

const functions = rows("s_sSpellFunctions");
const attributes = rows("s_iSpellAttribute");
const classes = rows("s_SpellClass");
const values = rows("s_flSpellValue");

/** Kind of the contract → attribute and class of the plugin. */
const KINDS: Record<string, [string, string]> = {
	exorcism: ["TitanSpell_Ghosts", "TFClass_Unknown"],
	footprints: ["TitanSpell_Footprints", "TFClass_Unknown"],
	gourdGrenades: ["TitanSpell_Pumpkins", "TFClass_DemoMan"],
	paint: ["TitanSpell_Paint", "TFClass_Unknown"],
	sentryQuadPumpkins: ["TitanSpell_Pumpkins", "TFClass_Engineer"],
	spectralFlame: ["TitanSpell_Flames", "TFClass_Pyro"],
	squashRockets: ["TitanSpell_Pumpkins", "TFClass_Soldier"],
	voiceDemoman: ["TitanSpell_Voice", "TFClass_DemoMan"],
	voiceEngineer: ["TitanSpell_Voice", "TFClass_Engineer"],
	voiceHeavy: ["TitanSpell_Voice", "TFClass_Heavy"],
	voiceMedic: ["TitanSpell_Voice", "TFClass_Medic"],
	voicePyro: ["TitanSpell_Voice", "TFClass_Pyro"],
	voiceScout: ["TitanSpell_Voice", "TFClass_Scout"],
	voiceSniper: ["TitanSpell_Voice", "TFClass_Sniper"],
	voiceSoldier: ["TitanSpell_Voice", "TFClass_Soldier"],
	voiceSpy: ["TitanSpell_Voice", "TFClass_Spy"],
};

/** Colours and types of items_game.txt; every other spell is an on switch (1). */
const VALUES: Record<string, string> = {
	Item_SpellBruisedPurpleFootprints: "8208497.0",
	Item_SpellChromaticCorruption: "1.0",
	Item_SpellCorpseGrayFootprints: "3100495.0",
	Item_SpellDieJob: "0.0",
	Item_SpellGangreenFootprints: "8421376.0",
	Item_SpellHeadlessHorseshoes: "2.0",
	Item_SpellPutrescentPigmentation: "2.0",
	Item_SpellRottenOrangeFootprints: "13595446.0",
	Item_SpellSinisterStaining: "4.0",
	Item_SpellSpectralSpectrum: "3.0",
	Item_SpellTeamSpiritFootprints: "1.0",
	Item_SpellViolentVioletFootprints: "5322826.0",
};

describe("the plugin's spell tables match the game contract", () => {
	test("the same functions and names, in the same order", () => {
		expect(functions).toEqual(SPELLS.map((s) => s.function));
		expect(rows("s_sSpellNames")).toEqual(SPELLS.map((s) => s.name));
		expect(source).toContain(`#define TITAN_SPELL_COUNT ${SPELLS.length}\n`);
	});

	test("each kind is one attribute and class", () => {
		expect(attributes.map((a, i) => [a, classes[i] ?? ""])).toEqual(
			SPELLS.map((s) => KINDS[s.kind] ?? ["", ""])
		);
	});

	test("the values are those of the game's spell tools", () => {
		expect(values).toEqual(SPELLS.map((s) => VALUES[s.function] ?? "1.0"));
	});
});
