/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type {
	StaffActivityCounts,
	StaffActivityMember,
} from "@hype/contracts/staff-activity";

import {
	activitySortOf,
	sortActivity,
	sortedBy,
	toggleSort,
	usedTypes,
} from "./staff-activity-sort";

const member = (
	id: string,
	name: string,
	lastActionAt: string | null,
	done: Partial<StaffActivityCounts> = {}
): StaffActivityMember => ({
	actions: {
		appeals: 0,
		bans: 0,
		content: 0,
		discord: 0,
		kicks: 0,
		mutes: 0,
		other: 0,
		tickets: 0,
		warnings: 0,
		...done,
	},
	followups: { review: 0, waiting: 0 },
	hours: 0,
	id,
	image: null,
	lastActionAt,
	name,
	role: "mod",
	steamId: `7656119800000000${id}`,
	total: Object.values(done).reduce((sum, n) => sum + n, 0),
});

const TEAM = [
	member("1", "zed", null),
	member("2", "Anna", "2026-12-20T10:00:00.000Z", { bans: 2 }),
	member("3", "bo", "2026-12-23T10:00:00.000Z", { bans: 1, tickets: 1 }),
	member("4", "Carl", "2026-11-01T10:00:00.000Z"),
];
const names = (rows: StaffActivityMember[]) => rows.map((m) => m.name);

describe("sortActivity", () => {
	test("by total actions, ties by name either way", () => {
		expect(names(sortActivity(TEAM, "most"))).toEqual([
			"Anna",
			"bo",
			"Carl",
			"zed",
		]);
		expect(names(sortActivity(TEAM, "fewest"))).toEqual([
			"Carl",
			"zed",
			"Anna",
			"bo",
		]);
	});

	test("by last action, never is the longest ago", () => {
		expect(names(sortActivity(TEAM, "recent"))).toEqual([
			"bo",
			"Anna",
			"Carl",
			"zed",
		]);
		expect(names(sortActivity(TEAM, "inactive"))).toEqual([
			"zed",
			"Carl",
			"Anna",
			"bo",
		]);
	});

	test("leaves the loaded list alone", () => {
		sortActivity(TEAM, "most");
		expect(names(TEAM)).toEqual(["zed", "Anna", "bo", "Carl"]);
	});
});

describe("the order", () => {
	test("from the address, most actions when it is not one", () => {
		expect(activitySortOf("inactive")).toBe("inactive");
		expect(activitySortOf("xp")).toBe("most");
		expect(activitySortOf("")).toBe("most");
	});

	test("a heading sorts highest first, a second press turns it around", () => {
		expect(toggleSort("most", "last")).toBe("recent");
		expect(toggleSort("recent", "last")).toBe("inactive");
		expect(toggleSort("inactive", "last")).toBe("recent");
		expect(toggleSort("inactive", "total")).toBe("most");
		expect(toggleSort("most", "total")).toBe("fewest");
	});

	test("only the sorted column says so", () => {
		expect(sortedBy("most", "total")).toBe("descending");
		expect(sortedBy("most", "last")).toBe("none");
		expect(sortedBy("inactive", "last")).toBe("ascending");
	});
});

test("only kinds of action somebody did get a column", () => {
	expect(usedTypes(TEAM).map((t) => t.id)).toEqual(["bans", "tickets"]);
	expect(usedTypes([])).toEqual([]);
});
