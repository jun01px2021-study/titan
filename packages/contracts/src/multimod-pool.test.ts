// Multi-Mod pools (titantf/titan#1511): the rules of a save, and the way from
// umc_mapcycle.txt to a pool and back.
import { describe, expect, test } from "bun:test";

import {
	categoriesOf,
	cleanNote,
	multimodProblem,
	poolFromUmc,
	poolUmcLines,
} from "./multimod-pool";
import type { PoolCategory, PoolMap } from "./staff-map-pools";
import { UMC_OPTIONS, umcOption, umcOptionProblem } from "./umc-options";

const FILE = `"umc_mapcycle"
{
    "Payload"
    {
        "maps_invote"   "2"

        "pl_upward" { "weight" "3" }
        // "pl_old" {}  // it crashes
    }

    // "Roleplay"
    // {
    //     "maps_invote"   "0"
    //
    //     "pl_upward" {}
    // }
}`;

const map = (name: string, group = "", more: Partial<PoolMap> = {}) => ({
	group,
	map: name,
	offMissions: [],
	...more,
});
const category = (name: string, more: Partial<PoolCategory> = {}) => ({
	name,
	options: [],
	...more,
});

describe("a file and its pool", () => {
	test("a pool holds all of the file and gives the same lines", () => {
		const pool = poolFromUmc(FILE);
		expect(pool).toEqual({
			categories: [
				{
					name: "Payload",
					note: "",
					off: false,
					options: [{ key: "maps_invote", value: "2" }],
				},
				{
					name: "Roleplay",
					note: "",
					off: true,
					options: [{ key: "maps_invote", value: "0" }],
				},
			],
			dropped: [],
			maps: [
				{
					group: "Payload",
					map: "pl_upward",
					note: "",
					off: false,
					offMissions: [],
					options: [{ key: "weight", value: "3" }],
				},
				{
					group: "Payload",
					map: "pl_old",
					note: "it crashes",
					off: true,
					offMissions: [],
					options: [],
				},
				{
					group: "Roleplay",
					map: "pl_upward",
					note: "",
					off: false,
					offMissions: [],
					options: [],
				},
			],
		});
		expect(multimodProblem(pool.categories, pool.maps)).toBeNull();
		expect(poolUmcLines(pool).join("\n")).toBe(FILE);
	});

	test("a map twice in a category stays once, the one that is on", () => {
		const { dropped, maps } = poolFromUmc(
			'"A" {\n// "x" {}\n"X" { "weight" "2" }\n"y" {}\n}\n"a" { "z" {} }'
		);
		expect(maps.map((entry) => [entry.map, entry.off])).toEqual([
			["X", false],
			["y", false],
		]);
		expect(dropped).toEqual([
			"X (A), a second time",
			"The category a, a second time",
		]);
	});

	test("maps without a category are not in the file; an entry may be short", () => {
		const lines = poolUmcLines({
			categories: [{ name: "A" }],
			maps: [map("cp_a", "A"), map("cp_b")],
		});
		expect(lines).toEqual([
			'"umc_mapcycle"',
			"{",
			'    "A"',
			"    {",
			'        "cp_a" {}',
			"    }",
			"}",
		]);
	});

	test("the groups of a rotation become categories", () => {
		const maps = [map("a", "B"), map("b"), map("c", "A"), map("d", "B")];
		const categories = categoriesOf(maps);
		expect(categories.map(({ name }) => name)).toEqual(["B", "A"]);
		expect(multimodProblem(categories, maps)).toBeNull();
	});
});

describe("multimodProblem", () => {
	const problem = (categories: PoolCategory[], maps: PoolMap[] = []) =>
		multimodProblem(categories, maps);

	test("names", () => {
		expect(problem([category("Zombie Mod")])).toBeNull();
		for (const name of ["", " A", "a/b", 'a"b', "a{b"]) {
			expect(problem([category(name)])).toContain("is not a category name");
		}
		expect(problem([category("A"), category("a")])).toContain("twice");
		expect(problem([category("A")], [map("x", "B")])).toContain(
			"which the pool does not have"
		);
	});

	test("options and notes", () => {
		const weight = { key: "weight", value: "3" };
		const withMap = (more: Partial<PoolMap>) =>
			problem([category("A")], [map("x", "A", more)]);
		expect(withMap({ options: [weight] })).toBeNull();
		expect(
			withMap({ options: [weight, { ...weight, key: "Weight" }] })
		).toContain("twice");
		expect(withMap({ options: [{ key: "weight", value: "a lot" }] })).toBe(
			"x (A): weight needs a number like 1 or 0.5"
		);
		expect(withMap({ note: 'why: "it" {crashes}' })).toBeNull();
		expect(withMap({ note: 'fine\n"y" {}' })).toContain("cannot look like");
	});

	test("a note is cleaned before it is saved", () => {
		expect(cleanNote(" // one\r\n\n\t/two\tb ")).toBe("one\ntwo b");
	});
});

describe("umcOptionProblem", () => {
	test("the values of each type", () => {
		const ok = (scope: "category" | "map", key: string, value: string) =>
			umcOptionProblem(scope, { key, value }) === null;
		expect(ok("category", "maps_invote", "0")).toBe(true);
		expect(ok("category", "maps_invote", "")).toBe(false);
		expect(ok("map", "weight", ".5")).toBe(true);
		expect(ok("map", "nominate_flags", "bz")).toBe(true);
		expect(ok("map", "nominate_flags", "B Z")).toBe(false);
		expect(ok("map", "min_time", "2359")).toBe(true);
		expect(ok("map", "min_time", "0960")).toBe(false);
		expect(ok("map", "min_time", "2400")).toBe(false);
		expect(ok("map", "command", "sv_gravity 200; sm_x")).toBe(true);
		expect(ok("map", "command", 'say "hi"')).toBe(false);
		expect(ok("map", "command", "a\nb")).toBe(false);
	});

	test("an option nobody knows is kept, when its name can stand in the file", () => {
		expect(
			umcOptionProblem("map", { key: "my_plugin-key", value: "x y" })
		).toBeNull();
		expect(umcOptionProblem("map", { key: "a b", value: "1" })).toContain(
			"is not an option name"
		);
	});

	test("each option is in the table once", () => {
		const keys = UMC_OPTIONS.map(({ key, scope }) => `${scope} ${key}`);
		expect(new Set(keys).size).toBe(keys.length);
		expect(umcOption("map", "WEIGHT")?.type).toBe("decimal");
		expect(umcOption("category", "weight")).toBeUndefined();
	});
});
