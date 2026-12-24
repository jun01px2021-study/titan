import { describe, expect, test } from "bun:test";

import {
	HUNT_CARD_COUNT,
	HUNT_CARDS,
	HUNT_GAP_DEFAULT,
	HUNT_NUMBER_MAX,
	huntCardLegacyId,
	huntCreateSchema,
	huntEditSchema,
} from "./hunt";

describe("the cards of The Hunt", () => {
	test("nine cards, numbered 1 to 9, each with its own name and picture", () => {
		expect(HUNT_CARD_COUNT).toBe(9);
		expect(HUNT_CARDS.map(({ card }) => card)).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 9,
		]);
		expect(new Set(HUNT_CARDS.map(({ name }) => name)).size).toBe(9);
		expect(new Set(HUNT_CARDS.map(({ image }) => image)).size).toBe(9);
	});

	test("no two cards of any hunts share a store item", () => {
		const ids = Array.from({ length: HUNT_NUMBER_MAX }, (_, i) =>
			HUNT_CARDS.map(({ card }) => huntCardLegacyId(i + 1, card))
		).flat();
		expect(new Set(ids).size).toBe(ids.length);
		expect(huntCardLegacyId(1, 1)).toBe(6311);
	});
});

describe("what staff write", () => {
	test("a hunt starts with the usual gap and no prize", () => {
		expect(huntCreateSchema.parse({ name: " First hunt " })).toEqual({
			gapMinutes: HUNT_GAP_DEFAULT,
			name: "First hunt",
			prizeItemId: null,
			theme: "cards",
		});
	});

	test("an edit changes only what is sent", () => {
		expect(huntEditSchema.parse({ gapMinutes: 60 })).toEqual({
			gapMinutes: 60,
		});
		expect(huntEditSchema.safeParse({ gapMinutes: 1 }).success).toBe(false);
	});
});
