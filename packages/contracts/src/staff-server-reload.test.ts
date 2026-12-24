// A reload goes to a live server's console, so a name may never bring a second
// command with it (titantf/titan#1076).
import { describe, expect, test } from "bun:test";

import {
	cleanCfg,
	RELOAD_COMMANDS_MAX,
	reloadCommands,
	reloadProblem,
} from "./staff-server-reload";

const parts = { cfg: "", phrases: false, plugin: "" };

describe("reloadCommands", () => {
	test("phrases, then the plugin, then the config", () => {
		const commands = reloadCommands({
			cfg: "cfg/sourcemod/rocket",
			phrases: true,
			plugin: "dodgeball/rocket.smx",
		});
		expect(commands).toEqual([
			"sm_reload_translations",
			"sm plugins reload dodgeball/rocket",
			"sm_execcfg sourcemod/rocket.cfg",
		]);
		expect(commands).toHaveLength(RELOAD_COMMANDS_MAX);
	});

	test("only what was asked", () => {
		expect(reloadCommands({ ...parts, plugin: " rocket " })).toEqual([
			"sm plugins reload rocket",
		]);
		expect(reloadCommands({ ...parts, phrases: true })).toEqual([
			"sm_reload_translations",
		]);
	});
});

describe("cleanCfg", () => {
	test("a path as staff may paste it", () => {
		expect(cleanCfg("\\cfg\\sourcemod\\rocket.cfg")).toBe(
			"sourcemod/rocket.cfg"
		);
		expect(cleanCfg("  ")).toBe("");
	});
});

describe("reloadProblem", () => {
	test("nothing to reload", () => {
		expect(reloadProblem(parts)).toContain("Pick a plugin");
		expect(reloadProblem({ ...parts, phrases: true })).toBeNull();
	});

	test("no second command, no way out of the folder", () => {
		for (const plugin of ["rocket; quit", 'a"b', "../rocket", "a\nquit"]) {
			expect(reloadProblem({ ...parts, plugin })).toContain("not a plugin");
		}
		for (const cfg of ["a; quit", "../server.cfg", "a b.cfg", "a\nquit"]) {
			expect(reloadProblem({ ...parts, cfg })).toContain("not a config");
		}
		expect(
			reloadProblem({ ...parts, cfg: "server.cfg", plugin: "rocket" })
		).toBeNull();
	});
});
