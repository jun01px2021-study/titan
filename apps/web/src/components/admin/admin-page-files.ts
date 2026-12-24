// Reads the staff console's pages from their source, for the checks on them:
// admin-containers.test.ts (one width) and admin-page-names.test.ts (one name).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { Glob } from "bun";

export const SRC = join(import.meta.dir, "../..");
export const PAGES = join(SRC, "app/(admin)/admin");
const SITE = join(SRC, "../../../packages/site/src");
const MAX_DEPTH = 4;

const JSX_NAME = /<([A-Z]\w*)/g;
const IMPORTS = /import\s+(?:type\s+)?([^;"]+?)\s+from\s+"([^"]+)"/g;
const LAZY = /const\s+(\w+)\s*=\s*dynamic\([\s\S]*?import\(\s*"([^"]+)"/g;
const NAMES = /\w+/g;

function resolve(from: string, spec: string): string | null {
	const bases = spec.startsWith("@/")
		? [join(SRC, spec.slice(2)), join(SITE, spec.slice(2))]
		: [join(dirname(from), spec)];
	if (!(spec.startsWith("@/") || spec.startsWith("."))) {
		return null;
	}
	for (const base of bases) {
		for (const end of [".tsx", "/index.tsx"]) {
			if (existsSync(base + end)) {
				return base + end;
			}
		}
	}
	return null;
}

/** The files of the components a file renders. */
function rendered(file: string, source: string): string[] {
	const used = new Set([...source.matchAll(JSX_NAME)].map((m) => m[1]));
	const files: string[] = [];
	for (const [, names = "", spec = ""] of [
		...source.matchAll(IMPORTS),
		...source.matchAll(LAZY),
	]) {
		const isUsed = [...names.matchAll(NAMES)].some((m) => used.has(m[0]));
		const path = isUsed ? resolve(file, spec) : null;
		if (path) {
			files.push(path);
		}
	}
	return files;
}

/**
 * The files, from the page down, that first hold what is looked for. All a
 * page draws sits below it, so the first level that has it is the page's own.
 */
export function firstFiles(
	page: string,
	holds: (source: string) => boolean
): string[] {
	let level = [page];
	const seen = new Set<string>();
	for (let depth = 0; depth <= MAX_DEPTH; depth += 1) {
		const found = level.filter((f) => holds(readFileSync(f, "utf8")));
		if (found.length > 0) {
			return found;
		}
		const next = level.flatMap((f) => rendered(f, readFileSync(f, "utf8")));
		for (const file of level) {
			seen.add(file);
		}
		level = [...new Set(next)].filter((file) => !seen.has(file));
	}
	return [];
}

/** The opening tags a (global) pattern finds, attributes included. */
export function openingTags(source: string, tags: RegExp): string[] {
	return [...source.matchAll(tags)].map((match) => {
		let depth = 0;
		let end = match.index;
		while (end < source.length) {
			const char = source[end];
			if (char === "{") {
				depth += 1;
			} else if (char === "}") {
				depth -= 1;
			} else if (char === ">" && depth === 0) {
				break;
			}
			end += 1;
		}
		return source.slice(match.index, end);
	});
}

/** Every staff page that draws something; a redirect has nothing to check. */
export const pages = [...new Glob("**/page.tsx").scanSync(PAGES)]
	.map((path) => join(PAGES, path))
	.filter((path) => readFileSync(path, "utf8").match(JSX_NAME) !== null)
	.sort();

/** A page's path inside the console, as `servers/logs/page.tsx`. */
export const pageName = (path: string) =>
	relative(PAGES, path).replaceAll("\\", "/");
