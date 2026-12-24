// What the pinned runtime provides: extensions, plugins and their libraries.
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";

import { listedPlugins, ROOT } from "./plugin-deps-paths";

/**
 * Extensions shipped in the SourceMod runtime tarball pinned as `sourcemod`
 * in game/vendor/lock.json (addons/sourcemod/extensions, TF2 builds). `core`
 * is the `__ext_core` of core.inc.
 */
const SOURCEMOD_EXTENSIONS = new Set([
	"core",
	"bintools.ext",
	"clientprefs.ext",
	"dbi.mysql.ext",
	"dbi.pgsql.ext",
	"dbi.sqlite.ext",
	"dhooks.ext",
	"game.tf2.ext",
	"geoip.ext",
	"regex.ext",
	"sdkhooks.ext",
	"sdktools.ext",
	"topmenus.ext",
	"updater.ext",
	"webternet.ext",
]);

/** Libraries registered by the stock SourceMod plugins lock.json installs. */
const STOCK_LIBRARIES: Record<string, string[]> = {
	"adminmenu.smx": ["adminmenu"],
};

/** Extension files provided by the other runtime artifacts of lock.json. */
const ARTIFACT_EXTENSIONS: Record<string, string> = {
	ripext: "rip.ext",
	tf2items: "tf2items.ext",
};
const DIR_PREFIX = /^.*\//u;
const SP_EXT = /\.sp$/u;
const SMX_EXT = /\.smx$/u;

export function providedExtensions(): Set<string> {
	const lock = JSON.parse(
		readFileSync(join(ROOT, "game/vendor/lock.json"), "utf8")
	) as { artifacts: Record<string, unknown> };
	const out = new Set(SOURCEMOD_EXTENSIONS);
	for (const [artifact, file] of Object.entries(ARTIFACT_EXTENSIONS)) {
		if (artifact in lock.artifacts) {
			out.add(file);
		}
	}
	return out;
}

export interface Lock {
	artifacts: Partial<Record<string, { install?: string[] }>>;
}

export interface VendoredPlugin {
	enabled: boolean;
	libraries?: string[];
	path: string;
}

export function vendoredPlugins(): VendoredPlugin[] {
	return (
		JSON.parse(
			readFileSync(join(ROOT, "game/vendor/plugins.json"), "utf8")
		) as { plugins: VendoredPlugin[] }
	).plugins;
}

/** Stock SourceMod plugins installed by vendor.sh (lock.json `install`). */
export function stockPlugins(): string[] {
	const lock = JSON.parse(
		readFileSync(join(ROOT, "game/vendor/lock.json"), "utf8")
	) as Lock;
	return (lock.artifacts.sourcemod?.install ?? [])
		.filter((p) => p.endsWith(".smx"))
		.map((p) => basename(p));
}

/** Plugin files and library names a server installed per the runbook has. */
export function providedPlugins(): {
	files: Set<string>;
	libraries: Set<string>;
} {
	const files = new Set<string>();
	const libraries = new Set<string>();
	for (const p of listedPlugins()) {
		const file = p.replace(DIR_PREFIX, "").replace(SP_EXT, ".smx");
		files.add(file);
		libraries.add(file.replace(SMX_EXT, ""));
	}
	for (const v of vendoredPlugins()) {
		if (v.enabled) {
			files.add(basename(v.path));
			for (const lib of v.libraries ?? []) {
				libraries.add(lib);
			}
		}
	}
	for (const stock of stockPlugins()) {
		files.add(stock);
		for (const lib of STOCK_LIBRARIES[stock] ?? []) {
			libraries.add(lib);
		}
	}
	return { files, libraries };
}

export function isProvided(
	dep: { file: string; kind: "extension" | "plugin"; name: string },
	extensions: Set<string>,
	plugins: { files: Set<string>; libraries: Set<string> }
): boolean {
	if (dep.kind === "extension") {
		return extensions.has(dep.file);
	}
	// SourceMod resolves a SharedPlugin by its library name (RegPluginLibrary).
	return plugins.libraries.has(dep.name) || plugins.files.has(dep.file);
}
