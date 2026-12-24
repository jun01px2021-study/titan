/**
 * Required runtime dependencies of the titan plugins (game/plugins.txt) and
 * of the enabled vendored binaries (game/vendor/plugins.json).
 *
 * SourceMod refuses to load a plugin whose REQUIRED extension is not running
 * or whose REQUIRED library plugin is not loaded. A dependency is required
 * when its include (`public Extension __ext_*` / `public SharedPlugin __pl_*`)
 * is reached while `REQUIRE_EXTENSIONS` / `REQUIRE_PLUGIN` is defined (both
 * are defined by core.inc). This walks each plugin's include graph in source
 * order, tracking `#define` / `#undef` of those two symbols, and reports every
 * required dependency the pinned runtime does not provide:
 *   - extensions: the SourceMod build of game/vendor/lock.json (`sourcemod`)
 *     plus the extension artifacts vendor.sh installs (`ripext`, `tf2items`);
 *   - plugins (libraries): the titan plugins listed in game/plugins.txt, the
 *     enabled vendored .smx (their `libraries` in game/vendor/plugins.json)
 *     and the stock SourceMod plugins vendor.sh installs (`adminmenu`).
 *
 * Vendored binaries have no source: their `__ext_*` / `__pl_*` public
 * variables are read from the .smx itself (scripts/game/smx.ts), with the
 * `required` flag SourceMod checks at load time.
 *
 * Optional dependencies (included with the symbol undefined) are fine: the
 * plugin must then check LibraryExists / GetExtensionFileStatus before use.
 *
 *   bun scripts/game/plugin-deps.ts      # exit 1 when a plugin cannot load
 *   bun scripts/game/plugin-deps.ts --installed <tf-dir>
 *       # also: after `vendor.sh install <tf-dir>`, every lock.json install
 *       # path exists and the stock plugins it installed have their deps
 *   bun scripts/game/plugin-deps.ts --includes [--sm-include DIR [--write]]
 *       # exit 1 when a file under scripting/include is not reached by any
 *       # listed plugin (resolved in compile.sh's order); with --sm-include,
 *       # also when game/vendor/sourcemod-includes.json does not match it (--write: rewrite)
 *
 * Includes resolve like compile.sh's spcomp call: a quoted name next to the
 * including file, then the pinned compiler's include dir, then the repo's
 * scripting/include. The compiler's own includes are not in the repo:
 * game/vendor/sourcemod-includes.json records, per file, its includes and the
 * extensions/plugins it declares, so the walk needs no SourceMod checkout.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { toPosix } from "../lib/posix-path";
import {
	type Dependency,
	declaredDependencies,
	INCLUDE_RE,
	mainIncludes,
	resolveCompiled,
	SM_PREFIX,
	sourcemodIncludeTable,
} from "./plugin-deps-includes";
import {
	listedPlugins,
	ROOT,
	SCRIPTING,
	VENDORED_PLUGINS,
} from "./plugin-deps-paths";
import {
	isProvided,
	type Lock,
	providedExtensions,
	providedPlugins,
	stockPlugins,
	vendoredPlugins,
} from "./plugin-deps-provided";
import { readSmx } from "./smx";
import { vendoredDeps } from "./vendored-record";

export {
	type Dependency,
	describeSourcemodIncludes,
	reachableIncludes,
	repoIncludes,
	resolveCompiled,
	resolveInclude,
	sourcemodIncludes,
	sourcemodIncludeTable,
	unreachableIncludes,
} from "./plugin-deps-includes";
export {
	listedPlugins,
	ROOT,
	SCRIPTING,
	VENDORED_PLUGINS,
} from "./plugin-deps-paths";
export {
	providedExtensions,
	providedPlugins,
	stockPlugins,
	type VendoredPlugin,
	vendoredPlugins,
} from "./plugin-deps-provided";

export interface PluginDeps {
	deps: Dependency[];
	plugin: string;
}
const DEFINE_RE =
	/^\s*#\s*(?<directive>define|undef)\s+(?<name>REQUIRE_EXTENSIONS|REQUIRE_PLUGIN)\b/u;

/** Walk one plugin's include graph (each file once, like spcomp). */
export function pluginDependencies(pluginSource: string): Dependency[] {
	const state = { ext: true, pl: true };
	const seen = new Set<string>();
	const deps: Dependency[] = [];
	const sm = sourcemodIncludeTable();
	const smNames = new Set(Object.keys(sm));

	const walk = (file: string) => {
		if (seen.has(file)) {
			return;
		}
		seen.add(file);
		if (file.startsWith(SM_PREFIX)) {
			const name = file.slice(SM_PREFIX.length);
			const entry = sm[name];
			for (const d of entry?.deps ?? []) {
				deps.push({
					...d,
					required: d.kind === "extension" ? state.ext : state.pl,
					via: file,
				});
			}
			for (const inc of entry?.includes ?? []) {
				const target = resolveCompiled(file, "<", inc, smNames);
				if (target) {
					walk(target);
				}
			}
			return;
		}
		const text = readFileSync(file, "latin1");
		const rel = toPosix(file.slice(SCRIPTING.length + 1));
		for (const d of declaredDependencies(text)) {
			deps.push({
				...d,
				required: d.kind === "extension" ? state.ext : state.pl,
				via: rel,
			});
		}
		for (const line of text.split("\n")) {
			const def = line.match(DEFINE_RE);
			if (def) {
				const on = def[1] === "define";
				if (def[2] === "REQUIRE_EXTENSIONS") {
					state.ext = on;
				} else {
					state.pl = on;
				}
				continue;
			}
			const inc = line.match(INCLUDE_RE);
			if (inc) {
				const target = resolveCompiled(
					file,
					inc[1] ?? "<",
					inc[2] ?? "",
					smNames
				);
				if (target) {
					walk(target);
				}
			}
		}
	};
	walk(join(SCRIPTING, pluginSource));
	return deps;
}

