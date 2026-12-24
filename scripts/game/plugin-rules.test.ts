// Which plugins no switch takes off (titantf/titan#329): the lists of the
// website and the game are the same, they hold what the plugin sources need,
// and a feature flag only names a plugin that may go. Source pins for what the
// server does with the off list. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import {
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
	type FeatureFlagDefinition,
} from "../../packages/contracts/src/flag-registry";
import {
	isSwitchablePlugin,
	PLUGIN_CORE_FILES,
	PLUGIN_NEEDED_BY,
} from "../../packages/game-contract/src";
import {
	listedPlugins,
	pluginDependencies,
	ROOT,
	SCRIPTING,
	sourcemodIncludeTable,
	vendoredPlugins,
} from "./plugin-deps";
import { declaredDependencies } from "./plugin-deps-includes";
import { vendoredDeps } from "./vendored-record";

const CORE_LIST = /s_RulesCore\[\]\[\] = \{(?<files>[^}]*)\}/u;
const NEEDS_LIST = /s_RulesNeeds\[\]\[\] = \{(?<files>[^}]*)\}/u;
const QUOTED = /"(?<file>[^"]+)"/gu;
const INCLUDE = /^\s*#include\s+[<"](?<name>[^>"]+)[>"]/u;
const REQUIRE = /^\s*#(?<directive>define|undef)\s+REQUIRE_PLUGIN\b/u;
// An include that never writes this is optional for every plugin (titan/modes.inc).
const CAN_REQUIRE = /\brequired\s*=\s*1\b/u;
const SOURCE_END = /\.sp$/u;

const SERVER_PLUGINS = join(ROOT, "game/server/plugins");
const FOLDERS = [SERVER_PLUGINS, join(SERVER_PLUGINS, "umc")];
const INCLUDES = [
	...FOLDERS.map((folder) => join(folder, "include")),
	join(SCRIPTING, "include"),
];
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const source = (file: string) =>
	read(`game/tf/addons/sourcemod/scripting/titan-server/${file}`);
const RULES = source("plugin-rules.sp");
const PLUGINS = source("plugins.sp");

const listOf = (list: RegExp): string[] =>
	[...(RULES.match(list)?.groups?.files ?? "").matchAll(QUOTED)].map(
		(m) => m.groups?.file ?? ""
	);

/** The plugins an include of the servers' own plugins declares. */
function declaredBy(name: string): string[] {
	const inc = name.endsWith(".inc") ? name : `${name}.inc`;
	const file = INCLUDES.map((dir) => join(dir, inc)).find(existsSync);
	const text = file ? readFileSync(file, "latin1") : null;
	if (text !== null && !CAN_REQUIRE.test(text)) {
		return [];
	}
	const deps = text
		? declaredDependencies(text)
		: (sourcemodIncludeTable()[inc]?.deps ?? []);
	return deps.filter((d) => d.kind === "plugin").map((d) => d.file);
}

/** Whether the file a titan plugin's dependency comes from can make it required. */
const canRequire = (via: string) =>
	via.startsWith("sm:") ||
	CAN_REQUIRE.test(readFileSync(join(SCRIPTING, via), "latin1"));

/** What a plugin of game/server/plugins includes while REQUIRE_PLUGIN is defined. */
function requiredBy(text: string): string[] {
	const files: string[] = [];
	let required = true;
	for (const line of text.split("\n")) {
		const directive = line.match(REQUIRE)?.groups?.directive;
		if (directive) {
			required = directive === "define";
		}
		const name = line.match(INCLUDE)?.groups?.name;
		if (name && required) {
			files.push(...declaredBy(name));
		}
	}
	return files;
}

/** Every need the repo knows, as "needed <- plugin". */
function needs(): string[] {
	const out = new Set<string>();
	const add = (file: string, user: string) => {
		if (file && file !== user) {
			out.add(`${file} <- ${user}`);
		}
	};
	for (const plugin of listedPlugins()) {
		for (const dep of pluginDependencies(plugin)) {
			if (dep.kind === "plugin" && dep.required && canRequire(dep.via)) {
				add(dep.file, plugin.replace(SOURCE_END, ".smx"));
			}
		}
	}
	for (const folder of FOLDERS) {
		for (const name of readdirSync(folder)) {
			if (name.endsWith(".sp")) {
				const text = readFileSync(join(folder, name), "latin1");
				for (const file of requiredBy(text)) {
					add(file, name.replace(SOURCE_END, ".smx"));
				}
			}
		}
	}
	for (const entry of vendoredPlugins().filter((v) => v.enabled)) {
		for (const dep of vendoredDeps(entry)) {
			if (dep.kind === "plugin" && dep.required) {
				add(dep.file, basename(entry.path));
			}
		}
	}
	return [...out];
}

