// What the wants of a trade draft become: the input the board takes, and the
// want as it is shown before it is posted.
import { describe, expect, test } from "bun:test";

import type { CatalogItem, OwnedItem } from "@hype/contracts/tf2-trading";

import {
	checkDraft,
	type DraftWant,
	EMPTY_DRAFT,
	oneOf,
	shownWant,
	withEffect,
	withQuality,
	withWant,
} from "./post-draft";

const captain: CatalogItem = {
	classes: ["soldier"],
	defindex: 378,
	iconUrl: "/captain.png",
	kind: "cosmetic",
	name: "The Team Captain",
	slot: "cosmetic",
};
const refined: CatalogItem = {
	classes: [],
	defindex: 5002,
	iconUrl: "/refined.png",
	kind: "metal",
	name: "Refined Metal",
	slot: null,
};
const scattergun: CatalogItem = {
	classes: ["scout"],
	defindex: 200,
	iconUrl: "/scattergun.png",
	kind: "weapon",
	name: "Scattergun",
	slot: "primary",
};
const HOT = { id: 701, name: "Hot" };
const FLAMES = { id: 13, name: "Burning Flames" };
const OWNED = {
	assetId: "1",
	classes: [],
	iconUrl: "",
	name: "Scattergun",
	spec: { defindex: 200 },
	tradable: true,
};

const wantsOf = (wants: readonly DraftWant[]) => {
	const checked = checkDraft({
		...EMPTY_DRAFT,
		haves: [OWNED],
		tradeOfferUrl:
			"https://steamcommunity.com/tradeoffer/new/?partner=1&token=abcdefgh",
		wants,
	});
	return "input" in checked ? checked.input.wants : checked.problems;
};

describe("the activity feed", () => {
	test("only a trade that stays out of it says so", () => {
		const shared = (shareToFeed: boolean) => {
			const checked = checkDraft({
				...EMPTY_DRAFT,
				haves: [{ assetId: "1" } as OwnedItem],
				shareToFeed,
				tradeOfferUrl:
					"https://steamcommunity.com/tradeoffer/new/?partner=1&token=abcdefgh",
				wants: [oneOf(refined)],
			});
			return "input" in checked ? checked.input.shareToFeed : null;
		};
		expect(shared(true)).toBeUndefined();
		expect(shared(false)).toBe(false);
	});
});

describe("wanted items", () => {
	test("a quantity, and an effect with its quality", () => {
		expect(
			wantsOf([
				{ ...oneOf(refined), quantity: 3 },
				{
					...oneOf(captain),
					effect: { id: 13, name: "Burning Flames" },
					quality: "unusual",
				},
			])
		).toEqual([
			{ kind: "item", quantity: 3, spec: { defindex: 5002 } },
			{
				kind: "item",
				quantity: 1,
				spec: { defindex: 378, effect: 13, quality: "unusual" },
			},
		]);
	});

	test("shown by the name the board gives them", () => {
		expect(
			shownWant({
				...oneOf(captain),
				effect: { id: 13, name: "Burning Flames" },
				quality: "unusual",
				quantity: 2,
			})
		).toMatchObject({
			item: { name: "Burning Flames Team Captain" },
			quantity: 2,
		});
	});

	test("a skin and a wear, with the picture of the skin", () => {
		const want = {
			...oneOf(scattergun),
			skin: { id: 14, name: "Night Owl", picture: "https://cdn/owl.png" },
			wear: 1 as const,
		};
		expect(wantsOf([want])).toEqual([
			{ kind: "item", quantity: 1, spec: { defindex: 200, skin: 14, wear: 1 } },
		]);
		expect(shownWant(want)).toMatchObject({
			item: {
				iconUrl: "https://cdn/owl.png",
				name: "Night Owl Scattergun (Factory New)",
			},
		});
	});

	test("an effect makes a hat Unusual, a weapon keeps its quality", () => {
		expect(withEffect(oneOf(captain), FLAMES).quality).toBe("unusual");
		expect(withEffect(oneOf(scattergun), HOT).quality).toBeNull();
		const strange = withQuality(oneOf(scattergun), "strange");
		expect(withEffect(strange, HOT)).toMatchObject({
			effect: HOT,
			quality: "strange",
		});
	});

	test("a quality without effects takes the effect off", () => {
		const hat = withEffect(oneOf(captain), FLAMES);
		expect(withQuality(hat, "strange").effect).toBeNull();
		expect(withQuality(hat, null).effect).toEqual(FLAMES);
	});

	test("a changed want keeps its slot", () => {
		const wants = withWant(withWant([], oneOf(refined)), oneOf(captain));
		const changed = withWant(wants, { ...oneOf(refined), quantity: 5 }, 0);
		expect(changed).toEqual([
			{ ...oneOf(refined), quantity: 5 },
			oneOf(captain),
		]);
	});
});
