// The rules of the weekly community goal (#1284): no database.
import { describe, expect, test } from "bun:test";

import {
	cleanGoal,
	DEFAULT_SHARE,
	type GoalData,
	goalName,
	goalNumbers,
	type PastWeek,
	planGoal,
} from "./community-goal";

const past = (fields: Partial<PastWeek> = {}): PastWeek => ({
	days: 7,
	helpers: 50,
	players: 200,
	points: 100_000,
	week: 12,
	...fields,
});

const data = (fields: Partial<GoalData> = {}): GoalData => ({
	days: 7,
	players: 200,
	recent: [],
	same: [past()],
	typicalPlayers: 200,
	...fields,
});

describe("the goal of a week", () => {
	test("is players x share x points of one helper", () => {
		expect(goalNumbers(data())).toEqual({
			goal: 100_000,
			limited: null,
			players: 200,
			playersSeen: 200,
			pointsPerHelper: 2000,
			sharePercent: 25,
			shareSource: "measured",
			weeks: [12],
		});
		expect(goalNumbers(data())).toEqual(goalNumbers(data()));
	});

	test("a very quiet week or a spike moves it by half or double at most", () => {
		expect(goalNumbers(data({ players: 3 }))).toMatchObject({
			goal: 50_000,
			limited: "up",
			players: 100,
			playersSeen: 3,
		});
		expect(goalNumbers(data({ players: 5000 }))).toMatchObject({
			goal: 200_000,
			limited: "down",
			players: 400,
			playersSeen: 5000,
		});
	});

	test("is never made for fewer than five helpers", () => {
		const few = goalNumbers(data({ players: 4, typicalPlayers: 4 }));
		expect(few).toMatchObject({ goal: 10_000, limited: "up" });
	});

	test("a short week asks less, and a short past week counts for its days", () => {
		expect(goalNumbers(data({ days: 3.5 }))?.goal).toBe(50_000);
		const half = goalNumbers(data({ same: [past({ days: 3.5 })] }));
		expect(half?.pointsPerHelper).toBe(4000);
	});

	test("the share comes from staff, this contract, any contract, or our guess", () => {
		const unknown = [past({ players: null })];
		const share = (fields: Partial<GoalData>, staff: number | null = null) => {
			const numbers = goalNumbers(data(fields), staff);
			return [numbers?.sharePercent, numbers?.shareSource];
		};
		expect(share({}, 40)).toEqual([40, "staff"]);
		expect(share({})).toEqual([25, "measured"]);
		const recent = [past({ helpers: 20 })];
		expect(share({ recent, same: unknown })).toEqual([10, "measured"]);
		expect(share({ same: unknown })).toEqual([DEFAULT_SHARE, "default"]);
	});

	test("nothing to go by keeps the contract's own number", () => {
		const contract = { points: 3_000_000 };
		const own = { goal: 3_000_000, numbers: null, source: "pool" } as const;
		expect(planGoal(contract, data({ same: [] }))).toEqual(own);
		const nobody = data({ players: 0, typicalPlayers: 0 });
		expect(planGoal(contract, nobody)).toEqual(own);
	});

	test("a fixed goal of staff wins, the numbers stay to compare", () => {
		const plan = planGoal({ fixedGoal: 777, points: 5 }, data());
		expect(plan).toMatchObject({ goal: 777, source: "fixed" });
		expect(plan.numbers?.goal).toBe(100_000);
	});

	test("is a number people can remember", () => {
		const cases = [
			[0.2, 1],
			[13.4, 13],
			[63, 65],
			[1310, 1250],
			[2_843_120, 3_000_000],
			[7_600_000, 7_500_000],
			[9_900_000_000, 2_000_000_000],
		] as const;
		for (const [value, clean] of cases) {
			expect(cleanGoal(value)).toBe(clean);
		}
	});
});

describe("the name of the contract", () => {
	const cases: [string, number, number, string][] = [
		["Heal 3M health", 3_000_000, 1_250_000, "Heal 1.25M health"],
		["Kill 10,000 robots", 10_000, 7500, "Kill 7,500 robots"],
		["Deal 5m damage", 5_000_000, 1_100_000, "Deal 1.1M damage"],
		["Win 5 waves, 100 times", 100, 250, "Win 5 waves, 250 times"],
		// A number that is not the goal stays.
		["Kill 10,000 robots", 100, 250, "Kill 10,000 robots"],
		["Damage Tanks", 100, 250, "Damage Tanks"],
	];
	for (const [name, points, goal, shown] of cases) {
		test(`${name} with a goal of ${goal} is ${shown}`, () => {
			expect(goalName(name, points, goal)).toBe(shown);
		});
	}
});