describe("the lists", () => {
	test("the game has the core plugins of the website", () => {
		expect(listOf(CORE_LIST)).toEqual([...PLUGIN_CORE_FILES]);
	});

	test("the game has the needed plugins of the website", () => {
		expect(listOf(NEEDS_LIST)).toEqual(
			Object.entries(PLUGIN_NEEDED_BY).flatMap(([file, users]) =>
				users.flatMap((user) => [file, user])
			)
		);
	});

	test("every plugin another one needs is core or in the list", () => {
		const known = needs();
		// The reading works: one of each kind of source.
		expect(known).toContain("titan-api.smx <- titan-tf2loadout.smx");
		expect(known).toContain("titan-law.smx <- titan-quests.smx");
		expect(known).toContain("nativevotes.smx <- mvm_speedmode.smx");
		expect(known).toContain("umc-core.smx <- umc-nominate.smx");
		const core: readonly string[] = PLUGIN_CORE_FILES;
		const missing = known.filter((need) => {
			const [file = "", user = ""] = need.split(" <- ");
			return !(core.includes(file) || PLUGIN_NEEDED_BY[file]?.includes(user));
		});
		expect(missing).toEqual([]);
	});
});

describe("feature flags", () => {
	test("a flag names a listed plugin that may be off and nothing needs", () => {
		const plugins = FEATURE_FLAG_KEYS.flatMap((key) => {
			const { plugin }: FeatureFlagDefinition = FEATURE_FLAGS[key];
			return plugin ? [plugin] : [];
		});
		expect(plugins).toContain("titan-tf2loadout");
		for (const plugin of plugins) {
			expect(listedPlugins()).toContain(`${plugin}.sp`);
			expect(isSwitchablePlugin(`${plugin}.smx`)).toBe(true);
			expect(PLUGIN_NEEDED_BY[`${plugin}.smx`]).toBeUndefined();
		}
	});
});

describe("the server", () => {
	test("keeps its last list unless a whole new one arrived", () => {
		const reader = PLUGINS.slice(PLUGINS.indexOf("bool Plugins_ReadOff("));
		const taken = reader.indexOf("s_PluginsOff = files;");
		expect(PLUGINS).toContain("if (httpStatus == 200 && root != null)");
		expect(reader.indexOf('!root.HasKey("off")')).toBeGreaterThan(-1);
		expect(reader.indexOf("if (!whole)")).toBeGreaterThan(-1);
		expect(taken).toBeGreaterThan(reader.indexOf("if (!whole)"));
		// Only there: no other answer empties the list.
		expect(PLUGINS).not.toContain("s_PluginsOff.Clear()");
		expect(PLUGINS.split("s_bPluginsWanted = true;").length).toBe(2);
	});

	test("leaves needed plugins on before it moves a file at the map end", () => {
		const end = PLUGINS.slice(PLUGINS.indexOf("void Plugins_OnMapEnd()"));
		const keep = end.indexOf("Rules_KeepNeeded(s_PluginsOff, next)");
		expect(keep).toBeGreaterThan(-1);
		expect(end.indexOf("Plugins_Move(file, true)")).toBeGreaterThan(keep);
	});

	test("setup.sh leaves a plugin that is off in plugins/disabled/", () => {
		expect(PLUGINS).toContain(
			'#define PLUGINS_MOVED "data/titan_plugins_moved.txt"'
		);
		const setup = read("game/server/setup.sh");
		const skip = setup.indexOf('cut -f1 "$SM/data/titan_plugins_moved.txt"');
		expect(skip).toBeGreaterThan(-1);
		expect(setup.indexOf('for f in "$SM"/plugins/*.smx')).toBeGreaterThan(skip);
	});
});
