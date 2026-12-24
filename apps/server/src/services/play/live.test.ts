// The Play page's live feed (#892): the hide rules and times of each part,
// without a database (the pure part builders of ./live.ts).
import { describe, expect, test } from "bun:test";
import type { CommunityWeek } from "@hype/contracts/challenges";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";

import {
	GOAL_REWARD,
	goalPart,
	legendPart,
	mePart,
	RAID_MULTIPLIER,
	raidEndsAt,
	raidPart,
} from "./live";

const NOW = new Date("2026-12-19T09:50:00.000Z");

const legend = (over: Partial<Legend>): Legend => ({
	art: null,
	beatenAt: null,
	className: "medic",
	finalBlow: null,
	health: 1000,
	maxHealth: 5000,
	name: "Legend",
	numeral: "I",
	power: "",
	slot: 1,
	status: "asleep",
	team: "red",
	top: [],
	wakesAt: "2026-12-18T12:00:00.000Z",
	weapons: [],
	...over,
});

const hunt = (legends: Legend[], open = true): LegendsHunt => ({
	allBeaten: false,
	endsAt: "2027-01-01T00:00:00.000Z",
	legends,
	open,
	season: 1,
});

const week = (over: Partial<CommunityWeek>): CommunityWeek => ({
	challengeName: "Damage Tanks",
	completedAt: null,
	expiresAt: "2026-12-23T00:00:00.000Z",
	goal: 100,
	id: "w1",
	participants: 3,
	percent: 20,
	progress: 20,
	startedAt: "2026-12-16T00:00:01.000Z",
	status: "active",
	topContributors: [],
	week: 1,
	...over,
});

describe("legendPart", () => {
	// 19 Dec 2026 runs I to VII: at 09:50 UTC it is III's turn, IV's from
	// 10:17:08.571.
	test("the rotation's target, and the next turn's legend with its start", () => {
		const part = legendPart(
			hunt([
				legend({ name: "A", slot: 1, status: "awake" }),
				legend({ name: "C", numeral: "III", slot: 3, status: "awake" }),
				legend({ name: "D", numeral: "IV", slot: 4, status: "awake" }),
			]),
			NOW
		);
		expect(part.legend?.name).toBe("C");
		expect(part.next).toEqual({
			name: "D",
			numeral: "IV",
			wakesAt: "2026-12-19T10:17:08.571Z",
		});
	});

	test("defeated legends have no turn: the next ones standing (#1614)", () => {
		const beaten = {
			beatenAt: "2026-12-22T20:54:58.000Z",
			status: "beaten" as const,
		};
		const part = legendPart(
			hunt([
				legend({ name: "B", numeral: "II", slot: 2, status: "awake" }),
				legend({ ...beaten, name: "C", numeral: "III", slot: 3 }),
				legend({ name: "D", numeral: "IV", slot: 4, status: "awake" }),
			]),
			new Date("2026-12-25T05:00:00.000Z")
		);
		expect(part.legend?.name).toBe("B");
		expect(part.next).toEqual({
			name: "D",
			numeral: "IV",
			wakesAt: "2026-12-25T08:00:00.000Z",
		});
	});

	test("all defeated: no legend, no next", () => {
		const part = legendPart(
			hunt([
				legend({ slot: 3, status: "beaten" }),
				legend({ slot: 4, status: "beaten" }),
			]),
			NOW
		);
		expect(part).toEqual({ legend: null, next: null });
	});

	test("a closed hunt or none: nothing", () => {
		const awake = [legend({ status: "awake" })];
		expect(legendPart(hunt(awake, false), NOW)).toEqual({
			legend: null,
			next: null,
		});
		expect(legendPart(null, NOW)).toEqual({ legend: null, next: null });
	});
});

