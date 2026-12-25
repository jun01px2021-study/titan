import { describe, expect, test } from "bun:test";

import {
	ACHIEVEMENTS,
	type Achievement,
	achievementState,
	hoursPlayed,
	reachesGoal,
	taskText,
} from "./achievements";

const byId = (id: string): Achievement => {
	const found = ACHIEVEMENTS.find((one) => one.id === id);
	if (!found) {
		throw new Error(`no achievement ${id}`);
	}
	return found;
};

describe("achievements", () => {
	test("every id is there once and every goal is higher than the last", () => {
		const ids = ACHIEVEMENTS.map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const { goals } of ACHIEVEMENTS) {
			expect([...goals].sort((a, b) => a - b)).toEqual([...goals]);
			expect(new Set(goals).size).toBe(goals.length);
		}
	});

	test("a goal counts the moment it is reached", () => {
		const kills = byId("body-count");
		expect(achievementState(kills, 99).tier).toBe(-1);
		expect(achievementState(kills, 100).tier).toBe(0);
		expect(achievementState(kills, 100_000).tier).toBe(3);
	});

	test("reachesGoal is true only when a new goal lies in the step", () => {
		expect(reachesGoal("body-count", 98, 99)).toBe(false);
		expect(reachesGoal("body-count", 99, 100)).toBe(true);
		expect(reachesGoal("body-count", 100, 101)).toBe(false);
		expect(reachesGoal("body-count", 0, 5000)).toBe(true);
		expect(reachesGoal("body-count", 1000, 999)).toBe(false);
		expect(reachesGoal("no-such-achievement", 0, 1_000_000)).toBe(false);
	});

	test("hours played have one decimal", () => {
		expect(hoursPlayed(0)).toBe(0);
		expect(hoursPlayed(3600 * 10)).toBe(10);
		expect(hoursPlayed(5400)).toBe(1.5);
	});

	test("a goal of 1 has its own words", () => {
		expect(taskText(byId("town-crier"), 1)).toBe("Write your first post");
		expect(taskText(byId("town-crier"), 25)).toBe("Write 25 posts");
	});
});
