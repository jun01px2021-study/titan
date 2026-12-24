// Where a contract counts and what "Challenge now" may start for it (#1894).
import { describe, expect, test } from "bun:test";

import {
	type PlaceTarget,
	placeFits,
	placesOnMap,
	ruleTarget,
	targetKey,
} from "./law-fit";

const exact = (pattern: string) => ({ match: "exact" as const, pattern });
const contains = (pattern: string) => ({ match: "contains" as const, pattern });

const target = (filter: Parameters<typeof ruleTarget>[0]): PlaceTarget => {
	const found = ruleTarget(filter);
	if (!found) {
		throw new Error("no target");
	}
	return found;
};

describe("ruleTarget", () => {
	test("a rule without a map or mode asks for no certain place", () => {
		expect(ruleTarget(null)).toBeNull();
		expect(ruleTarget({})).toBeNull();
		expect(ruleTarget({ gamemodes: { any: ["*"] } })).toBeNull();
		expect(ruleTarget({ gamemodes: { none: ["MvM"] } })).toBeNull();
		expect(ruleTarget({ maps: { none: [exact("cp_dustbowl")] } })).toBeNull();
	});

	test("a map, a mission or a mode is one", () => {
		expect(ruleTarget({ maps: { any: [exact("mvm_decoy")] } })).toEqual({
			gamemodes: { any: [], none: [] },
			kind: "rule",
			maps: { any: [exact("mvm_decoy")], none: [] },
		});
		expect(ruleTarget({ gamemodes: { any: ["#MvM"] } })).not.toBeNull();
	});

	test("a rule against one wave leaves the map in", () => {
		const one = target({
			maps: {
				any: [exact("mvm_decoy")],
				none: [{ ...exact("mvm_decoy"), wave: 3 }],
			},
		});
		expect(
			placeFits(one, { map: "mvm_decoy", mission: null, modes: ["MvM"] })
		).toBe(true);
	});
});

describe("placesOnMap", () => {
	const MISSIONS = ["mvm_decoy", "mvm_decoy_advanced", "mvm_decoy_expert1"];

	test("a map rule takes any mission of the map", () => {
		const one = target({ maps: { any: [exact("MVM_Decoy")] } });
		expect(placesOnMap(one, "mvm_decoy", ["MvM"], MISSIONS)).toEqual([
			{ map: "mvm_decoy", mission: null, modes: ["MvM"] },
		]);
	});

	test("a rule that names a mission takes that mission alone", () => {
		const one = target({ maps: { any: [exact("mvm_decoy_advanced")] } });
		expect(
			placesOnMap(one, "mvm_decoy", ["MvM"], MISSIONS).map((p) => p.mission)
		).toEqual(["mvm_decoy_advanced"]);
	});

	test("a mission target needs its map and mission", () => {
		const one: PlaceTarget = {
			kind: "mission",
			map: "mvm_decoy",
			mission: "mvm_decoy",
		};
		expect(
			placesOnMap(one, "mvm_decoy", ["MvM"], MISSIONS).map((p) => p.mission)
		).toEqual(["mvm_decoy"]);
		expect(placesOnMap(one, "mvm_mannworks", ["MvM"], MISSIONS)).toEqual([]);
	});

	test("the mode counts, and a map without missions has nothing to play", () => {
		const one = target({
			gamemodes: { any: ["*machine attacks"] },
			maps: { any: [contains("mvm_")] },
		});
		expect(placesOnMap(one, "mvm_decoy", ["MvM"], MISSIONS)).toEqual([]);
		expect(placesOnMap(one, "mvm_ma_a", ["Machine Attacks"], [])).toEqual([]);
		expect(
			placesOnMap(one, "mvm_ma_a", ["Machine Attacks"], ["mvm_ma_a_b"])
		).toHaveLength(1);
	});
});

test("one key per target, whatever the case of its names", () => {
	const mission = (map: string): PlaceTarget => ({
		kind: "mission",
		map,
		mission: "mvm_decoy_advanced",
	});
	expect(targetKey(mission("mvm_decoy"))).toBe(targetKey(mission("MVM_Decoy")));
	expect(targetKey(mission("mvm_decoy"))).not.toBe(
		targetKey(mission("mvm_mannworks"))
	);
});
