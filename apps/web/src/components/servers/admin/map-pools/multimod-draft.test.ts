import { describe, expect, test } from "bun:test";

import {
	type PoolCategory,
	type PoolMap,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";

import {
	addToCategory,
	categoryLine,
	categoryNameProblem,
	categoryRows,
	changeCategory,
	changeEntry,
	entryLine,
	importUmc,
	moveWithin,
	noteProblem,
	optionProblem,
	putInCategory,
	readUmc,
	removeCategory,
	withType,
} from "./multimod-draft";

const HELD = "mvm_ma_ep7_3_v3";

const map = (group: string, name: string, more: Partial<PoolMap> = {}) => ({
	group,
	map: name,
	note: "",
	off: false,
	offMissions: [],
	options: [],
	...more,
});
const category = (name: string, more: Partial<PoolCategory> = {}) => ({
	name,
	note: "",
	off: false,
	options: [],
	...more,
});
const keys = (maps: readonly PoolMap[]) => maps.map(poolEntryKey);
const text = (maps: readonly PoolMap[]) =>
	maps.map((entry) => `${entry.group}/${entry.map}`).join(" ");

const pool = {
	categories: [category("VSH"), category("Koth")],
	maps: [
		map("VSH", "vsh_a"),
		map("Koth", "koth_a"),
		map("VSH", "vsh_b"),
		map("", "cp_loose"),
		map("VSH", "vsh_c"),
	],
};

describe("categories", () => {
	test("maps and nominations follow a new name", () => {
		const send = { key: "nominate_group", value: "vsh" };
		const next = changeCategory(
			{
				categories: [category("VSH"), category("Koth", { options: [send] })],
				maps: [map("VSH", "vsh_a"), map("Koth", "koth_a", { options: [send] })],
			},
			"VSH",
			category("Saxton", { off: true })
		);
		const moved = [{ key: "nominate_group", value: "Saxton" }];
		expect(next.categories).toEqual([
			category("Saxton", { off: true }),
			category("Koth", { options: moved }),
		]);
		expect(next.maps).toEqual([
			map("Saxton", "vsh_a"),
			map("Koth", "koth_a", { options: moved }),
		]);
	});

	test("a deleted category takes its maps along", () => {
		const next = removeCategory(pool, "VSH");
		expect(next.categories.map(({ name }) => name)).toEqual(["Koth"]);
		expect(text(next.maps)).toBe("Koth/koth_a /cp_loose");
	});

	test("a name is there, fits the file and is used once", () => {
		const check = (name: string, before: string | null = null) =>
			categoryNameProblem(pool.categories, name, before);
		expect(check("Arena")).toBeNull();
		expect(check(" ")).toBe("Give the category a name.");
		expect(check("vsh")).toBe("There is a category vsh already.");
		expect(check("vsh", "VSH")).toBeNull();
		expect(check('a"b')).toContain("is not a category name");
	});
});

describe("maps", () => {
	test("move inside a category; the others keep their places", () => {
		const own = keys(pool.maps.filter(({ group }) => group === "VSH"));
		expect(text(moveWithin(pool.maps, own, own[2] ?? "", 0))).toBe(
			"VSH/vsh_c Koth/koth_a VSH/vsh_a /cp_loose VSH/vsh_b"
		);
	});

	test("move or copy to another category, options and all", () => {
		const options = [{ key: "weight", value: "2" }];
		const maps = [map("VSH", "a", { options }), map("VSH", "b"), map("K", "B")];
		const wanted = keys(maps.slice(0, 2));
		const moved = putInCategory(maps, wanted, "K", "move");
		expect(moved.done).toBe(1);
		expect(moved.maps).toEqual([
			map("VSH", "b"),
			map("K", "B"),
			map("K", "a", { options }),
		]);
		const copied = putInCategory(maps, wanted, "K", "copy");
		expect(text(copied.maps)).toBe("VSH/a VSH/b K/B K/a");
	});

	test("a map on hold is added switched off", () => {
		const next = addToCategory(pool.maps, "Koth", ["KOTH_A", HELD, "koth_b"]);
		expect(next.slice(pool.maps.length)).toEqual([
			{ group: "Koth", map: HELD, off: true, offMissions: [] },
			{ group: "Koth", map: "koth_b", offMissions: [] },
		]);
	});

	test("change one map", () => {
		const next = map("VSH", "vsh_a", { off: true });
		const maps = changeEntry(pool.maps, poolEntryKey(next), next);
		expect(maps[0]).toEqual(next);
		expect(maps.slice(1)).toEqual(pool.maps.slice(1));
	});
});

describe("the other kind", () => {
	test("groups of a rotation become categories and back", () => {
		const rotation = {
			categories: [],
			maps: [{ group: "VSH", map: "vsh_a", offMissions: [] }],
		};
		const multimod = withType(rotation, "multimod");
		expect(multimod.categories).toEqual([
			category("VSH", { options: [{ key: "maps_invote", value: "1" }] }),
		]);
		expect(multimod.maps).toEqual([map("VSH", "vsh_a")]);
		expect(withType(multimod, "rotation")).toEqual({
			categories: [],
			maps: [map("VSH", "vsh_a")],
			type: "rotation",
		});
	});

	test("a rotation keeps only maps that are played", () => {
		const next = withType(
			{
				categories: [category("VSH", { off: true }), category("Koth")],
				maps: [
					map("VSH", "vsh_a"),
					map("Koth", "koth_a", { note: "Old", off: false }),
					map("Koth", "koth_b", { off: true }),
				],
			},
			"rotation"
		);
		expect(next.maps).toEqual([map("Koth", "koth_a")]);
	});
});

describe("import", () => {
	const file = `"umc_mapcycle"
{
	"VSH"
	{
		"maps_invote" "2"
		"vsh_a" {}
		"${HELD}" {}
		"bad name" {}
	}
}`;

	test("says what is left out and what comes in switched off", () => {
		const read = readUmc(file);
		expect(read.categories.map(({ name }) => name)).toEqual(["VSH"]);
		expect(read.maps.map((entry) => [entry.map, entry.off])).toEqual([
			["vsh_a", false],
			[HELD, true],
		]);
		expect(read.held).toEqual([`${HELD} (VSH)`]);
		expect(read.dropped).toEqual(["bad name (VSH), not a map name"]);
		expect(read.problem).toBeNull();
	});

	test("replaces the categories; loose maps and missions stay", () => {
		const next = importUmc(
			{
				...pool,
				maps: [map("VSH", "vsh_a", { offMissions: ["m"] }), ...pool.maps],
			},
			readUmc(file)
		);
		expect(next.categories.map(({ name }) => name)).toEqual(["VSH"]);
		expect(text(next.maps)).toBe(`VSH/vsh_a VSH/${HELD} /cp_loose`);
	});

	test("a text without categories makes nothing", () => {
		expect(readUmc("").categories).toEqual([]);
	});
});

describe("words", () => {
	test("problems name an option as the form does", () => {
		const bad = { key: "maps_invote", value: "x" };
		expect(optionProblem("category", bad)).toBe(
			"Maps in the vote needs a whole number."
		);
		expect(optionProblem("map", { key: "my_own", value: "x" })).toBeNull();
		expect(noteProblem("Only on Fridays")).toBeNull();
		expect(noteProblem("x".repeat(2000))).toBe(
			"A note holds 1000 characters at most."
		);
	});

	test("the search finds maps and whole categories", () => {
		const shown = (query: string) =>
			categoryRows(pool, query).map((row) => [
				row.category?.name ?? null,
				row.shown.length,
			]);
		expect(shown("")).toEqual([
			["VSH", 3],
			["Koth", 1],
			[null, 1],
		]);
		expect(shown("koth")).toEqual([["Koth", 1]]);
		expect(shown("VSH_B")).toEqual([["VSH", 1]]);
		expect(shown("loose")).toEqual([[null, 1]]);
	});

	test("one line for a category and for a map", () => {
		const options = [{ key: "maps_invote", value: "2" }];
		const maps = [map("VSH", "a", { off: true }), map("VSH", "b")];
		expect(
			categoryLine({
				category: category("VSH", { options }),
				maps,
				shown: maps,
			})
		).toBe("2 maps, 1 off, 2 in the vote");
		expect(
			entryLine(
				map("VSH", "a", {
					note: "New",
					options: [
						{ key: "display", value: "Arena" },
						{ key: "weight", value: "2" },
					],
				})
			)
		).toBe("Shown as Arena, 1 option, Has a note");
		expect(entryLine(map("VSH", "a"))).toBe("");
	});
});
