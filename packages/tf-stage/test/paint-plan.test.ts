// The layers of a war paint, worked out from a small recipe.
import { describe, expect, test } from "bun:test";

import { hasPaint } from "../src/paint-kits";
import {
	type Layer,
	paintLayers,
	paintPictures,
	paintSchema,
} from "../src/paint-plan";

/** A recipe of one tree on the Scattergun (200), by the vars of its wears. */
const recipe = (tree: object, ...wears: Record<string, string>[]) =>
	paintSchema.parse({
		trees: [tree],
		v: 1,
		vars: { pattern: "Patterns\\Camo.tga" },
		weapons: {
			"200": { vars: {}, wears: wears.map((vars) => ({ tree: 0, vars })) },
		},
	});

const PICK = { kit: 290, weapon: 200, wear: 1 };

const laid = (
	tree: object,
	vars: Record<string, string> = {},
	team: "blu" | "red" = "red"
): Layer | null => paintLayers(recipe(tree, vars), PICK, team);

/** The numbers of a layer's move, without their signs. */
const moveOf = (layer: Layer | null): number[] =>
	layer && "move" in layer ? [...layer.move].map(Math.abs) : [];

describe("paintLayers", () => {
	test("a picture goes on by its variable, white and still by itself", () => {
		const layer = laid({ tex: "$pattern" });
		expect(layer).toMatchObject({
			kind: "picture",
			levels: [0, 1, 1],
			path: "patterns/camo",
		});
		expect(moveOf(layer)).toEqual([1, 0, 0, 0, 1, 0]);
	});

	test("levels count from 0 to 255, and white is black and the range", () => {
		const layer = laid({ black: "51", gamma: "2", range: "153", tex: "a" });
		expect(layer).toMatchObject({ levels: [0.2, 0.8, 0.5] });
	});

	test("a layer without a range is off: all of it white", () => {
		expect(laid({ black: "0", range: "0", tex: "a" })).toMatchObject({
			levels: [0, 0, 1],
		});
	});

	test("a number between two is the same each time", () => {
		const tree = { tex: "a", u: "0 1" };
		const layer = laid(tree);
		expect(layer).toEqual(laid(tree));
		const [, , across] = moveOf(layer);
		expect(across).toBeGreaterThan(0);
		expect(across).toBeLessThan(1);
	});

	test("each team has its own picture where the paint has two", () => {
		const tree = { blu: "sea", red: "fire", tex: "plain" };
		expect(laid(tree)).toMatchObject({ path: "fire" });
		expect(laid(tree, {}, "blu")).toMatchObject({ path: "sea" });
		expect(laid({ tex: "plain" }, {}, "blu")).toMatchObject({ path: "plain" });
	});

	test("the parts of a weapon are picked by number, 16 apart", () => {
		expect(
			laid({ groups: "$map", pick: ["16", "0", "240"] }, { map: "gun_groups" })
		).toEqual({ kind: "groups", path: "gun_groups", pick: [1, 15] });
	});

	test("a sticker is laid into its corners", () => {
		const layer = laid({
			bl: "0.5 1",
			on: { tex: "a" },
			stickers: [["skull", "1"]],
			tl: "0.5 0.5",
			tr: "1 0.5",
		});
		expect(layer).toMatchObject({ kind: "sticker", path: "skull" });
		expect(moveOf(layer)).toEqual([2, 0, 1, 0, 2, 1]);
	});

	test("a sticker with no place on the weapon is left off", () => {
		const parked = { bl: "0 0", tl: "0 0", tr: "0 0" };
		expect(
			laid({ ...parked, on: { tex: "a" }, stickers: [["skull", "1"]] })
		).toMatchObject({ kind: "picture", path: "a" });
	});

	test("the wear picks its own values", () => {
		const paint = recipe({ tex: "$dirt" }, { dirt: "none" }, { dirt: "mud" });
		const path = (wear: number) => paintLayers(paint, { ...PICK, wear }, "red");
		expect(path(1)).toMatchObject({ path: "none" });
		expect(path(2)).toMatchObject({ path: "mud" });
	});

	test("the weapon a class starts with is painted as its copy", () => {
		const paint = recipe({ tex: "a" }, {});
		expect(paintLayers(paint, { ...PICK, weapon: 13 }, "red")).toBeTruthy();
	});

	test("a weapon the paint does not go on has no layers", () => {
		const paint = recipe({ tex: "a" }, {});
		expect(paintLayers(paint, { ...PICK, weapon: 45 }, "red")).toBeNull();
	});
});

test("the pictures to load are named once each", () => {
	const layer = laid({
		lerp: [
			{ tex: "bare" },
			{ mul: [{ tex: "$pattern" }, { tex: "bare" }] },
			{ groups: "gun_groups", pick: ["16"] },
		],
	});
	expect(layer && paintPictures(layer)).toEqual([
		"bare",
		"patterns/camo",
		"gun_groups",
	]);
});

test("a paint newer than the converted ones is not drawn", () => {
	expect(hasPaint(0)).toBe(true);
	expect(hasPaint(99_999)).toBe(false);
});
