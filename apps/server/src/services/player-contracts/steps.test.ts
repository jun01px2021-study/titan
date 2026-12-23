// What the steps of a Workshop contract may ask (#1003): how many in one life,
// in one round and within a time, a time stacked on a life or a round, and the
// bonus steps. Every accepted pace is then played through the reference of the
// plugin's gate, so what is published can be finished. Pure: no database.
import { describe, expect, test } from "bun:test";

import {
	PLAYER_CONTRACT_LAW_CODES,
	PLAYER_CONTRACT_PACE_IDS,
	type PlayerContractPace,
	playerContractPaceMax,
	playerContractPaceProblem,
	playerContractStepsProblem,
	playerContractTakesPace,
	playerContractTaskName,
} from "@hype/contracts/player-contracts";
import { lawStateAccept, newLawGateState } from "@hype/game-contract";

import { taskFilter } from "./law";

const targets = {
	classes: [],
	gamemodes: [],
	goal: 1,
	maps: [],
	teams: [],
};

describe("how many a pace may ask for", () => {
	const problem = (
		code: string,
		pace: PlayerContractPace,
		killTypes: string[] = []
	) => playerContractPaceProblem({ code, killTypes, pace });

	test("depends on the objective", () => {
		expect(problem("kill", { count: 20, within: "life" })).toBeNull();
		expect(problem("dominate", { count: 20, within: "life" })).toBe(
			"2 to 3 in one life"
		);
		expect(problem("capture_flag", { count: 2, within: "s60" })).toBe(
			"nobody can do this twice within 1 minute, choose more time"
		);
	});

	test("is less for a chosen kill type", () => {
		expect(problem("kill", { count: 5, within: "s30" })).toBeNull();
		expect(problem("kill", { count: 5, within: "s30" }, ["backstab"])).toBe(
			"2 to 3 within 30 seconds"
		);
	});

	test("a time on one life has the limits of both", () => {
		const pace = { during: "life" as const, within: "s300" as const };
		expect(playerContractPaceMax("kill", { within: "s300" })).toBeGreaterThan(
			playerContractPaceMax("kill", pace)
		);
		expect(problem("kill", { ...pace, count: 25 })).toBeNull();
		expect(problem("kill", { ...pace, count: 26 })).toBe(
			"2 to 25 in one life within 5 minutes"
		);
		expect(
			problem("kill", { count: 5, during: "round", within: "life" })
		).toContain("already chosen");
	});

	test("amounts, tanks and unknown objectives take none", () => {
		for (const code of ["damage", "heal", "destroy_tank", "toString"]) {
			expect(playerContractTakesPace(code)).toBe(false);
			expect(problem(code, { count: 2, within: "life" })).toContain(
				"can't be asked for"
			);
		}
	});

	test("every pace that is accepted can be done in the plugin", () => {
		for (const code of PLAYER_CONTRACT_LAW_CODES) {
			for (const within of PLAYER_CONTRACT_PACE_IDS) {
				const count = playerContractPaceMax(code, { within });
				if (count === 0) {
					continue;
				}
				expect(problem(code, { count, within })).toBeNull();
				const { streak, timer } = taskFilter({
					...targets,
					code,
					pace: { count, within },
				});
				const gate = {
					streakMax: streak?.max,
					timerCount: timer?.count,
					timerSeconds: timer?.seconds,
				};
				const state = newLawGateState();
				// As fast as the limits say a player can, one after the other.
				const step = timer ? timer.seconds / count : 1;
				const counted = Array.from({ length: count }, (_, i) =>
					lawStateAccept(gate, state, 1, 1 + i * step, 0)
				);
				expect(counted.indexOf(true)).toBe(count - 1);
			}
		}
	});
});

describe("a time on one life", () => {
	const task = {
		...targets,
		code: "kill" as const,
		pace: { count: 5, during: "life" as const, within: "s60" as const },
	};

	test("is a streak and a timer in the plugin", () => {
		expect(taskFilter(task)).toMatchObject({
			streak: { kind: "onelife", max: 4 },
			timer: { count: 4, seconds: 60 },
		});
		expect(
			taskFilter({ ...task, pace: { ...task.pace, during: "round" } }).streak
		).toEqual({ kind: "oneround", max: 4 });
	});

	test("the game shows it, and that a task is a bonus", () => {
		expect(playerContractTaskName(0, task)).toBe(
			"1. 5 Kills in one life within 1 minute"
		);
		expect(playerContractTaskName(1, { ...task, bonus: true })).toBe(
			"2. Bonus: 5 Kills in one life within 1 minute"
		);
		expect(
			playerContractTaskName(1, {
				...targets,
				after: true,
				bonus: true,
				code: "kill",
			})
		).toBe("2. Bonus after task 1: Kills");
	});
});

describe("bonus steps", () => {
	const needed = {};
	const waits = { after: true };
	const bonus = { bonus: true };

	test("fine next to a needed task, or after one of two", () => {
		expect(playerContractStepsProblem([needed])).toBeNull();
		expect(playerContractStepsProblem([needed, waits, waits])).toBeNull();
		expect(playerContractStepsProblem([needed, bonus])).toBeNull();
		expect(playerContractStepsProblem([bonus, needed])).toBeNull();
		expect(
			playerContractStepsProblem([needed, { ...bonus, ...waits }, needed])
		).toBeNull();
	});

	test("refused when the contract could not be finished or the bonus not start", () => {
		expect(playerContractStepsProblem([bonus, bonus])).toBe(
			"At least one task must not be a bonus."
		);
		expect(playerContractStepsProblem([needed, bonus, waits])).toBe(
			"Task 3 can't wait for task 2, which is a bonus."
		);
		expect(playerContractStepsProblem([needed, { ...bonus, ...waits }])).toBe(
			"Task 2 can't be a bonus: the contract is done before it starts."
		);
	});
});
