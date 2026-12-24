// The Shield (#289), Launchpad (#277), Call of Sentry (#268) and Rise from the
// Dead (#284): listed once the game contract knows them, given in game so an
// undelivered one is refunded, and priced with their closest neighbours.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import {
	CONSUMABLE_FUNCTIONS,
	SERVER_SIDE_CONSUMABLES,
} from "@hype/game-contract";
import {
	CALL_OF_SENTRY,
	FIELD_ITEMS,
	LAUNCHPAD,
	RISE_FROM_THE_DEAD,
	SHIELD,
} from "./field-items";
import {
	DEFLATOR,
	deliverableItems,
	GIANT_YOURSELF,
	HOT_POTATO,
	PARTY_POPPER,
	RANDOM_TELEPORT,
	RELEASED_ITEMS,
} from "./released-items";

describe("field items (#289, #277, #268, #284)", () => {
	test("each item has its own id, name, picture and function", () => {
		expect(
			FIELD_ITEMS.map((i) => [i.legacyId, i.name, i.function, i.image])
		).toEqual([
			[4964, "Shield", "Item_Shield", "art/items/shield.webp"],
			[4965, "Launchpad", "Item_Launchpad", "art/items/launchpad.webp"],
			[
				4966,
				"Call of Sentry",
				"Item_CallOfSentry",
				"art/items/call-of-sentry.webp",
			],
			[
				4967,
				"Rise from the Dead",
				"Item_RiseFromTheDead",
				"art/items/rise-from-the-dead.webp",
			],
		]);
	});

	test("on sale right after the Party Popper, once each", () => {
		const first = RELEASED_ITEMS.indexOf(PARTY_POPPER) + 1;
		expect(RELEASED_ITEMS.slice(first, first + FIELD_ITEMS.length)).toEqual(
			FIELD_ITEMS
		);
		const listed = deliverableItems().map((i) => i.legacyId);
		for (const item of FIELD_ITEMS) {
			expect(listed.filter((id) => id === item.legacyId)).toHaveLength(1);
		}
	});

	test("the game contract knows them, and they stay refundable", () => {
		const known: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const item of FIELD_ITEMS) {
			expect(known).toContain(item.function);
			expect(serverSide).not.toContain(item.function);
			expect(isMvmOnlyItem(item)).toBe(false);
			expect(item.description).toContain("Refused and not spent");
		}
	});

	test("priced with their closest neighbours", () => {
		const cost = (i: { price: number; quality: string }) => [
			i.quality,
			i.price,
		];
		expect(cost(SHIELD)).toEqual(cost(DEFLATOR));
		expect(cost(LAUNCHPAD)).toEqual(cost(RANDOM_TELEPORT));
		expect(cost(CALL_OF_SENTRY)).toEqual(cost(HOT_POTATO));
		expect(cost(RISE_FROM_THE_DEAD)).toEqual(cost(GIANT_YOURSELF));
	});

	test("the next-death items say when they are kept and where they are refused", () => {
		for (const item of [CALL_OF_SENTRY, RISE_FROM_THE_DEAD]) {
			expect(item.description).toContain("it stays yours");
			expect(item.description).toContain("Arena");
			expect(item.description).toContain("boss modes");
		}
	});
});
