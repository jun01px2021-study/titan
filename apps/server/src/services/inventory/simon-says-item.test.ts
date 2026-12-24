// Simon Says (#1245): listed once the game contract knows it, given in game so an
// undelivered one is refunded, and priced like the Hot Potato.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import { deliverableItems, HOT_POTATO, RELEASED_ITEMS } from "./released-items";
import { SIMON_SAYS } from "./simon-says-item";

describe("Simon Says (#1245)", () => {
	test("has its own id, name, picture and function", () => {
		expect(SIMON_SAYS.legacyId).toBe(4997);
		expect(SIMON_SAYS.name).toBe("Simon Says");
		expect(SIMON_SAYS.function).toBe("Item_SimonSays");
		expect(SIMON_SAYS.image).toBe("art/items/simon-says.webp");
		for (const key of ["function", "legacyId", "name"] as const) {
			expect(
				RELEASED_ITEMS.filter((item) => item[key] === SIMON_SAYS[key])
			).toEqual([SIMON_SAYS]);
		}
	});

	test("is on sale once", () => {
		expect(
			deliverableItems().filter((i) => i.legacyId === SIMON_SAYS.legacyId)
		).toHaveLength(1);
	});

	test("the game contract knows it, and it stays refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(known).toContain(SIMON_SAYS.function);
		expect(serverSide).not.toContain(SIMON_SAYS.function);
		expect(isMvmOnlyItem(SIMON_SAYS)).toBe(false);
		expect(SIMON_SAYS.description).toContain("Refused and not spent");
		expect(SIMON_SAYS.description).toContain(
			"Not usable in MvM, Attack on Teufort or Dodgeball."
		);
	});

	test("costs what the Hot Potato costs", () => {
		expect(SIMON_SAYS.price).toBe(HOT_POTATO.price);
		expect(SIMON_SAYS.quality).toBe(HOT_POTATO.quality);
	});
});
