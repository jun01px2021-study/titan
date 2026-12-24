// The weapon lists of the Balance Workshop (#1706): what a version does to
// them, and how far one attribute may go.
import { describe, expect, test } from "bun:test";

import { ATTRIBUTES } from "../mvm/catalog/attributes";
import { balanceBans } from "./bans";
import { balanceBase, baseWeapon } from "./base";
import {
	attributeDiffs,
	balanceDiffs,
	balanceWeapons,
	diffText,
	isChanged,
	withChange,
} from "./changes";
import {
	attributeProblem,
	attributeSpelling,
	balanceAttributeNames,
	balanceLimit,
	balanceProblems,
} from "./limits";
import { textBytes, textProblem, tidyText } from "./line-text";
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_LIST_IDS,
	BALANCE_TEXT_MAX,
	BALANCE_VALUE_MAX,
	BAN,
	isLineId,
	isTextList,
	LINE_TEXT,
} from "./lists";
import { EPISODES, lineEpisode, loadSubtitles } from "./subtitles";

loadSubtitles();

const BAT = "tf_weapon_bat";
const faster = [
	{ name: "fire rate bonus", value: "0.5" },
	{ name: "damage bonus", value: "11" },
];

/** "tf_weapon_bat", "Sapper (736)": the game's words, not a player's. */
const GAME_NAME = /tf_|_|\(\d+\)|^\d+$|^\s*$/;

for (const list of BALANCE_LIST_IDS) {
	describe(list, () => {
		test("every key is one weapon's, every weapon has its own name", () => {
			const weapons = balanceBase(list);
			const keys = weapons.flatMap((weapon) => weapon.keys);
			expect(new Set(keys).size).toBe(keys.length);
			expect(new Set(weapons.map(({ name }) => name)).size).toBe(
				weapons.length
			);
		});

		test("weapons have names players know", () => {
			expect(
				balanceBase(list).filter(({ name }) => GAME_NAME.test(name))
			).toEqual([]);
		});

		test("what a weapon has today may stay, and fits the game", () => {
			for (const { attributes } of balanceBase(list)) {
				expect(balanceProblems(list, attributes, attributes)).toEqual([]);
				expect(attributes.length).toBeLessThanOrEqual(BALANCE_ATTRIBUTES_MAX);
				for (const { value } of attributes) {
					const [size, max] = isTextList(list)
						? [textBytes(value), BALANCE_TEXT_MAX]
						: [value.length, BALANCE_VALUE_MAX];
					expect(size).toBeLessThanOrEqual(max);
				}
			}
		});

		test.skipIf(isTextList(list))(
			"every attribute on offer has a lowest and a highest value",
			() => {
				for (const name of balanceAttributeNames(list, ATTRIBUTES)) {
					const limit = balanceLimit(list, name);
					expect(
						Number.isFinite(limit?.min) && Number.isFinite(limit?.max)
					).toBe(true);
					expect(limit?.min).toBeLessThanOrEqual(limit?.max ?? Number.NaN);
				}
			}
		);
	});
}

test("a change replaces the weapon; one equal to the file is dropped", () => {
	const changes = withChange("x1000", [], { attributes: faster, id: BAT });
	expect(changes).toHaveLength(1);
	expect(
		balanceWeapons("x1000", changes).find(({ id }) => id === BAT)?.attributes
	).toEqual(faster);
	expect(balanceDiffs("x1000", [], changes).map(({ id }) => id)).toEqual([BAT]);
	const file = baseWeapon("x1000", BAT)?.attributes ?? [];
	expect(
		withChange("x1000", changes, {
			attributes: [...file].reverse(),
			id: BAT,
		})
	).toEqual([]);
});

test("old and new beside each other: changed, removed, added", () => {
	const rows = attributeDiffs(
		[
			{ name: "damage bonus", value: "11" },
			{ name: "fire rate bonus", value: "0.4" },
			{ name: "bleeding duration", value: "5" },
		],
		[
			{ name: "Damage Bonus", value: "8" },
			{ name: "fire rate bonus", value: "0.40" },
			{ name: "heal on hit for slowfire", value: "20" },
		]
	);
	expect(rows.map((row) => [row.before, row.after, isChanged(row)])).toEqual([
		["11", "8", true],
		["0.4", "0.40", false],
		["5", null, true],
		[null, "20", true],
	]);
});

describe("how far an attribute may go", () => {
	const problem = (name: string, value: string, current = faster) =>
		attributeProblem("x1000", { name, value }, current);

	test("a shot every tick, endless projectiles and text are refused", () => {
		expect(problem("fire rate bonus", "0.01")).toContain("can go from 0.1");
		expect(problem("max pipebombs increased", "500")).toContain("to 30");
		expect(problem("damage bonus", "1e9")).toContain("needs a number");
		expect(problem("damage bonus", "12345678")).toContain("needs a number");
	});

	test("an attribute the game does not have, or that breaks a weapon", () => {
		expect(problem("no such attribute", "1")).toContain("cannot be used");
		expect(problem("no_attack", "1")).toContain("cannot be used");
	});

	test("twice the same, and more than a weapon can hold", () => {
		const twice = [...faster, { name: "Damage Bonus", value: "2" }];
		expect(balanceProblems("x1000", twice, faster)).toEqual([
			'"Damage Bonus" is there twice',
		]);
	});

	test("names are saved the way the list writes them", () => {
		expect(attributeSpelling("x1000", " Fire Rate BONUS ")).toBe(
			"fire rate bonus"
		);
	});
});

