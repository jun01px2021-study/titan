// The Mirror (#280), the Black Hole (#273) and the Time Controller (#294): listed
// once the game contract knows them, given in game so an undelivered one is
// refunded, and priced with their closest neighbours.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { CHAIN_LIGHTNING, METEOR_SHOWER } from "./conjure-items";
import {
	deliverableItems,
	GIANT_YOURSELF,
	RELEASED_ITEMS,
} from "./released-items";
import {
	BLACK_HOLE,
	MIRROR,
	TIME_CONTROLLER,
	TRICK_ITEMS,
} from "./trick-items";

describe("trick items (#280, #273, #294)", () => {
	test("each item has its own id, name, picture and function", () => {
		expect(
			TRICK_ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])
		).toEqual([
			[4990, "Mirror", "Item_Mirror", "art/items/mirror.webp"],
			[4991, "Black Hole", "Item_BlackHole", "art/items/black-hole.webp"],
			[
				4992,
				"Time Controller",
				"Item_TimeController",
				"art/items/time-controller.webp",
			],
		]);
	});

	test("on sale next to each other, once each", () => {
		const first = RELEASED_ITEMS.indexOf(MIRROR);
		expect(first).toBeGreaterThan(-1);
		expect(RELEASED_ITEMS.slice(first, first + TRICK_ITEMS.length)).toEqual(
			TRICK_ITEMS
		);
		const listed = deliverableItems().map((i) => i.legacyId);
		for (const item of TRICK_ITEMS) {
			expect(listed.filter((id) => id === item.legacyId)).toHaveLength(1);
		}
	});

	test("the game contract knows them, and they stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of TRICK_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(isMvmOnlyItem(item)).toBe(false);
			expect(item.description).toContain("Refused and not spent");
			expect(item.description).toContain(
				"boss modes, Prop Hunt, Deathrun, Slender and Dodgeball"
			);
		}
	});

	test("priced with their closest neighbours", () => {
		const cost = (i: { price: number; quality: string }) => [
			i.quality,
			i.price,
		];
		expect(cost(MIRROR)).toEqual(cost(GIANT_YOURSELF));
		expect(cost(BLACK_HOLE)).toEqual(cost(METEOR_SHOWER));
		expect(cost(TIME_CONTROLLER)).toEqual(cost(CHAIN_LIGHTNING));
	});
});
