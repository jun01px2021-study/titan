import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

const SRC = join(import.meta.dir, "../..");
/** A `srcSet` on an element, or mapSources, which gives one. */
const HAS_SRC_SET = /\bsrcSet=|\.\.\.mapSources\(/;
const SETTLED = /<Settled[\s>]/;
/** Opened by itself in the game, never reached from another page. */
const ALONE = new Set(["components/ingame/welcome.tsx"]);

// Chrome never lets go of such a picture, nor of the page it was made for,
// when React makes that page and then does not put it in (#1819).
test("every picture with a srcSet is inside a <Settled>", () => {
	const files = [...new Glob("**/*.tsx").scanSync(SRC)]
		.map((file) => file.replaceAll("\\", "/"))
		.filter((file) => !(file.includes(".test.") || ALONE.has(file)));
	expect(files.length).toBeGreaterThan(1000);
	const open = files.filter((file) => {
		const text = readFileSync(join(SRC, file), "utf8");
		return HAS_SRC_SET.test(text) && !SETTLED.test(text);
	});
	expect(open).toEqual([]);
});
