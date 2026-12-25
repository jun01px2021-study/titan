import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

const SRC = join(import.meta.dir, "../..");
const SHARED = join(SRC, "../../../packages/site/src");
/** A `srcSet` on an element, or mapSources, which gives one. */
const HAS_SRC_SET = /\bsrcSet=|\.\.\.mapSources\(/;
const SETTLED = /<Settled[\s>]/;
/** Opened by itself in the game, never reached from another page. */
const ALONE = new Set(["components/ingame/welcome.tsx"]);

// Chrome never lets go of such a picture, nor of the page it was made for,
// when React makes that page and then does not put it in (#1819).
test("every picture with a srcSet is inside a <Settled>", () => {
	const files = [SRC, SHARED]
		.flatMap((root) =>
			[...new Glob("**/*.tsx").scanSync(root)].map((file) => ({
				file: file.replaceAll("\\", "/"),
				root,
			}))
		)
		.filter(({ file }) => !(file.includes(".test.") || ALONE.has(file)));
	expect(files.length).toBeGreaterThan(1000);
	const open = files.filter(({ file, root }) => {
		const text = readFileSync(join(root, file), "utf8");
		return HAS_SRC_SET.test(text) && !SETTLED.test(text);
	});
	expect(open.map(({ file }) => file)).toEqual([]);
});
