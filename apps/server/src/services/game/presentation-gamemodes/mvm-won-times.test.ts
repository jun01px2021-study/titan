// Runs saved before a mission's time was its won waves only (#1443, #1483).
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	NovusMissionCompletionModel,
	NovusStarTimesModel,
	NovusWaveModel,
} from "@hype/db";

import { A, B, FIELD, known, LOAD } from "../testing/mvm";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { retimeRuns } from "./mvm-won-times";

setDefaultTimeout(30_000);

beforeAll(async () => {
	await setupGameTests([
		"NovusMissionCompletion",
		"NovusStarTimes",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const SESSION = "d".repeat(24);

const save = (extra: Record<string, unknown> = {}) =>
	NovusMissionCompletionModel.insertMany(
		[A, B].map((steamId) => ({
			...FIELD,
			completedAt: new Date(),
			sessionId: SESSION,
			starTimes: [1, 2, 3, 4],
			steamId,
			time: 200,
			unranked: "",
			waves: 2,
			...extra,
		}))
	);

const saveWaves = (waves: { success?: true; time: number; wave: number }[]) =>
	NovusWaveModel.insertMany(
		waves.flatMap((wave) =>
			[A, B].map((steamId) => ({
				...FIELD,
				playedAt: new Date(),
				sessionId: SESSION,
				steamId,
				unranked: "",
				...wave,
			}))
		)
	);

const rows = () => NovusMissionCompletionModel.find({}).lean();

describe("runs saved with their breaks and lost tries", () => {
	test("get the time of their won waves and are rated again", async () => {
		await save({ fightTime: 130 });
		expect(await retimeRuns()).toEqual({ offBoards: 0, retimed: 2 });
		for (const row of await rows()) {
			expect(row).toMatchObject({ time: 130, unranked: "" });
			expect(row.starTimes ?? []).toEqual([]);
		}
		expect(await retimeRuns()).toEqual({ offBoards: 0, retimed: 0 });
	});

	test("without that time get it from their saved waves", async () => {
		await save();
		await saveWaves([
			{ time: 40, wave: 1 }, // lost
			{ success: true, time: 60, wave: 1 },
			{ success: true, time: 70, wave: 2 },
		]);
		expect(await retimeRuns()).toEqual({ offBoards: 0, retimed: 2 });
		for (const row of await rows()) {
			expect(row).toMatchObject({ fightTime: 130, time: 130, unranked: "" });
		}
	});

	test("leave the boards when a wave was not saved", async () => {
		await save({ stars: 4 });
		await saveWaves([{ success: true, time: 60, wave: 1 }]);
		expect(await retimeRuns()).toEqual({ offBoards: 2, retimed: 0 });
		for (const row of await rows()) {
			expect(row).toMatchObject({ stars: 4, time: 200 });
			expect(row.unranked).toBeUndefined();
		}
		expect(await retimeRuns()).toEqual({ offBoards: 0, retimed: 0 });
	});

	test("the star times from the clears start over, the robots stay", async () => {
		await known();
		await NovusStarTimesModel.updateOne(FIELD, { $set: { load: LOAD } });
		expect(await retimeRuns()).toEqual({ offBoards: 0, retimed: 0 });
		expect(await NovusStarTimesModel.findOne(FIELD).lean()).toMatchObject({
			clears: 50,
		});
		await save({ fightTime: 130 });
		await retimeRuns();
		expect(await NovusStarTimesModel.findOne(FIELD).lean()).toMatchObject({
			clears: 0,
			load: LOAD,
			times: [],
		});
	});
});
