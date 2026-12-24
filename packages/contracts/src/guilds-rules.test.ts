/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	capFor,
	contractProgress,
	countedPart,
	countsForGuild,
	GUILD_XP_DAILY_CAP,
	goalSize,
	guildLevel,
	guildXpDay,
	guildXpToAdd,
	headToHead,
	levelLooks,
	MAX_LEVEL,
	medalFor,
	minimumFor,
	NEW_MEMBER_WAIT_MS,
	nextMedal,
	nextUnlock,
	passRewards,
	patternLevel,
	percentOf,
	placesMoved,
	qualifies,
	rewardUpTo,
	scaledGoal,
	shelfSlots,
	UNLOCKS,
	weekScore,
	xpForLevel,
} from "./guilds-rules";

describe("contract maths", () => {
	test("the minimum is 2% of the goal, at least 1", () => {
		expect(minimumFor(300)).toBe(6);
		expect(minimumFor(60)).toBe(2);
		expect(minimumFor(10)).toBe(1);
		expect(minimumFor(3_000_000)).toBe(60_000);
	});

	test("one member counts up to 20% of the goal", () => {
		expect(capFor(300)).toBe(60);
		expect(countedPart(74, 300)).toBe(60);
		expect(countedPart(22.9, 300)).toBe(22);
		expect(countedPart(-5, 300)).toBe(0);
	});

	test("one player cannot carry a contract: alone they stop at 20%", () => {
		expect(contractProgress([1_000_000], 300)).toBe(60);
		expect(medalFor(contractProgress([1_000_000], 300), 300)).toBeNull();
	});

	test("gold needs at least eight members, silver five, bronze three", () => {
		const full = (n: number) => contractProgress(new Array(n).fill(999), 300);
		expect(medalFor(full(2), 300)).toBeNull();
		expect(medalFor(full(3), 300)).toBe("bronze");
		expect(medalFor(full(5), 300)).toBe("silver");
		expect(medalFor(full(7), 300)).toBe("silver");
		expect(medalFor(full(8), 300)).toBe("gold");
	});

	test("the shared bar adds every member's counted part", () => {
		expect(contractProgress([22, 74, 41, 33], 300)).toBe(22 + 60 + 41 + 33);
	});

	test("medals sit at 50, 100 and 150 percent, edges included", () => {
		expect(medalFor(149, 300)).toBeNull();
		expect(medalFor(150, 300)).toBe("bronze");
		expect(medalFor(299, 300)).toBe("bronze");
		expect(medalFor(300, 300)).toBe("silver");
		expect(medalFor(450, 300)).toBe("gold");
		expect(medalFor(10, 0)).toBeNull();
	});

	test("the next medal and what is missing", () => {
		expect(nextMedal(214, 300)).toEqual({ medal: "silver", missing: 86 });
		expect(nextMedal(0, 300)).toEqual({ medal: "bronze", missing: 150 });
		expect(nextMedal(450, 300)).toBeNull();
	});

	test("the bar never runs past gold", () => {
		expect(percentOf(900, 300)).toBe(150);
		expect(percentOf(150, 300)).toBe(50);
		expect(percentOf(5, 0)).toBe(0);
	});

	test("rewards need the minimum", () => {
		expect(qualifies(5, 300)).toBe(false);
		expect(qualifies(6, 300)).toBe(true);
	});

	test("each medal pays on top of the ones before", () => {
		const rewards = {
			bronze: { battlepassXp: 100, credits: 500, guildXp: 200 },
			gold: { battlepassXp: 300, credits: 1500, guildXp: 500 },
			silver: { battlepassXp: 200, credits: 1000, guildXp: 300 },
		};
		expect(rewardUpTo(rewards, null).credits).toBe(0);
		expect(rewardUpTo(rewards, "silver")).toEqual({
			battlepassXp: 300,
			credits: 1500,
			guildXp: 500,
		});
		expect(rewardUpTo(rewards, "gold").guildXp).toBe(1000);
	});

	test("goals are sized for 5 to 15 members", () => {
		expect(goalSize(1)).toBe(5);
		expect(goalSize(9)).toBe(9);
		expect(goalSize(50)).toBe(15);
		expect(scaledGoal(20, 23)).toBe(300);
		expect(scaledGoal(20, 3)).toBe(100);
		expect(scaledGoal(200_000, 50)).toBe(3_000_000);
		// A 50-member guild gets the same goal as a 15-member one.
		expect(scaledGoal(4, 50)).toBe(scaledGoal(4, 15));
	});
});

