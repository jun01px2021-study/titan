/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { openBonuses } from "./open-bonuses";
import { BLANK, credits, task } from "./sample-parts";
import type { HubContract } from "./types";

const NOW = Date.UTC(2026, 10, 30, 15, 0, 0);
const bonus = (progress: number) => ({
	...task("heal", progress, 1000, null, "Bonus: heal 1,000"),
	bonusCents: 500,
});
const contract = (patch: Partial<HubContract>): HubContract => ({
	...BLANK,
	deadline: new Date(NOW + 60_000).toISOString(),
	id: "job",
	kind: "job",
	rewards: [credits(2000)],
	tasks: [task("kill", 25, 25)],
	...patch,
});

describe("openBonuses", () => {
	test("lists a bonus that is not done, with its credits", () => {
		const job = contract({ tasks: [task("kill", 25, 25), bonus(400)] });
		expect(openBonuses(job, NOW)).toMatchObject([
			{
				bonusCents: 500,
				goal: 1000,
				progress: 400,
				title: "Bonus: heal 1,000",
			},
		]);
	});

	test("nothing for a done bonus, or one that pays nothing", () => {
		const { bonusCents, ...free } = bonus(0);
		expect(bonusCents).toBe(500);
		expect(openBonuses(contract({ tasks: [bonus(1000)] }), NOW)).toEqual([]);
		expect(openBonuses(contract({ tasks: [free] }), NOW)).toEqual([]);
	});

	test("nothing once the time is over: it cannot be finished anymore", () => {
		const late = contract({
			deadline: new Date(NOW).toISOString(),
			tasks: [bonus(0)],
		});
		expect(openBonuses(late, NOW)).toEqual([]);
	});
});
