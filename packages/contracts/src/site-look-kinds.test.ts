import { describe, expect, test } from "bun:test";

import { FLAIR } from "./flair-catalog";
import {
	SITE_FLAIR_IDS,
	SITE_ITEM_KINDS,
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	SITE_WARDROBE_IDS,
	siteFlairImage,
	siteItemFunction,
	siteItemLegacyId,
	WEBSITE_THEME_TYPE,
} from "./site-items";
import {
	LISTED_LOOK_KINDS,
	listedLookKind,
	SITE_LOOK_KINDS,
	siteKindOf,
	siteKindOfId,
	siteKindWords,
} from "./site-look-kinds";
import { WARDROBE } from "./wardrobe-catalog";

const KINDS = SITE_LOOK_KINDS.map(({ id }) => id);

describe("the one list of site look kinds (#1781)", () => {
	test("has every kind once, profile themes first", () => {
		expect([...KINDS].sort()).toEqual([...SITE_ITEM_KINDS].sort());
		expect(KINDS[0]).toBe("theme");
	});

	test("no two kinds read the same", () => {
		for (const word of ["label", "plural", "slot"] as const) {
			const words = LISTED_LOOK_KINDS.map((kind) => kind[word]);
			expect(new Set(words).size).toBe(LISTED_LOOK_KINDS.length);
			expect(words).not.toContain("");
		}
		const prefixes = SITE_LOOK_KINDS.map(({ prefix }) => prefix);
		expect(new Set(prefixes).size).toBe(KINDS.length);
	});

	test("the three pose kinds are listed as one, in their place (#1968)", () => {
		const listed = LISTED_LOOK_KINDS.map(({ id }) => id);
		expect(listed.slice(-3)).toEqual(["nameStyle", "pose", "unusual"]);
		for (const id of ["pose", "stance", "taunt", "avatar"]) {
			expect(listedLookKind(id)?.plural).toBe("Poses");
		}
		expect(listedLookKind("hat")?.slot).toBe("Hat");
		expect(listedLookKind("nonsense")).toBeUndefined();
	});

	test("every look of both catalogues is of the kind its catalogue says", () => {
		const flair = new Map(FLAIR.map(({ id, kind }) => [id, kind]));
		const wardrobe = new Map(WARDROBE.map(({ id, kind }) => [id, kind]));
		for (const id of SITE_FLAIR_IDS) {
			expect(`${id}: ${siteKindOfId(id)}`).toBe(`${id}: ${flair.get(id)}`);
		}
		for (const id of SITE_WARDROBE_IDS) {
			expect(`${id}: ${siteKindOfId(id)}`).toBe(`${id}: ${wardrobe.get(id)}`);
		}
	});

	test("any one field of an item is enough", () => {
		const type = SITE_ITEM_TYPE;
		const hat = { id: "hat-party", source: "flair" } as const;
		const legacyId = siteItemLegacyId(hat);
		for (const item of [
			{ legacyId, type },
			{ legacyId: String(legacyId), type },
			{ function: siteItemFunction(hat), type },
			{ effect: siteItemFunction(hat), type },
			{ image: siteFlairImage(hat.id), type },
		]) {
			expect(siteKindOf(item)).toBe("hat");
		}
		expect(siteKindOf({ type: SITE_THEME_TYPE })).toBe("theme");
		expect(siteKindOf({ type: WEBSITE_THEME_TYPE })).toBe("siteTheme");
		for (const { image, kind } of WARDROBE) {
			expect(siteKindOf({ image, type })).toBe(kind);
			const [plain] = image.split("?");
			expect(siteKindOf({ image: plain, type })).toBe(kind);
		}
	});

	test("an item of another type has no kind", () => {
		expect(siteKindOf({ image: "items/trail.png", type: "Trail" })).toBeNull();
		expect(siteKindOf({})).toBeNull();
	});

	test("the words for some kinds only", () => {
		expect(siteKindWords(["hat", "taunt"], "plural")).toEqual({
			hat: "Hats",
			taunt: "Moving poses",
		});
	});
});
