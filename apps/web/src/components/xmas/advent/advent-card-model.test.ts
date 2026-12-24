import { describe, expect, test } from "bun:test";
import type {
	AdventCalendarView,
	AdventDoor,
	AdventViewer,
} from "@hype/contracts/advent";

import {
	currentStreak,
	lastDoorLine,
	lateLine,
	nextDoorDay,
	streakText,
	tileLook,
} from "./advent-card-model";

const dateOf = (day: number) => `2026-12-${String(day).padStart(2, "0")}`;

const door = (
	day: number,
	state: AdventDoor["state"],
	openedAt: string | null = state === "opened"
		? `${dateOf(day)}T10:00:00Z`
		: null
): AdventDoor => ({
	date: dateOf(day),
	day,
	flavour: null,
	openedAt,
	reduced: false,
	reward: state === "opened" ? [] : null,
	snowReady: false,
	state,
});

/** Doors 1 to 25 with the given states; the rest are future. */
const doors = (states: Record<number, AdventDoor["state"]>): AdventDoor[] =>
	Array.from({ length: 25 }, (_, i) => door(i + 1, states[i + 1] ?? "future"));

const calendar = (
	over: Partial<AdventCalendarView> = {}
): AdventCalendarView => ({
	closesAt: "2027-01-16T00:00:00.000Z",
	doors: doors({}),
	firstDate: dateOf(1),
	lastDate: dateOf(25),
	lastDoorPlusMonths: 1,
	liveAt: "2026-12-01T00:00:00.000Z",
	nextDoorAt: "2026-12-21T00:00:00.000Z",
	phase: "open",
	snow: null,
	streakKeepsake: false,
	today: 20,
	todayDate: dateOf(20),
	year: 2026,
	...over,
});

describe("tileLook", () => {
	test("signed in, a door shows its own state", () => {
		expect(tileLook(door(3, "opened"), true)).toBe("opened");
		expect(tileLook(door(4, "missed"), true)).toBe("missed");
		expect(tileLook(door(5, "late"), true)).toBe("late");
		expect(tileLook(door(20, "ready"), true)).toBe("ready");
	});

	test("the snowed-in door ready to dig out stands out", () => {
		expect(tileLook({ ...door(2, "snowed"), snowReady: true }, true)).toBe(
			"dig"
		);
		expect(tileLook(door(2, "snowed"), true)).toBe("snowed");
	});

	test("signed out, past doors are only past", () => {
		expect(tileLook(door(4, "late"), false)).toBe("past");
		expect(tileLook(door(2, "snowed"), false)).toBe("past");
		expect(tileLook(door(20, "today"), false)).toBe("today");
		expect(tileLook(door(21, "future"), false)).toBe("future");
	});
});

describe("currentStreak", () => {
	test("counts back from today's door once it is open", () => {
		const all = doors({
			17: "opened",
			18: "opened",
			19: "opened",
			20: "opened",
		});
		expect(currentStreak(all, 20)).toBe(4);
	});

	test("today's door still shut: the run up to yesterday stands", () => {
		const all = doors({ 18: "opened", 19: "opened", 20: "today" });
		expect(currentStreak(all, 20)).toBe(2);
	});

	test("a missed door ends the run", () => {
		const all = doors({
			16: "opened",
			17: "missed",
			18: "opened",
			19: "opened",
		});
		expect(currentStreak(all, 19)).toBe(2);
		expect(currentStreak(doors({ 19: "missed" }), 20)).toBe(0);
	});

	test("a door dug out of the snow later does not count", () => {
		const all = doors({ 18: "opened", 19: "opened" });
		all[17] = door(18, "opened", `${dateOf(19)}T09:00:00Z`);
		expect(currentStreak(all, 20)).toBe(1);
	});

	test("no today, no streak", () => {
		expect(currentStreak(doors({ 1: "opened" }), null)).toBe(0);
	});
});

describe("streakText", () => {
	test("one door or several", () => {
		expect(streakText(1)).toBe("1 door in a row");
		expect(streakText(5)).toBe("5 doors in a row");
	});
});

describe("lastDoorLine", () => {
	test("names the Titan+ in the last door", () => {
		expect(lastDoorLine(calendar())).toBe(
			"Door 25 also holds 1 month of Titan+."
		);
		expect(lastDoorLine(calendar({ lastDoorPlusMonths: 2 }))).toBe(
			"Door 25 also holds 2 months of Titan+."
		);
	});

	test("nothing once that door is open, or without Titan+", () => {
		expect(
			lastDoorLine(calendar({ doors: doors({ 25: "opened" }), today: 25 }))
		).toBeNull();
		expect(lastDoorLine(calendar({ lastDoorPlusMonths: 0 }))).toBeNull();
	});
});

describe("lateLine", () => {
	const viewer = (latePlaySeconds: number): AdventViewer => ({
		banned: false,
		fullRewards: true,
		keepsake: null,
		latePlaySeconds,
		opened: 0,
		playedTodaySeconds: 1800 + latePlaySeconds,
		snowAllowance: 0,
		streak: { from: null, intact: false },
		totalPlaySeconds: 90_000,
	});

	test("says how many missed doors can still be opened, or that one can now", () => {
		const two = calendar({ doors: doors({ 3: "late", 7: "late" }) });
		expect(lateLine(two, viewer(1799))).toBe(
			"2 missed doors can still be opened late."
		);
		expect(lateLine(two, viewer(1800))).toBe(
			"You can open a missed door late now."
		);
		const one = calendar({ doors: doors({ 3: "late" }) });
		expect(lateLine(one, viewer(0))).toBe(
			"1 missed door can still be opened late."
		);
	});

	test("nothing when no door was missed", () => {
		expect(lateLine(calendar(), viewer(1800))).toBeNull();
	});
});

describe("nextDoorDay", () => {
	test("the door after today's, none after the last", () => {
		expect(nextDoorDay(calendar())).toBe(21);
		expect(nextDoorDay(calendar({ nextDoorAt: null, today: 25 }))).toBeNull();
		expect(nextDoorDay(calendar({ today: null }))).toBe(1);
	});
});
