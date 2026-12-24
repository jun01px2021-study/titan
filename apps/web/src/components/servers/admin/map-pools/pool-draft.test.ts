import { describe, expect, test } from "bun:test";

import {
	type MapPoolCatalog,
	type PoolMap,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";

import {
	addMaps,
	draftChanges,
	draftOf,
	draftProblem,
	mapsToAdd,
	moveItem,
	type PoolDraft,
	removeMap,
	switchMissions,
} from "./pool-draft";

/** A pool row's key (no group). */
const key = (map: string) => poolEntryKey({ group: "", map });

const entry = (
	map: string,
	offMissions: string[] = [],
	group = ""
): PoolMap => ({
	group,
	map,
	offMissions,
});
const names = (maps: PoolMap[]) => maps.map((m) => m.map).join(" ");
const ABCD = ["a", "b", "c", "d"].map((map) => entry(map));

const missions: MapPoolCatalog["missions"] = {
	mvm_x: [
		{ label: "One", name: "mvm_x_one", tier: "normal", waves: 6 },
		{ label: "Two", name: "mvm_x_two", tier: "expert", waves: 7 },
	],
};

const saved: PoolDraft = {
	categories: [],
	description: "",
	maps: [entry("mvm_x", ["mvm_x_one"]), entry("cp_y")],
	name: "MvM",
	type: "rotation",
};
const full = (map: string, group: string): PoolMap => ({
	group,
	map,
	note: "",
	off: false,
	offMissions: [],
	options: [],
});
const hub: PoolDraft = {
	categories: [{ name: "Vote" }],
	description: "",
	maps: [entry("cp_y", [], "Vote")],
	name: "Hub",
	type: "multimod",
};

describe("order", () => {
	test("move down, up, and past either end", () => {
		expect(names(moveItem(ABCD, 0, 2))).toBe("b c a d");
		expect(names(moveItem(ABCD, 3, 0))).toBe("d a b c");
		expect(names(moveItem(ABCD, 1, 99))).toBe("a c d b");
		expect(names(moveItem(ABCD, 1, -1))).toBe("b a c d");
		expect(names(moveItem(ABCD, 9, 0))).toBe("a b c d");
		expect(names(ABCD)).toBe("a b c d");
	});
});

describe("maps", () => {
	test("new maps go to the end; known and unusable names are skipped", () => {
		const next = addMaps(saved.maps, ["CP_Y", "pl_z", "pl_z", "../cfg"]);
		expect(next).toEqual([...saved.maps, entry("pl_z")]);
		expect(names(removeMap(next, key("cp_y")))).toBe("mvm_x pl_z");
	});

	test("missions switch on and off per map", () => {
		const off = switchMissions(saved.maps, key("mvm_x"), ["mvm_x_two"], false);
		expect(off[0]?.offMissions).toEqual(["mvm_x_one", "mvm_x_two"]);
		expect(off[1]).toEqual(entry("cp_y"));
		const on = switchMissions(
			off,
			key("mvm_x"),
			["MVM_X_ONE", "mvm_x_two"],
			true
		);
		expect(on[0]?.offMissions).toEqual([]);
	});

	test("to pick from: the library and MvM maps, without those in the pool", () => {
		const library = ["pl_z", "CP_Y", "ctf_a"];
		expect(mapsToAdd({ library, missions }, [entry("cp_y")])).toEqual([
			"ctf_a",
			"mvm_x",
			"pl_z",
		]);
		expect(mapsToAdd({ library, missions }, saved.maps)).toEqual([
			"ctf_a",
			"pl_z",
		]);
	});
});

describe("saving", () => {
	test("only what changed is sent", () => {
		expect(draftChanges({ ...saved, name: " MvM " }, saved)).toEqual({});
		expect(draftChanges({ ...saved, name: "Casual" }, saved)).toEqual({
			name: "Casual",
		});
		const maps = moveItem(saved.maps, 0, 1);
		expect(draftChanges({ ...saved, maps }, saved)).toEqual({ maps });
	});

	test("the order missions were switched off in is no change", () => {
		const a = { ...saved, maps: [entry("mvm_x", ["p", "q"])] };
		const b = { ...saved, maps: [entry("mvm_x", ["q", "p"])] };
		expect(draftChanges(a, b)).toEqual({});
	});

	test("says why a draft cannot be saved", () => {
		expect(draftProblem(saved, missions)).toBeNull();
		expect(draftProblem({ ...saved, name: "  " }, missions)).toBe(
			"Give the pool a name."
		);
		const maps = switchMissions(saved.maps, key("mvm_x"), ["mvm_x_two"], false);
		expect(draftProblem({ ...saved, maps }, missions)).toBe(
			"Keep at least one mission on for mvm_x, or remove the map."
		);
	});
});

describe("saving a Multi-Mod pool", () => {
	test("a pool from before the kinds is a rotation", () => {
		const { maps, name } = saved;
		const pool = {
			description: "",
			id: "p",
			mapCount: 2,
			maps,
			name,
			revision: 1,
			serverIds: [],
			updatedAt: null,
		};
		expect(draftOf(pool)).toEqual(saved);
	});

	test("maps and categories are sent with every field", () => {
		const maps = [{ ...entry("cp_y", [], "Vote"), off: true }];
		expect(draftChanges({ ...hub, maps }, hub)).toEqual({
			maps: [{ ...full("cp_y", "Vote"), off: true }],
		});
		const categories = [{ name: "Vote", note: "For Friday" }];
		expect(draftChanges({ ...hub, categories }, hub)).toEqual({
			categories: [
				{ name: "Vote", note: "For Friday", off: false, options: [] },
			],
		});
	});

	test("a field that is not there is the same as an empty one", () => {
		const maps = hub.maps.map((map) => ({ ...map, note: "", options: [] }));
		expect(draftChanges({ ...hub, maps }, hub)).toEqual({});
	});

	test("another kind sends everything, even maps that stay", () => {
		const { maps } = saved;
		expect(draftChanges({ ...saved, type: "multimod" }, saved)).toEqual({
			categories: [],
			maps: maps.map((map) => ({ ...full(map.map, ""), ...map })),
			type: "multimod",
		});
	});

	test("a map put on hold later does not stop a new name", () => {
		const held = { ...saved, maps: [entry("mvm_ma_ep7_3_v3")] };
		expect(draftProblem({ ...held, name: "New" }, missions, held)).toBeNull();
		const maps = [...held.maps, entry("cp_y")];
		expect(draftProblem({ ...held, maps }, missions, held)).toContain(
			"on hold"
		);
	});

	test("a category has to be there, and only once", () => {
		expect(draftProblem(hub, missions)).toBeNull();
		expect(draftProblem({ ...hub, categories: [] }, missions)).toBe(
			"cp_y is in the category Vote, which the pool does not have."
		);
	});
});
