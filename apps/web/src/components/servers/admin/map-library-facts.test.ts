import { describe, expect, test } from "bun:test";

import type { MapPoolCatalog } from "@hype/contracts/staff-map-pools";

import { mapFacts } from "./map-library-facts";

const catalog: MapPoolCatalog = {
	library: [],
	missionCounts: { mvm_alps: 3 },
	missions: {},
	modes: { cp_climb: "jump", koth_odd: "other" },
	noNav: ["mvm_new"],
	noPicture: [],
	sizes: { cp_climb: 42 * 1024 * 1024, trade_big: 3 * 1024 * 1024 },
};

const factsOf = mapFacts(catalog, [
	{ id: "a", maps: ["mvm_alps", "cp_dustbowl"], name: "All", servers: 2 },
	{ id: "b", maps: ["mvm_alps"], name: "MvM", servers: 1 },
	{ id: "c", maps: ["mvm_new"], name: "Draft", servers: 0 },
]);

describe("what the library says about a map", () => {
	test("missions, pools and servers, whatever the case", () => {
		expect(factsOf("MVM_Alps")).toEqual({
			flags: [],
			kind: "Mann vs. Machine",
			missions: "3 missions",
			pools: [
				{ id: "a", name: "All" },
				{ id: "b", name: "MvM" },
			],
			servers: "3 servers",
		});
	});

	test("a pool no server plays, and what the map lacks", () => {
		expect(factsOf("mvm_new")).toEqual({
			flags: ["mission", "nav"],
			kind: "Mann vs. Machine",
			missions: null,
			pools: [{ id: "c", name: "Draft" }],
			servers: null,
		});
	});

	test("a map in no pool; other modes have no missions", () => {
		expect(factsOf("koth_viaduct")).toEqual({
			flags: [],
			kind: "King of the Hill",
			missions: null,
			pools: [],
			servers: null,
		});
		expect(factsOf("constructor").pools).toEqual([]);
	});

	test("game mode and size, only what is known", () => {
		// The mode staff set wins over the name.
		expect(factsOf("CP_Climb").kind).toBe("Jump, 42 MiB");
		expect(factsOf("koth_odd").kind).toBeNull();
		expect(factsOf("cp_dustbowl").kind).toBe("Control Points");
		expect(factsOf("constructor").kind).toBeNull();
	});
});
