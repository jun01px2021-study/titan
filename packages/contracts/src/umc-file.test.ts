// umc_mapcycle.txt read and written without a loss (titantf/titan#1511), on a
// cut of the servers' real file and on the whole of it.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { umcGroups } from "./umc-cycle";
import { isUmcCode, parseUmc, writeUmc } from "./umc-file";

const REAL = readFileSync(
	new URL("../../../game/custom/hub/umc_mapcycle.txt", import.meta.url),
	"utf8"
);

/** Cut from game/custom/hub/umc_mapcycle.txt. */
const CUT = `"umc_mapcycle"
{
    // "(Special Events) Scream Fortress 2023"
    // {
    //     "maps_invote"   "1"
        
    //     // in-game maps
    //     "arena_lumberyard_event" {}
    //     "arena_perks" {}
    // }
    
    "x1000 Classics"
    {
        "maps_invote"   "0"
        
        "cp_orange_plaza" {}
        // "workshop_911488601" { "display" "cp_orange_50f_tower_v7" }  // gone from the Steam Workshop (#708)
        "plr_hightower" {}
    }
    
    "x1000"
    {
        "maps_invote"   "1"
        
        "cp_orange_plaza" {}
    }
    
    "Adventure Classics"
    {
        "maps_invote"   "0"
        
        //"ach_villains_city_day_v3" {}
        "achievement_engineer" {}
    }
    
    "Super Zombie Fortress"
    {
        "maps_invote"   "0"
        "default_min_players"  "5"
        
        // "szf_toyfortressnight_v10" {}  // the server says "Cannot load corrupted map" (#708)
    }
    
    // titantf/titan#43: the newest version of each slender_ map on FastDL with its nav (the bosses walk on it).
    // slender_diverge_reboot is left out: FastDL has no nav for it.
    "Slender Fortress"
    {
        "maps_invote"   "1"

        "slender_4way_v3_fix" {}
    }
    
    "Zombie Mod"
    {
        "maps_invote"   "1"
        
        // Classic zombie maps: "weight" makes the vote pick them more often than a map without one (1).
        "zm_manor" { "weight" "3" }
        // TF2's own maps, no download.
        "cp_badlands" {}
    }
    
    "Zombie Escape"
    {
        "maps_invote"   "0"
    }
}
`;

const invote = (value: string) => ({ key: "maps_invote", value });
const plain = (map: string) => ({ map, note: "", off: false, options: [] });
const again = (lines: readonly string[]) => parseUmc(lines.join("\n"));

describe("parseUmc", () => {
	const { categories, dropped } = parseUmc(CUT);
	const named = (name: string) => categories.find((c) => c.name === name);

	test("every category in file order, with what is commented out", () => {
		expect(dropped).toEqual([]);
		expect(categories.map(({ name, off }) => [name, off])).toEqual([
			["(Special Events) Scream Fortress 2023", true],
			["x1000 Classics", false],
			["x1000", false],
			["Adventure Classics", false],
			["Super Zombie Fortress", false],
			["Slender Fortress", false],
			["Zombie Mod", false],
			["Zombie Escape", false],
		]);
	});

	test("a category that is off has its options and maps, and they are on in it", () => {
		expect(categories[0]).toEqual({
			maps: [
				{ ...plain("arena_lumberyard_event"), note: "in-game maps" },
				plain("arena_perks"),
			],
			name: "(Special Events) Scream Fortress 2023",
			note: "",
			off: true,
			options: [invote("1")],
		});
	});

	test("one map in two categories, and maps that are off with why", () => {
		expect(named("x1000 Classics")?.maps).toEqual([
			plain("cp_orange_plaza"),
			{
				map: "workshop_911488601",
				note: "gone from the Steam Workshop (#708)",
				off: true,
				options: [{ key: "display", value: "cp_orange_50f_tower_v7" }],
			},
			plain("plr_hightower"),
		]);
		expect(named("x1000")?.maps).toEqual([plain("cp_orange_plaza")]);
		expect(named("Adventure Classics")?.maps).toEqual([
			{ ...plain("ach_villains_city_day_v3"), off: true },
			plain("achievement_engineer"),
		]);
		expect(named("Super Zombie Fortress")).toMatchObject({
			maps: [{ note: 'the server says "Cannot load corrupted map" (#708)' }],
			options: [invote("0"), { key: "default_min_players", value: "5" }],
		});
	});

	test("options of maps, and comments as notes", () => {
		expect(named("Slender Fortress")?.note).toBe(
			"titantf/titan#43: the newest version of each slender_ map on FastDL with its nav (the bosses walk on it).\nslender_diverge_reboot is left out: FastDL has no nav for it."
		);
		expect(named("Zombie Mod")?.maps).toEqual([
			{
				map: "zm_manor",
				note: 'Classic zombie maps: "weight" makes the vote pick them more often than a map without one (1).',
				off: false,
				options: [{ key: "weight", value: "3" }],
			},
			{ ...plain("cp_badlands"), note: "TF2's own maps, no download." },
		]);
		expect(named("Zombie Escape")).toMatchObject({
			maps: [],
			options: [invote("0")],
		});
	});

	test("the categories alone, blocks over many lines and tabs read the same", () => {
		const { categories: pasted, dropped: none } = parseUmc(
			'"Payload" // the carts\n{\n\t"pl_upward"\n\t{ // by night\n\t\t"display"\t"Upward"\n\t\t"weight"\t"2"\n\t}\n}'
		);
		expect(none).toEqual([]);
		expect(pasted).toEqual([
			{
				maps: [
					{
						map: "pl_upward",
						note: "by night",
						off: false,
						options: [
							{ key: "display", value: "Upward" },
							{ key: "weight", value: "2" },
						],
					},
				],
				name: "Payload",
				note: "the carts",
				off: false,
				options: [],
			},
		]);
	});

	test("an option that is commented out is a note", () => {
		expect(
			parseUmc('"A" {\n// "maps_invote" "2"\n"x" {}\n}').categories[0]?.maps
		).toEqual([{ ...plain("x"), note: '"maps_invote" "2"' }]);
	});

	test("what has no place is told, not lost without a word", () => {
		const text =
			'// our maps\n"umc_mapcycle"\n{\n"stray" "1"\n"A" { "x" { "deep" { } } }\n"B" { "y" {}\n';
		const file = parseUmc(text);
		expect(file.categories.map(({ name }) => name)).toEqual(["A", "B"]);
		expect(file.dropped).toContain("our maps");
		expect(file.dropped).toContain('"stray" "1"');
		expect(file.dropped).toContain('"deep" inside of "x"');
		expect(file.dropped).toContain('"B" has no closing brace');
	});

	test("the first line a game server wrote is not a comment of staff", () => {
		const text = `// titan map pool 65f0 version 3 list ab\n${CUT}`;
		expect(parseUmc(text)).toEqual(parseUmc(CUT));
	});
});

