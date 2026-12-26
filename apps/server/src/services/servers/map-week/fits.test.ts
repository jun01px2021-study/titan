// Which pools can take the map of the week, and what staff read when one
// cannot (titantf/titan#377).
import { describe, expect, test } from "bun:test";
import { HELD_MAPS } from "@hype/contracts/held-maps";
import { POOL_MAPS_MAX, type PoolMap } from "@hype/contracts/staff-map-pools";

import { fileRefusal, poolRefusal } from "./fits";

const NO_FLAGS = { missionCounts: {}, noNav: [] };
const pool = (...names: string[]): PoolMap[] =>
	names.map((map) => ({ group: "", map, offMissions: [] }));

describe("the pool itself", () => {
	test("takes a map of a mode it has", () => {
		const maps = pool("koth_harvest_final", "cp_badlands");
		expect(poolRefusal("koth_new", maps, NO_FLAGS)).toBeNull();
	});

	test("refuses a mode it does not have, an empty pool and a full one", () => {
		expect(poolRefusal("koth_new", pool("pl_upward"), NO_FLAGS)).toContain(
			"It has no"
		);
		expect(poolRefusal("koth_new", [], NO_FLAGS)).toContain("is empty");
		const full = pool(
			...Array.from({ length: POOL_MAPS_MAX }, (_, index) => `koth_m${index}`)
		);
		expect(poolRefusal("koth_new", full, NO_FLAGS)).toBe("The pool is full.");
	});

	test("keeps the maps of one zombie plugin out of the pool of another", () => {
		const maps = pool("szf_4way_v12");
		expect(poolRefusal("szf_new", maps, NO_FLAGS)).toBeNull();
		expect(poolRefusal("zom_new", maps, NO_FLAGS)).toContain("of this kind");
		expect(poolRefusal("dr_new", maps, NO_FLAGS)).toContain("Deathrun maps");
	});

	test("refuses a map on hold, with the reason", () => {
		const map = HELD_MAPS[0]?.map ?? "";
		expect(poolRefusal(map, pool("mvm_decoy"), NO_FLAGS)).toContain("on hold");
	});
});

describe("the map's file", () => {
	const servers = [
		{ id: "a", name: "Titan EU" },
		{ id: "b", name: "Titan US" },
	];

	test("every server has it: nothing in the way", () => {
		const files = new Map([
			["a", "has"],
			["b", "has"],
		] as const);
		expect(fileRefusal(servers, files)).toBeNull();
	});

	test("names the server without it", () => {
		const files = new Map([
			["a", "has"],
			["b", "missing"],
		] as const);
		expect(fileRefusal(servers, files)).toBe("No map file on: Titan US.");
	});

	test("a server nobody heard from keeps it out too", () => {
		expect(fileRefusal(servers, new Map([["a", "offline"]]))).toBe(
			"Offline, so nobody knows if it has the file: Titan EU. Asked if it has the file, no answer yet: Titan US."
		);
	});
});