describe("weekly score", () => {
	test("only the best 15 members count", () => {
		const fifty = Array.from({ length: 50 }, (_, i) => 1000 - i * 10);
		const { counted, cut, score } = weekScore(fifty);
		expect(counted).toBe(15);
		expect(cut).toBe(860);
		expect(score).toBe(fifty.slice(0, 15).reduce((a, b) => a + b, 0));
	});

	test("size alone does not win", () => {
		const big = weekScore(new Array(50).fill(100)).score;
		const small = weekScore(new Array(15).fill(120)).score;
		expect(small).toBeGreaterThan(big);
	});

	test("members without points are not counted", () => {
		expect(weekScore([500, 0, 0, 200])).toEqual({
			counted: 2,
			cut: 200,
			score: 700,
		});
		expect(weekScore([])).toEqual({ counted: 0, cut: 0, score: 0 });
	});
});

describe("joining mid-week", () => {
	const joined = Date.UTC(2026, 11, 2, 10);
	test("a new member's points start after 24 hours", () => {
		expect(countsForGuild(joined, joined + 3_600_000)).toBe(false);
		expect(countsForGuild(joined, joined + NEW_MEMBER_WAIT_MS - 1)).toBe(false);
		expect(countsForGuild(joined, joined + NEW_MEMBER_WAIT_MS)).toBe(true);
	});
});

describe("levels", () => {
	test("each level needs 1,000 XP more than the one before", () => {
		expect(xpForLevel(1)).toBe(1000);
		expect(guildLevel(0)).toEqual({ into: 0, level: 1, need: 1000 });
		expect(guildLevel(999).level).toBe(1);
		expect(guildLevel(1000)).toEqual({ into: 0, level: 2, need: 2000 });
		expect(guildLevel(18_900)).toEqual({ into: 3900, level: 6, need: 6000 });
		expect(guildLevel(21_550).level).toBe(7);
	});

	test("the level stops at 30", () => {
		expect(guildLevel(10_000_000)).toEqual({ into: 0, level: 30, need: 0 });
	});

	test("every level from 2 to 30 gives one thing, in order", () => {
		expect(UNLOCKS.map((u) => u.level)).toEqual(
			Array.from({ length: MAX_LEVEL - 1 }, (_, i) => i + 2)
		);
		expect(nextUnlock(6)?.label).toBe("Gold banner trim");
		expect(nextUnlock(30)).toBeNull();
		for (const u of UNLOCKS) {
			expect(["pass", "pattern", "shelf", "tag", "trim"]).toContain(u.kind);
			expect(u.kind === "pass").toBe((u.passXp ?? 0) > 0);
		}
	});

	test("the pass XP of the levels between two", () => {
		expect(passRewards(1, 5)).toEqual([]);
		expect(passRewards(5, 9)).toEqual([
			{ level: 6, passXp: 50 },
			{ level: 9, passXp: 50 },
		]);
		expect(passRewards(9, 9)).toEqual([]);
		expect(passRewards(29, 30)).toEqual([{ level: 30, passXp: 200 }]);
	});

	test("looks come with the level", () => {
		expect(levelLooks(1)).toEqual({ tagStyle: null, trim: "none" });
		expect(levelLooks(3)).toEqual({ tagStyle: "outlined", trim: "none" });
		expect(levelLooks(12)).toEqual({ tagStyle: "solid", trim: "gold" });
	});

	test("patterns: the first five at level 2, the earned ones later", () => {
		expect(patternLevel("plain")).toBe(2);
		expect(patternLevel("border")).toBe(2);
		expect(patternLevel("quarter")).toBe(5);
		expect(patternLevel("saltire")).toBe(10);
	});

	test("the shelf grows with the level", () => {
		expect(shelfSlots(1)).toBe(6);
		expect(shelfSlots(4)).toBe(7);
		expect(shelfSlots(9)).toBe(8);
		expect(shelfSlots(20)).toBe(10);
	});
});

describe("guild XP", () => {
	test("each source adds its amount, cut at the daily cap", () => {
		expect(guildXpToAdd("contract", 0)).toBe(100);
		expect(guildXpToAdd("supply", 40)).toBe(10);
		expect(guildXpToAdd("contract", GUILD_XP_DAILY_CAP - 30)).toBe(30);
		expect(guildXpToAdd("contract", GUILD_XP_DAILY_CAP)).toBe(0);
		expect(guildXpToAdd("daily", GUILD_XP_DAILY_CAP + 50)).toBe(0);
	});

	test("the day of the cap is the UTC day", () => {
		expect(guildXpDay(Date.UTC(2026, 11, 25, 23, 59))).toBe("2026-12-25");
		expect(guildXpDay(Date.UTC(2026, 11, 26))).toBe("2026-12-26");
	});
});

describe("board", () => {
	test("places moved since yesterday", () => {
		expect(placesMoved(12, 14)).toBe(2);
		expect(placesMoved(19, 15)).toBe(-4);
		expect(placesMoved(3, null)).toBe(0);
	});

	test("head to head share", () => {
		expect(headToHead(0, 0)).toBe(50);
		expect(headToHead(300, 100)).toBe(75);
	});
});
