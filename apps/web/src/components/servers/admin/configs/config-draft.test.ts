// The unsaved state of the config editor: what a save sends, what it refuses,
// and how plugins, settings and the maps of a pack are edited.
import { describe, expect, test } from "bun:test";

import {
	addMap,
	addPart,
	type ConfigDraft,
	draftChanges,
	draftProblem,
	editPart,
	parseMatches,
	partOf,
	removeMap,
	removePlugin,
	removeSetting,
	setPlugin,
	setSetting,
} from "./config-draft";

const draft = (patch: Partial<ConfigDraft> = {}): ConfigDraft => ({
	description: "",
	maps: [],
	matches: ["vsh_*"],
	name: "VSH",
	plugins: [],
	settings: [],
	...patch,
});

describe("what a save sends", () => {
	test("only the fields that changed, names trimmed", () => {
		const saved = draft();
		expect(draftChanges(saved, saved)).toEqual({});
		expect(draftChanges(draft({ name: " VSH 2 " }), saved)).toEqual({
			name: "VSH 2",
		});
		const next = setSetting(saved, "mp_timelimit", "30");
		expect(draftChanges(next, saved)).toEqual({ settings: next.settings });
	});
});

describe("what a save refuses", () => {
	test("a pack needs a name, the other kinds do not", () => {
		expect(draftProblem(draft({ name: " " }), "pack")).toBe(
			"Give the game mode a name."
		);
		expect(draftProblem(draft({ matches: [], name: "" }), "server")).toBeNull();
	});

	test("the shared rules, as a sentence", () => {
		const bad = setSetting(draft(), "rcon_password", "x");
		expect(draftProblem(bad, "pack")).toBe(
			"rcon_password holds a secret. Keep it in the server's own file."
		);
		expect(draftProblem(draft(), "all")).toBe("Only a game mode has maps.");
	});
});

describe("plugins and settings", () => {
	test("a plugin is switched, added once and removed, case ignored", () => {
		let part = setPlugin(draft(), "disabled\\hub\\gamevoting.smx", true);
		expect(part.plugins).toEqual([
			{ name: "disabled/hub/gamevoting", on: true },
		]);
		part = setPlugin(part, "Disabled/Hub/Gamevoting", false);
		expect(part.plugins).toEqual([
			{ name: "disabled/hub/gamevoting", on: false },
		]);
		expect(removePlugin(part, "DISABLED/hub/gamevoting").plugins).toEqual([]);
	});

	test("a setting keeps its place when its value changes", () => {
		let part = setSetting(draft(), "mp_timelimit", "30");
		part = setSetting(part, "sv_gravity", "800");
		part = setSetting(part, "MP_TIMELIMIT", "20");
		expect(part.settings).toEqual([
			{ name: "mp_timelimit", value: "20" },
			{ name: "sv_gravity", value: "800" },
		]);
		expect(removeSetting(part, "sv_gravity").settings).toHaveLength(1);
	});

	test("a pasted file adds to what is there, its values win", () => {
		const part = setSetting(draft(), "mp_timelimit", "30");
		const next = addPart(part, {
			plugins: [{ name: "titan-mvm", on: true }],
			settings: [{ name: "mp_timelimit", value: "45" }],
		});
		expect(next.settings).toEqual([{ name: "mp_timelimit", value: "45" }]);
		expect(next.plugins).toEqual([{ name: "titan-mvm", on: true }]);
	});
});

describe("the maps of a pack", () => {
	test("an edit goes to the one map it is for", () => {
		let pack = addMap(draft(), "vsh_military_area");
		expect(addMap(pack, "VSH_military_area")).toBe(pack);
		const target = { map: "vsh_military_area" };
		pack = editPart(pack, target, (part) =>
			setSetting(part, "tf_arena_round_time", "300")
		);
		expect(pack.settings).toEqual([]);
		expect(partOf(pack, target).settings).toEqual([
			{ name: "tf_arena_round_time", value: "300" },
		]);
		expect(draftProblem(pack, "pack")).toBeNull();
		expect(removeMap(pack, "vsh_military_area").maps).toEqual([]);
	});

	test("a map outside the pack's names is refused", () => {
		const pack = addMap(draft(), "ph_office");
		expect(draftProblem(pack, "pack")).toBe(
			"ph_office is not one of this game mode's maps."
		);
	});

	test("the names of a pack, by comma, space or line", () => {
		expect(parseMatches("vsh_*, ff2_*\nvsh_*  arena_well")).toEqual([
			"vsh_*",
			"ff2_*",
			"arena_well",
		]);
	});
});