/** Required dependencies of every listed plugin the runtime does not provide. */
export function missingDependencies(): (Dependency & { plugin: string })[] {
	const extensions = providedExtensions();
	const plugins = providedPlugins();
	const missing: (Dependency & { plugin: string })[] = [];
	for (const plugin of listedPlugins()) {
		for (const dep of pluginDependencies(plugin)) {
			if (dep.required && !isProvided(dep, extensions, plugins)) {
				missing.push({ ...dep, plugin });
			}
		}
	}
	return missing;
}

/**
 * Required dependencies of every ENABLED vendored .smx (read from the
 * bytecode, or its record: vendored-record.ts) the runtime does not provide.
 */
export function missingVendoredDependencies(
	dir = VENDORED_PLUGINS,
	manifest = vendoredPlugins()
): (Dependency & { plugin: string })[] {
	const extensions = providedExtensions();
	const plugins = providedPlugins();
	const missing: (Dependency & { plugin: string })[] = [];
	for (const entry of manifest) {
		if (!entry.enabled) {
			continue;
		}
		for (const dep of vendoredDeps(entry, dir)) {
			if (dep.required && !isProvided(dep, extensions, plugins)) {
				missing.push({
					file: dep.file,
					kind: dep.kind,
					name: dep.name,
					plugin: entry.path,
					required: true,
					via: `${entry.path} (${dep.symbol})`,
				});
			}
		}
	}
	return missing;
}

/**
 * Checks a `vendor.sh install` result: every `install` path of lock.json
 * exists, and every stock plugin it installed has its required deps.
 */
export function checkInstalled(tf: string): string[] {
	const lock = JSON.parse(
		readFileSync(join(ROOT, "game/vendor/lock.json"), "utf8")
	) as Lock;
	const problems: string[] = [];
	for (const [name, artifact] of Object.entries(lock.artifacts)) {
		for (const path of artifact?.install ?? []) {
			if (!existsSync(join(tf, path))) {
				problems.push(`${name}: ${path} was not installed`);
			}
		}
	}
	const extensions = providedExtensions();
	const plugins = providedPlugins();
	for (const stock of stockPlugins()) {
		const file = join(tf, "addons/sourcemod/plugins", stock);
		if (!existsSync(file)) {
			continue; // reported above
		}
		for (const dep of readSmx(readFileSync(file)).deps) {
			if (dep.required && !isProvided(dep, extensions, plugins)) {
				problems.push(
					`${stock}: requires ${dep.kind} ${dep.name} (${dep.file})`
				);
			}
		}
	}
	return problems;
}

if (import.meta.main && process.argv.includes("--includes")) {
	mainIncludes(process.argv.slice(2));
}

if (import.meta.main) {
	const installedAt = process.argv.indexOf("--installed");
	if (installedAt !== -1) {
		const tf = process.argv[installedAt + 1] ?? "";
		const problems = checkInstalled(tf);
		for (const p of problems) {
			console.error(`plugin-deps --installed: ${p}`);
		}
		if (problems.length > 0) {
			process.exit(1);
		}
		console.log(`plugin-deps: runtime installed in ${tf} is complete`);
	}
	const missing = [...missingDependencies(), ...missingVendoredDependencies()];
	for (const m of missing) {
		console.error(
			`${m.plugin}: requires ${m.kind} ${m.name} (${m.file}, via ${m.via}), which the pinned runtime does not provide`
		);
	}
	if (missing.length > 0) {
		process.exit(1);
	}
	console.log(
		`plugin-deps: ${listedPlugins().length} titan plugins and ${vendoredPlugins().filter((v) => v.enabled).length} enabled vendored plugins, every required dependency is provided`
	);
}
