// What the wants of a trade draft become: the input the board takes, and the
// want as it is shown before it is posted.
import { describe, expect, test } from "bun:test";

import type { CatalogItem } from "@hype/contracts/tf2-trading";

import {
	checkDraft,
	type DraftWant,
	EMPTY_DRAFT,
	oneOf,
	shownWant,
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

	test("a changed want keeps its slot", () => {
		const wants = withWant(withWant([], oneOf(refined)), oneOf(captain));
		const changed = withWant(wants, { ...oneOf(refined), quantity: 5 }, 0);
		expect(changed).toEqual([
			{ ...oneOf(refined), quantity: 5 },
			oneOf(captain),
		]);
	});
});
