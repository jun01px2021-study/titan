/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import {
	type DailyContractForEdit,
	dailyContractInputSchema,
} from "@hype/contracts/daily-contracts";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";

import {
	blankTask,
	dailyBody,
	dailyProblem,
	newDraft,
	savedDraft,
} from "./daily-draft";

const ID = "a".repeat(24);
const NO_DATES = { endsAt: null, startsAt: null };

const module = (code: string) => ({
	class: "count" as const,
	code,
	description: "",
	gamemodes: [],
	label: code,
});

const options = {
	gamemodes: [],
	maps: ["pl_upward"],
	modules: [module("kill")],
	servers: [],
} as unknown as PlayerContractOptions;

const saved = (map: string): DailyContractForEdit => ({
	description: "Get kills on Upward",
	enabled: true,
	endsAt: null,
	frequency: "often",
	goal: 25,
	hard: true,
	holders: 0,
	id: ID,
	pay: { battlepassXp: 5, gems: 10, xp: 100 },
	plusOnly: true,
	startsAt: null,
	task: {
		classes: ["soldier"],
		code: "kill",
		gamemodes: [],
		killTypes: [],
		maps: [map],
		mapTypes: [],
		teams: [],
		weaponGroups: [],
		weapons: [],
	},
});

describe("dailyBody", () => {
	test("a new contract can be sent as it is", () => {
		const draft = newDraft(options.modules);
		const body = dailyBody({ draft, from: null, start: draft, ...NO_DATES });
		expect(dailyProblem(draft, NO_DATES)).toBeNull();
		expect(body.task?.code).toBe("kill");
		expect(dailyContractInputSchema.safeParse(body).success).toBe(true);
	});

	test("an objective nobody touched is kept, also with a new goal", () => {
		const start = savedDraft(saved("pl_upward"), options);
		const draft = {
			...start,
			task: start.task && { ...start.task, goal: "30" },
		};
		const body = dailyBody({ draft, from: ID, start, ...NO_DATES });
		expect(body).toMatchObject({
			goal: 30,
			plusOnly: true,
			ruleFrom: ID,
			task: null,
		});
		expect(body.pay).toEqual({ battlepassXp: 5, gems: 10, xp: 100 });
	});

	test("another class sends the whole objective", () => {
		const start = savedDraft(saved("pl_upward"), options);
		const task = start.task && { ...start.task, classes: ["medic" as const] };
		const draft = { ...start, task };
		const body = dailyBody({ draft, from: ID, start, ...NO_DATES });
		expect(body.task).toMatchObject({
			classes: ["medic"],
			code: "kill",
			maps: ["pl_upward"],
		});
	});

	test("a map the pickers no longer offer is not dropped in silence", () => {
		const start = savedDraft(saved("pl_gone"), options);
		expect(start.task).toBeNull();
		const body = dailyBody({ draft: start, from: ID, start, ...NO_DATES });
		expect(body).toMatchObject({ goal: 25, ruleFrom: ID, task: null });
	});
});

describe("dailyProblem", () => {
	const draft = newDraft(options.modules);

	test("a reward of its own needs XP or gems", () => {
		const own = { ...draft, ownReward: true };
		expect(dailyProblem(own, NO_DATES)).toBe("Reward: give XP or gems.");
		expect(dailyProblem({ ...own, xp: "50" }, NO_DATES)).toBeNull();
		expect(dailyProblem({ ...own, gems: "1001" }, NO_DATES)).toBe(
			"Reward: at most 1,000 gems."
		);
	});

	test("the end comes after the start", () => {
		const dates = {
			endsAt: "2026-12-01T00:00:00.000Z",
			startsAt: "2026-12-02T00:00:00.000Z",
		};
		expect(dailyProblem(draft, dates)).toBe("The end must be after the start.");
	});
});

describe("blankTask", () => {
	test("starts with an objective the game offers", () => {
		expect(blankTask([module("assist")])?.code).toBe("assist");
		expect(blankTask([])).toBeNull();
	});
});
