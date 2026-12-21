/**
 * Readers behind the supported-ID reference (scripts/game/docs-gen-ids.ts):
 * titan plugin sources, the plugin data tables, the TF2 condition snapshot and
 * the JSDoc of the game contract. Every list comes from a file of the repo, so
 * `bun run docs:gen --check` goes red when one changes without the docs.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { toPosix } from "../lib/posix-path";
import { ROOT, SCRIPTING } from "./plugin-deps";

const CRLF_RE = /\r\n/gu;

/** A text file with LF line breaks, whatever the checkout wrote. */
export const readText = (path: string): string =>
	readFileSync(path, "utf8").replace(CRLF_RE, "\n");

/* ------------------------------ plugin sources ----------------------------- */

export interface PluginFile {
	/** Source with comments blanked out. */
	code: string;
	/** Repo-relative path. */
	path: string;
	/** `titan-x` for its own files, the include path for shared includes. */
	plugin: string;
	/** Source as written (for `#define` comments). */
	raw: string;
}

const SP_FILE_RE = /\.(?:sp|inc)$/u;
const SP_EXT_RE = /\.sp$/u;
const NOT_NEWLINE_RE = /[^\n]/gu;

function walk(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir).sort()) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) {
			out.push(...walk(full));
		} else if (SP_FILE_RE.test(name)) {
			out.push(full);
		}
	}
	return out;
}

/** Comments blanked out, strings and line breaks kept. */
export function blankComments(text: string): string {
	let out = "";
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (c === '"' || c === "'") {
			let j = i + 1;
			while (j < text.length && text[j] !== c && text[j] !== "\n") {
				j += text[j] === "\\" ? 2 : 1;
			}
			out += text.slice(i, j + 1);
			i = j + 1;
		} else if (c === "/" && text[i + 1] === "/") {
			while (i < text.length && text[i] !== "\n") {
				i += 1;
			}
		} else if (c === "/" && text[i + 1] === "*") {
			const end = text.indexOf("*/", i + 2);
			const stop = end === -1 ? text.length : end + 2;
			out += text.slice(i, stop).replace(NOT_NEWLINE_RE, " ");
			i = stop;
		} else {
			out += c;
			i += 1;
		}
	}
	return out;
}

let pluginFilesCache: PluginFile[] | null = null;

/** Every source file of the titan plugins and of the titan includes. */
export function pluginFiles(): PluginFile[] {
	if (pluginFilesCache) {
		return pluginFilesCache;
	}
	const files: PluginFile[] = [];
	const add = (full: string, plugin: string) => {
		const raw = readText(full);
		files.push({
			code: blankComments(raw),
			path: toPosix(full.slice(ROOT.length + 1)),
			plugin,
			raw,
		});
	};
	for (const name of readdirSync(SCRIPTING).sort()) {
		if (!name.startsWith("titan-")) {
			continue;
		}
		const full = join(SCRIPTING, name);
		if (statSync(full).isDirectory()) {
			for (const file of walk(full)) {
				add(file, name);
			}
		} else if (SP_EXT_RE.test(name)) {
			add(full, name.replace(SP_EXT_RE, ""));
		}
	}
	const include = join(SCRIPTING, "include", "titan");
	for (const file of walk(include)) {
		add(file, `include/titan/${toPosix(file.slice(include.length + 1))}`);
	}
	pluginFilesCache = files;
	return files;
}

/** Plugins (sorted) whose code matches `re` (global), by the match's group 1. */
export function usesBy(re: RegExp): Map<string, Set<string>> {
	const uses = new Map<string, Set<string>>();
	for (const file of pluginFiles()) {
		for (const m of file.code.matchAll(re)) {
			const key = m[1] ?? m[0];
			const set = uses.get(key) ?? new Set<string>();
			set.add(file.plugin);
			uses.set(key, set);
		}
	}
	return uses;
}

/* ------------------------------- data tables ------------------------------- */

const ESCAPE_RE = /\\(.)/gu;
const STRING_RE = /"((?:[^"\\]|\\.)*)"/gu;

