// Reads a plugin's SourcePawn for the docs: its files, call arguments and literals.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { toPosix } from "../lib/posix-path";
import { resolveInclude, SCRIPTING } from "./plugin-deps";

/* --------------------------------- sources -------------------------------- */

const INCLUDE_RE =
	/^\s*#\s*(?:try)?include\s*(?<bracket>[<"])(?<name>[^>"]+)[>"]/u;
const VENDOR_INCLUDE = join(SCRIPTING, "include");
const TITAN_INCLUDE = join(VENDOR_INCLUDE, "titan");

export interface SourceFile {
	/** Comment-free text (string literals kept, line breaks kept). */
	code: string;
	/** Path relative to the scripting directory. */
	rel: string;
}

/** Remove // and block comments, keeping strings and line numbers intact. */
export function stripComments(text: string): string {
	let out = "";
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		const next = text[i + 1];
		if (c === '"' || c === "'") {
			let j = i + 1;
			while (j < text.length && text[j] !== c && text[j] !== "\n") {
				j += text[j] === "\\" ? 2 : 1;
			}
			out += text.slice(i, j + 1);
			i = j + 1;
		} else if (c === "/" && next === "/") {
			while (i < text.length && text[i] !== "\n") {
				i += 1;
			}
		} else if (c === "/" && next === "*") {
			const end = text.indexOf("*/", i + 2);
			const stop = end === -1 ? text.length : end + 2;
			out += text.slice(i, stop).replace(/[^\n]/gu, " ");
			i = stop;
		} else {
			out += c;
			i += 1;
		}
	}
	return out;
}

/**
 * The plugin's own source files in include order: the main file and every
 * file it includes, except the stock SourceMod / third-party includes (the
 * titan includes are kept; they declare natives, not commands).
 */
export function pluginSources(pluginSource: string): SourceFile[] {
	const seen = new Set<string>();
	const files: SourceFile[] = [];
	const walk = (file: string) => {
		if (seen.has(file)) {
			return;
		}
		seen.add(file);
		const text = readFileSync(file, "utf8");
		const own =
			!file.startsWith(VENDOR_INCLUDE) || file.startsWith(TITAN_INCLUDE);
		if (own) {
			files.push({
				code: stripComments(text),
				rel: toPosix(relative(SCRIPTING, file)),
			});
		}
		for (const line of text.split("\n")) {
			const inc = line.match(INCLUDE_RE);
			if (inc) {
				const target = resolveInclude(file, inc[1] ?? "<", inc[2] ?? "");
				if (target) {
					walk(target);
				}
			}
		}
	};
	walk(join(SCRIPTING, pluginSource));
	return files;
}

/* --------------------------------- parsing -------------------------------- */

/** Split a call's argument list (from just after `(`) at top-level commas. */
export function readArgs(
	code: string,
	start: number
): { args: string[]; end: number } {
	const args: string[] = [];
	let depth = 0;
	let current = "";
	let i = start;
	while (i < code.length) {
		const c = code[i] ?? "";
		if (c === '"' || c === "'") {
			let j = i + 1;
			while (j < code.length && code[j] !== c) {
				j += code[j] === "\\" ? 2 : 1;
			}
			current += code.slice(i, j + 1);
			i = j + 1;
			continue;
		}
		if (c === "(" || c === "[" || c === "{") {
			depth += 1;
		} else if (c === ")" || c === "]" || c === "}") {
			if (depth === 0) {
				args.push(current.trim());
				return { args, end: i + 1 };
			}
			depth -= 1;
		} else if (c === "," && depth === 0) {
			args.push(current.trim());
			current = "";
			i += 1;
			continue;
		}
		current += c;
		i += 1;
	}
	throw new Error("unterminated argument list");
}

const LITERAL_RE = /"(?<body>(?:[^"\\]|\\.)*)"/gu;
const ONLY_LITERALS_RE = /^\s*(?:"(?:[^"\\]|\\.)*"\s*)+$/u;

const ESCAPE_RE = /\\(?<char>.)/gu;
export const SP_EXT_RE = /\.sp$/u;

const unescapeLiteral = (s: string) => s.replace(ESCAPE_RE, "$1");

/** Value of a string-literal argument (adjacent literals joined), else null. */
export function literal(arg: string | undefined): string | null {
	if (!(arg && ONLY_LITERALS_RE.test(arg))) {
		return null;
	}
	return [...arg.matchAll(LITERAL_RE)]
		.map((m) => unescapeLiteral(m[1] ?? ""))
		.join("");
}

/** Every string literal of a block, unescaped. */
export const literalsOf = (block: string) =>
	[...block.matchAll(LITERAL_RE)].map((m) => unescapeLiteral(m[1] ?? ""));

export const lineOf = (code: string, index: number) =>
	code.slice(0, index).split("\n").length;
