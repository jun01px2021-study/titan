/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { FactorySetDetail } from "@hype/contracts/challenge-factory";

import {
	blankStep,
	draftOf,
	editBody,
	goalFrom,
	goalWords,
	isChanged,
} from "./edit-model";
import { newGoal } from "./objective-fields";

const gems = {
	image: "",
	itemId: "gems",
	name: "Gems",
	quality: "Normal",
	quantity: 25,
	type: "Display",
};

const kills = {
	code: "kill",
	lawModuleId: "m-kill",
	map: "",
	name: "Take out 5 enemies",
	parameters: "",
	points: 5,
};

const SET: FactorySetDetail = {
	description: "Your first minutes.",
	id: "set",
	isRoot: true,
	name: "First steps",
	newPlayersOnly: true,
	rewardRequirement: -1,
	rewards: [],
	steps: [
		{
			completion: "any",
			description: "Take out 5 enemies or finish a wave.",
			finished: 3,
			goals: [
				kills,
				{ ...kills, code: "play_wave", lawModuleId: "m-wave", points: 1 },
			],
			id: "s1",
			name: "Make your mark",
			opensAfterHours: null,
			rewards: [gems],
		},
		{
			completion: null,
			description: "Come back the next day.",
			finished: 0,
			goals: [{ ...kills, code: "play_active", name: "" }],
			id: "s2",
			name: "Play again tomorrow",
			opensAfterHours: 10,
			rewards: [],
		},
	],
	version: "v1",
};

describe("the form that edits a campaign", () => {
	test("sends back what it got when nothing changed", () => {
		const draft = draftOf(SET);
		expect(isChanged(draft, SET)).toBe(false);
		expect(editBody(draft)).toEqual({
			description: "Your first minutes.",
			name: "First steps",
			newPlayersOnly: true,
			rewardRequirement: -1,
			rewards: [],
			steps: [
				{
					description: "Take out 5 enemies or finish a wave.",
					goal: null,
					id: "s1",
					name: "Make your mark",
					opensAfterHours: null,
					points: [5, 1],
					rewards: [{ itemId: "gems", quantity: 25 }],
				},
				{
					description: "Come back the next day.",
					goal: null,
					id: "s2",
					name: "Play again tomorrow",
					opensAfterHours: 10,
					points: [5],
					rewards: [],
				},
			],
			version: "v1",
		});
	});

	test("a new amount keeps the rules of the step", () => {
		const draft = draftOf(SET);
		const steps = draft.steps.map((step, i) =>
			i === 0 ? { ...step, points: ["8", "1"] } : step
		);
		const changed = { ...draft, steps };
		expect(isChanged(changed, SET)).toBe(true);
		expect(editBody(changed).steps[0]).toMatchObject({
			goal: null,
			points: [8, 1],
		});
	});

	test("a new goal starts from the one the step has", () => {
		const [first] = draftOf(SET).steps;
		if (!first) {
			throw new Error("no step");
		}
		const goal = goalFrom({ ...first, points: ["9", "1"] }, "m-first");
		expect(goal.completion).toBe("any");
		expect(
			goal.rows.map(({ lawModuleId, name, points }) => [
				lawModuleId,
				name,
				points,
			])
		).toEqual([
			["m-kill", "Take out 5 enemies", "9"],
			["m-wave", "Take out 5 enemies", "1"],
		]);
	});

	test("a new step goes without an id, with its goal", () => {
		const draft = draftOf(SET);
		const step = { ...blankStep("new-1", newGoal("m-kill")), name: "Win" };
		const { steps } = editBody({ ...draft, steps: [...draft.steps, step] });
		expect(steps[2]).toEqual({
			description: "",
			goal: { lawModuleId: "m-kill", map: "", parameters: "", points: 10 },
			name: "Win",
			opensAfterHours: null,
			points: [],
			rewards: [],
		});
	});

	test("a goal says what it counts and where", () => {
		expect(goalWords(kills)).toBe("kill");
		expect(goalWords({ ...kills, map: "mvm_decoy", parameters: "scout" })).toBe(
			"kill, scout, on mvm_decoy"
		);
		expect(goalWords({ ...kills, code: "" })).toBe("Module is gone");
	});
});