/** The elements of `char name[][] = { "…", … };` or `int name[] = { 1, … };`. */
export function spArray(path: string, name: string): string[] {
	const text = blankComments(readText(join(ROOT, path)));
	const re = new RegExp(
		`\\b(?:char|int)\\s+${name}\\s*\\[\\]\\s*(?:\\[\\])?\\s*=\\s*\\{([^}]*)\\}`,
		"u"
	);
	const body = re.exec(text)?.[1];
	if (body === undefined) {
		throw new Error(`${path}: no array ${name}`);
	}
	if (body.includes('"')) {
		return [...body.matchAll(STRING_RE)].map((m) =>
			(m[1] ?? "").replace(ESCAPE_RE, "$1")
		);
	}
	return body
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

/** Two parallel arrays as rows; throws when their lengths differ. */
export function zipArrays(
	path: string,
	left: string,
	right: string
): [string, string][] {
	const a = spArray(path, left);
	const b = spArray(path, right);
	if (a.length !== b.length) {
		throw new Error(
			`${path}: ${left} has ${a.length} entries, ${right} ${b.length}`
		);
	}
	return a.map((x, i) => [x, b[i] ?? ""]);
}

/* ------------------------------ TF2 conditions ----------------------------- */

/** Snapshot of SourceMod's `TFCond` enum (refresh: docs-gen-ids.ts --tfcond). */
export const TFCOND_SNAPSHOT = "game/vendor/tf2-conditions.tsv";

export interface Condition {
	description: string;
	id: number;
	/** Every `TFCond_*` name of the id, the current one last. */
	names: string[];
}

const ENUM_RE = /\benum\s+TFCond\s*\{([^}]*)\}/u;
const MEMBER_RE = /^\s*(TFCond_\w+)\s*(?:=\s*(\d+))?\s*,?\s*(?:\/\/\s*(.*))?$/u;
const COMMENT_ID_RE = /^\d+\s*:?\s*/u;
const LINE_BREAK_RE = /\r?\n/u;

/** The `TFCond` enum of SourceMod's tf2.inc, with each member's comment. */
export function parseTfCondEnum(tf2inc: string): Condition[] {
	const body = ENUM_RE.exec(tf2inc)?.[1];
	if (body === undefined) {
		throw new Error("tf2.inc: no enum TFCond");
	}
	const byId = new Map<number, Condition>();
	let next = 0;
	for (const line of body.split(LINE_BREAK_RE)) {
		const m = MEMBER_RE.exec(line);
		if (!m) {
			continue;
		}
		const id = m[2] === undefined ? next : Number(m[2]);
		next = id + 1;
		const description = (m[3] ?? "").replace(COMMENT_ID_RE, "").trim();
		const row = byId.get(id) ?? { description: "", id, names: [] };
		row.names.push(m[1] ?? "");
		if (description !== "") {
			row.description = description;
		}
		byId.set(id, row);
	}
	if (byId.size === 0) {
		throw new Error("tf2.inc: enum TFCond has no members");
	}
	return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** The snapshot file: `#` comment lines, then `id<TAB>names<TAB>description`. */
export function renderTfCondSnapshot(
	conditions: Condition[],
	header: string[]
): string {
	const rows = conditions.map(
		(c) => `${c.id}\t${c.names.join(" ")}\t${c.description}`
	);
	return `${[...header.map((h) => `# ${h}`), ...rows].join("\n")}\n`;
}

export function readTfConditions(): Condition[] {
	const text = readText(join(ROOT, TFCOND_SNAPSHOT));
	return text
		.split("\n")
		.filter((line) => line !== "" && !line.startsWith("#"))
		.map((line) => {
			const [id = "", names = "", description = ""] = line.split("\t");
			return { description, id: Number(id), names: names.split(" ") };
		});
}

/* ------------------------------ contract JSDoc ----------------------------- */

const JSDOC_LINE_RE = /^\s*\/?\*+\/?\s?/u;

/** The `/** … *\/` comment right above `export const name` in a repo file. */
export function jsdocOf(path: string, name: string): string {
	const text = readText(join(ROOT, path));
	const at = text.search(new RegExp(`export const ${name}\\b`, "u"));
	if (at === -1) {
		throw new Error(`${path}: no export const ${name}`);
	}
	const before = text.slice(0, at).trimEnd();
	if (!before.endsWith("*/")) {
		throw new Error(`${path}: ${name} has no doc comment`);
	}
	const start = before.lastIndexOf("/**");
	return before
		.slice(start)
		.split("\n")
		.map((line) => line.replace(JSDOC_LINE_RE, "").replace("*/", "").trim())
		.filter(Boolean)
		.join(" ");
}

/* --------------------------------- law codes ------------------------------- */

export const LAW_CODES_PATH =
	"game/tf/addons/sourcemod/scripting/include/titan/law/codes.inc";

const LAW_DEFINE_RE = /^#define LAW_\w+ "([a-z0-9_]+)"$/gmu;
const LAW_MARK_RE = /^\/\/ law-(dead|dynamic): (.+)$/gmu;

export interface LawCodes {
	codes: string[];
	/** `dead` or `dynamic` per code, from the `// law-…:` lines. */
	marks: Map<string, "dead" | "dynamic">;
}

export function readLawCodes(): LawCodes {
	const text = readText(join(ROOT, LAW_CODES_PATH));
	const codes = [...text.matchAll(LAW_DEFINE_RE)].map((m) => m[1] ?? "");
	const marks = new Map<string, "dead" | "dynamic">();
	for (const m of text.matchAll(LAW_MARK_RE)) {
		for (const code of (m[2] ?? "").split(" ").filter(Boolean)) {
			marks.set(code, m[1] as "dead" | "dynamic");
		}
	}
	return { codes, marks };
}
