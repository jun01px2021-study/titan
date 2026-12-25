/// <reference types="bun" />

/**
 * Text on a state colour is readable in light and dark. `--success`,
 * `--warning` and `--destructive` are dark in light mode and light in dark
 * mode, so fixed white or black ink fails in one of the two (white on
 * `bg-success` is 2.3 to 1 in dark mode). If this fails: use
 * `text-background`, which turns with the mode.
 */

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SOURCE_FILE = /(?<!\.test)\.tsx?$/;
const CLASS_TEXT = /"[^"\n]*"/g;
const STATE_FILL = /(?<![\w:-])bg-(?:success|warning|destructive)(?![\w/-])/;
const FIXED_INK = /(?<![\w:-])text-(?:white|black)(?![\w/-])/;

const fixedInk = (code: string): string[] =>
	(code.match(CLASS_TEXT) ?? []).filter(
		(text) => STATE_FILL.test(text) && FIXED_INK.test(text)
	);

describe("ink on a state colour", () => {
	test("the pattern sees white on a solid fill, not on a tint", () => {
		expect(fixedInk('"rounded bg-success text-white"')).toHaveLength(1);
		expect(fixedInk('"bg-warning text-[10px] text-black"')).toHaveLength(1);
		expect(fixedInk('"bg-success text-background"')).toEqual([]);
		expect(fixedInk('"bg-success/10 text-white"')).toEqual([]);
	});

	test("turns with light and dark mode", () => {
		const found = readdirSync(ROOT, { encoding: "utf8", recursive: true })
			.filter((name) => SOURCE_FILE.test(name))
			.map((name) => join(ROOT, name))
			.filter((path) => fixedInk(readFileSync(path, "utf8")).length > 0)
			.map((path) => relative(ROOT, path).replaceAll("\\", "/"));
		expect(found).toEqual([]);
	});
});
