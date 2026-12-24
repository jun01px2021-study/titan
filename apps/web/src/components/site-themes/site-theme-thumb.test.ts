/// <reference types="bun" />
// Every site theme on sale has its small picture (#1784): light enough for a
// menu row, and nothing in it runs, loads or needs a font.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SITE_THEMES } from "@hype/contracts/site-themes";

const STYLES = new URL(
	"../../../../../packages/ui/src/styles/site-themes/",
	import.meta.url
);
const PICTURES = new URL("../../../public/site-themes/", import.meta.url);
const NOT_STILL =
	/<(?:script|image|text|foreignObject|style|filter|animate)|href="(?!#)|\son\w+=/;
const MAX_BYTES = 12_000;

describe("site theme pictures", () => {
	test("a theme is listed as animated when its art moves, and only then", () => {
		for (const { animated, id } of SITE_THEMES) {
			const css = readFileSync(new URL(`${id}.css`, STYLES), "utf8");
			expect({ animated: css.includes("-motion:"), id }).toEqual({
				animated,
				id,
			});
		}
	});

	test("each theme has a light one", () => {
		for (const { id } of SITE_THEMES) {
			const svg = readFileSync(new URL(`${id}.svg`, PICTURES), "utf8");
			expect(svg).toContain('viewBox="0 0 320 200"');
			expect({ id, light: svg.length <= MAX_BYTES }).toEqual({
				id,
				light: true,
			});
			expect(svg).not.toMatch(NOT_STILL);
		}
	});
});
