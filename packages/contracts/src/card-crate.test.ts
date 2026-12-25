import { describe, expect, test } from "bun:test";

import {
	type CrateRewards,
	cardCrate,
	cardsToFind,
	crateSize,
	crateText,
} from "./card-crate";

/** What every set gave before #2038: rewards, and copies of each. */
const BEFORE: Record<string, [number, number, number]> = {
	Epic: [3, 1, 2],
	Legendary: [1, 1, 1],
	Rare: [3, 1, 4],
	Uncommon: [3, 1, 6],
};

/** What an item of the rarity sells back for on average, in cents (25 Dec 2026). */
const PAID_BACK: Record<string, number> = {
	Epic: 5860,
	Legendary: 22_580,
	Rare: 3404,
	Uncommon: 2624,
};

const SIZES = Array.from({ length: 150 }, (_, index) => index + 1);

const rewardsOf = (cards: number) =>
	Object.fromEntries(
		cardCrate(cards).map(({ rarity, rewards }) => [rarity, rewards])
	);

const worth = (crate: readonly CrateRewards[]) =>
	crate.reduce(
		(sum, { max, min, rarity, rewards }) =>
			sum + rewards * ((min + max) / 2) * (PAID_BACK[rarity] ?? 0),
		0
	);

describe("the supply crate of a card set", () => {
	test("cards to find, duplicates counted", () => {
		expect(cardsToFind(0)).toBe(0);
		expect(cardsToFind(1)).toBe(1);
		expect(cardsToFind(2)).toBe(3);
		expect(Math.round(cardsToFind(9))).toBe(25);
		expect(Math.round(cardsToFind(63))).toBe(298);
	});

	test("the sets of today", () => {
		const small = { Epic: 3, Legendary: 1, Rare: 3, Uncommon: 3 };
		expect(rewardsOf(7)).toEqual(small);
		expect(rewardsOf(8)).toEqual(small);
		expect(rewardsOf(9)).toEqual(small);
		expect(rewardsOf(12)).toEqual({ ...small, Epic: 4, Legendary: 2 });
		expect(rewardsOf(15)).toEqual({ ...small, Epic: 5, Legendary: 3 });
		expect(rewardsOf(63)).toEqual({ ...small, Epic: 21, Legendary: 19 });
		expect([7, 8, 9, 12, 15, 63].map(crateSize)).toEqual([
			10, 10, 10, 12, 14, 46,
		]);
	});

	test("no set gives less than before", () => {
		for (const cards of SIZES) {
			for (const { max, min, rarity, rewards } of cardCrate(cards)) {
				const [count, least, most] = BEFORE[rarity] ?? [0, 0, 0];
				expect(rewards).toBeGreaterThanOrEqual(count);
				expect([min, max]).toEqual([least, most]);
			}
			expect(cardCrate(cards)).toHaveLength(4);
		}
	});

	test("a bigger set never gives less than a smaller one, in any rarity", () => {
		for (const cards of SIZES) {
			const bigger = rewardsOf(cards + 1);
			for (const [rarity, rewards] of Object.entries(rewardsOf(cards))) {
				expect(bigger[rarity]).toBeGreaterThanOrEqual(rewards);
			}
		}
	});

	test("per card, no bigger set pays more than the smallest one", () => {
		const best = worth(cardCrate(7)) / 7;
		for (const cards of SIZES.filter((size) => size > 7)) {
			expect(worth(cardCrate(cards)) / cards).toBeLessThan(best);
		}
	});

	test("the words", () => {
		expect(crateText(9)).toBe(
			"10 random rewards: 1 Legendary, 3 Epic, 3 Rare and 3 Uncommon"
		);
		expect(crateText(63)).toBe(
			"46 random rewards: 19 Legendary, 21 Epic, 3 Rare and 3 Uncommon"
		);
	});
});
