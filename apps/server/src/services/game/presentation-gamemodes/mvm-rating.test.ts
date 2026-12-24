// MvM mission ratings (#1483) end to end: the stars and the credit grade on the
// completion rows, and the bonus XP (once per run, half of the waves, ranked only,
// the daily limit).
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { NovusMissionCompletionModel, NovusStarTimesModel } from "@hype/db";
import { MVM_RATING } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	A,
	B,
	complete,
	FIELD,
	known,
	mvmServer,
	playWaves,
	run,
	TIMES,
	WAVES,
	xpOf,
} from "../testing/mvm";
import { clearGameDb, setupGameTests } from "../testing/setup";

/** The first time of a player on a mission pays too (./mvm-record-rewards). */
const FIRST_TIME = 500;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusStarTimes",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const server = () => mvmServer(app);

describe("mvm mission rating", () => {
	beforeEach(known);

	test("a finished mission gets stars, a credit grade and the bonus XP of both", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		const before = await xpOf(A);
		const rated = await run(
			sim,
			"mvm.mission.complete",
			complete("session-one")
		);
		// 2000 XP is a mission's normal XP: +50% for 5 stars, +25% for A+.
		expect(rated).toMatchObject({ creditGrade: "A+", stars: 5, times: TIMES });
		expect(rated.bonus).toHaveLength(2);
		expect(rated.bonus).toContainEqual({ steamId: A, xp: 1500 });
		expect((await xpOf(A)) - before).toBe(1500 + FIRST_TIME);
		const rows = await NovusMissionCompletionModel.find({}).lean();
		expect(rows).toHaveLength(2);
		for (const row of rows) {
			expect(row).toMatchObject({
				bonusXp: 1500,
				creditGrade: "A+",
				creditsAcquired: 1000,
				creditsDropped: 1000,
				stars: 5,
			});
		}
	});

	test("without star times there are no stars, and the credits still pay", async () => {
		const sim = await server();
		await NovusStarTimesModel.deleteMany({});
		await playWaves(sim, "session-one");
		const rated = await run(
			sim,
			"mvm.mission.complete",
			complete("session-one")
		);
		expect(rated).toMatchObject({ creditGrade: "A+", stars: null, times: [] });
		expect(rated.bonus).toContainEqual({ steamId: A, xp: 500 });
		const [row] = await NovusMissionCompletionModel.find({ steamId: A }).lean();
		expect(row).toMatchObject({ bonusXp: 500, creditGrade: "A+" });
		expect(row?.stars).toBeUndefined();
	});

	test("a slow run with missed credits still gets one star and no bonus", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		expect(
			await run(
				sim,
				"mvm.mission.complete",
				complete("session-one", { creditsAcquired: 700, durationSec: 9000 })
			)
		).toMatchObject({ bonus: [], creditGrade: "C", stars: 1 });
	});

	test("the bonus is paid once: a repeated answer, or a second end of the same run", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		const before = await xpOf(A);
		const row = sim.emit("mvm.mission.complete", null, complete("session-one"));
		await sim.flush({ dropResponse: true });
		const again = await sim.flush();
		expect(again.results.get(sim.eventId(row.seq))?.status).toBe("duplicate");
		expect((await xpOf(A)) - before).toBe(1500 + FIRST_TIME);
		expect(
			await run(sim, "mvm.mission.complete", complete("session-one"))
		).toMatchObject({ bonus: [] });
		expect((await xpOf(A)) - before).toBe(1500 + FIRST_TIME);
	});

	test("only players who were in at least half of the waves get it", async () => {
		const sim = await server();
		await playWaves(sim, "session-one", 1);
		const one = await run(sim, "mvm.mission.complete", complete("session-one"));
		expect(one.bonus.map((b) => b.steamId)).toEqual([A]);
		expect(
			await NovusMissionCompletionModel.findOne({ steamId: B }).lean()
		).toMatchObject({ bonusXp: 0, stars: 5, wavesPlayed: 1 });
		await playWaves(sim, "session-two", 2);
		const two = await run(sim, "mvm.mission.complete", complete("session-two"));
		expect(two.bonus).toHaveLength(2);
	});

	test("an unranked run gets its stars and grade, but no bonus", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		await playWaves(sim, "session-two");
		expect(
			await run(
				sim,
				"mvm.mission.complete",
				complete("session-one", { unranked: "settings" })
			)
		).toMatchObject({ bonus: [], creditGrade: "A+", stars: 5 });
		// The time of a run that did not start at wave 1 says nothing.
		expect(
			await run(
				sim,
				"mvm.mission.complete",
				complete("session-two", { unranked: "late" })
			)
		).toMatchObject({ bonus: [], stars: 1 });
	});

	test("a plugin from before the ratings gets no stars, grade or bonus", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		expect(
			await run(
				sim,
				"mvm.mission.complete",
				complete("session-one", {
					creditsAcquired: undefined,
					creditsDropped: undefined,
					unranked: undefined,
				})
			)
		).toMatchObject({ bonus: [], creditGrade: null, stars: null });
	});

	test("the daily limit of missions counts for the bonus too", async () => {
		const sim = await server();
		await playWaves(sim, "session-one");
		await NovusMissionCompletionModel.insertMany(
			Array.from({ length: MVM_RATING.paidPerDay }, (_, i) => ({
				...FIELD,
				bonusXp: 200,
				completedAt: new Date(),
				sessionId: i.toString(16).padStart(24, "b"),
				steamId: A,
				time: 5000,
				unranked: "",
				waves: WAVES,
			}))
		);
		const rated = await run(
			sim,
			"mvm.mission.complete",
			complete("session-one")
		);
		expect(rated.bonus.map((b) => b.steamId)).toEqual([B]);
	});
});