describe("weapon bans", () => {
	const names = (changes: Parameters<typeof balanceBans>[1]) =>
		balanceBans("ma-bans", changes).map(({ name }) => name);

	test("the four bans from before the website, each with its report", () => {
		const bans = balanceBans("ma-bans", []);
		expect(bans.map(({ id }) => id).sort()).toEqual([
			"30665",
			"441",
			"526",
			"752",
		]);
		for (const { reason, source } of bans) {
			expect(new TextEncoder().encode(reason).length).toBeLessThan(192);
			expect(source).toStartWith("https://github.com/");
		}
	});

	test("a ban with its reason, and one that is lifted", () => {
		const huntsman = {
			attributes: [BAN],
			id: "56",
			reason: "Its arrows pile up.",
		};
		const changes = withChange("ma-bans", withChange("ma-bans", [], huntsman), {
			attributes: [],
			id: "752",
		});
		expect(names(changes)).toContain("Huntsman");
		expect(names(changes)).not.toContain("Hitman's Heatmaker");
		expect(
			balanceBans("ma-bans", changes).find(({ id }) => id === "56")
		).toMatchObject({ reason: "Its arrows pile up.", source: null });
		expect(
			balanceDiffs("ma-bans", [], changes).map(({ after, before, name }) => [
				name,
				attributeDiffs(before, after).map(diffText),
			])
		).toEqual(
			expect.arrayContaining([
				["Huntsman", ["banned"]],
				["Hitman's Heatmaker", ["allowed again"]],
			])
		);
	});

	test("a weapon is banned or not: no other attribute, no ban elsewhere", () => {
		const problem = (list: "ma-bans" | "x1000", name: string, value: string) =>
			attributeProblem(list, { name, value }, []);
		expect(problem("ma-bans", BAN.name, "1")).toBeNull();
		expect(problem("ma-bans", BAN.name, "0")).toContain("can be 1");
		expect(problem("ma-bans", "damage bonus", "2")).toContain("cannot be used");
		expect(problem("x1000", BAN.name, "1")).toContain("cannot be used");
	});

	test("a stock weapon is not on offer: it is what a player gets instead", () => {
		const keys = new Set(
			balanceBase("ma-bans").flatMap((weapon) => weapon.keys)
		);
		for (const stock of ["200", "205", "1141", "tf_weapon_bat", "9"]) {
			expect(keys.has(stock)).toBe(false);
		}
		expect(keys.has("1005")).toBe(true);
	});
});

describe("subtitles", () => {
	const weapons = balanceBase("ma-subtitles");
	const text = (value: string) => [{ name: LINE_TEXT, value }];
	const [first] = weapons;
	const id = first?.id ?? "";

	test("every line has its episode, its map and a short id", () => {
		expect(EPISODES.slice(0, 2)).toEqual(["1", "2"]);
		expect(EPISODES).toContain("10b");
		for (const { id: line, keys } of weapons) {
			expect(isLineId(line)).toBe(true);
			expect(EPISODES).toContain(lineEpisode(line));
			expect(keys).toEqual([
				expect.stringMatching(new RegExp(`_ep${lineEpisode(line)}_.*/`, "u")),
			]);
			expect(line.length).toBeLessThan(64);
			expect(keys[0]?.length).toBeLessThan(64);
		}
	});

	test("another text is a change; the file's text again is none", () => {
		const changes = withChange("ma-subtitles", [], {
			attributes: text("Run!\nThey come."),
			id,
		});
		const [diff] = balanceDiffs("ma-subtitles", [], changes);
		expect(diff?.name).toBe(first?.name);
		expect(
			attributeDiffs(diff?.before ?? [], diff?.after ?? []).map((row) => [
				isChanged(row),
				diffText(row),
			])
		).toEqual([[true, "Run! They come."]]);
		expect(
			withChange("ma-subtitles", changes, {
				attributes: first?.attributes ?? [],
				id,
			})
		).toEqual([]);
	});

	test("one text and nothing else", () => {
		const problems = (attributes: typeof faster) =>
			balanceProblems("ma-subtitles", attributes, []);
		expect(problems(text("Run!"))).toEqual([]);
		expect(problems([])).toHaveLength(1);
		expect(problems(faster)).toHaveLength(1);
		expect(problems([...text("a"), ...text("b")])).toHaveLength(1);
	});

	test("what a text may hold", () => {
		expect(tidyText(" Run!  \r\n They come. \n")).toBe("Run!\n They come.");
		expect(textProblem("Don't: 100% *ready*, señor!")).toBeNull();
		for (const [wrong, why] of [
			[" \n ", "needs some text"],
			['Say "hi"', "cannot have"],
			["{red}Run", "cannot have"],
			["Run\\nnow", "cannot have"],
			["Run\tnow", "cannot show"],
			["Run\u202Enow", "cannot show"],
			["é".repeat(111), "2 characters too long"],
			["a\n".repeat(9), "8 rows at most"],
		] as const) {
			expect(textProblem(wrong)).toContain(why);
		}
		expect(textProblem("é".repeat(110))).toBeNull();
		expect(textProblem("a\n".repeat(8))).toBeNull();
	});
});