describe("raidPart", () => {
	const raid = {
		day: "2026-12-19",
		gamemode: "x1000",
		id: "r1",
		startedAt: "2026-12-19T00:01:00.085Z",
	};

	test("today's raid ends when tomorrow's starts, 00:01 UTC", () => {
		expect(raidEndsAt(raid).toISOString()).toBe("2026-12-20T00:01:00.000Z");
		expect(raidPart(raid, 4, NOW)).toEqual({
			...raid,
			endsAt: "2026-12-20T00:01:00.000Z",
			multiplier: RAID_MULTIPLIER,
			servers: 4,
		});
	});

	test("a raid of an earlier day, or none: no raid card", () => {
		expect(raidPart({ ...raid, day: "2026-12-18" }, 4, NOW)).toBeNull();
		expect(raidPart(null, 0, NOW)).toBeNull();
	});
});

describe("goalPart", () => {
	test("an active week, with its reward", () => {
		expect(goalPart(week({}), NOW)).toEqual({
			...week({}),
			reward: GOAL_REWARD,
		});
	});

	test("a week that pays by place says what the better places get", () => {
		const goal = goalPart(week({ rewardsByPlace: true }), NOW);
		expect(goal?.reward).toBe(GOAL_REWARD);
		expect(goal?.rewardTop).toStartWith("Places 1 to 100 get more");
	});

	test("a multiplied week (#148) says so, with the exact reward", () => {
		const goal = goalPart(
			week({ rewardMultiplier: 1.5, rewardsByPlace: true }),
			NOW
		);
		expect(goal?.reward).toBe("1 Legendary chest and 1 Epic chest");
		expect(goal?.rewardTop).toStartWith("Rewards x1.5 this week");
	});

	test("a completed or ended week, or none: no goal card", () => {
		expect(goalPart(week({ status: "completed" }), NOW)).toBeNull();
		expect(
			goalPart(week({ expiresAt: "2026-12-19T09:00:00.000Z" }), NOW)
		).toBeNull();
		expect(goalPart(null, NOW)).toBeNull();
	});

	test("a met goal stays while its week is in Overtime (#1970)", () => {
		const overtime = {
			points: 10,
			stages: [],
			startedAt: "2026-12-18T09:00:00.000Z",
		};
		const goal = goalPart(week({ overtime, status: "completed" }), NOW);
		expect(goal?.overtime).toEqual(overtime);
		expect(
			mePart({ goal, legend: null }, null, {
				overtimePoints: 4,
				points: 77,
				rank: 5,
			})
		).toMatchObject({ goalOvertimePoints: 4, goalPoints: 77 });
	});
});

describe("mePart", () => {
	const feed = {
		goal: goalPart(week({}), NOW),
		legend: legend({ slot: 2, status: "awake" }),
	};

	test("damage on the awake legend and points in the goal", () => {
		const me = mePart(
			feed,
			{
				isLegend: false,
				legends: [
					{
						bannerEarned: false,
						damage: 50,
						finalBlow: false,
						rank: 9,
						slot: 1,
					},
					{
						bannerEarned: true,
						damage: 1234,
						finalBlow: false,
						rank: 3,
						slot: 2,
					},
				],
				slayer: false,
			},
			{ points: 77, rank: 5 }
		);
		expect(me).toEqual({
			goalPoints: 77,
			goalRank: 5,
			legendDamage: 1234,
			legendRank: 3,
		});
	});

	test("a week that pays by place says what the viewer's place earns", () => {
		const byPlace = {
			goal: goalPart(week({ rewardsByPlace: true }), NOW),
			legend: null,
		};
		expect(mePart(byPlace, null, { points: 77, rank: 4 })).toEqual({
			goalPoints: 77,
			goalRank: 4,
			goalReward: "2 Legendary chests and 400 gems",
			legendDamage: 0,
			legendRank: null,
		});
		expect(
			mePart(byPlace, null, { points: 0, rank: null }).goalReward
		).toBeUndefined();
	});

	test("nothing running, or nothing done: zeros", () => {
		expect(mePart({ goal: null, legend: null }, null, null)).toEqual({
			goalPoints: 0,
			goalRank: null,
			legendDamage: 0,
			legendRank: null,
		});
	});
});
