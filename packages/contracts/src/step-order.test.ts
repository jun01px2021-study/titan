import { describe, expect, test } from "bun:test";

import { compareStepNames, readsInOrder, romanValue } from "./step-order";

describe("step order", () => {
	test("Roman numerals read as numbers", () => {
		expect(romanValue("IV")).toBe(4);
		expect(romanValue("IX")).toBe(9);
		expect(romanValue("XIV")).toBe(14);
		expect(romanValue("VS")).toBeNull();
		expect(romanValue("IIII")).toBeNull();
	});

	test("names sort in reading order", () => {
		const names = [
			"Eliminate Players (Death Seeker IX)",
			"Eliminate Players (Death Seeker V)",
			"Eliminate Players (Death Seeker IV)",
			"Complete Wave 10",
			"Complete Wave 2",
		];
		expect([...names].sort(compareStepNames)).toEqual([
			"Complete Wave 2",
			"Complete Wave 10",
			"Eliminate Players (Death Seeker IV)",
			"Eliminate Players (Death Seeker V)",
			"Eliminate Players (Death Seeker IX)",
		]);
	});

	test("a pack reads in order only when its numbers differ", () => {
		expect(
			readsInOrder(["Complete Act I: Decoy", "Complete Act II: Rock"])
		).toBe(true);
		expect(readsInOrder(["Complete Wave 1", "Complete Wave 2"])).toBe(true);
		expect(
			readsInOrder(["Find Items in 50 Floor", "Defeat Bosses in 50 Floor"])
		).toBe(false);
		expect(readsInOrder(["Naughty List", "Warm Hearts"])).toBe(false);
		expect(readsInOrder(["Complete Wave 1", "Kill Soldiers"])).toBe(false);
		expect(readsInOrder(["Find Items in Orange X7", "Pickup Gems in X7"])).toBe(
			false
		);
		expect(readsInOrder(["Complete Wave 1"])).toBe(false);
	});
});
