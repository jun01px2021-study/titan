// The include graph: how an include resolves, what it declares, and which
// files under scripting/include a listed plugin reaches.
import {
	existsSync,
	readdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { pathInside } from "../lib/posix-path";
import { INCLUDE, listedPlugins, ROOT, SCRIPTING } from "./plugin-deps-paths";

export interface Dependency {
	/** Extension file (`rip.ext`) or plugin file (`titan-api.smx`). */
	file: string;
	kind: "extension" | "plugin";
	name: string;
	required: boolean;
	/** Include that declares it. */
	via: string;
}

export const INCLUDE_RE =
	/^\s*#\s*(?:try)?include\s*(?<bracket>[<"])(?<name>[^>"]+)[>"]/u;
const EXT_RE =
	/public\s+Extension(?::|\s+)__ext_\w+\s*=\s*\{(?<body>[\s\S]*?)\}\s*;?/gu;
const PL_RE =
	/public\s+SharedPlugin(?::|\s+)__pl_\w+\s*=\s*\{(?<body>[\s\S]*?)\}\s*;?/gu;
const FIELD = (block: string, field: string) =>
	block.match(new RegExp(`${field}\\s*=\\s*"([^"]+)"`, "u"))?.[1] ?? "";

export function resolveInclude(
	from: string,
	bracket: string,
	name: string
): string | null {
	const candidates =
		bracket === '"'
			? [join(dirname(from), name), join(INCLUDE, name)]
			: [join(INCLUDE, name)];
	for (const base of candidates) {
		for (const file of [base, `${base}.inc`, `${base}.sp`]) {
			if (existsSync(file) && statSync(file).isFile()) {
				return file;
			}
		}
	}
	return null;
}

type Declared = Pick<Dependency, "file" | "kind" | "name">;

/** `public Extension __ext_*` / `public SharedPlugin __pl_*` of one file. */
export function declaredDependencies(text: string): Declared[] {
	const out: Declared[] = [];
	for (const m of text.matchAll(EXT_RE)) {
		out.push({
			kind: "extension",
			file: FIELD(m[1] ?? "", "file"),
			name: FIELD(m[1] ?? "", "name"),
		});
	}
	for (const m of text.matchAll(PL_RE)) {
		out.push({
			kind: "plugin",
			file: FIELD(m[1] ?? "", "file"),
			name: FIELD(m[1] ?? "", "name"),
		});
	}
	return out;
}

/* ------------------------- include reachability -------------------------- */

const SM_INCLUDES_TABLE = join(ROOT, "game/vendor/sourcemod-includes.json");
export const SM_PREFIX = "sm:";

interface SmInclude {
	deps: Declared[];
	/** Names of the files it includes (all `<…>`). */
	includes: string[];
}

/** The pinned compiler's include files (game/vendor/sourcemod-includes.json). */
export function sourcemodIncludeTable(): Record<string, SmInclude> {
	return (
		JSON.parse(readFileSync(SM_INCLUDES_TABLE, "utf8")) as {
			files: Record<string, SmInclude>;
		}
	).files;
}

/** File names of the pinned compiler's include dir. */
export function sourcemodIncludes(): Set<string> {
	return new Set(Object.keys(sourcemodIncludeTable()));
}

/** Describe a SourceMod include dir the way sourcemod-includes.json does. */
export function describeSourcemodIncludes(
	dir: string
): Record<string, SmInclude> {
	const files: Record<string, SmInclude> = {};
	for (const name of readdirSync(dir).sort()) {
		const text = readFileSync(join(dir, name), "latin1");
		const includes: string[] = [];
		for (const line of text.split("\n")) {
			const inc = line.match(INCLUDE_RE);
			if (inc && !includes.includes(inc[2] ?? "")) {
				includes.push(inc[2] ?? "");
			}
		}
		files[name] = { includes, deps: declaredDependencies(text) };
	}
	return files;
}

/** Every file under scripting/include, repo-relative to that dir. */
export function repoIncludes(dir = INCLUDE, prefix = ""): string[] {
	const out: string[] = [];
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const rel = prefix ? `${prefix}/${e.name}` : e.name;
		if (e.isDirectory()) {
			out.push(...repoIncludes(join(dir, e.name), rel));
		} else if (e.isFile()) {
			out.push(rel);
		}
	}
	return out.sort();
}

