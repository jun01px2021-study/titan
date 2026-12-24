// The Saxton Hale Egg (#288) and the Bot Spawner (#283) are released with their
// function in the game contract. The game server applies them after the consume
// and can give the unit back, so neither is a server-side consumable.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { SUMMON_ITEMS } from "./summon-items";

describe("saxton hale egg and bot spawner", () => {
	test("each item has its own id, function, price and picture", () => {
		expect(
			SUMMON_ITEMS.map((i) => [i.legacyId, i.function, i.quality, i.price])
		).toEqual([
			[4979, "Item_BotSpawner", "Epic", 7999],
			[4989, "Item_SaxtonHaleEgg", "Exotic", 666_600],
		]);
		expect(SUMMON_ITEMS.map((i) => i.image)).toEqual([
			"art/items/bot-spawner.webp",
			"art/items/saxton-hale-egg.webp",
		]);
		for (const item of SUMMON_ITEMS) {
			expect(item.description).toContain("refused and not spent");
		}
	});

	test("they are released once with the game contract", () => {
		for (const item of SUMMON_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("neither gives a random item, so shops can sell them", () => {
		expect(SUMMON_ITEMS.filter(givesRandomItem)).toEqual([]);
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of SUMMON_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
		}
	});
});
