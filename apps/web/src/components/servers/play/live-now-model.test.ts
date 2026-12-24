/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { Legend } from "@hype/contracts/legends-hunt";
import type {
	PlayLive,
	PlayLiveGoal,
	PlayLiveRaid,
} from "@hype/contracts/play-live";

import {
	liveNowCards,
	liveNowCount,
	liveNowGrid,
	timeLeft,
} from "./live-now-model";

const legend = (slot: number, status: Legend["status"]): Legend =>
	({
		art: null,
		className: "medic",
		health: 1000,
		maxHealth: 5000,
		name: `Legend ${slot}`,
		numeral: "I",
		slot,
		status,
	}) as Legend;

const goal = (status: PlayLiveGoal["status"]): PlayLiveGoal => ({
	challengeName: "Damage Tanks",
	completedAt: null,
	expiresAt: "2026-12-23T00:00:00.000Z",
	goal: 100,
	id: "w",
	participants: 3,
	percent: 20,
	progress: 20,
	reward: "Legendary chest",
	startedAt: "2026-12-16T00:00:01.220Z",
	status,
	topContributors: [],
	week: 1,
});

const RAID: PlayLiveRaid = {
	day: "2026-12-19",
	endsAt: "2026-12-20T00:01:00.000Z",
	gamemode: "x1000",
	id: "r",
	multiplier: 2,
	servers: 3,
	startedAt: "2026-12-19T00:01:00.085Z",
};

const feed = (over: Partial<PlayLive>): PlayLive => ({
	goal: null,
	legend: null,
	next: null,
	raid: null,
	...over,
});

describe("live now hide rules", () => {
	test("all three live: the awake legend, today's raid, the active week", () => {
		const cards = liveNowCards(
			feed({ goal: goal("active"), legend: legend(2, "awake"), raid: RAID })
		);
		expect(cards.legend?.slot).toBe(2);
		expect(cards.raid?.gamemode).toBe("x1000");
		expect(cards.goal?.challengeName).toBe("Damage Tanks");
		expect(liveNowCount(cards)).toBe(3);
	});

	test("a legend that is not awake hides the legend card", () => {
		expect(liveNowCards(feed({ legend: legend(1, "beaten") })).legend).toBe(
			null
		);
	});

	test("no raid today hides the raid card", () => {
		expect(liveNowCards(feed({})).raid).toBeNull();
	});

	test("a completed week or none hides the goal card", () => {
		expect(liveNowCards(feed({ goal: goal("completed") })).goal).toBeNull();
		const overtime = { points: 0, stages: [], startedAt: "" };
		const met = { ...goal("completed"), overtime };
		expect(liveNowCards(feed({ goal: met })).goal).toEqual(met);
		expect(liveNowCards(feed({})).goal).toBeNull();
	});

	test("nothing live, or no feed yet: no cards, so no row", () => {
		expect(liveNowCount(liveNowCards(feed({})))).toBe(0);
		expect(liveNowCount(liveNowCards(null))).toBe(0);
	});
});

describe("live now grid", () => {
	test("three cards: the legend leads wider, spans the tablet row", () => {
		const { grid, legendSpan } = liveNowGrid(3);
		expect(grid).toContain("lg:grid-cols-[1.4fr_1fr_1fr]");
		expect(legendSpan).toContain("sm:col-span-2");
	});

	test("two share the width, one takes it all", () => {
		expect(liveNowGrid(2).grid).toContain("sm:grid-cols-2");
		expect(liveNowGrid(2).legendSpan).toBe("");
		expect(liveNowGrid(1).grid).toBe("grid gap-3");
	});
});

describe("live now times", () => {
	test("time left in plain words, nothing once it has passed", () => {
		const min = 60_000;
		expect(timeLeft((3 * 1440 + 14 * 60) * min)).toBe("3 d 14 h");
		expect(timeLeft((14 * 60 + 39) * min)).toBe("14 h 39 min");
		expect(timeLeft(2 * 60 * min)).toBe("2 h");
		expect(timeLeft(5 * min - 1)).toBe("5 min");
		expect(timeLeft(0)).toBeNull();
		expect(timeLeft(Number.NaN)).toBeNull();
	});
});
