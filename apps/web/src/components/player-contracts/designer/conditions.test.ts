/// <reference types="bun" />

// Conditions of a task in the designer (#1003): what the preview says, what is
// posted, and what comes back when a contract is opened again.
import { describe, expect, test } from "bun:test";

import { contrackerText, taskSentence } from "../format";
import { receipt } from "./cost";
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

describe("a bonus with credits of its own", () => {
	const paid: TaskDraft = { ...spree, bonusReward: "5" };
	const lineOf = (money: ReturnType<typeof receipt>, label: string) =>
		money.lines.find((l) => l.label === label);

	test("is paid up front for every slot, with the fee on the total", () => {
		const money = receipt(
			{ ...draft(kills, paid), reward: "20", slots: "5" },
			100_000,
			0
		);
		expect(money.cost).toMatchObject({
			feeCents: 1250,
			poolCents: 12_500,
			totalCents: 13_750,
		});
		expect(lineOf(money, "Bonus, task 2")?.value).toContain("5");
		expect(money.ok).toBe(true);
	});

	test("counts for the limit per completion", () => {
		const money = receipt(
			{ ...draft(kills, paid), reward: "996", slots: "1" },
			100_000_000,
			0
		);
		expect(money.ok).toBe(false);
		expect(lineOf(money, "Reward per completion")?.problem).toContain(
			"With the bonuses over the"
		);
	});

	test("is posted only on a bonus, and opens again as it was", () => {
		const [first, second] = toInput(
			draft({ ...kills, bonusReward: "9" }, paid)
		).tasks;
		expect(first && "bonusCents" in first).toBe(false);
		expect(second?.bonusCents).toBe(500);
		expect(second && taskDraft(second)).toEqual(paid);
	});

	test("the ConTracker preview says what is not earned yet", () => {
		const text = (bonusReward: string) =>
			contrackerText({
				author: "A Mercenary",
				description: "",
				itemRewards: [],
				name: "Hot Streak",
				rewardCents: 1000,
				runLimitHours: 24,
				tasks: previewTasks(draft(kills, { ...spree, bonusReward }), []),
			});
		expect(text("5")).toContain("∟ Bonus not done: 5 Credits");
		expect(text("1")).toContain("∟ Bonus not done: 1 Credit");
		expect(text("")).not.toContain("Bonus not done");
	});
});
