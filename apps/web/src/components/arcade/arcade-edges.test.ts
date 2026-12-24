/// <reference types="bun" />
// Every page under /arcade has one back button (ArcadeBack, in the layout)
// and one column: the back button, the title and all cards share their left
// and right edge (#1760).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(import.meta.dir, "../..");
const ARCADE = join(SRC, "app/(site)/arcade");
const NARROW_CONTAINER = /<PageContainer[^>]*max-w-/;
const NARROW = /max-w-/;
/** The game after the back row; "+" misses it when JSON-LD sits between. */
const FLUSH_SIBLING = /~\s*\[data-page-flush\]/;
const FLUSH_NEXT = /\+\s*\[data-page-flush\]/;

const routes = readdirSync(ARCADE, { recursive: true })
	.map(String)
	.filter((file) => file.endsWith("page.tsx") || file.endsWith("layout.tsx"));

describe("arcade pages line up", () => {
	test("the pages are found", () => {
		expect(routes.length).toBeGreaterThan(15);
	});

	test.each(routes)("%s has no back link or width of its own", (file) => {
		const source = readFileSync(join(ARCADE, file), "utf8");
		expect(source).not.toContain("BackLink");
		expect(source).not.toMatch(NARROW_CONTAINER);
	});

	test("the back button is as wide as the page", () => {
		const source = readFileSync(
			join(SRC, "components/arcade/arcade-back.tsx"),
			"utf8"
		);
		expect(source).toContain("mx-auto w-full max-w-6xl px-4 pb-4 md:px-6");
		expect(source).toContain('data-page=""');
	});

	test("the row floats over a game that fills the page, with a script in between", () => {
		for (const file of [
			"arcade-back.tsx",
			"arcade-back.css",
			"fortune/fortune.css",
		]) {
			const source = readFileSync(join(SRC, "components/arcade", file), "utf8");
			expect(source).toMatch(FLUSH_SIBLING);
			expect(source).not.toMatch(FLUSH_NEXT);
		}
	});

	test("the comments card fills the page's column", () => {
		const source = readFileSync(
			join(SRC, "components/social/page-thread-body.tsx"),
			"utf8"
		);
		expect(source).not.toMatch(NARROW);
	});
});
