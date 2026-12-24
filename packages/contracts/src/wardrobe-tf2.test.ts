// Ids of TF2's own looks: what one shows, and that the older items stand for
// the effects and the taunt they already were.
import { describe, expect, test } from "bun:test";

import {
	siteItemFunction,
	siteItemOfFunction,
	TF2_WARDROBE_FUNCTION,
} from "./site-items";
import { siteKindOf } from "./site-look-kinds";
import { UNUSUAL_EFFECTS } from "./unusual-effect-list";
import {
	cleanWardrobe,
	WARDROBE,
	WARDROBE_ITEM_ID_MAX,
} from "./wardrobe-catalog";
import {
	CLASSIC_EFFECTS,
	CLASSIC_STANCES,
	CLASSIC_TAUNTS,
	effectGroupOf,
	type Tf2Wardrobe,
	tf2Wardrobe,
	tf2WardrobeBlurb,
	tf2WardrobeId,
	tf2WardrobeImage,
	tf2WardrobeOfImage,
	unusualEffectId,
} from "./wardrobe-tf2";

const LOOKS: [string, Tf2Wardrobe][] = [
	["unusual-34", { effect: 34, kind: "unusual" }],
	["taunt-1118", { kind: "taunt", taunt: 1118 }],
	["stance-stand_primary", { clip: "stand_primary", kind: "stance" }],
	[
		"stance-stand_item1-scout",
		{ clip: "stand_item1", kind: "stance", only: "scout" },
	],
	["stance-taunt-1106", { kind: "stance", taunt: 1106 }],
];

describe("TF2 looks", () => {
	test("an id says what it shows, and back", () => {
		for (const [id, look] of LOOKS) {
			expect(tf2Wardrobe(id)).toEqual(look);
			expect(tf2WardrobeId(look)).toBe(id);
			expect(id.length).toBeLessThan(WARDROBE_ITEM_ID_MAX);
		}
	});

	test("anything else is none", () => {
		for (const id of [
			null,
			"",
			"nope",
			"unusual-0",
			"unusual-013",
			"unusual-34x",
			"taunt-",
			"stance-9",
			"avatar-12",
			"stance-Stand",
			"plate-made:1.ffb347.100.stripes.none.none.none",
			...WARDROBE.map((item) => item.id),
		]) {
			expect(tf2Wardrobe(id)).toBeNull();
		}
	});

	test("a look sold before keeps its one id", () => {
		const items = new Set(WARDROBE.map((item) => item.id));
		for (const [id, effect] of Object.entries(CLASSIC_EFFECTS)) {
			expect(items.has(id)).toBe(true);
			expect(tf2WardrobeId({ effect, kind: "unusual" })).toBe(id);
			expect(tf2Wardrobe(`unusual-${effect}`)).toBeNull();
		}
		for (const [id, taunt] of Object.entries(CLASSIC_TAUNTS)) {
			expect(items.has(id)).toBe(true);
			expect(tf2WardrobeId({ kind: "taunt", taunt })).toBe(id);
			expect(tf2Wardrobe(`taunt-${taunt}`)).toBeNull();
		}
		for (const [id, { clip, taunt }] of Object.entries(CLASSIC_STANCES)) {
			expect(items.has(id)).toBe(true);
			expect(
				tf2WardrobeId({
					kind: "stance",
					...(taunt === undefined ? { clip: clip ?? "" } : { taunt }),
				})
			).toBe(id);
			expect(tf2Wardrobe(`stance-${clip ?? `taunt-${taunt}`}`)).toBeNull();
		}
	});

	test("says what it is, and for whom", () => {
		expect(
			tf2WardrobeBlurb({
				group: "taunt",
				id: "unusual-3001",
				name: "Showstopper",
			})
		).toBe("TF2's Showstopper effect around you.");
		expect(
			tf2WardrobeBlurb({
				classes: ["scout", "spy"],
				id: "taunt-1111",
				name: "x",
			})
		).toBe("Your figure does this TF2 taunt on a loop. Scout and Spy only.");
		expect(tf2WardrobeBlurb({ id: "stance-winner", name: "x" })).toBe(
			"One of TF2's own poses."
		);
	});

	test("the store's own rows of TF2 looks, and no older item's", () => {
		for (const [id] of LOOKS) {
			expect(siteItemFunction({ id, source: "wardrobe" })).toMatch(
				TF2_WARDROBE_FUNCTION
			);
		}
		for (const { id } of WARDROBE) {
			expect(siteItemFunction({ id, source: "wardrobe" })).not.toMatch(
				TF2_WARDROBE_FUNCTION
			);
		}
	});

	test("an effect's number says what it goes on", () => {
		for (const { id, kind } of UNUSUAL_EFFECTS) {
			expect(effectGroupOf(id)).toBe(kind);
		}
	});

	test("every effect of TF2 has an id that gives it back", () => {
		const ids = UNUSUAL_EFFECTS.map((effect) =>
			tf2WardrobeId({ effect: effect.id, kind: "unusual" })
		);
		expect(new Set(ids).size).toBe(UNUSUAL_EFFECTS.length);
		expect(ids.map(unusualEffectId)).toEqual(
			UNUSUAL_EFFECTS.map((effect) => effect.id)
		);
		expect(unusualEffectId("taunt-1118")).toBeUndefined();
		expect(unusualEffectId(undefined)).toBeUndefined();
	});

	test("can be worn as its own kind, and is an item of the site", () => {
		expect(
			cleanWardrobe({
				avatar: "taunt-1118",
				stance: "stance-stand_primary",
				taunt: "unusual-34",
				unusual: "unusual-34",
			})
		).toEqual({ stance: "stance-stand_primary", unusual: "unusual-34" });
		for (const [id, look] of LOOKS) {
			const fn = siteItemFunction({ id, source: "wardrobe" });
			expect(siteItemOfFunction(fn)).toEqual({ id, source: "wardrobe" });
			expect(siteKindOf({ function: fn })).toBe(look.kind);
			expect(siteKindOf({ image: tf2WardrobeImage(id) })).toBe(look.kind);
			expect(
				tf2WardrobeOfImage(`https://titan.tf${tf2WardrobeImage(id)}`)
			).toBe(id);
		}
		expect(tf2WardrobeOfImage("/site-look/hat-party")).toBeNull();
		expect(tf2WardrobeOfImage(null)).toBeNull();
	});
});
