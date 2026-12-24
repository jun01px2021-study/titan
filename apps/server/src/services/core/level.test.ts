import { describe, expect, test } from "bun:test";

import {
	calculateLevel,
	communityLevel,
	LEVEL_CURVE,
	levelProgress,
	levelXp,
	xpForLevel,
} from "./level";

describe("level curve (shared by stats, user cards and the game API)", () => {
	test("calculateLevel follows LEVEL_CURVE", () => {
		expect(calculateLevel(0)).toBe(1);
		expect(calculateLevel(LEVEL_CURVE.linearUntil)).toBe(25);
		expect(
			calculateLevel(LEVEL_CURVE.linearUntil + LEVEL_CURVE.perLevelAfter)
		).toBe(26);
	});

	test("levelProgress: level 1 spans 0-1 999, then 1 000 / 20 000 per level", () => {
		expect(levelProgress(0)).toEqual({ level: 1, progress: 0 });
		expect(levelProgress(1000)).toEqual({ level: 1, progress: 0.5 });
		expect(levelProgress(2500)).toEqual({ level: 2, progress: 0.5 });
		expect(levelProgress(25_000)).toEqual({ level: 25, progress: 0 });
		expect(levelProgress(35_000)).toEqual({ level: 25, progress: 0.5 });
		expect(levelProgress(45_000)).toEqual({ level: 26, progress: 0 });
	});

	test("levelXp: the XP earned inside the level and what the level takes", () => {
		expect(levelXp(0)).toEqual({ into: 0, level: 1, span: 2000 });
		expect(levelXp(1999)).toEqual({ into: 1999, level: 1, span: 2000 });
		expect(levelXp(2500)).toEqual({ into: 500, level: 2, span: 1000 });
		expect(levelXp(24_999)).toEqual({ into: 999, level: 24, span: 1000 });
		expect(levelXp(25_000)).toEqual({ into: 0, level: 25, span: 20_000 });
		expect(levelXp(48_000)).toEqual({ into: 3000, level: 26, span: 20_000 });
	});

	test("levels below 10,000 are the ones of the flat curve (#134)", () => {
		for (const level of [26, 150, 1234, 9999, 10_000]) {
			expect(xpForLevel(level)).toBe(25_000 + (level - 25) * 20_000);
		}
		expect(calculateLevel(199_524_999)).toBe(9999);
		expect(calculateLevel(199_525_000)).toBe(10_000);
	});

	test("from level 10,000 a level takes more XP, in five steps (#134)", () => {
		for (const [level, span] of [
			[10_000, 40_000],
			[12_500, 60_000],
			[15_000, 80_000],
			[17_500, 100_000],
			[20_000, 200_000],
		] as const) {
			const start = xpForLevel(level);
			expect(calculateLevel(start - 1)).toBe(level - 1);
			expect(levelXp(start)).toEqual({ into: 0, level, span });
			expect(calculateLevel(start + span - 1)).toBe(level);
			expect(calculateLevel(start + span)).toBe(level + 1);
			expect(xpForLevel(level + 1)).toBe(start + span);
		}
	});

	test("the community level keeps the flat curve (#134)", () => {
		expect(communityLevel(0)).toBe(1);
		expect(communityLevel(25_000)).toBe(25);
		expect(communityLevel(12_117_624_848)).toBe(605_904);
	});
});
