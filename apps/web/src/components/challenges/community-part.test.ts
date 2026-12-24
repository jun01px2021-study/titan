import { describe, expect, test } from "bun:test";

import { partText } from "./community-part";

const none = { points: 0, rank: null };
const fourth = { points: 120, rank: 4 };

describe("partText", () => {
	test("a week that pays by place says what the place earns", () => {
		expect(partText(fourth, { byPlace: true, done: false })).toBe(
			"If the goal is met, your place earns 2 Legendary chests and 400 gems. Places can change until the week ends."
		);
		expect(partText(fourth, { byPlace: true, done: true })).toStartWith(
			"Goal reached. Your place earns 2 Legendary chests and 400 gems in all."
		);
		expect(
			partText({ points: 1, rank: 101 }, { byPlace: true, done: false })
		).toContain("your place earns 1 Legendary chest.");
	});

	test("no points yet: what there is to win, also after the goal is met", () => {
		expect(partText(none, { byPlace: true, done: false })).toBe(
			"Play on our servers this week to earn a Legendary chest, and more in the top 100."
		);
		expect(partText(none, { byPlace: true, done: true })).toContain(
			"you still get a Legendary chest"
		);
	});

	test("a multiplied week (#148) names the multiplied reward", () => {
		const week = { byPlace: true, done: false, multiplier: 1.5 };
		expect(partText(fourth, week)).toContain(
			"your place earns 2 Legendary chests, 2 Epic chests and 600 gems."
		);
		expect(partText(none, week)).toContain(
			"to earn 1 Legendary chest and 1 Epic chest, and more"
		);
	});

	test("an account without a place is told so", () => {
		expect(
			partText({ points: 50, rank: null }, { byPlace: true, done: false })
		).toBe("This account is left out of the places and rewards.");
	});

	test("a week from before the places promises the one chest only", () => {
		for (const you of [none, fourth]) {
			for (const done of [false, true]) {
				const text = partText(you, { byPlace: false, done });
				expect(text).toContain("Legendary chest");
				expect(text).not.toContain("place");
			}
		}
	});
});
