/// <reference types="bun" />

// Conditions of a task in the designer (#1003): what the preview says, what is
// posted, and what comes back when a contract is opened again.
import { describe, expect, test } from "bun:test";

import { contrackerText, taskSentence } from "../format";
import {
	draftProblems,
	EMPTY_DRAFT,
	newTask,
	previewTasks,
	type TaskDraft,
	taskDraft,
	toInput,
} from "./draft";

const kills: TaskDraft = { ...newTask("kill"), goal: "25" };
const spree: TaskDraft = {
	...newTask("kill"),
	bonus: true,
	goal: "2",
	pace: { count: "5", during: "life", within: "s60" },
};
const draft = (...tasks: TaskDraft[]) => ({
	...EMPTY_DRAFT,
	name: "Hot Streak",
	tasks,
});

describe("task conditions", () => {
	test("the sentence and the ConTracker say them in plain words", () => {
		const tasks = previewTasks(draft(kills, spree), []);
		expect(tasks.map(taskSentence)).toEqual([
			"Get 25 kills on any map",
			"Bonus: get 5 kills in one life within 1 minute 2 times on any map",
		]);
		const text = contrackerText({
			author: "A Mercenary",
			description: "",
			itemRewards: [],
			name: "Hot Streak",
			rewardCents: 1000,
			runLimitHours: 24,
			tasks,
		});
		expect(text).toContain("∟ 1. Kills 0/25");
		expect(text).toContain(
			"∟ 2. Bonus: 5 Kills in one life within 1 minute 0/2"
		);
	});

	test("are posted, and open again as they were", () => {
		const [first, second] = toInput(draft(kills, spree)).tasks;
		expect(first && "bonus" in first).toBe(false);
		expect(second).toMatchObject({
			bonus: true,
			pace: { count: 5, during: "life", within: "s60" },
		});
		expect(second && taskDraft(second)).toEqual(spree);
		expect(first && taskDraft(first)).toEqual(kills);
	});

	test("problems are shown before sending", () => {
		const problems = (...tasks: TaskDraft[]) =>
			draftProblems(draft(...tasks)).join(" ");
		expect(problems(kills, spree)).not.toContain("onus");
		expect(problems(spree)).toContain("At least one task must not be a bonus.");
		expect(
			problems(kills, { ...spree, pace: { count: "40", within: "life" } })
		).toContain("2 to 25 in one life");
	});
});
