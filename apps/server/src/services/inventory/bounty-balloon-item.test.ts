// The Bounty Balloon (#1247): on sale once, given in game so an undelivered one
// is refunded, and priced like the Hot Potato.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { BOUNTY_BALLOON } from "./bounty-balloon-item";
import { deliverableItems, HOT_POTATO, RELEASED_ITEMS } from "./released-items";

describe("the Bounty Balloon (#1247)", () => {
	test("has its own id, name, picture and function", () => {
		expect(BOUNTY_BALLOON.legacyId).toBe(4113);
		expect(BOUNTY_BALLOON.name).toBe("Bounty Balloon");
		expect(BOUNTY_BALLOON.function).toBe("Item_BountyBalloon");
		expect(BOUNTY_BALLOON.image).toBe("art/items/bounty-balloon.webp");
		for (const key of ["function", "legacyId", "name"] as const) {
			expect(
				RELEASED_ITEMS.filter((item) => item[key] === BOUNTY_BALLOON[key])
			).toEqual([BOUNTY_BALLOON]);
		}
	});

	test("is on sale once, and stays refundable", () => {
		expect(
			deliverableItems().filter((i) => i.legacyId === BOUNTY_BALLOON.legacyId)
		).toHaveLength(1);
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(known).toContain(BOUNTY_BALLOON.function);
		expect(serverSide).not.toContain(BOUNTY_BALLOON.function);
		expect(isMvmOnlyItem(BOUNTY_BALLOON)).toBe(false);
		expect(BOUNTY_BALLOON.description).toContain(
			"Not usable in MvM, Attack on Teufort or Dodgeball."
		);
	});

	test("costs what the Hot Potato costs", () => {
		expect(BOUNTY_BALLOON.price).toBe(HOT_POTATO.price);
		expect(BOUNTY_BALLOON.quality).toBe(HOT_POTATO.quality);
	});
});
