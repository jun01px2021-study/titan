/// <reference types="bun" />

// The staff ticket list counts the queue it shows (#857): the header said
// "79 open" over both queues while the Open tab listed the Support queue only.
import { describe, expect, test } from "bun:test";

import { categoryChoices, openIn } from "./admin-queues";

const queues = [
	{ count: 2, key: "support", label: "Support" },
	{ count: 77, key: "maps", label: "Maps" },
];

describe("admin ticket queues", () => {
	test("the open count is the shown queue's, not the sum", () => {
		expect(openIn(queues, "support")).toBe(2);
		expect(openIn(queues, "maps")).toBe(77);
		expect(openIn([], "maps")).toBe(0);
	});
});

describe("the category filter (#534)", () => {
	const categories = [
		{ count: 1200, key: "General", label: "General" },
		{ count: 3, key: "Payment Issue", label: "Payment Issue" },
	];

	test("each category says how many tickets it has", () => {
		expect(categoryChoices(categories)).toEqual([
			{ label: "General (1,200)", value: "General" },
			{ label: "Payment Issue (3)", value: "Payment Issue" },
		]);
		expect(categoryChoices(categories, "General")).toHaveLength(2);
	});

	test("the picked category stays a choice when it has no ticket", () => {
		expect(categoryChoices(categories, "Gems")).toContainEqual({
			label: "Gems (0)",
			value: "Gems",
		});
	});
});
