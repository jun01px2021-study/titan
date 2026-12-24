// Armageddon (#267), Royal Titan and Mega Hulk (#286) are released with their
// function in the game contract. The game server applies them after the consume
// and can give the unit back, so none of them is a server-side consumable.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { MEGA_HULK, TITAN_ITEMS } from "./titan-items";

describe("armageddon, royal titan and mega hulk", () => {
	test("each item has its own id, function, price and picture", () => {
		expect(
			TITAN_ITEMS.map((i) => [i.legacyId, i.function, i.quality, i.price])
		).toEqual([
			[4976, "Item_Armageddon", "Corrupted", 14_999_900],
			[4977, "Item_RoyalTitan", "Legendary", 34_999],
			[4978, "Item_MegaHulk", "Exotic", 666_600],
		]);
		expect(TITAN_ITEMS.map((i) => i.image)).toEqual([
			"art/items/armageddon.webp",
			"art/items/royal-titan.webp",
			"art/items/mega-hulk.webp",
		]);
		for (const item of TITAN_ITEMS) {
			expect(item.description).toContain("refused and not spent");
		}
	});

	test("a Mega Hulk is one until death, without a timer (#1906)", () => {
		expect(MEGA_HULK.description).toContain("until you die");
		expect(MEGA_HULK.description).toContain("10 minutes after he is gone");
		expect(MEGA_HULK.description).not.toContain("seconds");
	});

	test("they are released once with the game contract", () => {
		for (const item of TITAN_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("none of them gives random items, so shops may sell them", () => {
		expect(TITAN_ITEMS.filter(givesRandomItem)).toEqual([]);
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of TITAN_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
		}
	});
});
