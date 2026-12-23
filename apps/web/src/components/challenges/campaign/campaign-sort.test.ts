/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { HubSet } from "../types";
import {
	type CampaignSort,
	rewardType,
	shareDone,
	sortGroups,
	sortsFor,
	statusOf,
} from "./campaign-sort";
import {
	NOW_MS,
	sampleAmount,
	sampleCategory,
	sampleReward,
	sampleSet,
	sampleStep,
} from "./campaign-test-data";

/** The ids in order; the campaigns come from two groups. */
const order = (sort: CampaignSort, sets: HubSet[]) =>
	sortGroups(
		[
			{ category: sampleCategory("a", []), sets: sets.slice(0, 2) },
			{ category: sampleCategory("b", []), sets: sets.slice(2) },
		],
		sort,
		NOW_MS
	).flatMap((group) => group.sets.map((set) => set.id));

const at = (id: string, progress: number, patch: Partial<HubSet> = {}) =>
	sampleSet(id, { challenges: [sampleStep(id, { progress })], ...patch });

describe("sorting", () => {
	test("closest to done first, then the locked, then the finished", () => {
		expect(
			order("progress", [
				at("finished", 10),
				at("locked", 0, { lockedBy: ["Act I"] }),
				at("little", 2),
				at("almost", 9),
			])
		).toEqual(["almost", "little", "locked", "finished"]);
	});

	test("ending: today, later, no end, ended", () => {
		expect(
			order("ending", [
				sampleSet("never"),
				sampleSet("ended", { expiresAt: "2026-06-10T11:00:00.000Z" }),
				sampleSet("later", { expiresAt: "2026-07-01T00:00:00.000Z" }),
				sampleSet("today", { expiresAt: "2026-06-10T18:00:00.000Z" }),
			])
		).toEqual(["today", "later", "never", "ended"]);
	});

	test("best reward: Titan Plus, then credits, items and XP", () => {
		expect(
			order("reward", [
				sampleSet("xp", { rewards: [sampleAmount("XP", 9000)] }),
				sampleSet("item", { rewards: [sampleReward("Summer Crate")] }),
				sampleSet("credits", { rewards: [sampleAmount("Credits", 100)] }),
				sampleSet("plus", { plusMonths: 1 }),
				sampleSet("more", { rewards: [sampleAmount("Credits", 250)] }),
			])
		).toEqual(["plus", "more", "credits", "item", "xp"]);
	});

	test("newest first, one without a date last", () => {
		expect(
			order("newest", [
				sampleSet("unknown"),
				sampleSet("old", { unlockAt: "2025-01-01T00:00:00.000Z" }),
				sampleSet("new", { unlockAt: "2026-06-01T00:00:00.000Z" }),
			])
		).toEqual(["new", "old", "unknown"]);
	});

	test("by name across the groups", () => {
		expect(
			order("az", [sampleSet("Cobalt"), sampleSet("Amber"), sampleSet("Birch")])
		).toEqual(["Amber", "Birch", "Cobalt"]);
	});

	test("nothing to sort", () => {
		expect(order("reward", [])).toEqual([]);
	});
});

test("a sort without data behind it is not offered", () => {
	expect(sortsFor([sampleSet("plain")], "board")).toEqual([
		"board",
		"progress",
		"az",
	]);
	// The one a link chose stays, so the menu can say what it is.
	expect(sortsFor([], "newest")).toContain("newest");
	expect(
		sortsFor(
			[sampleSet("x", { unlockAt: "2026-06-01T00:00:00.000Z" })],
			"board"
		)
	).toContain("newest");
});

test("progress: not started, started, finished", () => {
	expect(statusOf(sampleSet("empty"))).toBe("new");
	expect(statusOf(at("new", 0))).toBe("new");
	expect(statusOf(at("active", 1))).toBe("active");
	expect(statusOf(at("done", 10))).toBe("done");
	expect(shareDone(sampleSet("empty"))).toBe(0);
	expect(shareDone(at("half", 5))).toBe(0.5);
});

test("an amount is its own reward type", () => {
	expect(rewardType(sampleAmount("Credits", 5))).toBe("Credits");
	expect(rewardType(sampleReward("Summer Crate"))).toBe("Crate");
});
