// Royale Emote and Royale Emote Shuffle (#287) are released with their functions
// in the game contract. The game server applies them after the consume and can
// give the unit back. The shop sells the Legendary one only.
import { describe, expect, test } from "bun:test";

import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { isShopItem, type StoreItemLean } from "../commerce/items";
import { givesRandomItem } from "../commerce/random-items";
import { deliverableItems, RELEASED_ITEMS } from "./released-items";
import { ROYALE_EMOTE, ROYALE_ITEMS } from "./royale-items";

describe("the two Royale Emotes (#287)", () => {
	test("each item has its own id, function, price and picture", () => {
		expect(
			ROYALE_ITEMS.map((i) => [
				i.legacyId,
				i.function,
				i.name,
				i.quality,
				i.price,
				i.image,
			])
		).toEqual([
			[
				4993,
				"Item_RoyaleEmote",
				"Royale Emote",
				"Legendary",
				14_999,
				"art/items/royale-emote.webp",
			],
			[
				4994,
				"Item_RoyaleEmoteMythic",
				"Royale Emote Shuffle",
				"Mythic",
				0,
				"art/items/royale-emote-mythic.webp",
			],
		]);
		for (const item of ROYALE_ITEMS) {
			expect(item.description).toContain("refused and not spent");
		}
	});

	test("they are released once with the game contract", () => {
		for (const item of ROYALE_ITEMS) {
			const same = (i: { legacyId: number }) => i.legacyId === item.legacyId;
			expect(RELEASED_ITEMS.filter(same)).toEqual([item]);
			expect(deliverableItems().filter(same)).toEqual([item]);
		}
	});

	test("the shop sells only the Legendary one, and neither gives random items", () => {
		const sold = ROYALE_ITEMS.filter((i) =>
			isShopItem(i as unknown as StoreItemLean)
		);
		expect(sold).toEqual([ROYALE_EMOTE]);
		expect(ROYALE_ITEMS.some(givesRandomItem)).toBe(false);
	});

	test("the game applies them, so an undelivered one can be refunded", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of ROYALE_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
		}
	});
});
