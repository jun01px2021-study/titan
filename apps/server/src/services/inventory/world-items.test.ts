// Spin the Wheel (#291), Royal Delivery (#285), Loot Radar (#281) and Emote
// Enlarger (#275) are released with their function in the game contract. The game
// server applies them after the consume and can give the unit back, so none of
// them is a server-side consumable. Royal Delivery is a reward no shop sells.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { givesRandomItem } from "../commerce/random-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { ROYAL_DELIVERY, WORLD_ITEMS } from "./world-items";

describe("spin the wheel, royal delivery, loot radar and emote enlarger", () => {
	test("each item has its own id, function, price and picture", () => {
		expect(
			WORLD_ITEMS.map((i) => [i.legacyId, i.function, i.quality, i.price])
		).toEqual([
			[4972, "Item_SpinTheWheel", "Epic", 7999],
			[4973, "Item_RoyalDelivery", "Epic", 7999],
			[4974, "Item_LootRadar", "Rare", 3999],
			[4975, "Item_EmoteEnlarger", "Uncommon", 2999],
		]);
		expect(WORLD_ITEMS.map((i) => i.image)).toEqual([
			"art/items/spin-the-wheel.webp",
			"art/items/royal-delivery.webp",
			"art/items/loot-radar.webp",
			"art/items/emote-enlarger.webp",
		]);
		for (const item of WORLD_ITEMS) {
			expect(item.description).toContain("refused and not spent");
		}
	});

	test("they are released once with the game contract", () => {
		for (const item of WORLD_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("only Royal Delivery gives random items, so no shop sells it", () => {
		expect(WORLD_ITEMS.filter(givesRandomItem)).toEqual([ROYAL_DELIVERY]);
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of WORLD_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
		}
	});
});
