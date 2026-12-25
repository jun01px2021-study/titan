// The newer items of #935 (extra-items.ts): listed once the game contract knows
// them, given in game so an undelivered one is refunded, and priced with their
// closest neighbours.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { DUCK_RAIN, EXTRA_ITEMS, MOON_BOOTS } from "./extra-items";
import { deliverableItems, HOT_POTATO, RELEASED_ITEMS } from "./released-items";

const cost = (i: { price: number; quality: string }) => [i.quality, i.price];

describe("extra items (#935)", () => {
	test("each item has its own id, name, picture and function", () => {
		expect(
			EXTRA_ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])
		).toEqual([
			[5060, "Duck Rain", "Item_DuckRain", "art/items/duck-rain.webp"],
			[5061, "Moon Boots", "Item_MoonBoots", "art/items/moon-boots.webp"],
		]);
	});

	test("on sale once each, with ids nobody else has", () => {
		const listed = deliverableItems().map((i) => i.legacyId);
		for (const item of EXTRA_ITEMS) {
			expect(listed.filter((id) => id === item.legacyId)).toHaveLength(1);
			expect(
				RELEASED_ITEMS.filter((i) => i.legacyId === item.legacyId)
			).toEqual([item]);
		}
	});

	test("the game contract knows them, and they stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of EXTRA_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(isMvmOnlyItem(item)).toBe(false);
			expect(item.description).toContain("Refused and not spent");
			expect(item.description).toContain(
				"in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball"
			);
		}
	});

	test("priced with their closest neighbours", () => {
		expect(cost(DUCK_RAIN)).toEqual(cost(HOT_POTATO));
		expect(cost(MOON_BOOTS)).toEqual(cost(HOT_POTATO));
	});
});