const withExtensions = (base: string) => [base, `${base}.inc`, `${base}.sp`];
const isFile = (p: string) => existsSync(p) && statSync(p).isFile();

/**
 * Resolve an include the way compile.sh's spcomp call does: a quoted name
 * next to the including file first, then the SourceMod include dir (`-i`
 * $SM_INCLUDE), then the repo's scripting/include. Returns the repo file, or
 * `sm:<name>` for the compiler's own include, or null.
 */
export function resolveCompiled(
	from: string,
	bracket: string,
	name: string,
	sm: Set<string>
): string | null {
	if (bracket === '"') {
		for (const f of withExtensions(join(dirname(from), name))) {
			if (isFile(f)) {
				return f;
			}
		}
	}
	for (const f of withExtensions(name)) {
		if (sm.has(f)) {
			return `${SM_PREFIX}${f}`;
		}
	}
	for (const f of withExtensions(join(INCLUDE, name))) {
		if (isFile(f)) {
			return f;
		}
	}
	return null;
}

/**
 * Repo include files (relative to scripting/include) that at least one
 * plugin of game/plugins.txt reaches through #include / #tryinclude.
 * Conditional includes count as reached (over-approximation).
 */
export function reachableIncludes(sm = sourcemodIncludes()): Set<string> {
	const seen = new Set<string>();
	const walk = (file: string) => {
		if (seen.has(file)) {
			return;
		}
		seen.add(file);
		for (const line of readFileSync(file, "latin1").split("\n")) {
			const inc = line.match(INCLUDE_RE);
			if (!inc) {
				continue;
			}
			const target = resolveCompiled(file, inc[1] ?? "<", inc[2] ?? "", sm);
			if (target && !target.startsWith(SM_PREFIX)) {
				walk(target);
			}
		}
	};
	for (const plugin of listedPlugins()) {
		walk(join(SCRIPTING, plugin));
	}
	// Repo files under scripting/include, relative to it with forward slashes.
	return new Set([...seen].flatMap((f) => pathInside(INCLUDE, f) ?? []));
}

/**
 * First-party interfaces (titan/*: the plugin APIs and the generated
 * titan/events/* of packages/game-contract) stay even while no listed plugin
 * includes one of them yet.
 */
const FIRST_PARTY_INCLUDE = /^titan\//u;

/** Files under scripting/include that no listed plugin compiles. */
export function unreachableIncludes(sm = sourcemodIncludes()): string[] {
	const reached = reachableIncludes(sm);
	return repoIncludes().filter(
		(f) => !(reached.has(f) || FIRST_PARTY_INCLUDE.test(f))
	);
}

export function mainIncludes(argv: string[]): never {
	const smIdx = argv.indexOf("--sm-include");
	let sm = sourcemodIncludes();
	let failed = false;
	if (smIdx !== -1) {
		const dir = argv[smIdx + 1] ?? "";
		const actual = describeSourcemodIncludes(dir);
		if (argv.includes("--write")) {
			const doc = {
				$comment:
					"Generated by `bun run game:includes --sm-include <compiler>/addons/sourcemod/scripting/include --write` from the pinned compiler (game/vendor/lock.json `compiler`): every SourceMod include file, the files it includes and the extensions/plugins it declares. compile.sh searches that dir BEFORE scripting/include; scripts/game/plugin-deps.ts walks it from this table. CI game / plugins checks it against the fetched SourceMod.",
				files: actual,
			};
			writeFileSync(SM_INCLUDES_TABLE, `${JSON.stringify(doc, null, 2)}\n`);
			sm = new Set(Object.keys(actual));
		} else if (
			JSON.stringify(actual) !== JSON.stringify(sourcemodIncludeTable())
		) {
			console.error(
				`game/vendor/sourcemod-includes.json does not describe ${dir}: rerun with --write`
			);
			failed = true;
		}
	}
	const unreachable = unreachableIncludes(sm);
	for (const f of unreachable) {
		console.error(
			`scripting/include/${f}: no plugin of game/plugins.txt includes it (move it to scripting/legacy/include)`
		);
	}
	if (failed || unreachable.length > 0) {
		process.exit(1);
	}
	console.log(
		`plugin-deps: all ${repoIncludes().length} files under scripting/include are reached by a listed plugin`
	);
	process.exit(0);
}
