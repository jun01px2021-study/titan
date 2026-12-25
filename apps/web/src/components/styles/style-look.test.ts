/// <reference types="bun" />
// How a copy is drawn with the styles its owner picked (#1678).
import { describe, expect, test } from "bun:test";
import type { ItemStyle, ItemStylesView } from "@hype/contracts/item-styles";
import {
	formatTitleGradient,
	TITAN_PLUS_GRADIENT,
} from "@hype/contracts/title-gradient";

import { drawnSpec } from "./drawn-spec";
import { pickStyle, wornTitleOf } from "./style-look";

const SWEEP = "sweep 7 FF6A88 FFD166 7CF2B0";
const PAINT = { key: "custom", spec: "pulse 6 6fa8ff C58BFF" };

const styles = (...picked: ItemStyle[]): ItemStylesView => ({
	level: 5,
	offered: ["level", "still", "quiet"],
	picked,
});

describe("the colours of a copy", () => {
	test("move until its owner picks still colours", () => {
		expect(drawnSpec({ function: SWEEP })).toBe(SWEEP);
		expect(drawnSpec({ function: SWEEP, styles: styles("level") })).toBe(SWEEP);
		expect(drawnSpec({ function: SWEEP, paint: PAINT })).toBe(PAINT.spec);
	});

	test("still: the first colour of the paint, else the rarity's", () => {
		const still = styles("still");
		expect(drawnSpec({ function: SWEEP, paint: PAINT, styles: still })).toBe(
			"6FA8FF"
		);
		expect(
			drawnSpec({ function: SWEEP, quality: "Mythic", styles: still })
		).toBe("FFD700");
	});

	test("one that never moved stays as it is", () => {
		expect(drawnSpec({ function: "ff8800", styles: styles("still") })).toBe(
			"ff8800"
		);
		expect(drawnSpec({ styles: styles("still") })).toBeUndefined();
	});
});

describe("picking a style", () => {
	test("keeps the picker's order, each style once", () => {
		const both = pickStyle(styles("still"), "level", true);
		expect(both?.picked).toEqual(["level", "still"]);
		expect(pickStyle(both, "level", true)?.picked).toEqual(["level", "still"]);
	});

	test("the default look takes it off again", () => {
		expect(pickStyle(styles("level", "quiet"), "level", false)).toEqual(
			styles("quiet")
		);
		expect(pickStyle(null, "level", true)).toBeNull();
	});
});

describe("the title a player wears with the copy", () => {
	const COPY = {
		function: SWEEP,
		name: "Title: Architect",
		quality: "Mythic",
		unusual: { id: 13, name: "Burning Flames" },
	};

	test("nothing picked: moving, with its effect, without a level", () => {
		expect(wornTitleOf({ ...COPY, styles: styles() })).toEqual({
			color: "FFD700",
			gradient: SWEEP,
			id: "",
			name: "Architect",
			unusual: COPY.unusual,
		});
	});

	test("everything picked: the level, one colour, no effect", () => {
		expect(
			wornTitleOf({ ...COPY, styles: styles("level", "still", "quiet") })
		).toEqual({ color: "FFD700", id: "", level: 5, name: "Architect" });
	});

	test("a role title moves by its key, a painted one by its paint", () => {
		const plus = { ...COPY, function: "9EFFEF", titleKey: "plus" };
		expect(wornTitleOf(plus).gradient).toBe(
			formatTitleGradient(TITAN_PLUS_GRADIENT)
		);
		expect(wornTitleOf({ ...plus, styles: styles("still") }).gradient).toBe(
			undefined
		);
		expect(
			wornTitleOf({ ...plus, paint: { key: "custom", spec: "FF8800" } })
		).toMatchObject({ color: "FF8800" });
	});
});
