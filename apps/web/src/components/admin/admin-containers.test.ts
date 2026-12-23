import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { Glob } from "bun";

/*
 * Every staff page sits in the site's page container (PageContainer, or
 * StaffPage around it) and sets no width of its own (#1665). A page that
 * really needs the whole window marks it with `data-shell-wide` and is named
 * here with the reason.
 */
const FULL_WIDTH: Record<string, string> = {};

const SRC = join(import.meta.dir, "../..");
const SITE = join(SRC, "../../../packages/site/src");
const PAGES = join(SRC, "app/(admin)/admin");
const MAX_DEPTH = 4;

const CONTAINER = /<(?:PageContainer|StaffPage)\b/;
const CONTAINER_TAGS = /<(?:PageContainer|StaffPage|HistoryView)\b/g;
const OWN_WIDTH = /\bmax-w-/;
const CENTRED_BOX = /["\s]mx-auto\b[^"]*\bmax-w-|\bmax-w-[^"]*\smx-auto\b/;
const WIDE = /\bdata-shell-wide\b/;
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

/** The files, from the page down, that hold its containers. */
function containerFiles(page: string): string[] {
	let level = [page];
	const seen = new Set<string>();
	for (let depth = 0; depth <= MAX_DEPTH; depth += 1) {
		const found = level.filter((f) => CONTAINER.test(readFileSync(f, "utf8")));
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

/** The opening tags of the containers in a file, attributes included. */
function containerTags(source: string): string[] {
	return [...source.matchAll(CONTAINER_TAGS)].map((match) => {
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

const pages = [...new Glob("**/page.tsx").scanSync(PAGES)]
	.map((path) => join(PAGES, path))
	// A page that only sends on to another address has nothing to hold.
	.filter((path) => readFileSync(path, "utf8").includes("<"))
	.filter((path) => {
		const source = readFileSync(path, "utf8");
		return source.match(JSX_NAME) !== null;
	})
	.sort();
const name = (path: string) => relative(PAGES, path).replaceAll("\\", "/");

describe("staff pages share the site's page container", () => {
	test("every page has one", () => {
		expect(pages.length).toBeGreaterThan(60);
		const missing = pages.filter((page) => containerFiles(page).length === 0);
		expect(missing.map(name)).toEqual([]);
	});

	test("no page sets its own width", () => {
		const own = pages.filter((page) =>
			[page, ...containerFiles(page)].some((file) => {
				const source = readFileSync(file, "utf8");
				return (
					containerTags(source).some((tag) => OWN_WIDTH.test(tag)) ||
					(file === page && CENTRED_BOX.test(source))
				);
			})
		);
		expect(own.map(name)).toEqual([]);
	});

	test("only a listed page takes the whole window", () => {
		const wide = pages.filter((page) =>
			[page, ...containerFiles(page)].some((file) =>
				WIDE.test(readFileSync(file, "utf8"))
			)
		);
		expect(wide.map(name)).toEqual(Object.keys(FULL_WIDTH).sort());
	});

	test("the console's page column is the site's", () => {
		for (const layout of ["app/(admin)/admin", "app/(site)"]) {
			const source = readFileSync(join(SRC, layout, "layout.tsx"), "utf8");
			expect(source).toContain("<ShellColumn");
			expect(source).toContain("<RailBalance");
			expect(source).toContain("SHELL_MEASURES");
		}
	});
});
