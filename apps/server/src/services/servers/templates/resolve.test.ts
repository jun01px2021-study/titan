// The rules of a server template (titantf/titan#690, #1746): its pool wins over
// the server's own, a later level decides whether a plugin is off, and the game
// reads per map only what a game mode or a map line says about plugins.
import { describe, expect, test } from "bun:test";
import type { ResolvedValue } from "@hype/contracts/staff-server-configs";

import {
	currentConfigs,
	offPlugins,
	type PluginLevels,
	poolOf,
} from "./resolve";

const REF = { id: "0123456789abcdef01234567", name: "MvM", revision: 4 };

describe("poolOf", () => {
	test("the template's pool wins over the server's own", () => {
		expect(poolOf("own", { plugins: [], poolId: "tpl" })).toBe("tpl");
	});

	test("a template without a pool, or no template, keeps the server's own", () => {
		expect(poolOf("own", { plugins: [], poolId: null })).toBe("own");
		expect(poolOf("own", null)).toBe("own");
		expect(poolOf(null, null)).toBeNull();
		expect(poolOf(undefined, undefined)).toBeNull();
	});
});

describe("offPlugins", () => {
	const plugin = (name: string, on: boolean) => ({ name, on });
	const off = (levels: Partial<PluginLevels>) =>
		offPlugins({ all: [], own: [], server: [], template: [], ...levels }).map(
			({ file, from }) => [file, from]
		);

	test("each file once, with the level that has it off", () => {
		expect(
			off({
				all: [plugin("rtd", false), plugin("nextmap", false)],
				server: [plugin("admin/basebans", false)],
				template: [plugin("RTD", false), plugin("funcommands", true)],
			})
		).toEqual([
			["rtd.smx", "template"],
			["nextmap.smx", "all"],
			["admin/basebans.smx", "server"],
		]);
	});

	test("a later level puts a plugin back on", () => {
		expect(
			off({
				all: [plugin("rtd", false), plugin("nextmap", false)],
				server: [plugin("FunCommands", true)],
				template: [plugin("rtd", true), plugin("funcommands", false)],
			})
		).toEqual([["nextmap.smx", "all"]]);
	});

	test("never a core plugin, never a file below disabled/", () => {
		const names = ["titan-api", "Titan-Server", "Disabled/goomba"];
		expect(
			off({
				all: names.map((name) => plugin(name, false)),
				own: ["titan-api.smx", "x.smx"],
				server: names.map((name) => plugin(name, false)),
				template: names.map((name) => plugin(name, false)),
			})
		).toEqual([["x.smx", "server"]]);
	});

	test("a server on no template has All servers and its exceptions", () => {
		expect(
			off({
				all: [plugin("rtd", false)],
				own: ["x.smx", "y.smx"],
				server: [plugin("x", true), plugin("nextmap", false)],
			})
		).toEqual([
			["rtd.smx", "all"],
			["y.smx", "server"],
			["nextmap.smx", "server"],
		]);
	});
});

describe("currentConfigs", () => {
	const value = (
		from: ResolvedValue["from"],
		name: string,
		v: string
	): ResolvedValue => ({ from, name, replaced: [], value: v });

	test("every setting; plugins only from a game mode or a map line", () => {
		expect(
			currentConfigs(
				{
					plugins: [
						value("all", "disabled/rtd", "on"),
						value("template", "nextmap", "off"),
						value("pack", "disabled/goomba", "on"),
						value("server", "funcommands", "off"),
						value("map", "disabled/vsh", "off"),
					],
					settings: [
						value("all", "mp_timelimit", "60"),
						value("template", "sv_gravity", "800"),
						value("map", "tf_bot_quota", ""),
					],
				},
				REF
			)
		).toEqual({
			plugins: [
				{ name: "disabled/goomba", on: true },
				{ name: "disabled/vsh", on: false },
			],
			settings: [
				{ name: "mp_timelimit", value: "60" },
				{ name: "sv_gravity", value: "800" },
				{ name: "tf_bot_quota", value: "" },
			],
			template: REF,
		});
	});

	test("nothing set and no template", () => {
		expect(currentConfigs({ plugins: [], settings: [] }, null)).toEqual({
			plugins: [],
			settings: [],
			template: null,
		});
	});
});