describe("writeUmc", () => {
	test("the file as UMC reads it", () => {
		expect(
			writeUmc([
				{
					maps: [
						plain("cp_dustbowl"),
						{
							map: "workshop_1",
							note: "it crashes",
							off: true,
							options: [{ key: "display", value: "cp_a" }],
						},
						{
							map: "pl_upward",
							note: "",
							off: false,
							options: [
								{ key: "display", value: "Upward" },
								{ key: "weight", value: "2" },
							],
						},
					],
					name: "Classics",
					note: "one\ntwo",
					off: false,
					options: [invote("1")],
				},
				{
					maps: [{ ...plain("rp_a"), off: true }],
					name: "Roleplay",
					note: "",
					off: true,
					options: [invote("0")],
				},
			])
		).toEqual([
			'"umc_mapcycle"',
			"{",
			"    // one",
			"    // two",
			'    "Classics"',
			"    {",
			'        "maps_invote"   "1"',
			"",
			'        "cp_dustbowl" {}',
			'        // "workshop_1" { "display" "cp_a" }  // it crashes',
			'        "pl_upward"',
			"        {",
			'            "display"   "Upward"',
			'            "weight"   "2"',
			"        }",
			"    }",
			"",
			'    // "Roleplay"',
			"    // {",
			'    //     "maps_invote"   "0"',
			"    //",
			'    //     // "rp_a" {}',
			"    // }",
			"}",
		]);
	});

	for (const [name, text] of [
		["the cut", CUT],
		["the whole real file", REAL],
	] as const) {
		test(`${name} comes back the same`, () => {
			const first = parseUmc(text);
			expect(first.dropped).toEqual([]);
			const lines = writeUmc(first.categories);
			expect(again(lines)).toEqual(first);
			expect(writeUmc(again(lines).categories)).toEqual(lines);
		});

		test(`a server reads the same live maps in ${name} as before`, () => {
			const live = umcGroups(text);
			const { categories } = parseUmc(text);
			expect(umcGroups(writeUmc(categories).join("\n"))).toEqual(live);
			expect(
				categories
					.filter((category) => !category.off)
					.map(({ maps, name: group }) => ({
						group,
						maps: maps.filter((m) => !m.off).map((m) => m.map),
					}))
			).toEqual(live);
		});
	}

	test("notes in every place, also on something that is off", () => {
		const categories = [true, false].map((off) => ({
			maps: [true, false].flatMap((mapOff) =>
				["", "short", "two\nlines", "x".repeat(300)].map((note, index) => ({
					map: `m${index}${mapOff}`,
					note,
					off: mapOff,
					options: [
						{ key: "display", value: "a b" },
						{ key: "weight", value: "2" },
					].slice(index % 3),
				}))
			),
			name: `C ${off}`,
			note: "a // b\nc",
			off,
			options: [invote("1")],
		}));
		expect(again(writeUmc(categories))).toEqual({ categories, dropped: [] });
	});
});

test("a line of a note that would be a part of the file", () => {
	expect(isUmcCode('"cp_dustbowl" {}')).toBe(true);
	expect(isUmcCode("}")).toBe(true);
	expect(isUmcCode('see "cp_dustbowl" {}')).toBe(false);
	expect(isUmcCode('the server says "no"')).toBe(false);
});
