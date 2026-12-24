// The levels of equipped items (#300): what a level takes, where they stop and
// what a copy says of its progress.
import { describe, expect, test } from "bun:test";

import { addItemXp, ITEM_MAX_LEVEL, itemXpForLevel } from "./item-xp";
import { ITEM_XP_PER_SECOND, itemXpLine } from "./item-xp-rules";

const HOUR = 3600 * ITEM_XP_PER_SECOND;

describe("the XP of a level", () => {
	test("is half an hour of play first, and more for every level", () => {
		expect(itemXpForLevel(1)).toBe(HOUR / 2);
		for (let level = 2; level < ITEM_MAX_LEVEL; level += 1) {
			expect(itemXpForLevel(level)).toBeGreaterThan(itemXpForLevel(level - 1));
		}
	});

	test("is 0 at the highest level, 100", () => {
		expect(ITEM_MAX_LEVEL).toBe(100);
		expect(itemXpForLevel(ITEM_MAX_LEVEL)).toBe(0);
	});
});

describe("adding XP", () => {
	test("fills the level, then starts the next with what is left", () => {
		expect(addItemXp({ level: 1, xp: 0 }, 1799)).toEqual({
			level: 1,
			xp: 1799,
		});
		expect(addItemXp({ level: 1, xp: 1799 }, 11)).toEqual({ level: 2, xp: 10 });
	});

	test("can pass several levels at once", () => {
		const gain = itemXpForLevel(5) + itemXpForLevel(6) + 7;
		expect(addItemXp({ level: 5, xp: 0 }, gain)).toEqual({ level: 7, xp: 7 });
	});

	test("stops at the highest level and keeps nothing over it", () => {
		const last = { level: ITEM_MAX_LEVEL - 1, xp: 0 };
		expect(addItemXp(last, 10_000_000)).toEqual({
			level: ITEM_MAX_LEVEL,
			xp: 0,
		});
		expect(addItemXp({ level: ITEM_MAX_LEVEL, xp: 0 }, 500)).toEqual({
			level: ITEM_MAX_LEVEL,
			xp: 0,
		});
	});

	test("never takes anything away", () => {
		const from = { level: 42, xp: 100 };
		for (const gain of [0, -5000, Number.NaN]) {
			expect(addItemXp(from, gain)).toEqual(from);
		}
	});
});

test("the words of a copy's progress", () => {
	expect(itemXpLine({ level: 12, xp: 1200 })).toBe(
		"1,200 of 3,450 XP to level 13"
	);
	expect(itemXpLine({ level: ITEM_MAX_LEVEL, xp: 0 })).toBe(
		"Highest level reached"
	);
});
