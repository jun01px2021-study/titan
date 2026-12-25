/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { DailiesState, DailyTask } from "./types";
import { claimedWords, waitingRewards } from "./use-claim-all";

const task = (key: DailyTask["key"], patch: Partial<DailyTask> = {}) =>
	({ available: true, key, manual: true, ...patch }) as DailyTask;

const tier = (key: string, claimable: boolean, claimed = false) =>
	({ claimable, claimed, key }) as DailiesState["weekly"][number];

describe("waitingRewards", () => {
	test("only what a press collects now, the weekly rewards last", () => {
		const state = {
			tasks: [
				task("steamGroup"),
				task("post", { manual: false }),
				task("visit", { available: false }),
			],
			weekly: [tier("a", true), tier("b", true, true), tier("c", false)],
		};
		expect(waitingRewards(state, null)).toEqual([
			{ key: "steamGroup", kind: "task" },
			{ key: "a", kind: "week" },
		]);
	});

	test("a task that cannot be collected yet is left out", () => {
		const state = { tasks: [task("steamGroup")], weekly: [] };
		expect(waitingRewards(state, "steamGroup")).toEqual([]);
	});
});

describe("claimedWords", () => {
	test("gems and items in one line", () => {
		expect(claimedWords(1, [])).toBe("You collected 1 gem.");
		expect(claimedWords(30, ["1x Mann Co. Key"])).toBe(
			"You collected 30 gems, 1x Mann Co. Key."
		);
		expect(claimedWords(0, [])).toBe("");
	});
});
